/* CallIt! · Accueil : Mes jeux, scan du jour, nouveautés, et l'accueil gardé d'une visite à l'autre. */
'use strict';

// Cœur des envies : petit écrasement puis rebond quand la carte entre dans les envies (16/12/2026, règles d'animation)
function coeurPop(k) {
  setTimeout(() => { if (!wished(k)) return; document.querySelectorAll('[data-act="heart"]').forEach(x => {
    if (x.dataset.key !== k) return; x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop');
    setTimeout(() => x.classList.remove('pop'), 450); }); }, 0);
}
// Mes jeux (Réglages) : seuls les jeux choisis se voient ; « Ajouter un jeu » ouvre les autres sur place (Jérémie, 29/12/2026 : neuf boutons
// sur quatre rangées pour qui ne joue qu'à un jeu). Un jeu retiré rejoint les autres, que l'on voit alors s'ouvrir.
// Même jour, plus tard (« dommage que ça prenne autant de lignes avant d'avoir cliqué sur ajouter un jeu ») : « Ajouter un jeu » monte à
// droite du titre et les jeux choisis perdent leur coche (le fond sombre dit déjà qu'ils sont choisis) : trois jeux tiennent sur une ligne.
let mjOuvert = false;
const mesAutresJeux = () => { const g = myGames(); return shownGames().filter(([k]) => !g.includes(k)); };
const myGamesPlus = () => (mesAutresJeux().length ? `<button type="button" class="mj-plus" data-act="mjplus" aria-expanded="${mjOuvert}" aria-controls="mj-autres"><span>${F('Ajouter un jeu')}</span>${chevBas}</button>` : '');
function myGamesPanel() {
  const g = myGames(), tous = shownGames(), miens = tous.filter(([k]) => g.includes(k)), autres = mesAutresJeux();
  const puce = ([k, x], on) => `<button class="chip${on ? ' on' : ''}" data-act="monjeu" data-v="${k}" aria-pressed="${on}">${esc(x.name)}</button>`;
  return `<div class="pad"><div class="mj" role="group" aria-label="Mes jeux">${miens.map(x => puce(x, true)).join('')}</div>${autres.length ? `<div class="mj-autres${mjOuvert ? ' ouvert' : ''}" id="mj-autres"${mjOuvert ? '' : ' inert'}><div><div class="mj" role="group" aria-label="${esc(F('Ajouter un jeu'))}">${autres.map(x => puce(x, false)).join('')}</div></div></div>` : ''}</div>`;
}
/* Accueil : l'artiste de la semaine, avec ses vraies cartes */
function weekNo() { const d = new Date(); const j = new Date(d.getFullYear(), 0, 1); return Math.floor((d - j) / 6048e5) + d.getFullYear() * 53; }
let artistsCache = null;
function topArtists() {
  if (artistsCache) return artistsCache;
  const cnt = new Map();
  for (const c of CARDS) if (c.i != null && c.set.reg === 'en') cnt.set(c.i, (cnt.get(c.i) || 0) + 1);
  artistsCache = [...cnt].filter(([i, n]) => n >= 60 && !/^(none|unknown|n\/a)$/i.test(DB.ills[i])).sort((a, b) => b[1] - a[1]).map(([i, n]) => ({ i, n, name: DB.ills[i] }));
  return artistsCache;
}
// Jeux sans illustrateurs connus : les cartes les plus chères à la place de l'artiste de la semaine
function newestSetBlock() {
  const ix = DB.sets.map((st, i) => [st, i]).filter(([st]) => st.date && st.date <= new Date().toISOString().slice(0, 10) && st.count >= 20)
    .sort((x, y) => y[0].date.localeCompare(x[0].date));
  for (const [st, i] of ix.slice(0, 5)) {
    const cs = CARDS.filter(c => c.s === i && hasImg(c) && !isHidden(c)).sort((x, y) => (price(y) || 0) - (price(x) || 0)).slice(0, 10);
    if (cs.length < 4) continue;
    return `<div class="sect"><div class="small eyebrow">Nouveauté · ${fdate(st.date)}</div><h2 style="font-family:var(--serif);font-weight:500;font-size:var(--t-xl);line-height:1.05;margin:4px 0 0">${esc(setName(st))}</h2><div class="sub" style="margin-top:4px">les cartes phares · <a href="#/recherche?set=${i}">tout le set</a></div></div>
  <div class="hrow hero" style="padding-top:14px;padding-bottom:18px">${cs.map(c => tile(c, { big: true, eager: true, meta: eurC(price(c)) })).join('')}</div>`;
  }
  return '';
}
function topCardsBlock() {
  const top = CARDS.filter(c => c.p && price(c) > 0 && hasImg(c)).sort((x, y) => price(y) - price(x)).slice(0, 10);
  return `<div class="sect"><div class="small eyebrow">${esc(GI.name)}</div><h2 style="font-family:var(--serif);font-weight:500;font-size:var(--t-xl);line-height:1.05;margin:4px 0 0">Les cartes les plus chères</h2><div class="sub" style="margin-top:4px">cote ${esc(SRC())}</div></div>
  <div class="hrow hero" style="padding-top:14px;padding-bottom:18px">${top.map(c => tile(c, { big: true, eager: true, meta: setName(c.set) + ' · ' + eurC(price(c)) })).join('')}</div>`;
}
// Installer CallIt! comme une appli (Android : bouton du navigateur ; iPhone : Partager → Sur l'écran d'accueil)
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!location.hash || location.hash === '#/') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; render(); });
const isInstalled = () => window.CallItNatif || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
function installLink() {
  // Seulement sur téléphone ou tablette : sur ordinateur, le site s'utilise dans le navigateur (Chrome garde son icône d'installation dans la barre d'adresse)
  if (isInstalled() || (!installEvt && !isIos()) || !matchMedia('(pointer:coarse)').matches) return '';
  return `<button type="button" class="ctr-homelink" data-act="install">${icon('download', 16)}<b>${F('Installer l’appli')}</b><span>${F('sur ton écran d’accueil, gratuit')}</span></button>`;
}
function homeTop() {
  return `<div class="home-head"><div class="top home-top"><a class="title" href="#/" style="text-decoration:none;color:inherit" aria-label="CallIt!, accueil">${logo(32)}</a><div class="row" style="gap:8px"><a class="iconbtn" href="#/salles/moi" aria-label="Mon profil">${icon('user')}</a></div></div>
  <div class="pad" style="padding-top:10px">${homeRow()}${testerLigne()}${window.CallItPortes && !SPORT_ON ? CallItPortes.haut() : ''}${window.CallItDepart ? CallItDepart.bloc({ accueil: true }) : ''}${window.CallItSalles && CallItSalles.accueil ? CallItSalles.accueil() : ''}${installLink()}</div></div>`;
}
/* « Scanne ta carte » sur l'accueil (30/11/2026, demande de Jérémie) : un grand bouton sur la nébuleuse de l'Analyse,
   avec la carte du jour dans un viseur. La carte du jour : la même pour tout le monde, elle change à minuit ; jamais une carte
   du Top 5. Pokémon : seulement des Pokémon célèbres (pas de Dresseur ni d'Énergie : ils n'ont pas de n° de Pokédex).
   La nébuleuse et la fenêtre de la première visite sont dans accueil-scan.js. */
