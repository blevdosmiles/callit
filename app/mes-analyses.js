/* CallIt! · Mes analyses : la liste, les rangs, les badges et le classement. */
'use strict';

/* « Mes analyses » (29/11/2026) : les analyses partagées gardées dans le compte (les 50 dernières ; Pro sans limite quand
   l'abonnement existera), avec le nombre d'avis des visiteurs. Sans compte : celles de cet appareil, effacées après 7 jours.
   Liste lue sur le serveur (cloudflare/comptes.js) une fois par minute au plus. */
let MESA = null, mesaT = 0, mesaBusy = false, mesaErr = false, mesaV = 0;
const mesaPerime = () => { MESA = null; mesaV++; }; // la liste a changé : une lecture partie avant ne compte plus
function mesaCharger() {
  if (mesaBusy || (MESA && Date.now() - mesaT < 60e3)) return Promise.resolve(); mesaBusy = true; const v = mesaV;
  return jetonCompte().then(j => j ? fetch(SHARE_API + '/api/compte/analyses', { headers: { authorization: 'Bearer ' + j }, cache: 'no-store' }) : null)
    .then(r => r && r.ok ? r.json() : Promise.reject(r ? r.status : 0))
    .then(o => { if (v !== mesaV) return; MESA = o; mesaT = Date.now(); mesaErr = false; mesaNombre(); }).catch(() => { mesaErr = true; })
    .finally(() => { mesaBusy = false; if (location.hash.startsWith('#/analyses')) render(); else { const e = document.querySelector('.so-mc-l[href="#/analyses"] .small'); if (e) e.textContent = mesaNombre(); } });
}
/* Rangement (31/12/2026 : « dans le profil comment tout ça est rangé ») : une seule liste, puisqu'un centrage devient une analyse
   sur la même ligne. Le profil dit combien il y a de chaque ; la liste les sépare dès qu'il y a des deux. */
let mesaVue = '';
/* Une étiquette par ligne, analyse ou centrage (demande du 31/12/2026 : « une couleur de fond très légère ou un petit symbole qui distingue les 2 ») :
   le symbole et sa teinte, repris dans les filtres. La note « au mieux » sur les deux ; des défauts repérés : un petit signe rouge et leur nombre. */
