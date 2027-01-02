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
    const l = pas(), faits = l.filter(x => x[4]).length;
    if (faits === l.length) return '';
    const suivant = l.find(x => !x[4]);
    const lignes = l.map(([k, t, s, h, ok]) => ok
      ? `<div class="dp-l ok"><span class="dp-n">${icon('check', 14)}</span><span class="grow"><b>${t}</b></span></div>`
      : `<a class="dp-l${k === suivant[0] ? ' cur' : ''}" href="${h}"${h === '#/scan' ? ' data-cartes' : ''}><span class="dp-n">${l.findIndex(x => x[0] === k) + 1}</span><span class="grow"><b>${t}</b><span class="small">${s}</span></span><span class="dp-go" aria-hidden="true">›</span></a>`).join('');
    return `<section class="dp${o.cls ? ' ' + o.cls : ''}" aria-label="${tr('Pour bien commencer')}"><div class="dp-h"><h2 class="grow">${tr('Pour bien commencer')}</h2><span class="dp-c">${F('{0} sur {1}', faits, l.length)}</span><button type="button" class="dp-x" data-act="departferme" aria-label="${tr('Masquer')}">✕</button></div><div class="dp-bar"><i style="transform:scaleX(${faits / l.length})"></i></div>${lignes}</section>`;
  }
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('.dp-l[href]'); if (l) { const i = [...l.parentElement.querySelectorAll('.dp-l')].indexOf(l); etape('parcours/depart-touche-' + (i + 1)); }
    const b = e.target.closest && e.target.closest('[data-act="departferme"]'); if (!b) return;
    etape('parcours/depart-ferme');
    save('departFerme', true); const s = b.closest('.dp'); if (s) { s.classList.add('dp-sort'); setTimeout(() => s.remove(), 200); }
  });
  window.CallItDepart = { bloc, marque };
})();