const SCAN_STARS = [6, 25, 94, 150, 151, 133, 197, 196, 249, 250, 384, 143, 448, 445, 130, 149, 9, 3, 282, 359, 491, 487];
let scanDayMemo = null;
function scanDayCard() {
  const jour = new Date().toDateString(), id = GAME + '|' + jour;
  if (scanDayMemo && scanDayMemo.id === id) return scanDayMemo.c;
  let top = new Set(); try { top = new Set(movers().up.slice(0, 12).map(([c]) => c.key)); } catch (e) {}
  // Pas de carte en plusieurs morceaux (V-UNION, LÉGENDE) : seule, son dessin paraît coupé (Mewtwo V-UNION du 07/12/2026)
  const morceau = c => /V-UNION|\bLEGEND\b/i.test((c.n && c.n.en) || '');
  const ok = c => !top.has(c.key) && c.set.reg === 'en' && hasImg(c) && price(c) >= (PKM ? 5 : 10) && !morceau(c);
  let list = PKM ? CARDS.filter(c => c.dex && SCAN_STARS.includes(c.dex) && ok(c)) : CARDS.filter(ok);
  // L'accueil montre ses bords et son centrage : une carte dont le cadre imprimé est mesuré (scan-cadres.js), sinon n'importe laquelle
  if (PKM && window.CallItPortes) { const cadrees = list.filter(CallItPortes.cadre); if (cadrees.length > 60) list = cadrees; }
  if (!PKM) list = list.sort((a, b) => price(b) - price(a)).slice(0, 300);
  list = list.sort((a, b) => a.key < b.key ? -1 : 1);
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = list.length ? list[h % list.length] : null;
  scanDayMemo = { id, c }; return c;
}
// La place du Top 5 est gardée dès le premier dessin (17/12/2026 : il arrivait 2 s après et poussait tout de 444 px).
// Même règle que accueil-top5.js : au moins 3 cartes en hausse (Pokémon dès 10 €, autres jeux 20 €).
const top5Forme = () => `<section class="t5 t5-place" aria-hidden="true"><div class="t5-st sk"><b class="acp-t t5-ti"><span>${esc(tr('En hausse ce mois-ci'))}</span><span>${esc(tr('En hausse'))}</span></b></div></section>`;
function top5Place() {
  try { if (movers().up.filter(([c]) => (!PKM || c.dex) && price(c) >= (PKM ? 10 : 20)).length < 3) return ''; } catch (e) { return ''; }
  return top5Forme();
}
// Mes jeux en haut de l'accueil, seulement s'il y en a plusieurs (le Mode Live est dans le menu, 26/12/2026)
function homeRow() {
  const g = myGames(); if (g.length < 2) return '';
  return `<div class="home-row"><div class="face home-games" role="group" aria-label="Mes jeux">${g.map(k => `<button data-act="gamechip" data-v="${k}" aria-pressed="${k === GAME}">${esc(GAMES[k].name)}</button>`).join('')}</div></div>`;
}
// Forme de l'accueil pendant le chargement des cartes (première visite, ou nouvelle version de l'appli) : les vrais boutons
// du haut, le jeu choisi avec son petit cercle qui tourne, et des blocs gris à la place du contenu. Rien de cliquable ne
// change de place quand les cartes arrivent.
function homeSkeleton() {
  const tiles = n => `<div class="sk-row">${'<div class="sk sk-tile"></div>'.repeat(n)}</div>`;
  // Place du bouton ☰ (ajouté par voyage.js une fois les cartes là) : gardée dès maintenant pour que rien ne bouge
  const menu = '<span class="iconbtn dw-btn sk-menu" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></span>';
  let top = homeTop();
  top = document.body.classList.contains('dw-right') ? top.replace('</div></div>\n', '</div>' + menu + '</div>\n') : top.replace('<div class="top home-top">', '<div class="top home-top">' + menu);
  // Mode Live est déjà dans la rangée du haut (homeRow) ; la vitrine garde sa place si j'ai des cartes
  const first = collection.length ? `<div class="pad vt-pad"><div class="sk sk-vt${(S.vitrine || {}).infos ? '' : ' sans'}"></div></div>` : '<div class="pad" style="padding-top:16px"><div class="sk sk-card"></div></div>';
  return `<div class="sk-page" aria-busy="true">${top}
  ${first}
  <div class="pad" style="padding-top:22px"><div class="sk sk-title"></div><div class="sk sk-card"></div></div>
  <div class="pad" style="padding-top:22px"><div class="sk sk-title"></div>${tiles(6)}</div>
  <p class="sr" role="status">${esc(F('Chargement des cartes {0}…', GI.name))}</p></div>${tabs('')}`;
}
// Mes jeux (Réglages) : un jeu de plus ou de moins ; le jeu affiché reste toujours
function toggleMyGame(k) {
  if (!GAMES[k]) return;
  if (k === GAME) { toast(F('C’est le jeu affiché : il reste dans tes jeux.')); return; }
  const j = new Set(myGames()); if (j.has(k)) { j.delete(k); mjOuvert = true; } else j.add(k);
  S.jeux = Object.keys(GAMES).filter(x => j.has(x)); saveS(); render();
}
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act="vitrine"], [data-act="bouge"], [data-act="monjeu"], [data-act="mjplus"]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'vitrine') openVitrine();
  else if (a === 'bouge') { if (bougeDir !== el.dataset.v) { bougeDir = el.dataset.v === 'down' ? 'down' : 'up'; render(); } }
  else if (a === 'monjeu') toggleMyGame(el.dataset.v);
  else if (a === 'mjplus') { mjOuvert = !mjOuvert; const r = document.getElementById('mj-autres'); el.setAttribute('aria-expanded', mjOuvert); if (r) { r.classList.toggle('ouvert', mjOuvert); r.inert = !mjOuvert; } }
});
/* Bas de l'accueil Galerie (26/12/2026, Jérémie : « ici ça fait très mal organisé ») : la même grille que le haut, deux blocs de même
   largeur par rangée, les blocs larges d'un bord à l'autre. Titres dans les blocs, plus de colonne étroite à gauche. */