const MESA_PIC = Object.fromEntries(Object.entries({
  a: '<path d="M19 9V4.5a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h3.5"/><circle cx="15.5" cy="15" r="3.8"/><path d="M18.3 17.8l3.2 3.2"/>',
  c: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="9" y="7" width="6" height="10" rx=".6"/>',
  d: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4M12 17v.1"/>' }).map(([k, d]) => [k, `<svg class="mesa-p ${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));
const mesaCotes = (r, v) => [r, v].flatMap(f => f ? [f.lr, f.tb] : [null, null]); // le centrage de la carte en main, avant puis arrière
const mesaListe = () => me ? (MESA ? MESA.analyses : null) : load('liensAvis', []).filter(lienVivant).map(x => ({ code: x.code, url: x.url, nom: x.nom, carte: x.carte, cree: x.exp - 7 * 864e5, exp: x.exp, pub: x.pub !== false, avis: null, marge: !!(x.bord || x.marge), psa: x.psa, def: x.def, langue: x.langue, seul: x.seul != null ? !!x.seul : !!x.mes, usure: x.usure, ...(x.mes ? { cen: [(x.mes.recto || x.mes.verso).lr, (x.mes.recto || x.mes.verso).tb], mesure: mesaCotes(x.mes.recto, x.mes.verso) } : { cen: x.cen || null, mesure: x.mesure }) })); // mes : ses traits, mis à jour avec le lien
function mesaNombre() {
  const L = mesaListe(); if (L) save('mesaNb', [L.filter(x => !x.seul).length, L.filter(x => x.seul).length]); // relu sans attendre à la prochaine ouverture du profil
  const [a, c] = load('mesaNb', null) || [0, 0], n = avisNouveaux();
  return [[a ? F(a > 1 ? '{0} analyses' : '{0} analyse', a) : '', c ? F(c > 1 ? '{0} centrages' : '{0} centrage', c) : ''].filter(Boolean).join(', ') || F('Tes analyses et tes centrages gardés'),
    n ? F(n > 1 ? '{0} nouveaux avis' : '{0} nouvel avis', n) : ''].filter(Boolean).join(' · ');
}
window.CallItMesaNombre = () => { if (me && !MESA) mesaCharger(); return mesaNombre(); }; // profil : le dernier compte connu tout de suite, le vrai dès que la liste est lue
const avisVus = () => load('avisVus', {}) || {};
/* « Mon œil de grader » (étape 2c) : rang et points de participation (cloudflare/points.js), classement du mois. */
const RANGS_NOMS = ['Débutant', 'Apprenti', 'Œil de lynx', 'Œil d’or', 'Loupe d’argent', 'Loupe d’or', 'Fin connaisseur', 'Maître Grader', 'Empereur du Grade', 'Dark Grader'];
const RANGS_PTS = [0, 10, 30, 60, 120, 250, 500, 1000, 2000, 4000]; // mêmes seuils que cloudflare/points.js
const BADGES = new Map(); // un badge dessiné une fois par rang et par taille (le Dark Grader pèse lourd)
const badgeRang = (r, size, sansNom) => { if (!window.CallItBadge) return `<span class="mesa-rg r${r}" aria-hidden="true"></span>`; const k = r + '-' + size + (sansNom ? 'n' : '');
  if (!BADGES.has(k)) { // sans ailes (rangs 1 à 5), on recadre sur le pin's pour qu'il ne soit pas tout petit ; size = hauteur voulue
    const vb = r < 5 ? [-8, -50, 176, 206] : [-72, -56, 304, 218];
    BADGES.set(k, CallItBadge.svg(r, 100, undefined, undefined, sansNom ? false : undefined).replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="${vb.join(' ')}" width="${Math.round(size * vb[2] / vb[3])}" height="${size}"`)); }
  return `<span class="mesa-bdg" aria-hidden="true">${BADGES.get(k)}</span>`; };
function mesRangs(cur) { // planche des 10 rangs, le sien en avant
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Les 10 rangs')}</b>
    <div class="small">${F('On monte en pointant des défauts justes, confirmés par les autres, et un peu avec le quiz.')}</div>
    <div class="mesa-rgs">${RANGS_NOMS.map((n, i) => `<div class="mesa-rgc${i === cur ? ' on' : ''}${i === 9 ? ' dk' : ''}">${badgeRang(i, 96)}<b>${F(n)}</b><span class="small">${F('{0} points', RANGS_PTS[i])}</span></div>`).join('')}</div>
    <div class="btns"><button class="btn" value="cancel">${tr('Fermer')}</button></div></form>`;
  d.addEventListener('close', () => d.remove()); d.showModal();
}
let MESP = null, mespT = 0;
function mespCharger() {
  if (!me || (MESP && Date.now() - mespT < 60e3)) return; mespT = Date.now();
  jetonCompte().then(j => j ? fetch(SHARE_API + '/api/points/moi', { headers: { authorization: 'Bearer ' + j }, cache: 'no-store' }) : null)
    .then(r => r && r.ok ? r.json() : null).then(o => { if (o) { MESP = o; if (location.hash.startsWith('#/analyses')) render(); } }).catch(() => {});
}
function mesOeil() {
  if (!me) return ''; mespCharger(); const P = MESP; if (!P) return '';
  const lo = RANGS_PTS[P.rang], pc = P.prochain ? Math.round((P.total - lo) / (P.prochain - lo) * 100) : 100;
  return `<div class="panel mesa-oeil"><button type="button" class="mesa-bdgb" data-act="mesrangs" aria-label="${esc(F('Les 10 rangs'))}">${badgeRang(P.rang, 70)}</button><div style="flex:1;min-width:0"><div class="small">${F('Mon œil de grader')}</div><b>${F(RANGS_NOMS[P.rang])}</b>
    <div class="small">${F('{0} points', P.total)}${P.mois ? ' · ' + F('{0} ce mois', P.mois) : ''}${P.place ? ' (' + F('{0}e', P.place) + ')' : ''}</div>
    ${P.prochain ? `<div class="mesa-bar" title="${esc(F(RANGS_NOMS[P.rang + 1]))}"><i style="width:${Math.max(3, Math.min(100, pc))}%"></i></div><div class="small">${F('{0} points pour {1}', P.prochain - P.total, F(RANGS_NOMS[P.rang + 1]))}</div>` : ''}
    <div class="mesa-bt"><button type="button" class="btn small" data-act="mesclass">${F('Classement')}</button><button type="button" class="btn small" data-act="mesrangs">${F('Les 10 rangs')}</button></div></div></div>`;
}
function mesClassement() {
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  const draw = c => { d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Classement du mois')}</b>
    ${!c ? `<div class="small">${F('Chargement…')}</div>` : c.top.length ? `<div class="mesa-l">${c.top.map((x, i) => `<div class="mesa-it">${badgeRang(x.r, 44)}<div class="mesa-tx"><b data-noi18n>${i + 1}. ${esc(x.p)}</b><div class="small">${F(RANGS_NOMS[x.r])}</div></div><span class="small">${F('{0} points', x.n)}</span></div>`).join('')}</div>` : `<div class="small">${F('Personne encore ce mois-ci. Pointe un défaut sur le lien d’une analyse pour entrer dans le classement.')}</div>`}
    <div class="small">${F('Un point par défaut que tu pointes et que d’autres confirment, sur le lien d’une analyse partagée. Remis à zéro chaque 1er du mois. Seuls les membres avec un pseudo (Salles) apparaissent.')}</div>
    <div class="btns"><button class="btn" value="cancel">${tr('Fermer')}</button></div></form>`; };
  draw(null); d.addEventListener('close', () => d.remove()); d.showModal();
  jetonCompte().then(j => fetch(SHARE_API + '/api/classement', { headers: j ? { authorization: 'Bearer ' + j } : {} })).then(r => r.json()).then(draw).catch(() => draw({ top: [] }));
}
// Avis pas encore vus sur ses analyses (pastille du menu « Mes analyses », voyage.js)
const avisNouveaux = () => { if (!me || !MESA) return 0; const v = avisVus(); return MESA.analyses.reduce((n, x) => n + Math.max(0, (x.avis || 0) - (v[x.code] || 0)), 0); };
window.CallItAvisNouveaux = avisNouveaux;
/* Alerte de nouveaux avis (étape 2b, 29/11/2026) : à l'ouverture de l'appli avec un compte, une petite phrase une fois par
   jour au plus, et la pastille du menu. Les notifications sur le téléphone et les e-mails viendront quand l'envoi sera prêt
   (Firebase pour le téléphone, PUSH_PRET dans mobile/natif/natif.js). */
function avisAlerte() {
  if (!me) return;
  mesaCharger().then(() => {
    const n = avisNouveaux(), j = new Date().toDateString();
    if (!n || load('avisAlerteJour', '') === j || location.hash.startsWith('#/analyses')) return;
    save('avisAlerteJour', j); toast(n > 1 ? F('{0} nouveaux avis sur tes analyses · Menu ☰, Mes analyses', n) : F('Un nouvel avis sur tes analyses · Menu ☰, Mes analyses'));
  });
}
/* Les défauts connus d'une ligne : ceux de sa propre analyse ou, pour un centrage (demande du 31/12/2026 : « sur le centrage faut mettre
   aussi si y a des défauts repérés »), ceux de la dernière analyse de la même carte gardée à part ; sinon l'usure que le centrage a vue
   lui-même (usure.js). La même carte en main : même fiche, même langue, et même centrage à 3 points près sur chaque face mesurée des deux
   côtés ; un autre exemplaire est coupé autrement. */
function mesaMeme(x, y) {
  if (!x.carte || x.carte !== y.carte || (x.langue && y.langue && x.langue !== y.langue)) return false;
  const a = x.mesure || [], b = y.mesure || [], n = [0, 1, 2, 3].filter(i => a[i] != null && b[i] != null); return n.length > 0 && n.every(i => Math.abs(a[i] - b[i]) <= 3);
}
const mesaDefauts = (x, tous) => { const y = x.seul ? tous.find(y => !y.seul && y.def != null && mesaMeme(x, y)) : x; return y && y.def > 0 ? y : null; };
const mesaSigne = d => MESA_PIC.d + (d.def > 1 ? F('{0} défauts', d.def) : F('1 défaut'));
// La page partagée : un nouvel onglet sur le site, un écran dans l'appli du téléphone (lien-appli.js, 01/01/2027). Partager et Copier gardent x.url
const lienVers = x => NATIF && x.code ? `href="${lienPage(x.code)}"` : `href="${esc(x.url)}" target="_blank" rel="noopener"`;
const mesaVers = x => x.sid ? ['button', `type="button" data-act="mesouvrir" data-s="${esc(x.sid)}"`] : ['a', lienVers(x)]; // sauvegardée : l'analyse entière, dans l'appli
const mesaDate = t => new Date(t).toLocaleDateString(UI, { day: 'numeric', month: 'short' });
// Les deux pages d'un centrage (app/centrage.js, viewResultat de centrage-verifier.js) : les défauts que l'analyse de cette même carte a déjà
// trouvés, à la place du bloc de l'usure possible. La liste est demandée avant, pendant le réglage des traits (mesaPrete) : rien ne change sous les yeux.
function mesaDeja() {
  if (!CTR.key || ctrIaFaces().length) return ''; // ces photos viennent d'être analysées : la page a déjà leur verdict
  const x = { seul: true, carte: CTR.key, langue: CTR.lang, mesure: mesaCotes(agFace('recto'), agFace('verso')) }, k = [x.carte, x.langue, ...x.mesure].join(), l = mesaListe();
  if (l) CTR.deja = { k, y: mesaDefauts(x, l) };
  const y = CTR.deja && CTR.deja.k === k ? CTR.deja.y : null; if (!y) return ''; const [t, at] = mesaVers(y);
  return `<div class="panel stack vc-grader vc-usure vc-deja"><b class="mesa-df">${mesaSigne(y)}</b><div class="vc-l"><${t} class="btn primary" ${at}>${F('Voir l’analyse')}</${t}><span class="small">${[y.psa > 0 && F('PSA {0} au mieux', y.psa), mesaDate(y.cree)].filter(Boolean).join(' · ')}</span></div></div>`;
}
const mesaPrete = () => { if (me && !MESA && !mesaErr && (load('mesaNb', null) || [0])[0]) mesaCharger(); }; // pendant que l'on règle les traits, pour qui a déjà des analyses
/* Centrages gardés avant que la ligne dise l'usure (31/12/2026) : leurs photos sont regardées une fois, sur l'appareil, et la réponse
   notée. Une à la fois, avec une pause : la liste répond toujours au doigt */
let mesaUs = false;
async function mesaUsure() {
  const l = me && MESA && !mesaUs && window.CallItUsure ? MESA.analyses.filter(x => x.seul && x.sid && x.usure == null && (x.carte ? gameOf(x.carte) : GAME) === 'pkm' && (!x.carte || BYKEY.has(x.carte))).slice(0, 6) : []; if (!l.length) return;
  mesaUs = true; const vues = {};
  try {
    const h = { authorization: 'Bearer ' + await jetonCompte() };
    for (const x of l) { await new Promise(r => setTimeout(r, 400)); const r = await fetch(`${SHARE_API}/api/compte/sauvegardes/${x.sid}`, { headers: h }), o = r.ok ? await r.json() : null; if (o && o.rec) vues[x.sid] = x.usure = CallItUsure.lettres(await CallItUsure.de(o.rec)); }
    if (Object.keys(vues).length) await fetch(SHARE_API + '/api/compte/usure', { method: 'PUT', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ vues }) });
  } catch (e) { /* à la prochaine ouverture */ } finally { mesaUs = false; }
  if (Object.values(vues).some(Boolean) && location.hash.startsWith('#/analyses')) render();
}
function viewMesAnalyses() {
  if (me) { mesaCharger(); mesaUsure(); }
  const tous = mesaListe(), nC = (tous || []).filter(x => x.seul).length, deux = nC && nC < tous.length, nV = (tous || []).filter(x => x.avis).length;
  // « Avis » (01/01/2027 : « trier aussi avec les avis et surtout la date du dernier avis ») : celles qui en ont, le dernier reçu d'abord
  const vue = mesaVue === 'v' ? (nV ? 'v' : '') : deux ? mesaVue : '', L = !tous || !vue ? tous : vue === 'v' ? tous.filter(x => x.avis).sort((x, y) => (y.dernier || 0) - (x.dernier || 0)) : tous.filter(x => !!x.seul === (vue === 'c'));
  const vus = avisVus(), origs = new Set([...ctrOrigListe().values()].filter(l => l.orig !== false).map(l => l.code));
  const row = x => { const nv = x.avis != null ? Math.max(0, x.avis - (vus[x.code] || 0)) : 0;
    // Photo d'un lien : elle montre la table autour de la carte (4 %), un contour blanc dans la liste (01/01/2027). La petite image d'une sauvegarde est déjà coupée au bord
    const mini = x.sid && /^data:image\/[a-z]+;base64,[\w+/=]+$/.test(x.mini || ''), im = mini ? `url('${x.mini}')` : x.code ? `url('${SHARE_API}/a/${x.code}-recto.jpg'),url('${SHARE_API}/a/${x.code}.jpg')` : 'none';
    const ouvre = mesaVers(x), d = mesaDefauts(x, tous), la = d && d !== x ? [...mesaVers(d), ` title="${F('Voir l’analyse')}"`] : ['span', '', '']; // sur un centrage, toucher le signe ouvre l'analyse qui a vu ces défauts
    const signe = d ? mesaSigne(d) : x.seul && x.usure ? MESA_PIC.d + F('Usure possible') : '', cen = x.seul && (x.cen || []).length === 2 ? `<span class="mesa-cen">${x.cen.map(v => `${v}/${100 - v}`).join(' · ')}</span>` : '';
    return `<div class="mesa-it"><${ouvre[0]} class="mesa-img${x.marge && !mini ? ' mg' : ''}" ${ouvre[1]} aria-label="${F('Ouvrir')}" style="background-image:${im}"></${ouvre[0]}>
    <div class="mesa-tx"><b>${esc(x.nom || F('Carte non choisie'))}</b>
    <div class="small mesa-q"><span class="mesa-ty ${x.seul ? 'c' : 'a'}">${MESA_PIC[x.seul ? 'c' : 'a']}${F(x.seul ? 'Centrage' : 'Analyse')}</span>${x.psa > 0 ? `<span>${F('PSA {0} au mieux', x.psa)}</span>` : ''}</div>
    <div class="small">${signe && x.seul ? `<${la[0]} class="mesa-df mesa-vu" ${la[1]}${la[2]}>${signe}</${la[0]}><span class="mesa-vs"> · </span>` : ''}${[x.seul ? cen : signe && `<span class="mesa-df">${signe}</span>`, mesaDate(x.cree), !me && x.exp ? `<span class="mesa-cen">${F('jusqu’au {0}', mesaDate(x.exp))}</span>` : ''].filter(Boolean).join(' · ')}</div>
    ${origs.has(x.code) ? `<button type="button" class="linkbtn small mesa-orig" data-act="mesorig" data-c="${x.code}">${F('Retirer la photo originale')}</button>` : ''}
    ${x.sid && x.code ? `<a class="linkbtn small mesa-orig" ${lienVers(x)}>${F('Voir le lien')}</a>` : ''}
    ${x.pub ? `<button type="button" class="mesa-av" data-act="mesav" data-c="${x.code}">${x.avis == null ? F('Avis des visiteurs') : x.avis ? (x.avis > 1 ? F('{0} avis', x.avis) : F('1 avis')) : F('Pas encore d’avis')}${x.dernier ? ` · ${mesaDate(x.dernier)}` : ''}${nv ? ` <span class="ctr-avn on">${F('{0} nouveaux', nv)}</span>` : ''}</button>` : ''}</div>
    <div class="mesa-ac"><${ouvre[0]} class="btn small" ${ouvre[1]}>${F('Ouvrir')}</${ouvre[0]}>${me ? `<button type="button" class="linkbtn small" data-act="mesdel" data-c="${x.code || ''}" data-s="${esc(x.sid || '')}">${F('Effacer')}</button>` : ''}</div></div>`; };
  const head = `<div class="top">${backBtn()}<h1 class="title">${F('Mes analyses')}</h1></div>`;
  // La limite se dit quand elle approche, pas dès la première ligne
  const info = me ? `${mesOeil()}${MESA && MESA.analyses.length >= MESA.max - 10 ? `<div class="small">${F(nC ? '{0} sur {1} gardés dans ton compte. Les plus anciens centrages laissent leur place en premier.' : '{0} sur {1} gardées dans ton compte. Les plus anciennes laissent la place aux nouvelles.', MESA.analyses.length, MESA.max)}</div>` : ''}`
    : `<div class="panel stack" style="gap:10px"><span class="small">${F('Sans compte, tes analyses s’effacent après 7 jours.')}</span><span class="row" style="gap:14px;align-items:center;flex-wrap:wrap"><a class="btn small" style="flex:none" href="#/reglages" data-cm="creer" data-pour="Pour garder tes analyses.">${F('Créer mon compte')}</a><a class="linkbtn small" style="flex:none" href="#/reglages" data-cm="connecter">${F('Me connecter')}</a></span></div>`;
  const vide = videRiche({ cls: 'vr-dans', titre: F('Aucune analyse'), texte: F('Tes analyses et tes centrages sauvegardés ou partagés apparaissent ici.'), actions: [['#/analyse', F('Analyser la carte'), true]] });
  const puces = deux || (nV && nV < tous.length) ? `<div class="chips mesa-f" role="group">${[['', 'Tout', tous.length], ...(deux ? [['a', 'Analyses', tous.length - nC], ['c', 'Centrages', nC]] : []), ...(nV ? [['v', 'Avis', nV]] : [])].map(([v, t, n]) => `<button type="button" class="chip${vue === v ? ' on' : ''}" data-act="mesvue" data-v="${v}" aria-pressed="${vue === v}">${MESA_PIC[v] || ''}${F(t)} <span class="mesa-n">${n}</span></button>`).join('')}</div>` : '';
  const corps = !L ? `<div class="small">${mesaErr ? F('Lecture impossible. Vérifie ta connexion.') : F('Chargement…')}</div>` : L.length ? `<div class="mesa-l">${L.map(row).join('')}</div>` : vide;
  // Analyse sauvegardée avant d'avoir un compte : elle part dès la connexion ; si l'envoi rate, on peut le relancer d'ici
  const att = lienPris ? `<div class="small" role="status">${F('Sauvegarde…')}</div>` : !me || !load('sauveAttente', 0) ? '' : sauveEnvoi ? `<div class="small" role="status">${F('Sauvegarde…')}</div>` : `<div class="row" style="gap:12px;align-items:center"><span class="small">${F('Une analyse attend d’être sauvegardée.')}</span><button type="button" class="btn small" data-act="mesattente">${F('Sauvegarder')}</button></div>`;
  return head + `<div class="pad stack" style="gap:12px;margin-top:8px;max-width:640px">${info}${att}${puces}${corps}</div>${tabs('')}`;
}
