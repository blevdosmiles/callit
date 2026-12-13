/* CallIt! · « Mes classeurs » dans Ma collection (12/12/2026, demande de Jérémie : « mes classeurs là où il y avait mes decks »).
   Les classeurs que l'on se fait soi-même (nom, couleur, format 2×2, 3×3 ou 4×3, cartes de sa collection) existaient
   seulement dans la salle 3D. Ici, ils s'ouvrent à plat, page par page, sans passer par la salle :
   - #/classeurs : la liste, « + Nouveau classeur » ;
   - #/classeurs/<id> : les pages du classeur (flèches ou glisser du doigt), toucher une carte ouvre sa fiche ;
   - #/classeurs/nouveau et #/classeurs/<id>/modifier : nom, couleur, format, choix des cartes, supprimer.
   Les classeurs restent au même endroit que ceux de la salle (clé locale callit-salle-3d-appli[-jeu], champ mesClasseurs) :
   un classeur fait ici est dans la salle, et inversement. Mêmes limites que la salle : 21 classeurs, 1 000 cartes, nom de 28 lettres.
   Les cartes « k:<clé> » sont des cartes qu'on n'a pas encore (« à trouver ») : pâlies avec « Tu l'as ? », et rangées dans
   Mes envies (13/12/2026, choix de Jérémie « liés à la collection » : « Je l'ai » ajoute la carte à Ma collection,
   « Je ne l'ai pas » la met dans Mes envies). Une poche vide est notée « - » (scan d'un vrai classeur, case sautée).
   « Idées » : 3 idées tirées de la page (set, illustrateur, Pokémon, type, rareté), jamais une liste sans fin.
   En haut de la liste : une seule idée tirée de toute la collection, « Pas maintenant » la retire pour de bon. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const MAX = 21, MAX_CARTES = 1000;
  const FORMATS = { '2x2': [2, 2], '3x3': [3, 3], '4x3': [4, 3] };
  const COULEURS = [['#1b1c20', 'Noir'], ['#24406e', 'Bleu'], ['#8e2b2b', 'Rouge'], ['#1f4a3a', 'Vert'], ['#42306a', 'Violet'], ['#a4456b', 'Rose'], ['#575a61', 'Gris']];
  const cle = () => 'callit-salle-3d-appli' + (GAME && GAME !== 'pkm' ? '-' + GAME : '');
  const T = (s, ...a) => F(s, ...a);

  /* ---------- Lecture et écriture (même forme que la salle) ---------- */
  function lire() {
    let e = {};
    try { e = JSON.parse(localStorage.getItem(cle()) || '{}') || {}; } catch (er) { e = {}; }
    const vus = new Set();
    const liste = (Array.isArray(e.mesClasseurs) ? e.mesClasseurs : [])
      .filter(n => n && typeof n.id === 'string' && /^m[0-9a-z]{1,16}$/.test(n.id) && !vus.has(n.id) && vus.add(n.id)).slice(0, MAX)
      .map(n => ({ id: n.id, nom: String(n.nom || '').slice(0, 28), couleur: /^#[0-9a-f]{6}$/i.test(n.couleur) ? n.couleur : '#1b1c20', format: FORMATS[n.format] ? n.format : '3x3',
        cartes: (Array.isArray(n.cartes) ? n.cartes : []).filter(s => typeof s === 'string' && s.length < 80).slice(0, MAX_CARTES) }));
    return { brut: e, liste };
  }
  function ecrire(liste) {
    const { brut } = lire();
    brut.mesClasseurs = liste;
    // un classeur supprimé ne reste pas posé sur la table basse de la salle
    if (brut.classeur && /^m/.test(brut.classeur.nom || '') && !liste.some(x => x.id === brut.classeur.nom)) brut.classeur = null;
    try { localStorage.setItem(cle(), JSON.stringify(brut)); return true; } catch (er) { toast(tr('Enregistrement impossible sur cet appareil.')); return false; }
  }

  /* ---------- Les cartes ---------- */
  const parId = () => new Map(collection.map(it => [String(it.id), it]));
  // une case : { c (carte de la base), it (mon exemplaire) ou envie (ajoutée dans la salle sans l'avoir) }
  function carte(id, m, hors) {
    if (id.startsWith('k:')) { const c = BYKEY.get(id.slice(2)); if (c) return { c, envie: true }; const h = hors[id]; return h ? { nom: h[0], envie: true } : null; }
    const it = m.get(id); if (!it) return null;
    const c = BYKEY.get(it.key);
    return c ? { c, it } : null;
  }
  // les poches dans l'ordre ; null = poche vide (« - »), les cartes inconnues sont sautées
  const cases = (cl, m, hors) => cl.cartes.map(id => id === '-' ? null : (carte(id, m, hors) || undefined)).filter(x => x !== undefined);
  const nbCartes = cs => cs.filter(Boolean).length;
  const nbTrouver = cs => cs.filter(x => x && x.envie).length;
  const today = () => new Date().toISOString().slice(0, 10);
  // Ma collection et Mes envies (fonctions et listes d'app.js)
  function nouvelExemplaire(c) {
    const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: c.key, lang: prefLang(c), cond: 'NM', rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: today(), note: '' };
    collection.push(it); return it;
  }
  function ajouterEnvie(key) {
    if (wished(key)) return false;
    const f = wish.folders.find(x => x.id === lastFolder) || wish.folders[0];
    wish.items.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: today() });
    return true;
  }
  function retirerEnvie(key) { const it = wished(key); if (!it) return false; wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); return true; }
  // un exemplaire de cette carte, dans ma collection, qui n'est pas déjà dans ce classeur
  const exemplaireLibre = (key, dans) => collection.find(it => it.key === key && !dans.includes(String(it.id)));
  const nbLabel = n => n === 1 ? T('1 carte') : T('{0} cartes', n);
  const fmtLabel = f => f.replace('x', '×');

  // la ligne « Couverture » du formulaire : pixel art et/ou photo telle quelle (le dessin se pose sur la photo)
  function couvRang() {
    const d = ed.dessin, px = !!(d && CallItDessin.image(d)), ph = !!(d && d.photo);
    const dessinBtn = `<button type="button" class="btn small" data-mc="dessin">${esc(T(px ? 'Modifier le dessin' : ph ? 'Dessiner dessus' : 'Dessiner en pixel art'))}</button>`;
    const photoBtn = `<label class="btn small mc-photo">${esc(T(ph ? 'Changer de photo' : 'Mettre une photo'))}<input type="file" accept="image/*" data-mc-photo></label>`;
    const fin = d ? `<button type="button" class="iconbtn mc-partage" data-mc="partager" aria-label="${esc(T('Partager la couverture'))}" title="${esc(T('Partager la couverture'))}">${icon('share')}</button><button type="button" class="mc-lien-suppr" data-mc="sansdessin">${esc(T(px && ph ? 'Tout retirer' : 'Retirer'))}</button>` : '';
    return `<div class="mc-rang"><span class="mc-lab">${esc(T('Couverture'))}</span>${dessinBtn}${photoBtn}${fin}</div>`;
  }

  // la couverture : son dessin en pixel art s'il y en a un (classeurs-dessin.js), sinon sa première carte en fenêtre
  const dessinDe = cl => (cl.dessin !== undefined ? cl.dessin : (window.CallItDessin && cl.id ? CallItDessin.lire(cl.id) : null));
  function couverture(cl, x) {
    const d = dessinDe(cl), u = d && CallItDessin.image(d), ph = d && d.photo;
    if (u || ph) return `<span class="mc-cover a-dessin" style="--cl:${esc(cl.couleur)}" aria-hidden="true">${ph ? `<img class="mc-cover-ph" src="${ph}" alt="">` : ''}${u ? `<img class="mc-cover-px" src="${u}" alt="">` : ''}</span>`;
    const im = x && x.c ? cimg(x.c, { it: x.it }) : '';
    return `<span class="mc-cover" style="--cl:${esc(cl.couleur)}" aria-hidden="true">${im ? `<span class="mc-cover-im">${im}</span>` : ''}</span>`;
  }

  /* ---------- Écrans ---------- */
  const entete = (titre, action) => `<div class="top">${backBtn('#/classeurs')}<h1 class="title">${esc(titre)}</h1>${action || ''}</div>`;

  function vueListe() {
    const { liste, brut } = lire(), m = parId(), hors = brut.hors || {};
    const head = `<div class="top"><h1 class="title">${esc(T('Ma collection'))}</h1></div>${colTabs('classeurs')}`;
    const salle = window.CallItSalle && CallItSalle.dispo() ? `<a class="mc-salle small" href="#/salle">${esc(T('Aussi dans ta salle 3D'))}</a>` : '';
    if (!collection.length && !liste.length && !wish.items.length) {
      return head + videRiche({ demo: 'classeurs', titre: esc(T('Range tes cartes en classeurs')), texte: esc(T('Choisis un format (2×2, 3×3, 4×3), une couleur, et place tes cartes page par page, comme dans un vrai classeur.')),
        actions: [['#/scanner', esc(T('Scanner ma première carte')), true], ['#/recherche', esc(T('Chercher une carte'))]] }) + tabs('collection');
    }
    const scan = liste.length < MAX && PKM && window.CallItScanAlbum && CallItScanAlbum.classeur ? `<button type="button" class="btn primary" data-mc="scan-nouveau">${esc(T('Scanner un classeur'))}</button>` : '';
    const nouveau = liste.length < MAX ? `${scan}<a class="btn${scan ? '' : ' primary'}" href="#/classeurs/nouveau">+ ${esc(T('Nouveau classeur'))}</a>` : `<span class="small">${esc(T('21 classeurs au plus.'))}</span>`;
    if (!liste.length) {
      return head + `<div class="pad mc-vide"><p>${esc(T('Range tes cartes comme dans un vrai classeur : un nom, une couleur et des pages de 4, 9 ou 12 cartes.'))}</p><div class="mc-actions">${nouveau}${salle}</div></div>` + tabs('collection');
    }
    const lignes = liste.map(cl => {
      const cs = cases(cl, m, hors), [co, ra] = FORMATS[cl.format], pages = Math.max(1, Math.ceil(cs.length / (co * ra))), nt = nbTrouver(cs);
      return `<a class="mc-ligne" href="#/classeurs/${esc(cl.id)}">${couverture(cl, cs.find(x => x && x.c))}<span class="mc-txt"><b>${esc(cl.nom || T('Mon classeur'))}</b><span class="small">${esc(nbLabel(nbCartes(cs)))} · ${esc(fmtLabel(cl.format))} · ${esc(pages === 1 ? T('1 page') : T('{0} pages', pages))}${nt ? ' · ' + esc(T('{0} à trouver', nt)) : ''}</span></span><span class="mc-chev" aria-hidden="true">›</span></a>`;
    }).join('');
    return head + `<div class="pad mc-actions">${nouveau}${salle}</div>${ideeHtml()}<div class="pad"><div class="mc-liste">${lignes}</div></div>` + tabs('collection');
  }

  let page = 0, pageDe = '';
  function vueClasseur(id) {
    const { liste, brut } = lire(), cl = liste.find(x => x.id === id);
    if (!cl) return entete(T('Mes classeurs')) + impasse(esc(T('Ce classeur n’existe plus.')), [['#/classeurs', 'Mes classeurs']]) + tabs('collection');
    const cs = cases(cl, parId(), brut.hors || {}), [co, ra] = FORMATS[cl.format], par = co * ra, pages = Math.max(1, Math.ceil(cs.length / par));
    if (pageDe !== id) { page = 0; pageDe = id; }
    page = Math.min(Math.max(0, page), pages - 1);
    const partage = cs.length || dessinDe(cl) ? `<button class="iconbtn mc-partage" data-mc="menu-partage" data-mcpid="${esc(cl.id)}" aria-label="${esc(T('Partager'))}" title="${esc(T('Partager'))}">${icon('share')}</button>` : '';
    const idees = PKM && cs.some(Boolean) ? `<button type="button" class="btn small" data-mc="idees">${esc(T('Idées pour cette page'))}</button>` : '';
    const modif = `<span class="mc-tete-actions">${partage}<a class="btn small" href="#/classeurs/${esc(cl.id)}/modifier">${esc(T('Modifier'))}</a></span>`;
    const tu = `<span class="mc-tu">${esc(T('Tu l’as ?'))}</span>`;
    const poche = (x, i) => {
      if (!x) return '<span class="mc-poche vide"></span>';
      if (!x.c) return `<span class="mc-poche envie"><span class="mc-nom">${esc(x.nom)}</span></span>`;
      if (x.envie) return `<button type="button" class="mc-poche envie" data-mc="trou" data-mci="${i}" aria-label="${esc(T('{0}, à trouver', cardName(x.c)))}">${cimg(x.c)}${tu}</button>`;
      return `<a class="mc-poche" href="#/carte/${esc(x.c.key)}" aria-label="${esc(cardName(x.c))}">${cimg(x.c, { it: x.it })}</a>`;
    };
    const feuille = Array.from({ length: par }, (_, i) => poche(cs[page * par + i], page * par + i)).join('');
    const nav = pages > 1 ? `<div class="mc-nav"><button class="iconbtn" data-mc="prec" aria-label="${esc(T('Page précédente'))}"${page ? '' : ' disabled'}>‹</button><span>${esc(T('Page {0} sur {1}', page + 1, pages))}</span><button class="iconbtn" data-mc="suiv" aria-label="${esc(T('Page suivante'))}"${page < pages - 1 ? '' : ' disabled'}>›</button></div>` : '';
    const vide = !cs.length ? `<p class="small mc-note">${esc(T('Ce classeur est vide. Touche « Modifier » pour choisir ses cartes.'))}</p>` : '';
    const nt = nbTrouver(cs);
    const scan = PKM && window.CallItScanAlbum && CallItScanAlbum.classeur ? `<button type="button" class="mc-lien" data-mc="scan-suite">${esc(T(cs.length ? 'Scanner la suite de ce classeur' : 'Scanner ce classeur'))}</button>` : '';
    return entete(cl.nom || T('Mon classeur'), modif)
      + `<div class="pad"><div class="mc-ouvert" style="--ar:${(co * 63 / (ra * 88)).toFixed(3)}"><div class="mc-sous"><span>${esc(nbLabel(nbCartes(cs)))} · ${esc(fmtLabel(cl.format))}${nt ? ' · ' + esc(T('{0} à trouver', nt)) : ''}</span>${nav}</div><div class="mc-classeur" style="--cl:${esc(cl.couleur)}" data-mc-glisse><div class="mc-page f${cl.format}">${feuille}</div></div>${vide}${idees || scan ? `<div class="mc-bas">${idees}${scan}</div>` : ''}</div></div>` + tabs('collection');
  }

  /* L'éditeur : un brouillon, enregistré seulement avec le bouton du bas */
  let ed = null, edQ = '', edConf = false, edSrc = 'mes';
  function brouillon(id) {
    if (ed && ed.pour === (id || 'nouveau')) return ed;
    const cl = id && lire().liste.find(x => x.id === id);
    edQ = ''; edConf = false; edSrc = 'mes';
    ed = cl ? { pour: id, id, nom: cl.nom, couleur: cl.couleur, format: cl.format, cartes: cl.cartes.slice(), dessin: window.CallItDessin ? CallItDessin.lire(id) : null }
      : { pour: 'nouveau', id: '', nom: '', couleur: COULEURS[0][0], format: '3x3', cartes: [], dessin: null };
    return ed;
  }
  // Les cartes qu'on peut poser : les miennes (id d'exemplaire), mes envies et toute la base (« k:<clé> » = à trouver ;
  // « n:<clé> » = je l'ai, ajoutée à ma collection à l'enregistrement)
  const SOURCES = [['mes', 'Mes cartes'], ['envies', 'Mes envies'], ['toutes', 'Toutes']];
  function placeDe(key) { // la place de cette carte dans le brouillon, quelle que soit sa forme
    for (let i = 0; i < ed.cartes.length; i++) {
      const id = ed.cartes[i];
      if (id === 'k:' + key || id === 'n:' + key) return i;
      if (!/^[kn]:|^-$/.test(id)) { const it = collection.find(x => String(x.id) === id); if (it && it.key === key) return i; }
    }
    return -1;
  }
  function ligneCle(c) {
    const i = placeDe(c.key), id = i >= 0 ? ed.cartes[i] : '', n = i >= 0 ? ed.cartes.slice(0, i + 1).filter(x => x !== '-').length : 0;
    const a = id && /^[kn]:/.test(id) ? id[0] : id ? 'moi' : (collection.some(x => x.key === c.key) ? 'moi' : '');
    const tog = id && /^[kn]:/.test(id) ? `<button type="button" class="mc-tog${a === 'n' ? ' on' : ''}" data-mct="${esc(c.key)}" aria-pressed="${a === 'n'}">${esc(T(a === 'n' ? 'Je l’ai' : 'À trouver'))}</button>` : '';
    const etat = !id && a === 'moi' ? `<span class="small mc-amoi">${esc(T('dans ta collection'))}</span>` : '';
    return `<div class="mc-ch-w"><button type="button" class="mc-choix${n ? ' on' : ''}" data-mck="${esc(c.key)}" aria-pressed="${!!n}"><span class="mc-vign">${cimg(c)}</span><span class="mc-txt"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span>${etat}</span><span class="mc-num">${n || ''}</span></button>${tog}</div>`;
  }
  function choixHtml() {
    const q = norm(edQ.trim());
    if (edSrc === 'envies') {
      const l = wish.items.map(x => BYKEY.get(x.key)).filter(Boolean).filter(c => !q || norm(cardName(c) + ' ' + setName(c.set) + ' ' + c.num).includes(q)).slice(0, 300);
      if (!l.length) return `<p class="small mc-note">${esc(T(wish.items.length ? 'Aucune envie ne correspond.' : 'Tes envies apparaîtront ici. Touche le cœur sur une carte pour l’ajouter.'))}</p>`;
      return l.map(ligneCle).join('');
    }
    if (edSrc === 'toutes') {
      if (!q) return `<p class="small mc-note">${esc(T('Cherche une carte parmi toutes celles du jeu, même celles que tu n’as pas.'))}</p>`;
      const l = (searchCards(new URLSearchParams({ q: edQ.trim() })) || []).filter(c => !c.x).slice(0, 120);
      if (!l.length) return `<p class="small mc-note">${esc(T('Aucune carte ne correspond.'))}</p>`;
      return l.map(ligneCle).join('') + (l.length === 120 ? `<p class="small mc-note">${esc(T('Précise ta recherche pour voir les autres.'))}</p>` : '');
    }
    const items = typeof vtItems === 'function' ? vtItems() : [];
    const pos = new Map(); let k = 0; ed.cartes.forEach(id => { if (id !== '-') pos.set(id, ++k); });
    const l = items.filter(x => !q || norm(cardName(x.c) + ' ' + setName(x.c.set) + ' ' + x.c.num).includes(q)).slice(0, 300);
    if (!l.length) return `<p class="small mc-note">${esc(items.length ? T('Aucune carte de ta collection ne correspond.') : T('Ta collection est vide : choisis dans « Mes envies » ou « Toutes ».'))}</p>`;
    return l.map(x => { const id = String(x.it.id), n = pos.get(id); return `<button type="button" class="mc-choix${n ? ' on' : ''}" data-mcid="${esc(id)}" aria-pressed="${!!n}"><span class="mc-vign">${cimg(x.c, { it: x.it })}</span><span class="mc-txt"><b>${esc(cardName(x.c))}</b><span class="small">${esc(setName(x.c.set))} · ${esc(numLabel(x.c))}</span></span><span class="mc-num">${n || ''}</span></button>`; }).join('')
      + (l.length === 300 ? `<p class="small mc-note">${esc(T('Cherche une carte pour voir les autres.'))}</p>` : '');
  }
  const piedTxt = () => { const n = ed.cartes.filter(x => x !== '-').length, t = ed.cartes.filter(x => x.startsWith('k:')).length; return nbLabel(n) + (t ? ' · ' + T('{0} à trouver', t) : ''); };
  function vueEditeur(id) {
    if (id && !lire().liste.some(x => x.id === id)) return vueClasseur(id);
    if (!id && lire().liste.length >= MAX) return entete(T('Nouveau classeur')) + impasse(esc(T('21 classeurs au plus.')), [['#/classeurs', 'Mes classeurs']]) + tabs('collection');
    brouillon(id);
    const fmt = Object.keys(FORMATS).map(f => `<button type="button" data-mcf="${f}" aria-pressed="${ed.format === f}">${fmtLabel(f)}</button>`).join('');
    const par = FORMATS[ed.format][0] * FORMATS[ed.format][1];
    const suppr = id ? (edConf
      ? `<div class="mc-conf"><span>${esc(T('Supprimer ce classeur ? Tes cartes restent dans ta collection.'))}</span><button type="button" class="btn small" data-mc="non">${esc(T('Annuler'))}</button><button type="button" class="btn small mc-rouge" data-mc="oui">${esc(T('Supprimer'))}</button></div>`
      : `<button type="button" class="mc-lien-suppr" data-mc="suppr">${esc(T('Supprimer ce classeur'))}</button>`) : '';
    return `<div class="top">${backBtn(id ? '#/classeurs/' + id : '#/classeurs')}<h1 class="title">${esc(T(id ? 'Modifier le classeur' : 'Nouveau classeur'))}</h1></div>
      <div class="pad mc-form">
        <div class="mc-champ-ligne">${couverture(ed, null)}<label class="mc-champ"><span class="sr">${esc(T('Nom du classeur'))}</span><input id="mc-nom" class="fld" maxlength="28" autocomplete="off" placeholder="${esc(T('Nom du classeur'))}" value="${esc(ed.nom)}"></label></div>
        <div class="mc-rang"><span class="mc-lab">${esc(T('Couleur'))}</span><div class="mc-teintes">${COULEURS.map(([c, n]) => `<button type="button" class="mc-teinte" data-mcc="${c}" style="--c:${c}" aria-label="${esc(T(n))}" title="${esc(T(n))}" aria-pressed="${ed.couleur === c}"></button>`).join('')}</div></div>
        ${window.CallItDessin ? couvRang() : ''}
        <div class="mc-rang"><span class="mc-lab">${esc(T('Format'))}</span><div class="face mc-fmt" role="group">${fmt}</div><span class="small mc-par">${esc(T('{0} cartes par page', par))}</span></div>
        <div class="mc-cartes-tete"><b>${esc(T('Choisir les cartes'))}</b><span class="small">${esc(T('dans l’ordre où tu les touches'))}</span></div>
        <div class="face mc-src" role="group" aria-label="${esc(T('Choisir dans'))}">${SOURCES.map(([k, l]) => `<button type="button" data-mcs="${k}" aria-pressed="${edSrc === k}">${esc(T(l))}</button>`).join('')}</div>
        <label class="ce-q mc-q"><span class="sr">${esc(T('Chercher une carte'))}</span>${typeof icon === 'function' ? icon('search', 18) : ''}<input id="mc-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(T(edSrc === 'toutes' ? 'Chercher une carte du jeu…' : 'Chercher…'))}" value="${esc(edQ)}"></label>
        <div class="mc-choix-liste" id="mc-choix">${choixHtml()}</div>
        ${suppr}
      </div>
      <div class="mc-pied"><span id="mc-pied-txt">${esc(piedTxt())}</span><button type="button" class="btn primary" data-mc="ok">${esc(T(id ? 'Enregistrer' : 'Créer le classeur'))}</button></div>`;
  }

  function view(a, b) {
    if (!a) return vueListe();
    if (a === 'nouveau') return vueEditeur('');
    if (b === 'modifier') return vueEditeur(a);
    return vueClasseur(a);
  }
  window.CallItClasseurs = { view };

  /* ---------- Partager le classeur : dans le Social (couverture + pages en images) ou l'image de la couverture ---------- */
  // une page en image 1080×1350 : bord de la couleur du classeur, page claire, cartes dans leurs pochettes
  async function imagePage(cl, liste, n) {
    const [co, ra] = FORMATS[cl.format], par = co * ra, c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    x.fillStyle = '#18181b'; x.fillRect(0, 0, 1080, 1350);
    const pw = 960, cw0 = (pw - 60 - (co - 1) * 16) / co, ch0 = cw0 * 88 / 63, ph = Math.min(1180, ra * ch0 + (ra - 1) * 16 + 60);
    const px = (1080 - pw) / 2, py = (1350 - ph) / 2 - 20;
    x.fillStyle = cl.couleur; x.beginPath(); x.roundRect(px - 18, py - 18, pw + 36, ph + 36, 28); x.fill();
    x.fillStyle = '#f4f4f1'; x.beginPath(); x.roundRect(px, py, pw, ph, 14); x.fill();
    const cw = Math.min(cw0, (ph - 60 - (ra - 1) * 16) / ra * 63 / 88), chh = cw * 88 / 63, gx = px + (pw - co * cw - (co - 1) * 16) / 2, gy = py + (ph - ra * chh - (ra - 1) * 16) / 2;
    const cases = liste.slice(n * par, n * par + par);
    await Promise.all(Array.from({ length: par }, async (_, i) => {
      const X = gx + (i % co) * (cw + 16), Y = gy + Math.floor(i / co) * (chh + 16), it = cases[i];
      x.fillStyle = 'rgba(0,0,0,.06)'; x.beginPath(); x.roundRect(X, Y, cw, chh, 10); x.fill();
      if (!it || !it.c) return;
      const l = (typeof imgOrder === 'function' ? imgOrder(it.c, it.it ? it.it.lang || prefLang(it.c) : prefLang(it.c)) : [])[0];
      const im = l ? await CallItDessin.lireImage(imgUrl(it.c, l, par > 4 ? 'low' : 'high')) : null;
      if (im) { x.save(); x.beginPath(); x.roundRect(X, Y, cw, chh, 10); x.clip(); x.globalAlpha = it.envie ? .5 : 1; x.drawImage(im, X, Y, cw, chh); x.restore(); }
      else { x.fillStyle = '#5c5c56'; x.font = '500 22px Geist, sans-serif'; x.textAlign = 'center'; x.fillText(cardName(it.c).slice(0, 18), X + cw / 2, Y + chh / 2, cw - 12); }
    }));
    x.textAlign = 'center'; x.fillStyle = '#a3a39b'; x.font = '500 30px Geist, sans-serif';
    x.fillText(T('{0} · page {1}', cl.nom || T('Mon classeur'), n + 1), 540, 1320, 980);
    return new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
  }
  async function publierSocial(cl) {
    if (!window.CallItSocial || !CallItSocial.publierClasseur) return;
    toast(tr('Préparation des images…'));
    const { brut } = lire(), cs = cases(cl, parId(), brut.hors || {}), d = dessinDe(cl), [co, ra] = FORMATS[cl.format];
    const photos = [];
    if (d) photos.push(await CallItDessin.imagePartage(d, cl.nom || T('Mon classeur'), cl.couleur));
    const pages = Math.min(8 - photos.length, Math.ceil(cs.length / (co * ra)));
    for (let n = 0; n < pages; n++) photos.push(await imagePage(cl, cs, n));
    CallItSocial.publierClasseur(photos.filter(Boolean), cl.nom || T('Mon classeur'));
  }
  function menuPartage(cl) {
    const social = !!(window.CallItSocial && CallItSocial.publierClasseur), img = !!dessinDe(cl);
    if (social && !img) return publierSocial(cl);
    if (!social) return img && CallItDessin.partager(dessinDe(cl), cl.nom || T('Mon classeur'), cl.couleur);
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(T('Partager mon classeur'))}</b>
      <button class="btn full between" value="social"><span>${esc(T('Dans le Social'))}</span><span class="small">${esc(T('la couverture et les pages'))}</span></button>
      <button class="btn full between" value="image"><span>${esc(T('Image de la couverture'))}</span><span class="small">${esc(T('à enregistrer'))}</span></button>
      <button class="btn" value="cancel">${esc(T('Annuler'))}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'social') publierSocial(cl); else if (v === 'image') CallItDessin.partager(dessinDe(cl), cl.nom || T('Mon classeur'), cl.couleur); });
    d.showModal();
  }
  window.CallItClasseurs.imagePage = imagePage;

  /* ---------- Une carte à trouver : « Tu l'as ? » ---------- */
  function jeLai(clId, i) {
    const l = lire().liste, cl = l.find(x => x.id === clId), id = cl && cl.cartes[i];
    if (!id || !id.startsWith('k:')) return;
    const c = BYKEY.get(id.slice(2)); if (!c) return;
    const it = exemplaireLibre(c.key, cl.cartes) || nouvelExemplaire(c);
    cl.cartes[i] = String(it.id);
    saveCol(); recordHistory(); if (retirerEnvie(c.key)) saveWish();
    if (ecrire(l)) { render(); toast(F('{0} : ajoutée à ta collection', cardName(c))); }
  }
  function feuilleTrou(cl, i) {
    const id = cl.cartes[i], c = id && id.startsWith('k:') && BYKEY.get(id.slice(2)); if (!c) return;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in mc-trou" method="dialog"><div class="mc-trou-c"><span class="mc-trou-im">${cimg(c)}</span><span><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span><span class="small">${esc(T('Pas encore dans ta collection'))}</span></span></div>
      <div class="mc-trou-b"><button class="btn" value="jelai">${esc(T('Je l’ai'))}</button><button class="btn" value="changer">${esc(T('Changer de carte'))}</button><button class="btn primary" value="offres">${esc(T('Voir les offres'))}</button></div>
      <div class="small">${esc(T('Offres eBay puis Cardmarket, liens partenaires.'))}</div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const v = d.returnValue; d.remove();
      if (v === 'jelai') jeLai(cl.id, i);
      else if (v === 'offres' && typeof openCmSheet === 'function') openCmSheet(c.key);
      else if (v === 'changer') { brouillon(cl.id); ed.cartes[i] = '-'; ed.remplace = i; edSrc = 'toutes'; edQ = cardName(c); location.hash = '#/classeurs/' + cl.id + '/modifier'; }
    });
    d.showModal();
  }

  /* ---------- Idées : 3 pistes tirées des cartes de la page (Jérémie, 12/12/2026 : « pas des trucs à l'infini ») ----------
     Chaque piste a une force (part des cartes de la page qui la partagent) ; on ne garde que les nettes, 3 au plus.
     Les cartes proposées : d'abord les miennes, puis les autres (à trouver). Les décors (eau, forêt…) viendront avec
     les thèmes calculés sur les images (fil « Ranger les classeurs par couleur »), pas encore dans l'appli. */
  const TYPES = { Grass: 'Plante', Fire: 'Feu', Psychic: 'Psy', Water: 'Eau', Colorless: 'Incolore', Lightning: 'Électrique', Fighting: 'Combat', Metal: 'Métal', Dragon: 'Dragon', Darkness: 'Obscurité', Fairy: 'Fée' };
  const PLEINES = /illustration|special art|alternate|full art|secret|hyper|ultra/i;
  function pistes(cs, dans, place) {
    const xs = cs.filter(x => x && x.c), n = xs.length; if (!n) return [];
    const compte = f => { const m = new Map(); for (const x of xs) { const k = f(x.c); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
    const dejaCles = new Set(dans.map(id => id.startsWith('k:') ? id.slice(2) : ((collection.find(it => String(it.id) === id) || {}).key)).filter(Boolean));
    const mesCles = new Set(collection.map(it => it.key));
    const choisir = (test, ordre) => {
      const pool = CARDS.filter(c => !c.x && !dejaCles.has(c.key) && test(c));
      pool.sort((a, b) => (mesCles.has(b.key) - mesCles.has(a.key)) || ordre(a, b));
      const vus = new Set(), r = [];
      for (const c of pool) { if (vus.has(c.key)) continue; vus.add(c.key); r.push(c); if (r.length >= place) break; }
      return r;
    };
    const out = [];
    const [set, ns] = compte(c => c.s);
    if (ns >= 2 && ns / n >= .6) {
      const s0 = xs.find(x => x.c.s === set).c, num = c => parseInt(c.numN, 10) || 0, nums = xs.filter(x => x.c.s === set).map(x => num(x.c)), haut = Math.max(...nums);
      const memeRar = new Set(xs.filter(x => x.c.s === set).map(x => x.c.r));
      out.push({ f: ns / n + .05, titre: T('Tu complètes {0} ?', setName(s0.set)), pq: T('{0} de tes {1} cartes viennent de ce set.', ns, n), bouton: 'Oui, c’est ça',
        cartes: choisir(c => c.s === set && memeRar.has(c.r), (a, b) => Math.abs(num(a) - haut) - Math.abs(num(b) - haut) || num(a) - num(b)) });
    }
    const [ill, ni] = compte(c => DB.ills[c.i] && !/^(n\/a|none|unknown)$/i.test(DB.ills[c.i]) ? c.i : null);
    if (ni >= 2) out.push({ f: ni / n, titre: T('{0} revient sur ta page', illClean(DB.ills[ill])), pq: T('{0} de tes cartes sont de cet illustrateur.', ni), cartes: choisir(c => c.i === ill, (a, b) => venteP(b) - venteP(a)) });
    const [dex, nd] = compte(c => c.dex || null);
    if (nd >= 2) { const c0 = xs.find(x => x.c.dex === dex).c; out.push({ f: nd / n, titre: T('Une page de {0} ?', cardName(c0)), pq: T('{0} de tes cartes montrent ce Pokémon.', nd), cartes: choisir(c => c.dex === dex, (a, b) => (b.set.date || '').localeCompare(a.set.date || '')) }); }
    const [typ, nt] = compte(c => c.t != null && DB.types ? DB.types[c.t] : null), plein = xs.filter(x => PLEINES.test(rar(x.c))).length / n >= .6;
    if (nt >= 3 && nt / n >= .7 && TYPES[typ]) out.push({ f: nt / n - .1, titre: T('Surtout des cartes {0}', T(TYPES[typ])), pq: T(plein ? 'Les mêmes couleurs, en pleines illustrations.' : 'Pour garder les mêmes couleurs sur la page.'), cartes: choisir(c => c.t != null && DB.types[c.t] === typ && (!plein || PLEINES.test(rar(c))), (a, b) => (b.set.date || '').localeCompare(a.set.date || '')) });
    else if (plein && n >= 3) out.push({ f: .5, titre: T('Une page de pleines illustrations'), pq: T('La plupart de tes cartes ici en sont.'), cartes: choisir(c => PLEINES.test(rar(c)), (a, b) => venteP(b) - venteP(a)) });
    let res = out.filter(o => o.cartes.length).sort((a, b) => b.f - a.f).slice(0, 3);
    if (!res.length) { // aucun point commun net : autour de la carte la plus forte de la page
      const top = xs.slice().sort((a, b) => venteP(b.c) - venteP(a.c))[0].c;
      res = [{ titre: T('Autour de {0}', cardName(top)), pq: T('Ta carte la plus forte de la page, et d’autres versions du même Pokémon.'), cartes: choisir(c => c.dex === top.dex && c.dex, (a, b) => venteP(b) - venteP(a)) }].filter(o => o.cartes.length);
    }
    return res;
  }
  function feuilleIdees(cl) {
    const { brut } = lire(), cs = cases(cl, parId(), brut.hors || {}), [co, ra] = FORMATS[cl.format], par = co * ra;
    const p0 = page * par, libres = []; for (let i = p0; i < p0 + par; i++) if (!cs[i]) libres.push(i);
    const place = Math.max(1, libres.length || par), pageCs = cs.slice(p0, p0 + par);
    const ps = pistes(pageCs.some(Boolean) ? pageCs : cs, cl.cartes, Math.min(4, place));
    const mes = new Set(collection.map(it => it.key));
    const d = document.createElement('dialog'); d.className = 'sheet';
    const lib = libres.length ? T(libres.length === 1 ? '1 case libre' : '{0} cases libres', libres.length) : T('Page pleine : les cartes iront à la suite');
    d.innerHTML = `<form class="sheet-in mc-idees" method="dialog"><div class="mc-id-h"><b>${esc(T(ps.length > 1 ? '{0} idées pour cette page' : 'Une idée pour cette page', ps.length))}</b><span class="small">${esc(lib)}</span></div>
      ${ps.length ? ps.map((o, k) => `<div class="mc-idee"><b>${esc(o.titre)}</b><span class="small">${esc(o.pq)}</span><div class="mc-id-r">${o.cartes.map(c => `<span class="mc-id-c${mes.has(c.key) ? '' : ' pale'}" title="${esc(cardName(c))}">${cimg(c)}</span>`).join('')}<span class="mc-id-sp"></span><button class="btn${k ? '' : ' primary'}" value="${k}">${esc(T(o.bouton || 'Remplir'))}</button></div></div>`).join('')
        : `<p class="small">${esc(T('Pas d’idée nette pour cette page. Choisis toi-même dans « Modifier ».'))}</p>`}
      <div class="mc-id-pied"><button class="mc-lien" value="autre">${esc(T('Je veux autre chose'))}</button><button class="btn" value="cancel">${esc(T('Fermer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const v = d.returnValue; d.remove();
      if (v === 'autre') { brouillon(cl.id); edSrc = 'toutes'; location.hash = '#/classeurs/' + cl.id + '/modifier'; return; }
      const o = ps[+v]; if (!o) return;
      const l = lire().liste, c2 = l.find(x => x.id === cl.id); if (!c2) return;
      const trous = libres.slice(); let env = false, k = 0;
      for (const c of o.cartes) {
        const it = exemplaireLibre(c.key, c2.cartes), id = it ? String(it.id) : 'k:' + c.key;
        if (!it && ajouterEnvie(c.key)) env = true;
        if (trous.length) { const i = trous.shift(); while (c2.cartes.length < i) c2.cartes.push('-'); c2.cartes[i] = id; } else c2.cartes.push(id);
        k++;
      }
      if (env) saveWish();
      if (ecrire(l)) { render(); toast(T(k > 1 ? '{0} cartes posées' : '1 carte posée', k)); }
    });
    d.showModal();
  }

  /* ---------- Une idée tirée de toute la collection, en haut de la liste (une seule, « Pas maintenant » = plus jamais) ---------- */
  const NON = 'mcIdeesNon';
  function ideeCollection() {
    if (!PKM) return null;
    let non = []; try { non = JSON.parse(localStorage.getItem(NON) || '[]'); } catch (e) { non = []; }
    const t = +(localStorage.getItem(NON + 'T') || 0); if (Date.now() - t < 3 * 864e5) return null; // une idée tous les quelques jours
    const xs = (typeof vtItems === 'function' ? vtItems() : []), classes = new Set(lire().liste.flatMap(cl => cl.cartes));
    const libres = xs.filter(x => !classes.has(String(x.it.id)));
    const groupes = [];
    const par = (f, seuil, titre) => { const m = new Map(); for (const x of libres) { const k = f(x.c); if (k == null || k === '') continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } for (const [k, g] of m) if (g.length >= seuil) groupes.push({ id: titre[0] + ':' + k, g, titre: titre[1](g[0].c, g.length), nom: titre[2](g[0].c) }); };
    par(c => DB.ills[c.i] && !/^(n\/a|none|unknown)$/i.test(DB.ills[c.i]) ? illKey(DB.ills[c.i]) : null, 8, ['i', (c, n) => T('Tu as {0} cartes de {1}', n, illClean(DB.ills[c.i])), c => illClean(DB.ills[c.i])]);
    par(c => c.dex || null, 6, ['p', (c, n) => T('Tu as {0} cartes de {1}', n, cardName(c)), c => T('Mes {0}', cardName(c))]);
    par(c => c.s, 12, ['s', (c, n) => T('Tu as {0} cartes de {1}', n, setName(c.set)), c => setName(c.set)]);
    const g = groupes.filter(x => !non.includes(x.id)).sort((a, b) => b.g.length - a.g.length)[0];
    return g || null;
  }
  function ideeHtml() {
    const g = ideeCollection(); if (!g || lire().liste.length >= MAX) return '';
    const im = g.g.slice().sort((a, b) => b.v - a.v).slice(0, 3).map(x => cimg(x.c, { it: x.it })).join('');
    return `<div class="pad"><div class="mc-prop"><span class="mc-eventail" aria-hidden="true">${im}</span><span class="mc-txt"><b>${esc(g.titre)}</b><span class="small">${esc(T('Tu veux un classeur autour de ça ?'))}</span><span class="mc-prop-b"><button type="button" class="btn small" data-mc="idee-oui" data-v="${esc(g.id)}">${esc(T('Créer le classeur'))}</button><button type="button" class="mc-lien" data-mc="idee-non" data-v="${esc(g.id)}">${esc(T('Pas maintenant'))}</button></span></span></div></div>`;
  }

  /* ---------- Scanner un vrai classeur, case par case (scan-continu.js) ---------- */
  function feuilleScan() {
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in mc-form" method="dialog"><b style="font-size:var(--t-l)">${esc(T('Scanner un classeur'))}</b>
      <label class="field">${esc(T('Nom du classeur'))}<input name="nom" class="fld" maxlength="28" autocomplete="off" placeholder="${esc(T('Mon classeur'))}"></label>
      <div class="mc-rang"><span class="mc-lab">${esc(T('Format'))}</span><div class="face mc-fmt" role="group">${Object.keys(FORMATS).map(f => `<label><input type="radio" name="fmt" value="${f}"${f === '3x3' ? ' checked' : ''}><span>${fmtLabel(f)}</span></label>`).join('')}</div></div>
      <div class="mc-rang"><span class="mc-lab">${esc(T('Cases'))}</span><div class="face mc-fmt" role="group"><label><input type="radio" name="ordre" value="S" checked><span>${esc(T('Automatique'))}</span></label><label><input type="radio" name="ordre" value="main"><span>${esc(T('Je choisis'))}</span></label></div></div>
      <span class="small">${esc(T('Automatique : en S, vers la droite puis vers la gauche à la rangée suivante. Les cartes arrivent à leur place.'))}</span>
      <div class="btns"><button class="btn" value="cancel">${esc(T('Annuler'))}</button><button class="btn primary" value="ok">${esc(T('Commencer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const f = d.querySelector('form'), v = d.returnValue; d.remove(); if (v !== 'ok') return;
      const l = lire().liste; if (l.length >= MAX) return;
      const cl = { id: 'm' + Date.now().toString(36), nom: (f.nom.value.trim() || T('Mon classeur')).slice(0, 28), couleur: COULEURS[0][0], format: f.fmt.value, cartes: [] };
      l.push(cl); if (!ecrire(l)) return;
      CallItScanAlbum.classeur({ id: cl.id, nom: cl.nom, format: cl.format, debut: 0, ordre: f.ordre.value });
    });
    d.showModal();
  }
  function scanSuite(cl) {
    const [co, ra] = FORMATS[cl.format], par = co * ra, debut = Math.ceil(cl.cartes.length / par) * par;
    CallItScanAlbum.classeur({ id: cl.id, nom: cl.nom || T('Mon classeur'), format: cl.format, debut, ordre: 'S' });
  }
  // la fin du scan : les cartes ajoutées à la collection prennent leur case (scan-continu.js appelle ceci)
  function poserScan(clId, places) { // places : [[case, idExemplaire]]
    const l = lire().liste, cl = l.find(x => x.id === clId); if (!cl) return false;
    for (const [i, id] of places) { if (i < 0 || i >= MAX_CARTES) continue; while (cl.cartes.length < i) cl.cartes.push('-'); cl.cartes[i] = String(id); }
    for (let i = 0; i < cl.cartes.length; i++) if (cl.cartes[i] == null) cl.cartes[i] = '-';
    while (cl.cartes.length && cl.cartes[cl.cartes.length - 1] === '-') cl.cartes.pop();
    pageDe = ''; return ecrire(l);
  }
  // pour Mes envies : « Pour « Unys », page 1 »
  function pour(key) {
    for (const cl of lire().liste) { const i = cl.cartes.indexOf('k:' + key); if (i >= 0) { const [co, ra] = FORMATS[cl.format]; return T('Pour « {0} », page {1}', cl.nom || T('Mon classeur'), Math.floor(i / (co * ra)) + 1); } }
    return '';
  }
  // pour l'import d'une collection (import-collection.js, 13/12/2026) : créer des classeurs, places libres, retirer ceux d'un import annulé
  function creer(o) {
    const { liste } = lire(); if (liste.length >= MAX) return null;
    let id = 'm' + Date.now().toString(36); while (liste.some(x => x.id === id)) id = 'm' + (parseInt(id.slice(1), 36) + 1).toString(36);
    const coul = COULEURS[(liste.length + 1) % COULEURS.length][0];
    liste.push({ id, nom: String(o.nom || T('Mon classeur')).slice(0, 28), couleur: o.couleur || coul, format: FORMATS[o.format] ? o.format : '3x3', cartes: (o.cartes || []).slice(0, MAX_CARTES).map(String) });
    return ecrire(liste) ? id : null;
  }
  const libres = () => Math.max(0, MAX - lire().liste.length);
  function supprimer(ids) { const l = lire().liste.filter(x => !ids.includes(x.id)); ecrire(l); if (window.CallItDessin) ids.forEach(id => CallItDessin.garder(id, null)); }
  Object.assign(window.CallItClasseurs, { poserScan, pour, FORMATS, creer, libres, supprimer });

  /* ---------- Gestes ---------- */
  const ici = () => /^#\/classeurs(\/|$)/.test(location.hash);
  const redessine = () => render();
  document.addEventListener('click', e => {
    if (!ici()) return;
    const t = e.target.closest('[data-mc],[data-mcf],[data-mcc],[data-mcid],[data-mck],[data-mct],[data-mcs]'); if (!t || !app.contains(t)) return;
    const majListe = () => {
      const box = document.getElementById('mc-choix'), y = box ? box.scrollTop : 0;
      if (box) { box.innerHTML = choixHtml(); box.scrollTop = y; }
      const p = document.getElementById('mc-pied-txt'); if (p) p.textContent = piedTxt();
    };
    if (t.dataset.mcs) { edSrc = t.dataset.mcs; redessine(); const q = document.getElementById('mc-q'); if (q && edSrc === 'toutes' && !edQ) q.focus(); return; }
    if (t.dataset.mct) { const i = placeDe(t.dataset.mct); if (i >= 0 && /^[kn]:/.test(ed.cartes[i])) ed.cartes[i] = (ed.cartes[i][0] === 'k' ? 'n:' : 'k:') + t.dataset.mct; majListe(); return; }
    if (t.dataset.mck) {
      const key = t.dataset.mck, i = placeDe(key);
      if (i >= 0) ed.cartes.splice(i, 1);
      else if (ed.cartes.length >= MAX_CARTES) { toast(tr('1 000 cartes au plus par classeur.')); return; }
      else { const it = exemplaireLibre(key, ed.cartes), id = it ? String(it.id) : 'k:' + key; if (ed.remplace != null && ed.cartes[ed.remplace] === '-') { ed.cartes[ed.remplace] = id; ed.remplace = null; } else ed.cartes.push(id); }
      majListe(); return;
    }
    if (t.dataset.mcid) {
      const id = t.dataset.mcid, i = ed.cartes.indexOf(id);
      if (i >= 0) ed.cartes.splice(i, 1);
      else if (ed.cartes.length >= MAX_CARTES) { toast(tr('1 000 cartes au plus par classeur.')); return; }
      else ed.cartes.push(id);
      // seulement la liste et le pied : le champ de recherche garde le clavier
      const box = document.getElementById('mc-choix'), y = box ? box.scrollTop : 0;
      if (box) { box.innerHTML = choixHtml(); box.scrollTop = y; }
      const p = document.getElementById('mc-pied-txt'); if (p) p.textContent = piedTxt();
      return;
    }
    if (t.dataset.mcf) { ed.format = t.dataset.mcf; redessine(); return; }
    if (t.dataset.mcc) { ed.couleur = t.dataset.mcc; redessine(); return; }
    const a = t.dataset.mc;
    if (a === 'prec' || a === 'suiv') { page += a === 'suiv' ? 1 : -1; redessine(); return; }
    const clIci = () => { const m = /^#\/classeurs\/([^/?]+)/.exec(location.hash); return m && lire().liste.find(x => x.id === m[1]); };
    if (a === 'trou') { const cl = clIci(); if (cl) feuilleTrou(cl, +t.dataset.mci); return; }
    if (a === 'idees') { const cl = clIci(); if (cl) feuilleIdees(cl); return; }
    if (a === 'scan-nouveau') { feuilleScan(); return; }
    if (a === 'scan-suite') { const cl = clIci(); if (cl) scanSuite(cl); return; }
    if (a === 'idee-non') { let non = []; try { non = JSON.parse(localStorage.getItem(NON) || '[]'); } catch (er) { non = []; } non.push(t.dataset.v); try { localStorage.setItem(NON, JSON.stringify(non.slice(-200))); localStorage.setItem(NON + 'T', String(Date.now())); } catch (er) { /* rien */ } redessine(); return; }
    if (a === 'idee-oui') {
      const g = ideeCollection(); if (!g || g.id !== t.dataset.v) return;
      const l = lire().liste; if (l.length >= MAX) return;
      const cl = { id: 'm' + Date.now().toString(36), nom: String(g.nom).slice(0, 28), couleur: COULEURS[0][0], format: '3x3', cartes: g.g.slice(0, MAX_CARTES).map(x => String(x.it.id)) };
      l.push(cl); if (ecrire(l)) location.hash = '#/classeurs/' + cl.id;
      return;
    }
    if (a === 'dessin') {
      const nom = document.getElementById('mc-nom'); if (nom) ed.nom = nom.value;
      const moi = ed; CallItDessin.ouvrir(ed.dessin, ed.couleur).then(d => { if (d === undefined || ed !== moi) return; ed.dessin = d; redessine(); });
      return;
    }
    if (a === 'sansdessin') { ed.dessin = null; redessine(); return; }
    if (a === 'menu-partage') { const cl = lire().liste.find(x => x.id === t.dataset.mcpid); if (cl) menuPartage(cl); return; }
    if (a === 'partager') {
      const cl = t.dataset.mcpid ? lire().liste.find(x => x.id === t.dataset.mcpid) : ed; if (!cl) return;
      const d = t.dataset.mcpid ? CallItDessin.lire(cl.id) : ed.dessin;
      const nom = document.getElementById('mc-nom'); CallItDessin.partager(d, (nom ? nom.value.trim() : cl.nom) || T('Mon classeur'), cl.couleur);
      return;
    }
    if (a === 'suppr') { edConf = true; redessine(); return; }
    if (a === 'non') { edConf = false; redessine(); return; }
    if (a === 'oui') {
      const l = lire().liste.filter(x => x.id !== ed.id);
      if (ecrire(l)) { const n = ed.nom; if (window.CallItDessin) CallItDessin.garder(ed.id, null); ed = null; location.hash = '#/classeurs'; toast(F('Classeur « {0} » supprimé', n || T('Mon classeur'))); }
      return;
    }
    if (a === 'ok') {
      const nom = (document.getElementById('mc-nom') || {}).value; if (nom != null) ed.nom = nom;
      ed.nom = ed.nom.trim().slice(0, 28);
      const l = lire().liste;
      let id = ed.id;
      // « Je l'ai » : la carte entre dans ma collection ; « à trouver » : elle va dans mes envies
      let col = false, env = false;
      const cartes = ed.cartes.slice(0, MAX_CARTES).map(x => {
        if (x.startsWith('n:')) { const c = BYKEY.get(x.slice(2)); if (!c) return null; col = true; if (retirerEnvie(c.key)) env = true; return String(nouvelExemplaire(c).id); }
        if (x.startsWith('k:') && BYKEY.get(x.slice(2)) && ajouterEnvie(x.slice(2))) env = true;
        return x;
      }).filter(Boolean);
      while (cartes.length && cartes[cartes.length - 1] === '-') cartes.pop();
      if (col) { saveCol(); recordHistory(); }
      if (env) saveWish();
      const obj = { id, nom: ed.nom, couleur: ed.couleur, format: ed.format, cartes };
      if (id) { const i = l.findIndex(x => x.id === id); if (i >= 0) l[i] = obj; else return; }
      else { if (l.length >= MAX) return; id = obj.id = 'm' + Date.now().toString(36); l.push(obj); }
      if (ecrire(l)) { if (window.CallItDessin) CallItDessin.garder(id, ed.dessin); ed = null; pageDe = ''; location.hash = '#/classeurs/' + id; }
    }
  });
  document.addEventListener('input', e => {
    if (!ici() || !ed) return;
    if (e.target.id === 'mc-nom') { ed.nom = e.target.value; return; }
    if (e.target.id === 'mc-q') { edQ = e.target.value; const box = document.getElementById('mc-choix'); if (box) { box.innerHTML = choixHtml(); box.scrollTop = 0; } }
  });
  document.addEventListener('change', e => {
    if (!ici() || !ed || !e.target.matches('[data-mc-photo]') || !e.target.files[0]) return;
    const f = e.target.files[0], moi = ed; e.target.value = '';
    const nom = document.getElementById('mc-nom'); if (nom) ed.nom = nom.value;
    CallItDessin.photo(f).then(ph => { if (!ph || ed !== moi) return; ed.dessin = CallItDessin.avecPhoto(ed.dessin, ph); redessine(); });
  });
  // glisser du doigt sur la page : page suivante ou précédente
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { const g = ici() && e.target.closest('[data-mc-glisse]'); x0 = g ? e.touches[0].clientX : null; y0 = g ? e.touches[0].clientY : 0; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const b = app.querySelector(`[data-mc="${dx < 0 ? 'suiv' : 'prec'}"]`); if (b && !b.disabled) b.click();
  }, { passive: true });
  // en quittant l'éditeur sans enregistrer, le brouillon est oublié
  addEventListener('hashchange', () => { if (!/^#\/classeurs\/(nouveau|[^/]+\/modifier)/.test(location.hash)) ed = null; });
})();