function viewGalerieHome() {
  const arts = topArtists(); const a = arts[weekNo() % arts.length] || null;
  // Autres jeux : les sets récents. En Pokémon, « Explorer par » est retiré (28/12/2026, Jérémie : « hors sujet »).
  const explore = !PKM && a ? [['Illustrateurs', '#/illustrateurs']] : [];
  if (!PKM) DB.sets.map((st, i) => [st, i]).filter(([st]) => st.count >= 20 && st.date).sort((x, y) => y[0].date.localeCompare(x[0].date)).slice(0, 6).forEach(([st, i]) => explore.push([setName(st), '#/recherche?set=' + i]));
  const vt = vitrine(), top = homeTop(), bouge = bougeBlock();
  // « Tes Pokémon préférés ? » : pas en double quand « Pour bien commencer » le propose déjà
  let pref = revExtra('home'), demande = pref.includes('rv-ask'); if (demande && top.includes('class="dp') && top.includes('href="#/preferes"')) { pref = ''; demande = false; }
  const demi = h => h && `<div class="hb-d">${h}</div>`, large = h => h && `<div class="hb-l">${h}</div>`;
  const moities = [demi(vt), demi(demande ? pref : ''), demi(bouge && `<div class="panel hb-p">${bouge}</div>`),
    demi(PKM ? '' : `<div class="panel hb-p"><div class="sect"><h2 class="h2">Explorer</h2></div><div class="chips wrap">${explore.map(([l, h]) => `<a class="chip" href="${h}">${esc(l)}</a>`).join('')}</div></div>`)].filter(Boolean);
  const larges = [acctBanner(), pushSuggestBanner(), demande ? '' : pref, window.CallItStyle ? CallItStyle.bloc() : '', followedBlock(), PKM ? '' : newestSetBlock(), a ? (window.CallItPortes ? CallItPortes.artiste(a) : '') : topCardsBlock(), pokeVogueBlock()].map(large).filter(Boolean).join('');
  const perso = vt || demande; // ce qui est à la personne passe devant ; sinon l'artiste de la semaine ouvre le bas de page
  const debut = perso ? moities.splice(0, 2).join('') : '';
  if (moities.length % 2) moities.push(moities.pop().replace('class="hb-d"', 'class="hb-d hb-l"')); // jamais une moitié toute seule
  return `${top}
  <div class="pad hb">${debut}${larges}${moities.join('')}</div>
  ${tabs('')}`;
}
/* Accueil chargé par vagues, du haut vers le bas (30/12/2026, demande de Jérémie : « d'abord les premiers blocs qui s'affichent, puis les
   deuxièmes et troisièmes »). À l'ouverture sans copie gardée, les 47 images de la page partaient d'un coup et se partageaient le réseau.
   Maintenant : ce qui est à l'écran, puis l'écran suivant, puis le bas. Descendre dans la page passe devant. VAG : null une fois fini. */
