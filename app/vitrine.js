/* CallIt! · Ma vitrine : murs, cadres, néon, et son éditeur. */
'use strict';

/* ---------- Accueil : ma vitrine (modèle d'écran du 27/11/2026) ----------
   Mes 3 plus belles cartes encadrées au mur, un néon au-dessus (mêmes néons et écritures que la salle 3D).
   Par défaut les 3 plus chères ; le crayon ouvre « Ma vitrine » : les cartes, le néon, les cadres (9 formes, 6 matières, réglables
   ensemble ou un par un, le cadre néon de la couleur qu'on veut) et le mur (7 revêtements, 7 couleurs). La valeur de la collection
   et son évolution sur 30 jours ne s'affichent dessous que si on le demande (Jérémie, 27/11 : « ça peut ruiner un peu la beauté »). */
const VT_MURS = { vert: ['#2d4239', 'Vert sapin'], nuit: ['#262c3b', 'Bleu nuit'], ardoise: ['#3a3f47', 'Ardoise'], taupe: ['#4b4540', 'Taupe'], terracotta: ['#5a3a30', 'Terracotta'], bordeaux: ['#4a2328', 'Bordeaux'], creme: ['#cfc6b6', 'Crème'] };
const VT_NEONS = { rose: ['#ff2a8a', 'Rose'], bleu: ['#22b4ff', 'Bleu'], violet: ['#9b5cff', 'Violet'], ambre: ['#ffb347', 'Ambre'], vert: ['#2dff9a', 'Vert'], rouge: ['#ff3a2e', 'Rouge'], blanc: ['#fff1dc', 'Blanc'] };
const VT_NOTES = ['10', '9.5', '9', '8.5', '8', '7', '6', '5', '4', '3', '2', '1'];
const VT_ECRITURES = ['script', 'baton', 'manuscrite'];
// Effet du néon : une couleur (uni), une couleur par lettre (mosaïque), couleurs qui glissent de lettre en lettre (vague), tout le néon qui change doucement (fondu)
const VT_EFFETS = [['uni', 'Uni'], ['mosaique', 'Mosaïque'], ['vague', 'Vague'], ['fondu', 'Fondu']];
// Cadres : la forme, puis les matières qu'elle accepte (la première par défaut). Plexi, toploader, slab et néon n'en ont pas.
const VT_MATIERES = { noyer: 'Noyer', chene: 'Chêne', noir: 'Noir', blanc: 'Blanc', dore: 'Doré', argent: 'Argent' };
const VT_BOIS = Object.keys(VT_MATIERES);
const VT_CADRES = { classique: ['Classique', VT_BOIS], arche: ['Arche', VT_BOIS], ovale: ['Médaillon', VT_BOIS], octogone: ['Octogone', VT_BOIS], baroque: ['Baroque', ['dore', 'argent', 'noir', 'blanc']], plexi: ['Plexi', []], toploader: ['Toploader', []], slab: ['Slab', []], neon: ['Néon', []] };
// Murs : le revêtement ; la couleur du mur sert à tous, sauf au béton et au marbre
const VT_FONDS = { peinture: 'Peinture', briques: 'Briques', beton: 'Béton', lambris: 'Lambris', velours: 'Velours', papier: 'Papier peint', marbre: 'Marbre' };
const vtTeinte = f => f !== 'beton' && f !== 'marbre';
/* Vitrine en rendu réaliste (18/12/2026, Jérémie : « un vrai rendu réaliste », « en vraie matière », « proposer d'autres décors et
   cadres », « tout blanc classique ») : le mur et les cadres sont calculés en 3D sur l'appareil (vitrine/3d/rendu.js, three.js), une
   seule fois par réglage, puis l'image est gardée (Cache Storage). Textures et cadres scannés : Poly Haven (CC0).
   Le mur et le cadre se choisissent séparément : changer de mur garde le cadre (28/12/2026). « cadre » dans V3D_MURS ne sert plus
   que si aucun cadre n'est enregistré. Vignettes des cadres : toutes sur le même mur neutre (outils/vitrine3d/vignettes-cadres.js).
   css = le dessin d'avant (revêtement, couleur), montré pendant le calcul et sur les appareils sans 3D. */
