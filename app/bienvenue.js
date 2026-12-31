/* CallIt! · Bienvenue : le choix de la langue et des jeux, à la première visite. */
'use strict';

const uiLangSel = () => `<select data-act="uilang" aria-label="Langue de l'appli" data-noi18n>${Object.entries(UI_LANGS).map(([c, n]) => `<option value="${c}" ${UI === c ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
/* Première ouverture (12/12/2026, demande de Jérémie, sur le modèle de l'accueil de l'appli PSA) : deux écrans sur la
   nébuleuse, un bouton vert par écran et « Passer » toujours visible, puis l'accueil (les préférés se règlent là-bas, l'import dans Ma collection).
   1. Bienvenue : ce qu'on peut faire dans CallIt! (plus de « Tu collectionnes pour quoi ? », un seul visage depuis le 11/12).
   2. Tes jeux : un ou plusieurs (S.jeux). */
let introStep = 0;
// Pictos dessinés pour l'intro (12/12/2026) : cartes en éventail, carte et ses bordures mesurées, partage, carte et loupe.
// Le fond plein (#192b24 = vert à 14 % sur le fond sombre) cache ce qui passe derrière.
const INTRO_ICO = {
  col: '<rect x="3.6" y="6" width="9.5" height="13.3" rx="1.6" transform="rotate(-15 8.3 12.6)" fill="#192b24"/><rect x="10.9" y="6" width="9.5" height="13.3" rx="1.6" transform="rotate(15 15.7 12.6)" fill="#192b24"/><rect x="7.25" y="3.4" width="9.5" height="13.3" rx="1.6" fill="#192b24"/><rect x="7.25" y="3.4" width="9.5" height="13.3" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M10 13.5h4" stroke-width="1.4"/>',
  mes: '<rect x="6.3" y="2.5" width="11.4" height="16" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M9 2.5v16M15 2.5v16M6.3 5.3h11.4M6.3 15.7h11.4" stroke-width="1.4" stroke-dasharray="1.6 1.6"/><path d="M4 21.5h16M4 20v3M20 20v3" stroke-width="1.6"/>',
  par: '<circle cx="18" cy="5" r="3" fill="currentColor" fill-opacity=".22"/><circle cx="6" cy="12" r="3" fill="currentColor" fill-opacity=".22"/><circle cx="18" cy="19" r="3" fill="currentColor" fill-opacity=".22"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  jeu: '<rect x="3.5" y="2.5" width="11.4" height="16" rx="1.6" fill="currentColor" fill-opacity=".22"/><path d="M7 7h5M7 10h3.5"/><circle cx="15.5" cy="14.5" r="4.2" fill="#192b24"/><circle cx="15.5" cy="14.5" r="4.2" fill="currentColor" fill-opacity=".22"/><path d="M18.5 17.5l3 3"/>'
};
const introIco = k => `<span class="in-ic" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${INTRO_ICO[k]}</svg></span>`;
// Rien de coché d'avance (17/12/2026, test avec 6 profils : Pokémon coché d'office envoyait le joueur One Piece sur
// l'accueil Pokémon). Sport n'est plus proposé ici tant qu'il n'a pas de base de cartes.
let wPremier = '';
const wChoisis = () => Array.isArray(S.jeux) ? S.jeux : [];
function welcomeGames() {
  const g = wChoisis();
  return `<div class="in-jeux" role="group" aria-label="${esc(tr('Tes jeux'))}">${Object.entries(GAMES).filter(([k]) => k !== 'sport' || g.includes(k)).map(([k, x]) => { const on = g.includes(k); return `<button class="in-jeu${on ? ' on' : ''}" data-act="wjeu" data-v="${k}" aria-pressed="${on}"><span class="in-coche" aria-hidden="true">${on ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><path d="M5 12l5 5 9-10"/></svg>' : ''}</span>${esc(x.name)}</button>`; }).join('')}</div>`;
}
let wPrefetch = '';
function toggleWelcomeGame(k) {
  if (!GAMES[k]) return;
  const j = new Set(wChoisis());
  if (j.has(k)) j.delete(k); else j.add(k);
  if (!j.has(wPremier)) wPremier = j.has(k) ? k : (Object.keys(GAMES).find(x => j.has(x)) || '');
  if (j.size) S.jeux = Object.keys(GAMES).filter(x => j.has(x)); else delete S.jeux;
  saveS();
  // Le jeu affiché n'est pas le premier choisi : on le télécharge déjà, sans bloquer l'écran
  if (DB && wPremier && wPremier !== GAME && wPrefetch !== wPremier && !GAME_MEM.has(wPremier)) { wPrefetch = wPremier; fetchGame(wPrefetch).catch(() => {}).finally(() => { wPrefetch = ''; }); }
  DB ? render() : introDraw();
}
// Bienvenue dessinée sans attendre les cartes (première ouverture)
function introDraw() { app.innerHTML = viewWelcome(); introFit(); app.dataset.r = 'bienvenue'; }
function viewWelcome() {
  const last = introStep > 0, pts = `<div class="in-points" aria-hidden="true">${[!last, last].map(on => `<i${on ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const btn = `<button class="btn primary in-btn" data-act="${last ? 'wdone' : 'inext'}">${tr(last ? 'C\'est parti' : 'Suivant')}</button>`;
  let haut, corps;
  if (!last) {
    haut = `<div class="title" style="margin:0">${logo(26)}</div>${acctReady() ? `<button class="in-lien" data-act="wconnect">${icon('user', 16)}${tr('Me connecter')}</button>` : ''}`;
    corps = `<h1 class="in-h">${F('Bienvenue sur {0}', '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>')}</h1>
    <p class="in-sub">${tr('Ici, tu peux :')}</p>
    <div class="in-liste">
      <div class="in-li">${introIco('col')}<div><b>${tr('Gérer ta collection')}</b><span>${tr('Tes cartes et leur valeur, au même endroit')}</span></div></div>
      <div class="in-li">${introIco('mes')}<div><b>${tr('Mesurer tes cartes')}</b><span>${tr('Centrage et état, si tu le souhaites')}</span></div></div>
      <div class="in-li">${introIco('par')}<div><b>${tr('Les partager')}</b><span>${tr('Ta salle, tes analyses, tes plus belles pièces')}</span></div></div>
      <div class="in-li">${introIco('jeu')}<div><b>${tr('En savoir plus sur ton jeu')}</b><span>${tr('Sorties, illustrateurs, erreurs d’impression')}</span></div></div>
    </div>`;
  } else {
    haut = `<button class="in-lien in-retour" data-act="iback" aria-label="${esc(tr('Retour'))}">${icon('back', 22)}</button><button class="in-lien" data-act="wdone">${tr('Passer')}</button>`;
    corps = `<h1 class="in-h">${esc(tr('Tes jeux ?')).replace(/ ([?!:])/g, '&nbsp;$1')}</h1><p class="in-sub">${tr('Un ou plusieurs.')}</p>${welcomeGames()}`;
  }
  return `<div class="intro"><div class="in-fond" aria-hidden="true"></div><div class="in-ecran">
  <div class="in-haut">${haut}</div><div class="in-corps">${corps}</div><div class="in-bas">${btn}${pts}</div></div></div>`;
}
// Passage d'un écran d'arrivée à l'autre (choix de Jérémie, 12/12/2026) : l'écran s'efface, puis la question et les réponses arrivent (introEnter)
let introBusy = false;
function introGo(d) {
  if (introBusy) return;
  const corps = document.querySelector('.intro .in-corps');
  const suite = () => {
    introStep = Math.max(0, introStep + d);
    window.scrollTo(0, 0); DB ? render() : introDraw(); introBusy = false; if (!calmMotion()) introEnter(d);
  };
  if (!corps || calmMotion() || !corps.animate) return suite();
  introBusy = true;
  corps.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = suite;
}
// Chaque réponse arrive d'un côté différent (angle d'or), avec sa propre rotation
function introVol(i, d, k) {
  const a = i * 2.39996 + (d > 0 ? 0 : Math.PI), r = (260 + (i % 3) * 90) * k;
  return [Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r * 1.3), Math.round(((i * 37) % 50 - 25) * k)];
}
// La question tient sur une ligne : on réduit la taille (jusqu'à 22 px), sinon elle passe à la ligne
function introFit() {
  const h = document.querySelector('.intro .in-h'); if (!h) return;
  h.style.fontSize = ''; h.style.whiteSpace = 'nowrap'; let fs = 32;
  while (h.scrollWidth > h.clientWidth + 1 && fs > 22) { fs -= 1; h.style.fontSize = fs + 'px'; }
  if (h.scrollWidth > h.clientWidth + 1) h.style.whiteSpace = '';
}
// La question d'abord (ses lettres tombent une à une, choix de Jérémie du 12/12), puis les réponses, en courbe
function introEnter(d) {
  const corps = document.querySelector('.intro .in-corps'); if (!corps) return;
  const h = corps.querySelector('.in-h'), sub = corps.querySelector('.in-sub'); let t = 80;
  if (h && !h.children.length) {
    h.innerHTML = h.textContent.split(/ +/).map(w => `<span class="in-mot">${[...w].map(l => `<span class="in-l">${esc(l)}</span>`).join('')}</span>`).join(' ');
    h.querySelectorAll('.in-l').forEach(l => { l.animate([{ transform: 'translateY(-.7em) rotate(-8deg)', opacity: 0, offset: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateY(.06em)', offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: t, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' }); t += 32; });
  } else if (h) { h.animate([{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: t, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' }); t += 200; }
  if (sub) sub.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: t + 120, fill: 'backwards' });
  const t0 = t + 320;
  corps.querySelectorAll('.in-li, .in-jeu').forEach((el, i) => { // trajet en courbe : le point du milieu est tourné de 45° par rapport au départ
    const [x, y, r] = introVol(i + 3, d, .8), c = Math.cos(.8), s = Math.sin(.8), mx = Math.round((x * c - y * s) * .35), my = Math.round((x * s + y * c) * .35);
    el.animate([{ transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(.8)`, opacity: 0 }, { transform: `translate(${mx}px, ${my}px) rotate(${r / 3}deg) scale(.95)`, opacity: .8, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 900, delay: t0 + Math.min(i, 12) * 50, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'backwards' });
  });
}