let VAG = null;
const vagTenir = html => (VAG ? html.replace(/<img (?!class="ar-bk")([^>]*?\b)src="(?!data:)([^"]+)"/g, `<img $1src="${IMG_VIDE}" data-plus="$2"`) : html);
const vagLache = im => { im.src = im.dataset.plus; im.removeAttribute('data-plus'); };
const vagPrets = bas => [...app.querySelectorAll('img[data-plus]')].filter(im => { const b = im.getBoundingClientRect(); return b.height > 0 && b.top < bas; });
function vagAvance() {
  const moi = VAG; if (!moi) return;
  const lot = vagPrets([1, 2.2, 1e4][moi.n] * innerHeight), fini = im => new Promise(ok => { im.addEventListener('load', ok, { once: true }); im.addEventListener('error', ok, { once: true }); });
  const charge = lot.map(fini); lot.forEach(vagLache);
  Promise.race([Promise.all(charge), new Promise(ok => setTimeout(ok, 1500))]).then(() => {
    if (VAG !== moi) return;
    if (moi.n < 2) { moi.n++; vagAvance(); } else if (vagPrets(1e4 * innerHeight).length) vagAvance(); else VAG = null; // un bloc arrivé pendant la dernière vague (bloc du jour)
  });
}
// Ce qui arrive à l'écran n'attend pas son tour ; un bloc caché sur téléphone n'est chargé que si la fenêtre s'agrandit
addEventListener('scroll', () => { if (VAG) vagPrets(innerHeight * 1.5).forEach(vagLache); }, { passive: true });
addEventListener('resize', () => { if (!VAG && app.dataset.r === '') vagPrets(1e6).forEach(vagLache); });
/* Accueil gardé sur l'appareil : demarrage.js le remet tout de suite à la prochaine ouverture, le temps que les cartes
   soient prêtes. Gardé un peu après l'affichage (modules et traduction ont fini leur travail), seulement s'il a changé. */
