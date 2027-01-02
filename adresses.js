'use strict';
/* CallIt! · Adresses des écrans en anglais (02/01/2027, choix de Jérémie : « Anglais pour tous »).
   On voit et on partage #/binders, #/search, #/card/… ; le code garde ses noms français (#/classeurs, #/recherche, #/carte/…).
   Ce fichier est le seul passage entre les deux, lu avant tous les autres :
   - ADR.hash remplace location.hash partout dans l'appli : il se lit en français et s'écrit dans la barre d'adresse en anglais ;
   - les anciennes adresses (liens partagés, notifications, pages du site, applis déjà installées) marchent toujours : elles
     s'ouvrent, puis passent en anglais dans la barre d'adresse ;
   - un lien écrit href="#/classeurs" part directement vers #/binders, et « Copier l'adresse du lien » copie l'anglais.
   Nouvel écran : ajouter son mot ici. Un mot absent reste tel quel. Ne jamais retirer ni changer un mot anglais déjà en ligne. */
(function () {
  const ECRANS = {
    recherche: 'search', carte: 'card', cherche: 'wanted', scelle: 'sealed', illustrateurs: 'illustrators', illustrateur: 'illustrator',
    centrage: 'centering', analyse: 'analysis', defauts: 'defects', 'a-grader': 'grading', lumiere: 'light', 'ma-carte': 'my-card',
    'scanner-scelle': 'scan-sealed', classeurs: 'binders', mondeck: 'my-deck', envies: 'wishlist', liste: 'list', preferes: 'favourites',
    compteur: 'counter', manque: 'missing', importer: 'import', revente: 'resale', vendues: 'sold', vendre: 'sell', rendement: 'returns',
    annonce: 'listing', encheres: 'auctions', sorties: 'releases', voyage: 'travel', boutique: 'shop', 'boutique-3d': '3d-shop', salle: 'room',
    salles: 'social', partage: 'shared', signaler: 'report', signalements: 'reports', bulle: 'bubble', reglages: 'settings', langues: 'languages',
    testeur: 'tester', gratuit: 'free', confidentialite: 'privacy', etats: 'conditions', soin: 'care', montre: 'show',
  };
  // Deuxième mot, écran par écran : ailleurs, c'est le nom d'une carte, d'un membre ou d'un dossier, on n'y touche pas
  const SUITE = {
    classeurs: { nouveau: 'new', modifier: 'edit' }, mondeck: { nouveau: 'new' }, lives: { annoncer: 'announce' }, salles: { moi: 'me' },
    quiz: { partie: 'play', resultat: 'result' }, voyage: { ville: 'city' }, centrage: { traits: 'lines' },
    sport: { ajout: 'add', modifier: 'edit', carte: 'card' }, confidentialite: { regles: 'rules', ecrire: 'contact', testeur: 'tester' },
    style: { sombre: 'dark' },
  };
  const CLES = { carte: 'card', compte: 'account', lien: 'link', texte: 'text', titre: 'title' }; // après le « ? »
  const VALEURS = { compte: { creer: 'create', connecter: 'login' }, t: { scelles: 'sealed', illustrateurs: 'illustrators' } };
  const envers = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])), chaque = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  const VERS_EN = [ECRANS, SUITE, CLES, VALEURS], VERS_FR = [envers(ECRANS), chaque(SUITE, envers), envers(CLES), chaque(VALEURS, envers)];
  const a = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : k, sous = (o, k) => a(o, k) === k ? null : o[k];
  function passe(h, [mots, suites, cles, valeurs], versFr) {
    if (!/^#\/./.test(h = String(h == null ? '' : h))) return h;
    const i = h.indexOf('?'), p = (i < 0 ? h : h.slice(0, i)).split('/'), fr = a(VERS_FR[0], p[1]);
    p[1] = versFr ? fr : a(mots, p[1]);
    if (p[2]) p[2] = a(sous(suites, fr), p[2]);
    if (p[3] && fr === 'classeurs') p[3] = a(sous(suites, fr), p[3]); // #/classeurs/<id>/modifier
    if (i < 0) return p.join('/');
    return p.join('/') + '?' + h.slice(i + 1).split('&').map(x => {
      const e = x.indexOf('='), k = e < 0 ? x : x.slice(0, e), kf = a(VERS_FR[2], k), val = e < 0 ? '' : x.slice(e + 1);
      return (versFr ? kf : a(cles, k)) + (e < 0 ? '' : '=' + a(sous(valeurs, kf), val));
    }).join('&');
  }
  const fin = (u, f) => { const s = String(u), i = s.indexOf('#'); return i < 0 ? s : s.slice(0, i) + f(s.slice(i)); };
  const fr = h => passe(h, VERS_FR, true), en = h => passe(h, VERS_EN, false);
  const ADR = window.ADR = {
    get hash() { return fr(location.hash); },
    set hash(h) { h = String(h); location.hash = en(h[0] === '#' ? h : '#' + h); },
    fr: u => fin(u, fr), // adresse entière ou « #/… », comme le code la connaît
    en: u => fin(u, en), // la même, comme on la montre et la partage
  };
  // L'adresse s'écrit toujours en anglais, d'où qu'elle vienne
  for (const k of ['pushState', 'replaceState']) { const f = history[k]; history[k] = function (s, t, u) { return u == null ? f.call(this, s, t) : f.call(this, s, t, ADR.en(u)); }; }
  const range = () => { const h = location.hash, x = en(h); if (x !== h) history.replaceState(history.state, '', x); };
  range(); addEventListener('hashchange', range); // premier inscrit : les écrans lisent l'adresse après lui
  // Un lien touché : son adresse passe en anglais juste le temps que le navigateur la suive ou la copie (le code lit toujours le français)
  const lien = e => {
    const l = !e.defaultPrevented && e.target && e.target.closest && e.target.closest('a[href^="#/"]'); if (!l) return;
    const h = l.getAttribute('href'), x = en(h); if (x === h) return;
    l.setAttribute('href', x); setTimeout(() => { if (l.getAttribute('href') === x) l.setAttribute('href', h); }, 0);
  };
  for (const k of ['click', 'auxclick', 'contextmenu']) addEventListener(k, lien);
})();