const V3D_MURS = {
  briques: { n: 'Briques rouges', tex: 'red_brick_03', rep: 2.6, teinte: '#b9a99b', cadre: 'sculpte', css: ['briques', 'terracotta'] },
  anciennes: { n: 'Briques anciennes', tex: 'brick_wall_001', rep: 2.4, teinte: '#cfc2b5', cadre: 'noyer', css: ['briques', 'taupe'] },
  peintes: { n: 'Briques peintes', tex: 'painted_brick', rep: 2.2, teinte: '#f4f1ec', expo: 1.1, cadre: 'blanc', css: ['briques', 'ardoise'] },
  blanc: { n: 'Blanc', uni: 1, teinte: '#f2efe9', expo: 1.45, cadre: 'blanc', css: ['peinture', 'creme'] },
  creme: { n: 'Crème', uni: 1, teinte: '#e4dccd', expo: 1.3, cadre: 'blanc', css: ['peinture', 'creme'] },
  vert: { n: 'Vert sapin', uni: 1, teinte: '#3f5e50', expo: 1.3, cadre: 'sculpte', css: ['peinture', 'vert'] },
  bleu: { n: 'Bleu nuit', uni: 1, teinte: '#323f5a', expo: 1.3, cadre: 'perles', css: ['peinture', 'nuit'] },
  bordeaux: { n: 'Bordeaux', uni: 1, teinte: '#602d35', expo: 1.25, cadre: 'sculpte', css: ['peinture', 'bordeaux'] },
  'raye-creme': { n: 'Rayé crème', pap: ['#e8dfcc', '#d8c9a8'], tex: 'plastered_wall_02', rep: 1.4, ns: .35, cadre: 'perles', css: ['papier', 'creme'] },
  'raye-vert': { n: 'Rayé vert', pap: ['#2e4a3e', '#284035'], tex: 'plastered_wall_02', rep: 1.4, ns: .35, cadre: 'sculpte', css: ['papier', 'vert'] },
  platre: { n: 'Plâtre', tex: 'plastered_wall_02', rep: 1.4, teinte: '#efe6da', cadre: 'perles', css: ['peinture', 'creme'] },
  beton: { n: 'Béton', tex: 'concrete_wall_008', rep: 1.4, cadre: 'laque', css: ['beton', 'ardoise'] },
  lambris: { n: 'Lambris', tex: 'dark_paneled_wood', rep: 1.6, expo: 1.5, cadre: 'medaillon', css: ['lambris', 'taupe'] },
  marbre: { n: 'Marbre', tex: 'marble_01', rep: 1.2, cadre: 'argent', css: ['marbre', 'creme'] }
};
// place : largeur du cadre pour une carte de 1, puis largeur de carte la plus grande sur le mur (px) ; mesurées sur le rendu (styles.css, --e et --cm)
const V3D_CADRES = {
  slab: { n: 'Slab <span data-noi18n>Call<span class="it">It!</span></span>', place: [1.16, 100], boitier: 1, css: ['slab', ''] }, // le boîtier des gradées, sans note pour une carte qui n'est pas gradée (28/12/2026, Jérémie)
  slabvert: { n: 'Slab vert', place: [1.16, 100], boitier: 1, teinte: 'vert', css: ['slab', ''] },
  slabnoir: { n: 'Slab noir', place: [1.16, 100], boitier: 1, teinte: 'noir', css: ['slab', ''] },
  sculpte: { n: 'Doré sculpté', place: [2.22, 78], modele: 'fancy_picture_frame_02', css: ['baroque', 'dore'] },
  argent: { n: 'Argent sculpté', place: [2.22, 78], modele: 'fancy_picture_frame_02', fc: '#d9dce2', argent: 1, css: ['baroque', 'argent'] },
  perles: { n: 'Doré à perles', place: [1.52, 96], modele: 'fancy_picture_frame_01', rot: 1, css: ['classique', 'dore'] },
  noyer: { n: 'Noyer', place: [1.52, 96], modele: 'fancy_picture_frame_01', rot: 1, fc: '#6b4428', fm: 0, fr: .55, css: ['classique', 'noyer'] },
  laque: { n: 'Laque noire', place: [1.52, 96], modele: 'fancy_picture_frame_01', rot: 1, fc: '#303033', fm: .15, fr: .35, pp: '#f3f0ea', css: ['classique', 'noir'] },
  blanc: { n: 'Blanc mouluré', place: [1.68, 82], modele: 'hanging_picture_frame_02', pp: '#f6f4ef', css: ['classique', 'blanc'] },
  medaillon: { n: 'Médaillon bois', place: [1.86, 92], modele: 'hanging_picture_frame_03', mb: 2, pp: '#d8cfbd', css: ['ovale', 'noyer'] }
};
// Réglages d'avant le rendu réaliste : le mur et le cadre les plus proches
const v3dMurDe = c => ({ briques: 'briques', beton: 'beton', lambris: 'lambris', marbre: 'marbre', papier: c.mur === 'vert' ? 'raye-vert' : 'raye-creme', velours: 'bordeaux' }[c.fond]
  || { vert: 'vert', nuit: 'bleu', bordeaux: 'bordeaux', creme: 'creme', terracotta: 'bordeaux', ardoise: 'bleu', taupe: 'creme' }[c.mur] || 'vert');
const v3dCadreDe = c => c.cadre === 'ovale' ? 'medaillon' : c.matiere === 'argent' ? 'argent' : c.matiere === 'blanc' ? 'blanc' : c.matiere === 'noir' ? 'laque'
  : c.matiere === 'noyer' || c.matiere === 'chene' ? (c.cadre === 'baroque' ? 'sculpte' : 'noyer') : c.cadre === 'baroque' ? 'sculpte' : 'perles';
