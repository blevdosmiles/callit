/* CallIt! · « Pour bien commencer » (13/12/2026, revue des écrans : « qu'on sache toujours quoi faire en arrivant »).
   Trois premiers pas à cocher, sur l'accueil (après la fenêtre de la première visite) et dans Profil :
   ajouter sa première carte, mesurer une carte, choisir ses préférés. Le bloc disparaît quand tout est fait ou si on le ferme.
   Rien ne quitte l'appareil : tout est dans localStorage (callit.v1.depart). */
(() => {
  const K = 'depart';
  const etat = () => load(K, {});
  const etape = n => { if (window.CallItEtape) CallItEtape(n); }; // compté dans GoatCounter, pour mesurer si le bloc aide
  const marque = k => { const e = etat(); if (!e[k]) { e[k] = Date.now(); save(K, e); etape('parcours/depart-fait-' + k); } };
  const favs = () => { const f = load('favs', {}); return Array.isArray(f.pkm) && f.pkm.length > 0; };
  // « Analyser une carte » : coché quand les traits sont validés ou l'analyse finie (app/actions.js, app/analyse.js, scanner-carte.js, reponse-express.js
  // appellent marque('mesure')). Avant (23/12/2026 : « toujours bloquée ») on attendait l'événement « load » de la page,
  // déjà passé quand l'appli téléphone charge ses scripts (mobile/natif/chargeur.js) : l'étape n'y était jamais cochée.
  // Une carte de la collection qui a déjà son centrage gardé compte aussi : rien à refaire.
  const mesuree = () => !!etat().mesure || collection.some(it => it.ctr && (it.ctr.r || it.ctr.v));
  // Titres et petites phrases des pas : courts, chacun tient sur une seule ligne au téléphone (dès 320 px de large) et sur ordinateur
  // (dès 1 024 px), dans les cinq langues (02/01/2027 : « une ligne quand c'est possible toujours »). Entre 700 et 1 000 px, les trois
  // colonnes de Pokémon sont trop étroites pour une ligne. Avant d'allonger un texte, le mesurer dans le vrai bloc.
  function pas() {
    return [
      ['carte', tr('Ajouter ma première carte'), tr('Sa cote en une photo'), PKM ? '#/scan' : '#/scanner', collection.length > 0],
      ['mesure', tr('Analyser une carte'), tr('Centrage et état : à grader ?'), '#/scanner', mesuree()],
      ['prefs', tr('Choisir mes Pokémon'), tr('Leurs cartes et enchères d’abord'), '#/preferes', favs()]
    ].filter(x => x[0] !== 'prefs' || PKM); // hors Pokémon (Magic, One Piece…), ce pas n'a pas de sens : il n'est pas affiché (17/12/2026)
  }
  function bloc(o = {}) {
    if (load('departFerme', false)) return '';
    // Les pas déjà faits passent en premier, les autres suivent dans leur ordre et prennent le numéro de leur place (02/01/2027 : avec le pas 2
    // fait avant le pas 1, « c'est pas vraiment dans l'ordre »). La barre verte, qui avance de gauche à droite, reste ainsi au-dessus des pas faits.
    // data-pas garde le numéro d'origine du pas : les touches restent comptées par pas (parcours/depart-touche-1 = la première carte).
    const l = pas().map((x, i) => [...x, i + 1]).sort((a, b) => b[4] - a[4]), faits = l.filter(x => x[4]).length;
    if (faits === l.length) return '';
    const suivant = l.find(x => !x[4]);
    const lignes = l.map(([k, t, s, h, ok, n]) => ok
      ? `<div class="dp-l ok"><span class="dp-n">${icon('check', 14)}</span><span class="grow"><b>${t}</b></span></div>`
      : `<a class="dp-l${k === suivant[0] ? ' cur' : ''}" href="${h}" data-pas="${n}"${h === '#/scan' ? ' data-cartes' : ''}><span class="dp-n">${l.findIndex(x => x[0] === k) + 1}</span><span class="grow"><b>${t}</b><span class="small">${s}</span></span><span class="dp-go" aria-hidden="true">›</span></a>`).join('');
    return `<section class="dp${o.cls ? ' ' + o.cls : ''}" aria-label="${tr('Pour bien commencer')}"><div class="dp-h"><h2 class="grow">${tr('Pour bien commencer')}</h2><span class="dp-c">${F('{0} sur {1}', faits, l.length)}</span><button type="button" class="dp-x" data-act="departferme" aria-label="${tr('Masquer')}">✕</button></div><div class="dp-bar"><i style="transform:scaleX(${faits / l.length})"></i></div>${lignes}</section>`;
  }
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('.dp-l[href]'); if (l) etape('parcours/depart-touche-' + (+l.dataset.pas || [...l.parentElement.querySelectorAll('.dp-l')].indexOf(l) + 1)); // sans data-pas : un accueil gardé d'avant le 02/01/2027
    const b = e.target.closest && e.target.closest('[data-act="departferme"]'); if (!b) return;
    etape('parcours/depart-ferme');
    save('departFerme', true); const s = b.closest('.dp'); if (s) { s.classList.add('dp-sort'); setTimeout(() => s.remove(), 200); }
  });
  /* « Profil complété à … % » (02/01/2027, son idée : bien remplir son profil, ajouter ses envies, découvrir les fonctions).
     Une ligne dans Mon profil, jamais sur l'accueil ; elle prend la suite de « Pour bien commencer », jamais les deux à la fois.
     Cinq pochettes de classeur, chacune se remplit avec une vraie carte de la personne. Ne comptent que des choses faites pour soi :
     ni pseudo, ni photo, ni publication, ni salle visible. À 100 %, la ligne le dit, puis ne revient plus à l'ouverture suivante. */
  let finiIci = false; // arrivé à 100 % pendant cette ouverture : la ligne reste jusqu'à la prochaine
  function cases() {
    const vues = new Set(), carte = (...l) => { const c = l.flat().map(k => BYKEY.get(k)).find(c => c && !vues.has(c.key) && hasImg(c)); if (c) vues.add(c.key); return c; };
    const notes = Object.entries(load('style', {}) || {}), dex = ((load('favs', {}) || {}).pkm || []).filter(f => f && f.t === 'dex').map(f => String(f.v));
    const cles = collection.map(it => it.key), mes = collection.filter(it => it.ctr && (it.ctr.r || it.ctr.v)).map(it => it.key);
    return [
      ['carte', 'carte', tr('Ajouter ma première carte'), tr('Ensuite : ta première carte'), PKM ? '#/scan' : '#/scanner', collection.length > 0, () => carte(cles)],
      ['mesure', 'loupe', tr('Analyser une carte'), tr('Ensuite : ta première analyse'), '#/scanner', mesuree(), () => carte(mes, cles)],
      PKM && ['prefs', 'etoile', tr('Choisir mes Pokémon'), tr('Ensuite : tes Pokémon'), '#/preferes', favs(), () => carte(CARDS.filter(c => dex.includes(String(c.dex))).sort((a, b) => (price(b) || 0) - (price(a) || 0)).slice(0, 12).map(c => c.key))],
      ['envies', 'cadeau', tr('Faire ma liste de cadeaux'), tr('Ensuite : ta liste de cadeaux'), '#/envies', wish.items.length > 0, () => carte(wish.items.map(x => x.key))],
      PKM && ['style', 'palette', tr('Découvrir mon style'), tr('Ensuite : ton style'), '#/style/test', notes.length >= 15, () => carte(notes.sort((a, b) => b[1] - a[1]).map(x => x[0]))]
    ].filter(Boolean);
  }
  const reste = () => cases().filter(x => !x[5]);
  function profil() {
    const l = cases(), r = l.filter(x => !x[5]), e = etat();
    if (!r.length) { if (e.profil && !finiIci) return ''; if (!e.profilVu) { e.profil = Date.now(); save(K, e); return ''; } if (!e.profil) { e.profil = Date.now(); save(K, e); etape('parcours/profil-complet'); } finiIci = true; }
    else if (e.profil && !finiIci) return ''; // déjà complété un jour : une carte vendue ou une envie retirée ne le rouvre pas
    else if (!e.profilVu) { e.profilVu = Date.now(); save(K, e); }
    const poches = l.map(x => { const c = x[5] && x[6](); return `<span class="pf-p${x[5] ? ' ok' : ''}">${c ? cimg(c) : x[5] ? icon('check', 12) : ''}</span>`; }).join('');
    const txt = `<span class="grow"><b>${r.length === l.length ? tr('Compléter mon profil') : F('Profil complété à {0} %', Math.round((l.length - r.length) / l.length * 100))}</b>${r.length ? `<span class="small">${r[0][3]}</span>` : ''}</span><span class="pf-l" aria-hidden="true">${poches}</span>${r.length ? `<span class="so-mc-chev">${rgChev}</span>` : ''}`;
    return r.length ? `<button type="button" class="so-blk row pf" data-act="profilsuite">${txt}</button>` : `<div class="so-blk row pf">${txt}</div>`;
  }
  document.addEventListener('click', e => {
    if (!(e.target.closest && e.target.closest('[data-act="profilsuite"]'))) return;
    const r = reste(), va = k => { const x = r.find(y => y[0] === k); if (x) { etape('parcours/profil-touche-' + k); ADR.hash = x[4]; } };
    if (r.length === 1) va(r[0][0]); else if (r.length) feuilleActions(tr('Compléter mon profil'), r.map(x => [x[0], x[1], x[2]]), va);
  });
  window.CallItDepart = { bloc, marque, profil };
})();