let keepHomeT = 0, keptHome = '';
function keepHome() {
  const pre = window.CALLIT_PRE; if (!pre || !S.face) return;
  clearTimeout(keepHomeT);
  keepHomeT = setTimeout(() => whenIdle(() => {
    if (app.dataset.r !== '' || parseHash().parts.length || app.dataset.apercu || !DB) return; // l'utilisateur a changé d'écran entre-temps (l'adresse le dit toujours : Live, Social et le Scanner ne touchent pas app.dataset.r)
    // Copie sans ce qui bouge : ni nébuleuse ni carte redessinée (un canvas se garde vide), ni animation du scan
    const cp = app.cloneNode(true); cp.querySelectorAll('canvas, .acx, .acx-t').forEach(x => x.remove());
    cp.querySelectorAll('img[data-plus]').forEach(vagLache);
    cp.querySelectorAll('.scd-cw').forEach(x => { delete x.dataset.anim; delete x.dataset.attend; }); cp.querySelectorAll('.scd-st').forEach(x => delete x.dataset.neb);
    cp.querySelectorAll('.scd-cw .cimg img').forEach(x => { x.style.opacity = ''; delete x.dataset.nette; });
    cp.querySelectorAll('.rv-en-l').forEach(x => x.remove()); // les enchères ont changé d'ici la prochaine visite
    if (window.CallItPortes && CallItPortes.garde) CallItPortes.garde(cp); // IR et SIR : le tirage de la prochaine visite, déjà chargé
    const html = cp.innerHTML.replace(/(<section class="vt vn [^"]*?)(?: vn-on)?" style="([^"]*?)(?:;--vn-delay:-?\d+ms)?"/, '$1 vn-on" style="$2"') // le néon de la vitrine s'allume à chaque ouverture
      .replace(/<img class="vn-rendu"[^>]*>/, '').replace(/ v3d-ok/, '').replace(/ data-v3d="[^"]*"/, ''); // l'image 3D vit le temps de la visite : reprise de la mémoire à l'ouverture
    if (html === keptHome || html.length > 600000) return;
    try { localStorage.setItem(STORE + 'apercu', JSON.stringify({ v: pre.accueil, game: GAME, ui: UI, sface: S.face, t: Date.now(), html })); keptHome = html; } catch (e) { /* appareil plein : pas d'aperçu, rien de grave */ }
  }), 1500);
}