// La 3D : seulement si l'appareil sait la faire (WebGL 2)
const V3D_OK = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
// Couleurs proposées pour Mosaïque, Vague et Fondu quand on n'en a pas encore choisi
const VT_COULEURS_DEF = ['rose', 'ambre', 'vert', 'bleu', 'violet'];
// le dessin de secours suit le mur et le cadre réalistes choisis
function vtCssDe(c) { const [fd, mr] = V3D_MURS[c.decor].css, [cd, mt] = V3D_CADRES[c.cadre3d].css; c.fond = fd; c.mur = mr; c.cadre = cd; c.matiere = mt; c.cadres = c.cadres.map(f => Object.assign({}, f, { cadre: cd, matiere: mt })); }
const vtCfg = () => {
  const c = Object.assign({ mode: 'auto', cartes: [], neon: '', couleur: 'rose', ecriture: 'script', cadre: 'classique', matiere: 'noyer', fond: 'peinture', mur: 'vert', infos: false }, S.vitrine || {});
  if (VT_MATIERES[c.cadre]) { c.matiere = c.cadre; c.cadre = 'classique'; } // réglages d'avant les modèles : le cadre était une matière
  if (!VT_CADRES[c.cadre]) c.cadre = 'classique';
  if (!VT_MATIERES[c.matiere]) c.matiere = 'noyer';
  if (!VT_FONDS[c.fond]) c.fond = 'peinture';
  if (!VT_MURS[c.mur]) c.mur = 'vert';
  if (!VT_NEONS[c.couleur]) c.couleur = 'rose';
  if (!VT_ECRITURES.includes(c.ecriture)) c.ecriture = 'script';
  if (!VT_EFFETS.some(e => e[0] === c.effet)) c.effet = 'uni';
  if (!Array.isArray(c.cartes)) c.cartes = [];
  // Les 3 cadres, de gauche à droite : chacun sa forme, sa matière et, pour le cadre néon, sa couleur ('' = celle du néon du haut)
  const old = Array.isArray(c.cadres) ? c.cadres : [];
  c.cadres = [0, 1, 2].map(i => {
    const x = Object.assign({ cadre: c.cadre, matiere: c.matiere, tube: '' }, old[i] || {});
    return { cadre: VT_CADRES[x.cadre] ? x.cadre : c.cadre, matiere: VT_MATIERES[x.matiere] ? x.matiere : c.matiere, tube: VT_NEONS[x.tube] ? x.tube : '' };
  });
  c.notes = Object.fromEntries(Object.entries(c.notes && typeof c.notes === 'object' ? c.notes : {}).filter(([, n]) => VT_NOTES.includes(n))); // note écrite sur le slab, par carte
  c.infos = !!c.infos; // « Ma collection », sa valeur et son évolution sous la vitrine : seulement si on le demande
  const murChoisi = !!V3D_MURS[c.decor]; if (!murChoisi) c.decor = v3dMurDe(c);
  if (c.cadre3d === 'slabor') c.cadre3d = 'slabvert'; // le slab doré est devenu vert sombre (28/12/2026, Jérémie)
  if (!V3D_CADRES[c.cadre3d]) c.cadre3d = murChoisi ? V3D_MURS[c.decor].cadre : v3dCadreDe(c);
  vtCssDe(c);
  c.couleurs = (Array.isArray(c.couleurs) ? c.couleurs : []).filter(k => VT_NEONS[k]).slice(0, 5);
  if (c.couleurs.length < 2) c.couleurs = VT_COULEURS_DEF.slice();
  return c;
};
// Mes cartes, de la plus chère à la moins chère (valeur de MON exemplaire)
const vtItems = () => collection.map(it => ({ it, c: BYKEY.get(it.key) })).filter(x => x.c).map(x => ({ ...x, v: (ownValue(x.it, x.c) || {}).u || 0 })).sort((a, b) => b.v - a.v);
// Les 3 cartes au mur, de gauche à droite : la plus chère au centre ; « Je choisis » garde l'ordre choisi et complète si besoin
function vtPicks(cfg, items) {
  if (cfg.mode === 'choix') {
    const byId = new Map(items.map(x => [x.it.id, x])), p = cfg.cartes.map(id => byId.get(id)).filter(Boolean).slice(0, 3);
    for (const x of items) { if (p.length >= 3) break; if (!p.includes(x)) p.push(x); }
    return p;
  }
  const t = items.slice(0, 3);
  return t.length < 3 ? t : [t[1], t[0], t[2]];
}
/* Le néon tient toujours en entier : si le texte est plus large que sa plaque, l'écriture rapetisse juste ce qu'il faut
   (refait quand la police arrive et quand l'écran change de largeur). */
function vtFitNeon(root) {
  const fit = () => (root || app).querySelectorAll('.vn-txt').forEach(t => {
    t.style.fontSize = '';
    for (let i = 0; i < 6 && t.scrollWidth > t.clientWidth; i++) t.style.fontSize = Math.floor(parseFloat(getComputedStyle(t).fontSize) * t.clientWidth / t.scrollWidth * 9.9) / 10 + 'px';
  });
  fit(); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(fit);
}
let vtFitT = 0; window.addEventListener('resize', () => { clearTimeout(vtFitT); vtFitT = setTimeout(() => { vtFitNeon(); if (typeof v3dMaj === 'function') v3dMaj(); }, 250); });
// Avec un effet, chaque lettre a sa case (sa couleur, son décalage) ; le « It! » de CallIt! reste toujours vert
const vtLettres = (t, cfg, d = 0) => { const cs = (cfg && cfg.couleurs) || VT_COULEURS_DEF; let j = d;
  return [...t].map((ch, i) => ch === ' ' ? ' ' : `<span class="l" style="--i:${i + d};--n:${VT_NEONS[cs[j++ % cs.length]][0]}">${esc(ch)}</span>`).join(''); };
const vtNeonHtml = cfg => {
  const fx = cfg.effet && cfg.effet !== 'uni';
  if (cfg.neon) return fx ? vtLettres(cfg.neon, cfg) : esc(cfg.neon);
  return `<span class="marque"><span class="call">${fx ? vtLettres('Call', cfg) : 'Call'}</span><span class="it">It!</span></span>`;
};
// La matière vraiment utilisée : celle choisie si ce cadre l'accepte, sinon sa première (aucune pour le plexi, le toploader, le slab et le néon)
const vtMat = (cadre, m) => { const ok = VT_CADRES[cadre][1]; return ok.includes(m) ? m : ok[0] || ''; };
const vtDeco = f => { const m = vtMat(f.cadre, f.matiere); return `m-${f.cadre}${m ? ' x-' + m : ''}`; };
const vtTube = (f, cfg) => VT_NEONS[f.tube || cfg.couleur][0];
// Un cadre (f = sa forme, sa matière, sa couleur de néon) : sur le mur c'est un lien vers la carte ;
// dans les vignettes de la feuille, un simple dessin (mini = largeur de la carte)
function vtFrame(x, f, cfg, o = {}) {
  // gradée : boîtier CallIt! avec sa note, jamais le nom de la société (17/12/2026, Jérémie)
  const it = x.it, g = it.grader ? String(it.grade == null ? '' : it.grade) : '';
  const inner = `<span class="vn-bord"><span class="vn-lab" aria-hidden="true" data-noi18n><b>${esc(cardName(x.c))}</b><i>${esc(g || numLabel(x.c))}</i></span><span class="vn-mat">${cimg(x.c, { it, lang: it.lang, eager: !o.mini })}</span></span>`;
  const cls = `vn-frame ${it.grader && !o.mini ? 'm-slab' : vtDeco(f)}${o.s ? ' s' : ''}${o.cible ? ' vn-cible' : ''}`, st = `--tube:${vtTube(f, cfg)}`;
  return o.mini ? `<span class="${cls}" style="--cw:${o.mini}px;${st}" aria-hidden="true">${inner}</span>` : `<a class="${cls}" style="${st}" href="#/carte/${encodeURIComponent(x.c.key)}">${inner}</a>`;
}
function vtFrames(picks, cfg, cible) {
  const big = picks.length === 3 ? 1 : -1;
  return picks.map((x, i) => vtFrame(x, cfg.cadres[i], cfg, { s: big >= 0 && i !== big, cible: cible === i })).join('');
}
const vtClair = (cfg, fond = cfg.fond) => vtTeinte(fond) && cfg.mur === 'creme';
const vtClass = cfg => `vt vn${V3D_OK ? ' r3d' : ''} p-${cfg.ecriture}${cfg.effet && cfg.effet !== 'uni' ? ' e-' + cfg.effet : ''} f-${cfg.fond}${vtClair(cfg) ? ' clair' : ''}${cfg.infos ? '' : ' sans-infos'}`;
const vtVars = cfg => `--mur:${VT_MURS[cfg.mur][0]};--neon:${VT_NEONS[cfg.couleur][0]};--e:${V3D_CADRES[cfg.cadre3d].place[0]};--cm:${V3D_CADRES[cfg.cadre3d].place[1]}px`;
// Vague et Fondu : le néon passe d'une couleur choisie à l'autre (avant : tout l'arc-en-ciel, 17/12/2026 « je pensais qu'on choisissait nous les couleurs »)
const vtFx = cfg => { if (cfg.effet !== 'vague' && cfg.effet !== 'fondu') return ''; const cs = cfg.couleurs.map(k => VT_NEONS[k][0]), n = cs.length;
  return `<style>@keyframes vn-cyc{${cs.concat(cs[0]).map((c, i) => `${(i * 100 / n).toFixed(2)}%{--n:${c}}`).join('')}}</style>`; };
let vtT0 = 0; // le néon s'allume une fois, à la première ouverture de l'accueil (l'écran peut être refait pendant ce temps)
function vitrine() {
  const items = vtItems();
  if (!items.length) return '';
  const cfg = vtCfg(), picks = vtPicks(cfg, items), p = portfolio();
  const now = performance.now(); if (!vtT0) vtT0 = (window.CALLIT_PRE && window.CALLIT_PRE.apercuT) || now; const t = now - vtT0, lit = t < 1100;
  return `<section class="${vtClass(cfg)}${lit ? ' vn-on' : ''}" style="${vtVars(cfg)}${lit ? `;--vn-delay:-${Math.round(t)}ms` : ''}" aria-label="Ma vitrine">${vtFx(cfg)}
  <button class="vt-edit" data-act="vitrine" aria-label="Changer ma vitrine"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg></button>
  <div class="vn-wall"><div class="vn-neon" aria-hidden="true"><span class="vn-txt" data-noi18n>${vtNeonHtml(cfg)}</span></div><div class="vn-frames">${vtFrames(picks, cfg)}</div></div>
  <a class="vt-foot" href="#/collection"><span class="vt-sum"><b>Ma collection</b><span>${F(p.n > 1 ? '{0} cartes, {1}' : '{0} carte, {1}', p.n, moneyR(p.value))}</span></span><span class="vt-mv">${cfg.infos && window.CallItColScreen ? CallItColScreen.moveVitrine() : ''}</span><span class="vt-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></a>
</section>`;
}
/* Rendu réaliste de la vitrine : la place des cartes et du néon est lue sur l'écran, le calcul 3D se fait une fois par réglage
   (et par taille d'écran), l'image est gardée sur l'appareil puis posée sous les cartes (devenues invisibles mais toujours touchables). */
// surSite : dans l'appli téléphone, vitrine/ n'est pas sur le téléphone, on le lit sur le site (23/12/2026, vignettes et rendu absents)
const V3D_BASE = surSite('vitrine/3d/'), V3D_CACHE = 'callit-vitrine-3d', V3D_URLS = new Map();
let v3dCharge = null, v3dEnCours = null, v3dT = 0;
const v3dScript = () => v3dCharge || (v3dCharge = new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = V3D_BASE + 'rendu.js?v=7'; sc.onload = () => ok(window.CALLIT_V3D); sc.onerror = ko; document.head.appendChild(sc); }));
const v3dHash = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const virgule = () => (1.5).toLocaleString(LOCALE).includes(',');
// étiquette du slab CallIt! : nom et set dans la langue de l'exemplaire, année, numéro ; en couleur seulement pour un 10
function v3dGradee(x, C, cfg) {
  const it = x.it; if (!it.grader && !C.boitier) return null;
  const l0 = it.lang || prefLang(x.c), l = latin(cardName(x.c, l0)) ? l0 : 'en', note = !it.grader || it.grade == null ? '' : String(it.grade);
  let teinte = 'blanc'; const dix = parseFloat(note.replace(',', '.')) === 10;
  if (dix) try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^callit-salle-3d.*-etiquettes$/.test(k)) { const t = (JSON.parse(localStorage.getItem(k) || '{}') || {})[it.id]; if (t) teinte = t === 'or' ? 'vert' : t; } } } catch (e) { /* rien */ }
  const mise = cfg && cfg.notes && cfg.notes[it.id]; // note choisie dans « Ma vitrine » (28/12/2026, Jérémie : chacun met ce qu'il veut)
  if (C.teinte && (!it.grader || (mise ? mise === '10' : dix))) teinte = C.teinte; // étiquette verte ou noire choisie dans « Cadre », boîtier toujours transparent : jamais sur une gradée en dessous de 10
  const ana = !it.grader && it.ana && it.ana.n ? it.ana : null, sn = it.grader ? it.sn : ana && ana.sn, v = q => String(q == null ? '' : q).replace('.', virgule() ? ',' : '.');
  // carte pas gradée mais analysée : la note de l'analyse CallIt!, toujours dite « estimée »
  const sous = Array.isArray(sn) ? SOUS_NOTES.map((n, i) => [tr(n), v(sn[i])]).filter(q => q[1]) : [];
  if (mise) return { note: v(mise), teinte, sous: [], est: '', etq: { nom: cardName(x.c, l), set: setName(x.c.set, l), annee: year(x.c.set), num: numLabel(x.c) } };
  return { note: ana ? v(ana.n) : v(note), teinte, sous, est: ana ? tr('note estimée') : '', etq: { nom: cardName(x.c, l), set: setName(x.c.set, l), annee: year(x.c.set), num: numLabel(x.c) } };
}
const v3dImg = u => !u || /^(data|blob):/.test(u) ? '' : /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io|cards\.scryfall\.io)\//.test(u) || new URL(u, location.href).origin === location.origin ? u : SHARE_API + '/api/image?u=' + encodeURIComponent(u);
function v3dMaj(sec, cfg0) {
  sec = sec || app.querySelector('.vt.vn.r3d'); if (!sec || !V3D_OK) return;
  const cfg = cfg0 || vtCfg(), items = vtItems(), picks = vtPicks(cfg, items), M = V3D_MURS[cfg.decor], C = V3D_CADRES[cfg.cadre3d];
  const R = sec.getBoundingClientRect(); if (R.width < 50) return;
  const W = Math.round(R.width), H = Math.round(R.height), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cartes = [...sec.querySelectorAll('.vn-frames .vn-frame')].map((el, i) => { const ci = el.querySelector('.cimg') || el, r = ci.getBoundingClientRect(), im = ci.querySelector('img'), x = picks[i];
    return { x: Math.round(r.left - R.left), y: Math.round(r.top - R.top), w: Math.round(r.width), h: Math.round(r.height), img: v3dImg(im && (im.currentSrc || im.src)), gradee: x ? v3dGradee(x, C, cfg) : null }; });
  if (!cartes.length || cartes.some(c => !c.img)) return; // images pas encore choisies : on réessaiera au prochain affichage
  const t = sec.querySelector('.vn-txt'), tr = t ? t.getBoundingClientRect() : null;
  const neon = tr ? { x: Math.round(tr.left - R.left), y: Math.round(tr.top - R.top), w: Math.round(tr.width), h: Math.round(tr.height), couleurs: (cfg.effet && cfg.effet !== 'uni' ? cfg.couleurs : [cfg.couleur]).map(k => VT_NEONS[k][0]) } : null;
  const o = { w: W, h: H, dpr, base: V3D_BASE, mur: M, cadre: C, cartes, neon }, cle = 'v1-' + v3dHash(JSON.stringify(o)), url = location.origin + '/__vitrine3d/' + cle;
  const poser = u => { let im = sec.querySelector('.vn-rendu'); if (!im) { im = document.createElement('img'); im.className = 'vn-rendu'; im.alt = ''; im.decoding = 'async'; sec.prepend(im); }
    if (sec.dataset.v3d === cle && im.getAttribute('src') === u) return; sec.dataset.v3d = cle;
    im.onload = () => { if (sec.dataset.v3d === cle) sec.classList.add('v3d-ok'); }; im.src = u; if (im.complete && im.naturalWidth) im.onload(); };
  if (sec.dataset.v3d !== cle) sec.classList.remove('v3d-ok'); // réglage changé : le dessin de secours en attendant le nouveau calcul
  if (V3D_URLS.has(cle)) { poser(V3D_URLS.get(cle)); return; }
  const fin = b => { if (!b) return; const u = URL.createObjectURL(b); V3D_URLS.set(cle, u); if (sec.isConnected) poser(u); else { const s2 = app.querySelector('.vt.vn.r3d'); if (s2) v3dMaj(s2); } };
  const calcul = async () => {
    let b = null;
    try { const ca = 'caches' in window ? await caches.open(V3D_CACHE) : null, r = ca && await ca.match(url); if (r) b = await r.blob(); } catch (e) { /* pas de mémoire : on calcule */ }
    if (!b) {
      const V = await v3dScript(); if (document.fonts && document.fonts.ready) await document.fonts.ready;
      b = await V.rendre(o);
      try { if (b && 'caches' in window) { const ca = await caches.open(V3D_CACHE), ks = await ca.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - 7))) await ca.delete(k); await ca.put(url, new Response(b, { headers: { 'Content-Type': 'image/webp' } })); } } catch (e) { /* appareil plein : rien de grave */ }
    }
    fin(b);
  };
  // un seul calcul à la fois ; pendant les réglages, seulement le dernier
  clearTimeout(v3dT);
  v3dT = setTimeout(() => { const go = () => { v3dEnCours = calcul().catch(() => null).finally(() => { v3dEnCours = null; }); }; if (v3dEnCours) v3dEnCours.then(() => { if (!V3D_URLS.has(cle)) go(); }); else go(); }, cfg0 ? 350 : 0);
}
// « Ça bouge » : 3 cartes du marché, en hausse ou en baisse
let bougeDir = 'up';
function bougeBlock() {
  const mv = movers(), rows = (bougeDir === 'down' ? mv.down : mv.up).slice(0, 3);
  if (!mv.up.length && !mv.down.length) return '';
  return `<div class="sect between bouge"><h2 class="h2">Ça bouge</h2><div class="face" role="group" aria-label="Sens">
${[['up', 'En hausse'], ['down', 'En baisse']].map(([k, l]) => `<button data-act="bouge" data-v="${k}" aria-pressed="${bougeDir === k}">${l}</button>`).join('')}</div></div>
  <div class="list">${rows.map(moverRow).join('') || `<div class="pad small">${F('Rien de notable aujourd’hui.')}</div>`}</div>`;
}
// « Ma vitrine » (le crayon) : 4 onglets, les cartes (et la valeur dessous ou non), le néon (texte, couleur, écriture),
// les cadres (les 3 ou un seul : forme, matière, couleur du cadre néon) et le mur (revêtement et couleur).
// Chaque choix se voit tout de suite au mur ; « Enregistrer ma vitrine » le garde.
const VT_X = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const VT_TABS = [['cartes', 'Cartes'], ['neon', 'Néon'], ['cadre', 'Cadre'], ['mur', 'Mur']];
let vtTab = 'cartes';
function openVitrine() {
  const items = vtItems(); if (!items.length) return;
  const dr = vtCfg();
  if (dr.mode !== 'choix') dr.cartes = vtPicks(dr, items).map(x => x.it.id); // point de départ de « Je choisis » : le mur actuel
  const wall = () => app.querySelector('.vt.vn');
  let cible = 'tous'; // le cadre qu'on règle : les 3 ensemble, ou un seul (0, 1, 2 de gauche à droite)
  const preview = full => {
    const v = wall(); if (!v) return;
    const ok3 = v.classList.contains('v3d-ok');
    v.className = vtClass(dr) + (ok3 ? ' v3d-ok' : ''); v.setAttribute('style', vtVars(dr)); v.querySelector('.vn-txt').innerHTML = vtNeonHtml(dr); vtFitNeon(v);
    const fx = v.querySelector(':scope > style'); if (fx) fx.remove(); const fx2 = vtFx(dr); if (fx2) v.insertAdjacentHTML('afterbegin', fx2);
    requestAnimationFrame(() => v3dMaj(v, dr));
    const fr = v.querySelector('.vn-frames'), ci = vtTab === 'cadre' ? cible : null; // le cadre réglé ressort seulement dans l'onglet Cadre
    if (full) { fr.innerHTML = vtFrames(vtPicks(dr, items), dr, ci); return; }
    fr.querySelectorAll('.vn-frame').forEach((el, i) => { const f = dr.cadres[i]; el.className = `vn-frame ${vtDeco(f)}${el.classList.contains('s') ? ' s' : ''}${ci === i ? ' vn-cible' : ''}`; el.style.setProperty('--tube', vtTube(f, dr)); });
  };
  const swap = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>';
  const radio = (k, v, on, label, inner = '') => `role="radio" aria-checked="${on}" data-vt="${k}" data-v="${v}"${label ? ` aria-label="${label}" title="${label}"` : ''}>${inner}`;
  const pane = () => {
    const picks = vtPicks(dr, items);
    if (vtTab === 'neon') {
      const txt = esc(dr.neon || 'CallIt!');
      return `<label class="mv-row"><b class="mv-lab">Texte</b><input class="mv-in" data-vt="neon" value="${esc(dr.neon)}" placeholder="CallIt!" maxlength="16" autocomplete="off" aria-label="Texte du néon"></label>
      ${dr.effet && dr.effet !== 'uni' ? `<div class="mv-dots mv-multi" role="group" aria-label="Couleurs du néon">${Object.entries(VT_NEONS).map(([k, [c, n]]) => { const j = dr.couleurs.indexOf(k); return `<button class="mv-dot${j >= 0 ? ' on' : ''}" style="--c:${c}" data-vt="couleurs" data-v="${k}" aria-pressed="${j >= 0}" aria-label="${F(n)}" title="${F(n)}">${j >= 0 ? `<span class="mv-ordre">${j + 1}</span>` : ''}</button>`; }).join('')}</div>`
        : `<div class="mv-dots" role="radiogroup" aria-label="Couleur du néon">${Object.entries(VT_NEONS).map(([k, [c, n]]) => `<button class="mv-dot${k === dr.couleur ? ' on' : ''}" style="--c:${c}" ${radio('couleur', k, k === dr.couleur, F(n))}</button>`).join('')}</div>`}
      <div class="face mv-pol" role="group" aria-label="Écriture du néon">${VT_ECRITURES.map(k => `<button class="mv-p-${k}" data-vt="ecriture" data-v="${k}" aria-pressed="${k === dr.ecriture}" data-noi18n>${txt}</button>`).join('')}</div>
      <div class="face mv-effets" role="group" aria-label="Effet du néon">${VT_EFFETS.map(([k, n]) => `<button data-vt="effet" data-v="${k}" aria-pressed="${k === dr.effet}">${n}</button>`).join('')}</div>`;
    }
    if (vtTab === 'cadre') {
      return `<div class="mv-ths" role="radiogroup" aria-label="Cadre">${Object.entries(V3D_CADRES).map(([k, c]) => `<button class="mv-th" ${radio('cadre3d', k, k === dr.cadre3d, '', `<span class="mv-th-v mv-th-photo"><img src="${V3D_BASE}vignettes/cadre-${k}.webp" alt="" loading="lazy"></span><span class="mv-th-t">${c.n}</span>`)}</button>`).join('')}</div>
      ${V3D_CADRES[dr.cadre3d].boitier ? `<b class="mv-lab">${F('Note sur l’étiquette')}</b><div class="mv-notes">${picks.map(x => { const n = v3dGradee(x, V3D_CADRES[dr.cadre3d]), m = dr.notes[x.it.id] || '', w = q => q.replace('.', virgule() ? ',' : '.');
        return `<label class="field"><span>${esc(cardName(x.c))}</span><select data-vtnote="${esc(x.it.id)}"><option value="">${esc(n.note ? F(n.est ? '{0} estimée' : '{0} gradée', n.note) : F('Sans note'))}</option>${VT_NOTES.map(q => `<option value="${q}"${q === m ? ' selected' : ''}>${w(q)}</option>`).join('')}</select></label>`; }).join('')}</div>` : ''}`;
    }
    if (vtTab === 'mur') { // changer de mur ne touche pas au cadre (28/12/2026)
      return `<div class="mv-ths" role="radiogroup" aria-label="Mur">${Object.entries(V3D_MURS).map(([k, m]) => `<button class="mv-th" ${radio('decor', k, k === dr.decor, '', `<span class="mv-th-v mv-th-photo"><img src="${V3D_BASE}vignettes/mur-${k}.webp" alt="" loading="lazy"></span><span class="mv-th-t">${m.n}</span>`)}</button>`).join('')}</div>`;
    }
    return `<div class="face mv-mode" role="group" aria-label="Choix des cartes"><button data-vt="mode" data-v="auto" aria-pressed="${dr.mode !== 'choix'}">Les plus chères</button><button data-vt="mode" data-v="choix" aria-pressed="${dr.mode === 'choix'}">Je choisis</button></div>
      <div class="mv-slots">${picks.map((x, i) => `<button class="mv-slot" data-vt="slot" data-i="${i}" aria-label="${esc(F('Changer {0}', cardName(x.c)))}"><span class="mv-img">${cimg(x.c, { it: x.it, lang: x.it.lang })}</span><span class="mv-chg">${swap}${F('Changer')}</span></button>`).join('')}</div>
      <label class="mv-row mv-chk"><b class="mv-lab">Afficher la valeur et l’évolution</b><input type="checkbox" data-vt="infos"${dr.infos ? ' checked' : ''}></label>`;
  };
  const d = document.createElement('dialog'); d.className = 'sheet vt-sheet';
  const draw = () => {
    const sl = [...d.querySelectorAll('.mv-ths')].map(x => x.scrollLeft);
    d.innerHTML = `<div class="sheet-in">
      <div class="between"><h2 class="h2" style="margin:0">Ma vitrine</h2><button class="iconbtn" data-vt="close" aria-label="Fermer">${VT_X}</button></div>
      <div class="face mv-tabs" role="tablist" aria-label="Ma vitrine">${VT_TABS.map(([k, n]) => `<button role="tab" aria-selected="${k === vtTab}" data-vt="tab" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="mv-pane" role="tabpanel">${pane()}</div>
      <button class="btn primary big" data-vt="save">Enregistrer ma vitrine</button>
    </div>`;
    if (typeof i18nApply === 'function') i18nApply(d);
    d.querySelectorAll('.mv-ths').forEach((x, i) => { if (sl[i] != null) x.scrollLeft = sl[i]; });
  };
  // Montrer la vignette choisie au milieu de sa rangée (à l'ouverture d'un onglet)
  const center = () => d.querySelectorAll('.mv-ths').forEach(r => {
    const on = r.querySelector('[aria-checked="true"]'); if (!on) return;
    r.scrollLeft += on.getBoundingClientRect().left - r.getBoundingClientRect().left - (r.clientWidth - on.offsetWidth) / 2;
  });
  // Choisir la carte d'un cadre : toutes mes cartes, de la plus chère à la moins chère
  const pickCard = i => {
    const p = document.createElement('dialog'); p.className = 'sheet';
    const cur = vtPicks(dr, items).map(x => x.it.id);
    p.innerHTML = `<div class="sheet-in"><div class="between"><h2 class="h2" style="margin:0">Choisis une carte</h2><button class="iconbtn" data-close aria-label="Fermer">${VT_X}</button></div>
      <div class="list mv-list">${items.slice(0, 400).map(x => `<button class="line" data-id="${esc(x.it.id)}"${cur.includes(x.it.id) ? ' aria-current="true"' : ''}><span class="thumb">${cimg(x.c, { it: x.it, lang: x.it.lang })}</span><span class="mid"><b>${esc(cardName(x.c))}</b><span>${esc(setName(x.c.set))} · ${esc(numCode(x.c))}</span></span><span class="px"><b class="num">${x.v ? money(x.v) : ''}</b></span></button>`).join('')}</div></div>`;
    document.body.appendChild(p);
    if (typeof i18nApply === 'function') i18nApply(p);
    p.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) { p.close(); return; }
      const b = e.target.closest('[data-id]'); if (!b) return;
      const ids = vtPicks(dr, items).map(x => x.it.id), id = b.dataset.id, j = ids.indexOf(id);
      if (j >= 0) ids[j] = ids[i]; // déjà au mur : les deux cartes échangent leur place
      ids[i] = id; dr.mode = 'choix'; dr.cartes = ids;
      p.close(); preview(true); draw();
    });
    p.addEventListener('close', () => p.remove());
    p.showModal();
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-vt]'); if (!b) return;
    const k = b.dataset.vt, v = b.dataset.v;
    if (k === 'close') { d.close(); return; }
    if (k === 'save') { S.vitrine = dr; saveS(); vtT0 = 0; d.close(); return; } // le néon se rallume avec les nouveaux réglages
    if (k === 'slot') { pickCard(+b.dataset.i); return; }
    if (k === 'tab') { if (vtTab !== v && VT_TABS.some(t => t[0] === v)) { vtTab = v; preview(); draw(); center(); const t = d.querySelector(`[data-vt="tab"][data-v="${v}"]`); if (t) t.focus(); } return; }
    if (k === 'cible') { cible = v === 'tous' ? 'tous' : +v; preview(); draw(); center(); const t = d.querySelector(`[data-vt="cible"][data-v="${v}"]`); if (t) t.focus(); return; }
    if (k === 'infos') { dr.infos = b.checked; preview(); return; }
    if (k === 'mode') dr.mode = v === 'choix' ? 'choix' : 'auto';
    else if (['cadre', 'matiere', 'tube'].includes(k)) { // le cadre choisi, ou les 3 ; « Tous » sert aussi de réglage par défaut
      for (const i of cible === 'tous' ? [0, 1, 2] : [cible]) dr.cadres[i][k] = v;
      if (cible === 'tous' && k !== 'tube') dr[k] = v;
    } else if (['couleur', 'ecriture', 'effet', 'fond', 'mur'].includes(k)) dr[k] = v;
    else if (k === 'decor' && V3D_MURS[v]) { dr.decor = v; vtCssDe(dr); } // le cadre choisi reste (28/12/2026)
    else if (k === 'cadre3d' && V3D_CADRES[v]) { dr.cadre3d = v; vtCssDe(dr); }
    else if (k === 'couleurs' && VT_NEONS[v]) { // 2 à 5 couleurs, dans l'ordre touché ; toucher une couleur choisie la retire
      const j = dr.couleurs.indexOf(v);
      if (j >= 0) { if (dr.couleurs.length <= 2) { toast(F('Garde au moins 2 couleurs')); return; } dr.couleurs.splice(j, 1); }
      else { if (dr.couleurs.length >= 5) { toast(F('5 couleurs au plus')); return; } dr.couleurs.push(v); }
    }
    else return;
    preview(k === 'mode' || k === 'decor' || k === 'cadre3d'); draw();
    const f = d.querySelector(`[data-vt="${k}"][data-v="${v}"]`); if (!f) return;
    f.focus({ preventScroll: true });
    const r = f.closest('.mv-ths'); if (!r) return; // vignette coupée au bord de sa rangée : on la montre en entier
    const a = f.getBoundingClientRect(), z = r.getBoundingClientRect();
    if (a.left < z.left + 16) r.scrollLeft -= z.left + 16 - a.left; else if (a.right > z.right - 16) r.scrollLeft += a.right - z.right + 16;
  });
  d.addEventListener('input', e => {
    if (e.target.dataset.vt !== 'neon') return;
    dr.neon = e.target.value.replace(/\s+/g, ' ').trim().slice(0, 16); preview();
    d.querySelectorAll('.mv-pol button').forEach(b => { b.textContent = dr.neon || 'CallIt!'; });
  });
  d.addEventListener('change', e => {
    const id = e.target.dataset.vtnote; if (!id) return;
    if (e.target.value) dr.notes[id] = e.target.value; else delete dr.notes[id];
    preview();
  });
  d.addEventListener('submit', e => e.preventDefault());
  d.addEventListener('close', () => { d.remove(); render(); });
  draw(); document.body.appendChild(d);
  const v = wall(); if (v) window.scrollTo({ top: Math.max(0, v.getBoundingClientRect().top + window.scrollY - 12) });
  d.showModal(); center();
}
