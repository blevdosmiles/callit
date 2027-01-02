/* CallIt! · « Mes classeurs » dans Ma collection (demande du 12/12/2026 : « mes classeurs là où il y avait mes decks »).
   Les classeurs que l'on se fait soi-même (nom, couleur, format 2×2, 3×3 ou 4×3, cartes de sa collection) existaient
   seulement dans la salle 3D. Ici, ils s'ouvrent à plat, page par page, sans passer par la salle :
   - #/classeurs : la liste, « + Nouveau classeur » (une feuille demande : un classeur qu'on a déjà, ou un nouveau) ;
   - #/classeurs/<id> : les pages du classeur (flèches ou glisser du doigt), toucher une carte ouvre sa fiche ;
   - #/classeurs/nouveau et #/classeurs/<id>/modifier : nom, couleur, format, choix des cartes, supprimer.
   Les classeurs restent au même endroit que ceux de la salle (clé locale callit-salle-3d-appli[-jeu], champ mesClasseurs) :
   un classeur fait ici est dans la salle, et inversement. Mêmes limites que la salle : 21 classeurs, 1 000 cartes, nom de 28 lettres.
   Les cartes « k:<clé> » sont des cartes qu'on n'a pas encore (« à trouver ») : pâlies avec « Tu l'as ? », et rangées dans
   Mes envies (choix du 13/12/2026, « liés à la collection » : « Je l'ai » ajoute la carte à Ma collection,
   « Je ne l'ai pas » la met dans Mes envies). Une poche vide est notée « - » (scan d'un vrai classeur, case sautée).
   « Idées » : 3 idées au plus, faites avec ses cartes (gros hits, reprints, couleur…), pages dédiées gardées (voir plus bas).
   En haut de la liste : une seule idée tirée de toute la collection, « Pas maintenant » la retire pour de bon. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const MAX = 21, MAX_CARTES = 1000;
  const FORMATS = { '2x2': [2, 2], '3x3': [3, 3], '4x3': [4, 3] };
  const COULEURS = [['#1b1c20', 'Noir'], ['#24406e', 'Bleu'], ['#8e2b2b', 'Rouge'], ['#1f4a3a', 'Vert'], ['#42306a', 'Violet'], ['#a4456b', 'Rose'], ['#575a61', 'Gris']];
  const cle = (g = GAME) => 'callit-salle-3d-appli' + (g && g !== 'pkm' ? '-' + g : '');
  const T = (s, ...a) => F(s, ...a);

  /* ---------- Lecture et écriture (même forme que la salle) ---------- */
  function lire(g) {
    let e = {};
    try { e = JSON.parse(localStorage.getItem(cle(g)) || '{}') || {}; } catch (er) { e = {}; }
    const liste = clLire(g); // app/synchro.js : au-delà de 21 (venus d'un autre appareil), ils sont rangés à côté de ceux de la salle
    return { brut: e, liste };
  }
  function ecrire(liste) {
    const { brut } = lire();
    if (!clEcrire(GAME, liste, brut)) { toast(tr('Enregistrement impossible sur cet appareil.')); return false; }
    synchroBientot(); return true;
  }
  // Un classeur appartient à une personne (app/proches.js, 02/01/2027) : on n'y range que ses cartes, et elles le suivent s'il change de mains.
  // lire().liste les garde tous ; les écrans montrent vus(liste), ceux de la personne regardée. 21 au plus par personne.
  const vus = l => (procheVu === '*' ? l : l.filter(x => deQui(x) === procheVu)), plein = (l, qui = quiVu()) => l.filter(x => deQui(x) === qui).length >= MAX;
  // Une carte n'est que dans les classeurs de sa personne : ailleurs, sa poche se vide. Rend true si un classeur a changé.
  function accorder(l, ids) {
    const m = parId(); let fait = false;
    for (const cl of l) { const c = cl.cartes.map(id => { const it = ids.includes(id) && m.get(id); return it && deQui(it) !== deQui(cl) ? '-' : id; }); if (c.some((id, i) => id !== cl.cartes[i])) { cl.cartes = sansFin(c); fait = true; } }
    return fait;
  }
  function partie(ids) { const { liste } = lire(); if (accorder(liste, ids.map(String))) ecrire(liste); }
  const deClasseur = id => deQui(lire().liste.find(x => x.id === id));
  const oublier = ids => ids.forEach(id => markDeleted('c:' + GAME + ':' + id, 'suivi')); // supprimé ici : supprimé du compte aussi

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
  // Ma collection et Mes envies (fonctions et listes de app/)
  function nouvelExemplaire(c, qui) {
    const it = aQui({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: c.key, lang: prefLang(c), cond: 'NM', rev: false, grader: '', grade: '', val: null, qty: 1, paid: null, cur: userCur(), date: today(), note: '' }, qui);
    collection.push(it); return it;
  }
  function ajouterEnvie(key, qui) {
    if (wished(key, qui)) return false;
    const f = dossierCourant(qui);
    wish.items.push(aQui({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: today() }, qui));
    return true;
  }
  function retirerEnvie(key, qui) { const it = wished(key, qui); if (!it) return false; wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); return true; }
  // un exemplaire de cette carte, dans ma collection, qui n'est pas déjà dans ce classeur
  const exemplaireLibre = (key, dans, qui) => colDe(qui).find(it => it.key === key && !dans.includes(String(it.id)));
  const nbLabel = n => T(n > 1 ? '{0} cartes' : '{0} carte', n); // « 0 carte », « 1 carte »
  const fmtLabel = f => f.replace('x', '×');

  // la ligne « Couverture » du formulaire : pixel art et/ou photo telle quelle (le dessin se pose sur la photo)
  function couvRang() {
    const d = ed.dessin, px = !!(d && CallItDessin.image(d)), ph = !!(d && CallItPhotos.de(d).length);
    // mots courts : la ligne entière tient sur un téléphone, dans les cinq langues (demande du 02/01/2027) ; la phrase complète est lue à voix haute
    const tDessin = esc(T(px ? 'Modifier le dessin' : ph ? 'Dessiner dessus' : 'Dessiner en pixel art')), tPhoto = esc(T(ph ? 'Modifier les photos' : 'Mettre une photo'));
    const dessinBtn = `<button type="button" class="btn small" data-mc="dessin" aria-label="${tDessin}" title="${tDessin}">${esc(T('Dessin'))}</button>`;
    const photoBtn = ph ? `<button type="button" class="btn small" data-mc="photos" aria-label="${tPhoto}" title="${tPhoto}">${esc(T('Photos'))}</button>` : `<label class="btn small mc-photo" title="${tPhoto}">${esc(T('Photo'))}<input type="file" accept="image/*" data-mc-photo aria-label="${tPhoto}"></label>`;
    const fin = d ? `<button type="button" class="iconbtn mc-partage" data-mc="couv-plus" aria-haspopup="dialog" aria-label="${esc(T('Plus d’options'))}" title="${esc(T('Plus d’options'))}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button>` : '';
    return `<div class="mc-rang mc-couv"><span class="mc-lab">${esc(T('Couverture'))}</span>${dessinBtn}${photoBtn}${fin}</div>`;
  }

  // la couverture : son dessin en pixel art s'il y en a un (classeurs-dessin.js), sinon sa première carte en fenêtre
  const dessinDe = cl => (cl.dessin !== undefined ? cl.dessin : (window.CallItDessin && cl.id ? CallItDessin.lire(cl.id) : null));
  function couverture(cl, x) {
    const d = dessinDe(cl), u = d && CallItDessin.html(d);
    if (u) return `<span class="mc-cover a-dessin" style="--cl:${esc(cl.couleur)}" aria-hidden="true">${u}</span>`;
    const im = x && x.c ? cimg(x.c, { it: x.it }) : '';
    return `<span class="mc-cover" style="--cl:${esc(cl.couleur)}" aria-hidden="true">${im ? `<span class="mc-cover-im">${im}</span>` : ''}</span>`;
  }

  /* ---------- Écrans ---------- */
  const entete = (titre, action) => `<div class="top">${backBtn('#/classeurs')}<h1 class="title" data-noi18n>${esc(titre)}</h1>${action || ''}</div>`;

  const nombres = () => Object.keys(GAMES).map(g => [g, vus(lire(g).liste).length]); // mes classeurs, jeu par jeu
  function vueListe() {
    const { liste: tous, brut } = lire(), liste = vus(tous), m = parId(), hors = brut.hors || {};
    const head = `<div class="top top-col">${colTitre()}</div>${colHaut()}${colTabs('classeurs')}${colLigne(nombres())}`;
    const salle = !chezProche() && window.CallItSalle && CallItSalle.dispo() ? `<a class="mc-salle small" href="#/salle">${esc(T('Aussi dans ta salle 3D'))}</a>` : '';
    if (!colVue().length && !liste.length && !enviesVues().length) {
      return head + videRiche({ demo: 'classeurs', titre: esc(T('Range tes cartes en classeurs')), texte: esc(T('Choisis un format (2×2, 3×3, 4×3), une couleur, et place tes cartes page par page, comme dans un vrai classeur.')),
        actions: [['#/scanner', esc(T(chezProche() ? 'Scanner une carte' : 'Scanner ma première carte')), true], ['#/recherche', esc(T('Chercher une carte'))]] }) + tabs('collection');
    }
    // un seul bouton : la feuille demande ensuite s'il reprend un classeur qu'il a déjà ou s'il en commence un (15/12/2026)
    const nouveau = !plein(tous) ? `<button type="button" class="btn primary" data-mc="nouveau">+ ${esc(T('Nouveau classeur'))}</button>` : `<span class="small">${esc(T('21 classeurs au plus.'))}</span>`;
    if (!liste.length) {
      return head + `<div class="pad mc-vide"><p>${esc(T('Range tes cartes comme dans un vrai classeur : un nom, une couleur et des pages de 4, 9 ou 12 cartes.'))}</p><div class="mc-actions">${nouveau}${salle}</div></div>` + tabs('collection');
    }
    const lignes = liste.map(cl => {
      const cs = cases(cl, m, hors), [co, ra] = FORMATS[cl.format], pages = Math.max(1, Math.ceil(cs.length / (co * ra))), nt = nbTrouver(cs);
      return `<a class="mc-ligne" href="#/classeurs/${esc(cl.id)}">${couverture(cl, cs.find(x => x && x.c))}<span class="mc-txt"><b data-noi18n>${esc(cl.nom || T('Mon classeur'))}</b><span class="small">${procheVu === '*' && deQui(cl) ? `<span data-noi18n>${esc(nomProche(deQui(cl)))}</span> · ` : ''}${esc(nbLabel(nbCartes(cs)))} · ${esc(fmtLabel(cl.format))} · ${esc(pages === 1 ? T('1 page') : T('{0} pages', pages))}${nt ? ' · ' + esc(T('{0} à trouver', nt)) : ''}</span></span><span class="mc-chev" aria-hidden="true">›</span></a>`;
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
    if (PKM && cs.length) setTimeout(() => lireTeintes(cs), 600); // couleurs des cartes lues en fond pour les idées (gardées sur l'appareil)
    const scan = PKM && window.CallItScanAlbum && CallItScanAlbum.classeur ? `<button type="button" class="mc-lien" data-mc="scan-suite">${esc(T(cs.length ? 'Scanner la suite de ce classeur' : 'Scanner ce classeur'))}</button>` : '';
    return entete(cl.nom || T('Mon classeur'), modif)
      + `<div class="pad"><div class="mc-ouvert" style="--ar:${(co * 63 / (ra * 88)).toFixed(3)}"><div class="mc-sous"><span>${esc(nbLabel(nbCartes(cs)))} · ${esc(fmtLabel(cl.format))}${nt ? ' · ' + esc(T('{0} à trouver', nt)) : ''}</span>${nav}</div><div class="mc-classeur" style="--cl:${esc(cl.couleur)}" data-mc-glisse><div class="mc-page f${cl.format}">${feuille}</div></div>${vide}${idees || scan ? `<div class="mc-bas">${idees}${scan}</div>` : ''}</div></div>` + tabs('collection');
  }

  /* L'éditeur : un brouillon, enregistré seulement avec le bouton du bas */
  let ed = null, edQ = '', edConf = false, edSrc = 'mes';
  function brouillon(id) {
    if (ed && ed.pour === (id || 'nouveau')) return ed;
    const cl = id && lire().liste.find(x => x.id === id);
    edQ = ''; edConf = false; edSrc = 'mes'; suggN = 0;
    ed = cl ? { pour: id, id, nom: cl.nom, couleur: cl.couleur, format: cl.format, cartes: cl.cartes.slice(), qui: deQui(cl), dessin: window.CallItDessin ? CallItDessin.lire(id) : null }
      : { pour: 'nouveau', id: '', nom: '', couleur: COULEURS[0][0], format: '3x3', cartes: [], qui: quiVu(), dessin: null };
    return ed;
  }
  // Les cartes qu'on peut poser : les miennes (id d'exemplaire), mes envies et toute la base (« k:<clé> » = à trouver ;
  // « n:<clé> » = je l'ai, ajoutée à ma collection à l'enregistrement)
  const SOURCES = [['mes', 'Mes cartes'], ['envies', 'Mes envies'], ['toutes', 'Toutes']], SES = { mes: 'Cartes', envies: 'Envies', toutes: 'Toutes' };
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
    const a = id && /^[kn]:/.test(id) ? id[0] : id ? 'moi' : (colDe(ed.qui).some(x => x.key === c.key) ? 'moi' : '');
    const tog = id && /^[kn]:/.test(id) ? `<button type="button" class="mc-tog${a === 'n' ? ' on' : ''}" data-mct="${esc(c.key)}" aria-pressed="${a === 'n'}">${bi(a === 'n', esc(T('À trouver')), esc(T('Je l’ai')))}</button>` : '';
    const etat = !id && a === 'moi' ? `<span class="small mc-amoi">${esc(ed.qui ? sansTr(F('Chez {0}', nomProche(ed.qui))) : T('dans ta collection'))}</span>` : '';
    return `<div class="mc-ch-w"><button type="button" class="mc-choix${n ? ' on' : ''}" data-mck="${esc(c.key)}" aria-pressed="${!!n}"><span class="mc-vign">${cimg(c)}</span><span class="mc-txt"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span>${etat}</span><span class="mc-num">${n || ''}</span></button>${tog}</div>`;
  }
  function choixHtml() {
    const q = norm(edQ.trim());
    if (edSrc === 'envies') {
      const l = enviesDe(ed.qui).map(x => BYKEY.get(x.key)).filter(Boolean).filter(c => !q || norm(cardName(c) + ' ' + setName(c.set) + ' ' + c.num + ' ' + numCode(c)).includes(q)).slice(0, 300);
      if (!l.length) return `<p class="small mc-note">${esc(T(enviesDe(ed.qui).length ? 'Aucune envie ne correspond.' : 'Tes envies apparaîtront ici. Touche le cœur sur une carte pour l’ajouter.'))}</p>`;
      return l.map(ligneCle).join('');
    }
    if (edSrc === 'toutes') {
      if (!q) return `<p class="small mc-note">${esc(T('Cherche une carte parmi toutes celles du jeu, même celles que tu n’as pas.'))}</p>`;
      const l = (searchCards(new URLSearchParams({ q: edQ.trim() })) || []).filter(c => !c.x).slice(0, 120);
      if (!l.length) return `<p class="small mc-note">${esc(T('Aucune carte ne correspond.'))}</p>`;
      return l.map(ligneCle).join('') + (l.length === 120 ? `<p class="small mc-note">${esc(T('Précise ta recherche pour voir les autres.'))}</p>` : '');
    }
    const items = vtItems(colDe(ed.qui));
    const pos = new Map(); let k = 0; ed.cartes.forEach(id => { if (id !== '-') pos.set(id, ++k); });
    const l = items.filter(x => !q || norm(cardName(x.c) + ' ' + setName(x.c.set) + ' ' + x.c.num + ' ' + numCode(x.c)).includes(q)).slice(0, 300);
    if (!l.length) return `<p class="small mc-note">${esc(items.length ? T('Aucune carte de ta collection ne correspond.') : T('Ta collection est vide : choisis dans « Mes envies » ou « Toutes ».'))}</p>`;
    return l.map(x => { const id = String(x.it.id), n = pos.get(id); return `<button type="button" class="mc-choix${n ? ' on' : ''}" data-mcid="${esc(id)}" aria-pressed="${!!n}"><span class="mc-vign">${cimg(x.c, { it: x.it })}</span><span class="mc-txt"><b>${esc(cardName(x.c))}</b><span class="small">${esc(setName(x.c.set))} · ${esc(numCode(x.c))}</span></span><span class="mc-num">${n || ''}</span></button>`; }).join('')
      + (l.length === 300 ? `<p class="small mc-note">${esc(T('Cherche une carte pour voir les autres.'))}</p>` : '');
  }
  /* Suggestions pendant qu'on remplit (demande du 15/12/2026 : « faire des suggestions au fur et à mesure ») :
     d'après les cartes déjà choisies, ce qui les relie le plus (même set, même Pokémon, même illustrateur) ; d'abord ses
     cartes à lui, puis des cartes à trouver (pâles). « Autre idée » passe au lien suivant. Rien tant qu'aucune carte n'est choisie. */
  let suggN = 0;
  function suggestions() {
    const choisies = ed.cartes.filter(x => x !== '-').map(id => /^[kn]:/.test(id) ? BYKEY.get(id.slice(2)) : (it => it && BYKEY.get(it.key))(collection.find(y => String(y.id) === id))).filter(Boolean);
    const n = choisies.length; if (!n) return [];
    const recentes = choisies.slice(-4), dans = new Set(choisies.map(c => c.key)), dessinsLa = new Set(choisies.map(dessin));
    const mode = f => { const m = new Map(); for (const c of recentes) { const k = f(c); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
    const illOk = c => DB.ills[c.i] && !/^(n\/a|none|unknown)$/i.test(DB.ills[c.i]) ? c.i : null;
    const reg = mode(c => c.set.reg)[0], num = c => parseInt(c.numN, 10) || 0;
    const liens = [];
    const [set, ns] = mode(c => c.s);
    if (set != null) { const c0 = recentes.find(c => c.s === set), hauts = recentes.filter(c => c.s === set).map(num), h = Math.max(...hauts);
      liens.push({ k: 'set', r: ns / recentes.length + .02, titre: T('Même set : {0}', setName(c0.set)), test: c => c.s === set, ordre: (a, b) => Math.abs(num(a) - h) - Math.abs(num(b) - h) }); }
    const [dex, nd] = mode(c => c.dex || null);
    if (dex != null) { const c0 = recentes.find(c => c.dex === dex);
      liens.push({ k: 'dex', r: nd / recentes.length + .03, titre: T('D’autres {0}', cardName(c0)), test: c => c.dex === dex, ordre: (a, b) => (b.set.date || '').localeCompare(a.set.date || '') }); }
    const [ill, ni] = mode(illOk);
    if (ill != null) liens.push({ k: 'ill', r: ni / recentes.length, titre: T('Même illustrateur : {0}', illClean(DB.ills[ill])), test: c => c.i === ill, ordre: (a, b) => (b.set.date || '').localeCompare(a.set.date || '') });
    // Façon de collectionner (arrivee.js) : les mastersets et sets complets mettent « Même set » devant, un Pokémon « D'autres … »
    const A = window.CallItArrivee;
    if (A && A.aime) liens.forEach(l => { if (l.k === 'set' && (A.aime('master') || A.aime('sets')) || l.k === 'dex' && A.aime('pkm') || l.k === 'ill' && A.aime('illus')) l.r += .5; });
    const libres = vtItems(colDe(ed.qui)).filter(x => !ed.cartes.includes(String(x.it.id)) && !dans.has(x.c.key));
    const mesCles = new Set(colDe(ed.qui).map(it => it.key));
    const out = [];
    for (const l of liens) {
      const vus = new Set(dessinsLa), mes = [];
      for (const x of libres) { if (!l.test(x.c)) continue; const k = dessin(x.c); if (vus.has(k)) continue; vus.add(k); mes.push({ c: x.c, id: String(x.it.id) }); if (mes.length >= 8) break; }
      const trouver = [];
      if (mes.length < 8) {
        const pool = CARDS.filter(c => !c.x && !mesCles.has(c.key) && !dans.has(c.key) && (!reg || c.set.reg === reg) && l.test(c)).sort(l.ordre);
        for (const c of pool) { const k = dessin(c); if (vus.has(k)) continue; vus.add(k); trouver.push({ c, id: 'k:' + c.key, pale: true }); if (mes.length + trouver.length >= 8) break; }
      }
      if (mes.length || trouver.length) out.push({ ...l, f: l.r + (mes.length ? .3 : 0), cartes: mes.concat(trouver), nt: trouver.length });
    }
    return out.sort((a, b) => b.f - a.f);
  }
  function suggHtml() {
    const ls = suggestions(); if (!ls.length) return '';
    const o = ls[suggN % ls.length];
    const autre = ls.length > 1 ? `<button type="button" class="mc-lien" data-mc="sugg-autre">${esc(T('Autre idée'))}</button>` : '';
    return `<div class="mc-sugg"><div class="mc-sugg-h"><span><b>${esc(o.titre)}</b>${o.nt ? ` <span class="small">· ${esc(T(o.nt > 1 ? '{0} à trouver' : '1 à trouver', o.nt))}</span>` : ''}</span>${autre}</div>`
      + `<div class="mc-sugg-r">${o.cartes.map(x => `<button type="button" class="mc-sugg-c${x.pale ? ' pale' : ''}" data-mcsug="${esc(x.id)}" aria-label="${esc(T('Ajouter {0}', cardName(x.c)))}" title="${esc(cardName(x.c))}">${cimg(x.c)}</button>`).join('')}</div></div>`;
  }
  // la feuille du départ : un classeur qu'on a déjà (on le scanne, ou on place ses cartes dans l'ordre) ou un nouveau
  function feuilleDepart() {
    const scan = !!(PKM && window.CallItScanAlbum && CallItScanAlbum.classeur);
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(T('Nouveau classeur'))}</b>
      <button class="btn full mc-dep" value="deja"><span>${esc(T('Un classeur que j’ai déjà'))}</span><span class="small">${esc(T(scan ? 'je le scanne page par page' : 'je place mes cartes dans l’ordre'))}</span></button>
      <button class="btn full mc-dep" value="neuf"><span>${esc(T('Un nouveau classeur'))}</span><span class="small">${esc(T('je choisis les cartes'))}</span></button>
      <button class="btn" value="cancel">${esc(T('Annuler'))}</button></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const v = d.returnValue; d.remove();
      if (v === 'deja' && scan) feuilleScan('page');
      else if (v === 'deja' || v === 'neuf') { ed = null; ADR.hash = '#/classeurs/nouveau'; }
    });
    d.showModal();
  }
  const piedTxt = () => { const n = ed.cartes.filter(x => x !== '-').length, t = ed.cartes.filter(x => x.startsWith('k:')).length; return nbLabel(n) + (t ? ' · ' + T('{0} à trouver', t) : ''); };
  function vueEditeur(id) {
    if (id && !lire().liste.some(x => x.id === id)) return vueClasseur(id);
    if (!id && plein(lire().liste)) return entete(T('Nouveau classeur')) + impasse(esc(T('21 classeurs au plus.')), [['#/classeurs', 'Mes classeurs']]) + tabs('collection');
    brouillon(id);
    const fmt = Object.keys(FORMATS).map(f => `<button type="button" data-mcf="${f}" aria-pressed="${ed.format === f}">${fmtLabel(f)}</button>`).join('');
    const par = FORMATS[ed.format][0] * FORMATS[ed.format][1];
    const suppr = id ? (edConf
      ? `<div class="mc-conf"><span>${esc(T('Supprimer ce classeur ? Tes cartes restent dans ta collection.'))}</span><button type="button" class="btn small" data-mc="non">${esc(T('Annuler'))}</button><button type="button" class="btn small mc-rouge" data-mc="oui">${esc(T('Supprimer'))}</button></div>`
      : `<button type="button" class="mc-lien-suppr" data-mc="suppr">${esc(T('Supprimer ce classeur'))}</button>`) : '';
    return `<div class="top">${backBtn(id ? '#/classeurs/' + id : '#/classeurs')}<h1 class="title">${esc(T(procheIds.size ? 'Classeur' : id ? 'Modifier le classeur' : 'Nouveau classeur'))}</h1>${procheIds.size ? boutonMenu('mcqui', ed.qui ? nomProche(ed.qui) : F('Moi'), false, F('À qui'), null, true) : ''}</div>
      <div class="pad mc-form">
        <div class="mc-champ-ligne">${couverture(ed, null)}<label class="mc-champ"><span class="sr">${esc(T('Nom du classeur'))}</span><input id="mc-nom" class="fld" maxlength="28" autocomplete="off" placeholder="${esc(T('Nom du classeur'))}" value="${esc(ed.nom)}"></label></div>
        <div class="mc-rang"><span class="mc-lab">${esc(T('Couleur'))}</span><div class="mc-teintes">${COULEURS.map(([c, n]) => `<button type="button" class="mc-teinte" data-mcc="${c}" style="--c:${c}" aria-label="${esc(T(n))}" title="${esc(T(n))}" aria-pressed="${ed.couleur === c}"></button>`).join('')}</div></div>
        ${window.CallItDessin ? couvRang() : ''}
        <div class="mc-rang"><span class="mc-lab">${esc(T('Format'))}</span><div class="face mc-fmt" role="group">${fmt}</div><span class="small mc-par">${esc(T('{0} cartes par page', par))}</span></div>
        <div class="mc-cartes-tete"><b>${esc(T('Choisir les cartes'))}</b><span class="small">${esc(T('dans l’ordre où tu les touches'))}</span></div>
        <div class="face mc-src" role="group" aria-label="${esc(T('Choisir dans'))}">${SOURCES.map(([k, l]) => `<button type="button" data-mcs="${k}" aria-pressed="${edSrc === k}">${esc(T(ed.qui ? SES[k] : l))}</button>`).join('')}</div>
        <label class="ce-q mc-q"><span class="sr">${esc(T('Chercher une carte'))}</span>${typeof icon === 'function' ? icon('search', 18) : ''}<input id="mc-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(T(edSrc === 'toutes' ? 'Chercher une carte du jeu…' : 'Chercher…'))}" value="${esc(edQ)}"></label>
        <div id="mc-sugg">${suggHtml()}</div>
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
  window.CallItClasseurs = { view, nombres };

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
      else { x.fillStyle = '#5c5c56'; x.font = '500 22px Fraunces, Georgia, serif'; x.textAlign = 'center'; x.fillText(cardName(it.c).slice(0, 18), X + cw / 2, Y + chh / 2, cw - 12); }
    }));
    x.textAlign = 'center'; x.fillStyle = '#a3a39b'; x.font = '500 30px Fraunces, Georgia, serif';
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
    const social = !deQui(cl) && !!(window.CallItSocial && CallItSocial.publierClasseur), img = !!dessinDe(cl);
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

  /* ---------- Une carte à trouver : « Tu l'as ? » ---------- */
  function jeLai(clId, i) {
    const l = lire().liste, cl = l.find(x => x.id === clId), id = cl && cl.cartes[i];
    if (!id || !id.startsWith('k:')) return;
    const c = BYKEY.get(id.slice(2)); if (!c) return;
    const qui = deQui(cl), it = exemplaireLibre(c.key, cl.cartes, qui) || nouvelExemplaire(c, qui);
    cl.cartes[i] = String(it.id);
    saveCol(); recordHistory(); if (retirerEnvie(c.key, qui)) saveWish();
    if (ecrire(l)) { render(); toast(qui ? sansTr(F('Ajoutée à la collection de {0}', nomProche(qui))) : F('{0} : ajoutée à ta collection', cardName(c))); }
  }
  function feuilleTrou(cl, i) {
    const id = cl.cartes[i], c = id && id.startsWith('k:') && BYKEY.get(id.slice(2)); if (!c) return;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in mc-trou" method="dialog"><div class="mc-trou-c"><span class="mc-trou-im">${cimg(c)}</span><span><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span><span class="small">${esc(T('Pas encore dans ta collection'))}</span></span></div>
      <div class="mc-trou-b"><button class="btn" value="jelai">${esc(T('Je l’ai'))}</button><button class="btn" value="retirer">${esc(T('Je n’en veux pas'))}</button><button class="btn" value="changer">${esc(T('Changer de carte'))}</button><button class="btn primary" value="offres">${esc(T('Voir les offres'))}</button></div>
      <div class="small">${esc(T('Offres eBay (lien partenaire) puis Cardmarket.'))}</div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const v = d.returnValue; d.remove();
      if (v === 'jelai') jeLai(cl.id, i);
      else if (v === 'offres' && typeof openCmSheet === 'function') openCmSheet(c.key);
      else if (v === 'retirer') { // retirée de la page (la poche reste vide) et de Mes envies
        const l = lire().liste, c2 = l.find(x => x.id === cl.id); if (!c2 || c2.cartes[i] !== id) return;
        c2.cartes[i] = '-'; while (c2.cartes.length && c2.cartes[c2.cartes.length - 1] === '-') c2.cartes.pop();
        const env = !c2.cartes.includes(id) && !l.some(x => deQui(x) === deQui(c2) && x.cartes.includes(id)) && retirerEnvie(c.key, deQui(c2)); if (env) saveWish();
        if (ecrire(l)) { render(); toast(T(env ? 'Retirée du classeur et de Mes envies' : 'Retirée du classeur')); }
      }
      else if (v === 'changer') { brouillon(cl.id); ed.cartes[i] = '-'; ed.remplace = i; edSrc = 'toutes'; edQ = cardName(c); ADR.hash = '#/classeurs/' + cl.id + '/modifier'; }
    });
    d.showModal();
  }

  /* ---------- Idées pour une page (refaites le 14/12/2026, retours sur un vrai classeur importé) ----------
     1. D'abord des idées faites avec SES cartes de ce classeur, chacune avec sa raison chiffrée : ses plus gros hits, une page
        d'un même set (« Tes reprints du 30ᵉ anniversaire »), une couleur dominante (« 6 cartes à dominante violette », lue sur
        les images), un même Pokémon, un même illustrateur. Les cartes viennent sur la page ; celles qui y étaient prennent
        leurs places (échange, rien ne disparaît).
     2. Une page faite par une idée devient une page dédiée (nom gardé) : ses cartes ne sont plus reprises par les autres idées
        (« si je fais mes plus gros hits sur la première page, faudra pas les remettre sur la deuxième »).
     3. Des cartes à trouver (que l'on n'a pas) seulement s'il y a des cases vides sur la page, dites « à trouver », jamais
        ajoutées à la fin du classeur (avant, « Remplir » sur une page pleine posait 4 cartes inconnues à la fin et dans Mes envies).
     4. Un même dessin ne revient qu'une fois (le Miaouss d'Alola montrait 4 fois la même illustration, ses impressions d'Asie). */
  const dessin = c => (c.dex || norm(cardName(c, 'en'))) + '|' + (c.i != null ? c.i : c.key); // même Pokémon, même illustrateur : même dessin
  const valeurDe = x => (x.it ? (ownValue(x.it, x.c) || {}).u : 0) || toUser(venteP(x.c)) || 0;

  // Pages dédiées : { <id du classeur>: { <n° de page>: <nom> } }, à part (la salle 3D réécrit mesClasseurs sans les champs inconnus)
  const clePages = () => 'callit-classeurs-pages' + (GAME && GAME !== 'pkm' ? '-' + GAME : '');
  function pagesDediees(id) { try { const o = JSON.parse(localStorage.getItem(clePages()) || '{}') || {}; return (id ? o[id] : o) || {}; } catch (e) { return {}; } }
  function garderPage(id, p, nom) {
    let o = {}; try { o = JSON.parse(localStorage.getItem(clePages()) || '{}') || {}; } catch (e) { o = {}; }
    const m = o[id] || {}; if (nom) m[p] = String(nom).slice(0, 40); else delete m[p];
    if (Object.keys(m).length) o[id] = m; else delete o[id];
    try { localStorage.setItem(clePages(), JSON.stringify(o)); synchroBientot(); } catch (e) { /* rien */ }
  }

  // Couleur dominante d'une carte, lue sur son image (l'illustration compte double), gardée sur l'appareil
  const COULS = [[15, 'rouge'], [40, 'orange'], [68, 'jaune'], [165, 'vert'], [255, 'bleu'], [295, 'violet'], [340, 'rose'], [360, 'rouge']];
  const NOMS_COUL = { rouge: 'rouge', orange: 'orange', jaune: 'jaune', vert: 'verte', bleu: 'bleue', violet: 'violette', rose: 'rose', sombre: 'sombre' };
  const CLE_T = 'callit-teintes';
  let teintes = null; try { teintes = JSON.parse(localStorage.getItem(CLE_T) || '{}') || {}; } catch (e) { teintes = {}; }
  const enLecture = new Map();
  function familleDe(px) {
    const poids = {}; let tot = 0, sombre = 0;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, w = i < px.length / 2 ? 2 : 1;
      tot += w; if (mx < 60) { sombre += w; continue; } if (d / mx < .2) continue;
      const h = ((mx === r ? (g - b) / d : mx === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360, f = COULS.find(x => h < x[0])[1];
      poids[f] = (poids[f] || 0) + w * d / mx;
    }
    const [f, v] = Object.entries(poids).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    if (sombre / tot > .45 && v / tot < .12) return 'sombre';
    return f && v / tot >= .08 ? f : 'gris';
  }
  function teinteCarte(c) {
    if (teintes[c.key]) return Promise.resolve(teintes[c.key]);
    if (enLecture.has(c.key)) return enLecture.get(c.key);
    const t = document.createElement('div'); t.innerHTML = cimg(c); const im0 = t.querySelector('img'), src = im0 && im0.getAttribute('src');
    const lire1 = u => new Promise(ok => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => { try { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 44; const g = cv.getContext('2d');
        g.drawImage(im, im.width * .08, im.height * .1, im.width * .84, im.height * .5, 0, 0, 32, 22); // l'illustration (moitié haute)
        g.drawImage(im, im.width * .05, im.height * .05, im.width * .9, im.height * .9, 0, 22, 32, 22); // toute la carte
        ok(familleDe(g.getImageData(0, 0, 32, 44).data)); } catch (e) { ok(null); } };
      im.onerror = () => ok(null);
      im.src = /^https?:/.test(u) ? u + (u.includes('?') ? '&' : '?') + 'cors=1' : u;
    });
    const p = !src || /^data:/.test(src) ? Promise.resolve(null)
      : lire1(src).then(f => f || (/^https:/.test(src) && (SHARE_API || location.protocol === 'https:') ? lire1(SHARE_API + '/api/image?u=' + encodeURIComponent(src)) : null))
        .then(f => { enLecture.delete(c.key); if (f) { teintes[c.key] = f; const ks = Object.keys(teintes); if (ks.length > 4000) delete teintes[ks[0]]; try { localStorage.setItem(CLE_T, JSON.stringify(teintes)); } catch (e) { /* rien */ } } return f; });
    enLecture.set(c.key, p); return p;
  }
  // toutes les cartes d'un classeur, 6 à la fois, au plus « ms » millisecondes
  function lireTeintes(xs, ms) {
    const file = xs.filter(x => x && x.c && !teintes[x.c.key]); if (!file.length) return Promise.resolve();
    let i = 0; const un = () => i < file.length ? teinteCarte(file[i++].c).then(un) : null;
    const tout = Promise.all(Array.from({ length: 6 }, un));
    return ms ? Promise.race([tout, new Promise(ok => setTimeout(ok, ms))]) : tout;
  }

  // Idées avec mes cartes : chaque groupe = les cartes du classeur (hors pages dédiées des autres pages) qui partagent un point commun
  function ideesMesCartes(cl, cs, p, par) {
    const ded = pagesDediees(cl.id), bloquee = i => { const q = Math.floor(i / par); return q !== p && ded[q] != null; };
    const mien = cs.map((x, i) => ({ x, i })).filter(o => o.x && o.x.c && o.x.it && !bloquee(o.i)).map(o => ({ ...o, v: valeurDe(o.x) }));
    if (mien.length < 2) return [];
    const surPage = o => Math.floor(o.i / par) === p;
    const out = [];
    const groupe = (g, f, titre, pq, nom) => {
      g = g.slice().sort((a, b) => b.v - a.v);
      // un même dessin une seule fois dans le groupe
      const vus = new Set(); g = g.filter(o => { const k = dessin(o.x.c); return vus.has(k) ? false : vus.add(k); });
      const pris = g.slice(0, par); if (pris.length < 2 || pris.every(surPage)) return; // déjà rangées sur cette page : rien à proposer
      out.push({ f, titre, pq, nom, mes: pris });
    };
    // 1. ses plus gros hits (seulement si le classeur dépasse une page)
    if (mien.length > par && !Object.values(ded).includes(T('Mes plus gros hits'))) {
      const top = mien.slice().sort((a, b) => b.v - a.v).slice(0, par), tot = top.reduce((s, o) => s + o.v, 0);
      if (tot > 0) groupe(top, p === 0 || !Object.keys(ded).length ? .95 : .7, T('Tes plus gros hits'), T('Tes {0} cartes les plus chères ici : {1} à elles toutes.', top.length, ownMoney(tot)), T('Mes plus gros hits'));
    }
    const parCle = (f) => { const m = new Map(); for (const o of mien) { const k = f(o.x.c); if (k == null || k === '') continue; if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return [...m.values()].sort((a, b) => b.length - a.length); };
    // assez de cartes pour une page, mais pas presque tout le classeur (sinon ce n'est pas un point commun qui trie)
    const assez = g => (g.length >= Math.min(par, 4) || (g.length >= 3 && g.length >= par / 2)) && g.length <= Math.max(par, mien.length * .7);
    // 2. un même set (la Collection Classique : « tes reprints »)
    for (const g of parCle(c => c.s).slice(0, 2)) if (assez(g)) {
      const c0 = g[0].x.c, tampon = typeof TAMPON_SETS !== 'undefined' && TAMPON_SETS.has(c0.set.id), ans = /30/.test(c0.set.id) ? 30 : 25;
      groupe(g, .6 + Math.min(g.length, par) / par * .3, tampon ? T('Tes reprints des {0} ans', ans) : T('Une page {0}', setName(c0.set)),
        tampon ? T('Tu as {0} cartes de la {1} dans ce classeur.', g.length, setName(c0.set)) : T('Tu as {0} cartes de ce set dans ce classeur.', g.length),
        tampon ? T('Mes reprints {0} ans', ans) : setName(c0.set));
    }
    // 3. une couleur dominante (lue sur les images)
    const coul = parCle(c => { const f = teintes[c.key]; return f && f !== 'gris' ? f : null; })[0];
    if (coul && assez(coul)) { const f = teintes[coul[0].x.c.key], nm = T(NOMS_COUL[f]);
      groupe(coul, .55 + Math.min(coul.length, par) / par * .3, f === 'sombre' ? T('Une page sombre') : T('Une page à dominante {0}', nm),
        f === 'sombre' ? T('{0} cartes de ce classeur ont des images très sombres.', coul.length) : T('{0} cartes de ce classeur ont une image à dominante {1}.', coul.length, nm), f === 'sombre' ? T('Page sombre') : T('Page {0}', nm)); }
    // 4. un même Pokémon (dessins différents), 5. un même illustrateur
    const poke = parCle(c => c.dex || null).map(g => { const vus = new Set(); return g.filter(o => { const k = dessin(o.x.c); return vus.has(k) ? false : vus.add(k); }); }).sort((a, b) => b.length - a.length)[0];
    if (poke && poke.length >= 3) groupe(poke, .4 + poke.length / par * .3, T('Une page de {0}', cardName(poke[0].x.c)), T('Tu as {0} dessins différents de ce Pokémon dans ce classeur.', poke.length), T('Mes {0}', cardName(poke[0].x.c)));
    const ill = parCle(c => DB.ills[c.i] && !/^(n\/a|none|unknown)$/i.test(DB.ills[c.i]) ? c.i : null)[0];
    if (ill && ill.length >= 3) groupe(ill, .35 + ill.length / par * .3, T('Une page de {0}', illClean(DB.ills[ill[0].x.c.i])), T('{0} cartes de ce classeur sont de cet illustrateur.', ill.length), illClean(DB.ills[ill[0].x.c.i]));
    return out.sort((a, b) => b.f - a.f);
  }

  // Cartes à trouver, pour les cases vides de la page seulement
  function pistes(cs, dans, place, qui) {
    const xs = cs.filter(x => x && x.c), n = xs.length; if (!n || place < 1) return [];
    const compte = f => { const m = new Map(); for (const x of xs) { const k = f(x.c); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
    const mesCles = new Set(colDe(qui).map(it => it.key));
    const dejaCles = new Set(dans.map(id => id.startsWith('k:') ? id.slice(2) : ((collection.find(it => String(it.id) === id) || {}).key)).filter(Boolean));
    // dessins déjà là (dans le classeur ou ma collection) : jamais reproposés, même imprimés ailleurs
    const dessinsLa = new Set([...dejaCles, ...mesCles].map(k => BYKEY.get(k)).filter(Boolean).map(dessin));
    const reg = compte(c => c.set.reg)[0];
    const choisir = (test, ordre) => {
      const pool = CARDS.filter(c => !c.x && !mesCles.has(c.key) && !dejaCles.has(c.key) && !dessinsLa.has(dessin(c)) && (!reg || c.set.reg === reg) && test(c));
      pool.sort(ordre);
      const vus = new Set(), r = [];
      for (const c of pool) { const k = dessin(c); if (vus.has(k)) continue; vus.add(k); r.push(c); if (r.length >= place) break; }
      return r;
    };
    const out = [];
    const [set, ns] = compte(c => c.s);
    if (ns >= 2 && ns / n >= .6) {
      const s0 = xs.find(x => x.c.s === set).c, num = c => parseInt(c.numN, 10) || 0, haut = Math.max(...xs.filter(x => x.c.s === set).map(x => num(x.c)));
      const memeRar = new Set(xs.filter(x => x.c.s === set).map(x => x.c.r));
      out.push({ f: ns / n + .05, titre: T('Tu complètes {0} ?', setName(s0.set)), pq: T('{0} de tes {1} cartes viennent de ce set. Cartes à trouver :', ns, n),
        cartes: choisir(c => c.s === set && memeRar.has(c.r), (a, b) => Math.abs(num(a) - haut) - Math.abs(num(b) - haut) || num(a) - num(b)) });
    }
    const [dex, nd] = compte(c => c.dex || null);
    if (nd >= 2) { const c0 = xs.find(x => x.c.dex === dex).c; out.push({ f: nd / n, titre: T('D’autres {0} ?', cardName(c0)), pq: T('{0} de tes cartes ici montrent ce Pokémon. Cartes à trouver :', nd), cartes: choisir(c => c.dex === dex, (a, b) => (b.set.date || '').localeCompare(a.set.date || '')) }); }
    return out.filter(o => o.cartes.length).sort((a, b) => b.f - a.f).slice(0, 1);
  }

  // Mettre un groupe de mes cartes sur la page p : elles viennent dans l'ordre de valeur, celles qui étaient là prennent leurs places
  function poserSurPage(cartes, p, par, ids) {
    const p0 = p * par; while (cartes.length < p0 + par) cartes.push('-');
    const veut = new Set(ids), avant = cartes.slice(p0, p0 + par), parties = avant.filter(id => !veut.has(id));
    const libres = []; cartes.forEach((id, i) => { if ((i < p0 || i >= p0 + par) && veut.has(id)) libres.push(i); });
    const page = ids.concat(parties.splice(0, par - ids.length));
    libres.forEach((i, k) => { cartes[i] = parties[k] != null ? parties[k] : '-'; });
    for (let k = 0; k < par; k++) cartes[p0 + k] = page[k] != null ? page[k] : '-';
    while (cartes.length && cartes[cartes.length - 1] === '-') cartes.pop();
  }

  async function feuilleIdees(cl) {
    const { brut } = lire(), cs = cases(cl, parId(), brut.hors || {}), [co, ra] = FORMATS[cl.format], par = co * ra, p = page;
    const p0 = p * par, libres = []; for (let i = p0; i < p0 + par; i++) if (!cs[i]) libres.push(i);
    // couleurs pas encore lues : retour immédiat sur le bouton, 2,5 s au plus
    const bt = app.querySelector('[data-mc="idees"]'), lent = cs.some(x => x && x.c && !teintes[x.c.key]);
    if (lent && bt) { bt.disabled = true; bt.textContent = T('Je regarde tes cartes…'); }
    if (lent) await lireTeintes(cs, 2500);
    if (bt) { bt.disabled = false; bt.textContent = T('Idées pour cette page'); }
    if (lire().liste.every(x => x.id !== cl.id) || page !== p) return;
    const ded = pagesDediees(cl.id)[p];
    const ps = ideesMesCartes(cl, cs, p, par).map(o => ({ ...o, cartes: o.mes.map(m => m.x.c), its: o.mes.map(m => m.x.it) }));
    if (ps.length < 3 && libres.length) { const pageCs = cs.slice(p0, p0 + par); for (const o of pistes(pageCs.some(Boolean) ? pageCs : cs, cl.cartes, Math.min(4, libres.length), deQui(cl))) ps.push({ ...o, trouver: true }); }
    // Cartes officielles qui se suivent (ensembles.js) : le groupe posé dans son ordre, les cartes qui manquent à trouver
    const ENS = window.CallItEnsembles;
    if (ENS && PKM) {
      await ENS.charger();
      const cleDe = id => id.startsWith('k:') ? id.slice(2) : ((collection.find(it => String(it.id) === id) || {}).key);
      const clesCl = cl.cartes.filter(id => id !== '-').map(cleDe).filter(Boolean);
      const mes = new Set(colDe(deQui(cl)).map(it => it.key));
      const o = ENS.idees(clesCl, co, ra).find(x => !x.places.every(q => { const id = cl.cartes[p0 + q.place]; return id && id !== '-' && cleDe(id) === q.key; }));
      if (o) ps.unshift({ ens: o, f: 1, titre: T(o.g.t === 'h' ? 'Une page qui raconte une histoire' : 'Compléter le panorama'),
        pq: o.a >= o.n ? T('Tu as les {0} cartes : elles seront posées dans l’ordre.', o.n) : T('Tu en as {0} sur {1}. Les autres seront à trouver, à leur place.', o.a, o.n),
        cartes: o.g.cles.map(k => BYKEY.get(k)).filter(Boolean), pales: new Set(o.g.cles.filter(k => !mes.has(k))) });
    }
    ps.splice(3);
    const d = document.createElement('dialog'); d.className = 'sheet';
    const lib = ded ? T('Page « {0} »', ded) : libres.length ? T(libres.length === 1 ? '1 case libre' : '{0} cases libres', libres.length) : T('Avec tes cartes');
    const vignettes = o => o.cartes.slice(0, 4).map((c, k) => `<span class="mc-id-c${o.trouver || (o.pales && o.pales.has(c.key)) ? ' pale' : ''}" title="${esc(cardName(c))}">${cimg(c, o.its ? { it: o.its[k] } : {})}</span>`).join('') + (o.cartes.length > 4 ? `<span class="mc-id-plus small">+${o.cartes.length - 4}</span>` : '');
    d.innerHTML = `<form class="sheet-in mc-idees" method="dialog"><div class="mc-id-h"><b>${esc(T(ps.length > 1 ? '{0} idées pour cette page' : 'Une idée pour cette page', ps.length))}</b><span class="small">${esc(lib)}${ded ? ` · <button class="mc-lien" value="liberer">${esc(T('Libérer la page'))}</button>` : ''}</span></div>
      ${ps.length ? ps.map((o, k) => `<div class="mc-idee"><b>${esc(o.titre)}</b><span class="small">${esc(o.pq)}</span><div class="mc-id-r">${vignettes(o)}<span class="mc-id-sp"></span><button class="btn${k ? '' : ' primary'}" value="${k}">${esc(T(o.trouver ? 'Ajouter' : 'Ranger ici'))}</button></div></div>`).join('')
        : `<p class="small">${esc(T('Pas d’idée nette pour cette page. Choisis toi-même dans « Modifier ».'))}</p>`}
      <div class="mc-id-pied"><button class="mc-lien" value="autre">${esc(T('Je veux autre chose'))}</button><button class="btn" value="cancel">${esc(T('Fermer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const v = d.returnValue; d.remove();
      if (v === 'autre') { brouillon(cl.id); edSrc = 'toutes'; ADR.hash = '#/classeurs/' + cl.id + '/modifier'; return; }
      if (v === 'liberer') { garderPage(cl.id, p, null); toast(T('Page libérée')); render(); return; }
      const o = v && ps[+v]; if (!o) return; // Retour ou Échap : v est vide, et +'' vaut 0, la première idée (02/01/2027)
      const l = lire().liste, c2 = l.find(x => x.id === cl.id); if (!c2) return;
      if (o.ens) { // le groupe à sa place sur la page ; les cartes déplacées vont dans les cases libres de la page, sinon à la fin
        const idDe = id => id && id !== '-' ? (id.startsWith('k:') ? id.slice(2) : ((collection.find(it => String(it.id) === id) || {}).key)) : null;
        while (c2.cartes.length < p0 + par) c2.cartes.push('-');
        const veut = new Map(o.ens.places.map(q => [p0 + q.place, q.key])), cles = new Set(veut.values()), pris = new Map(), parties = [];
        let env = false, k = 0;
        // 1. les cartes du groupe déjà dans le classeur (hors autres pages dédiées) sont retirées de leur case (elles vont à leur place)
        const dd = pagesDediees(cl.id), ailleurs = x => Math.floor(x / par) !== p && dd[Math.floor(x / par)] != null; // règle : on ne prend rien sur une autre page dédiée
        c2.cartes.forEach((id, x) => { const key = idDe(id); if (key && cles.has(key) && !pris.has(key) && !ailleurs(x)) { pris.set(key, id); c2.cartes[x] = '-'; } });
        // 2. ce qui occupe les cases du groupe est mis de côté
        for (const i of veut.keys()) if (c2.cartes[i] !== '-') { parties.push(c2.cartes[i]); c2.cartes[i] = '-'; }
        // 3. chaque carte à sa place : celle du classeur, sinon un exemplaire libre, sinon à trouver (et dans Mes envies)
        for (const [i, key] of veut) {
          let id = pris.get(key);
          if (!id || id.startsWith('k:')) { const it = exemplaireLibre(key, c2.cartes.concat(parties), deQui(c2)); if (it) id = String(it.id); }
          if (!id) { id = 'k:' + key; if (ajouterEnvie(key, deQui(c2))) env = true; }
          if (id.startsWith('k:')) k++;
          c2.cartes[i] = id;
        }
        for (let i = p0; i < p0 + par && parties.length; i++) if (!veut.has(i) && c2.cartes[i] === '-') c2.cartes[i] = parties.shift();
        c2.cartes.push(...parties);
        while (c2.cartes.length && c2.cartes[c2.cartes.length - 1] === '-') c2.cartes.pop();
        if (env) saveWish();
        if (ecrire(l)) { garderPage(cl.id, p, T('Cartes qui se suivent')); render(); toast(k ? T(k > 1 ? 'Page faite : {0} cartes à trouver (aussi dans Mes envies)' : 'Page faite : 1 carte à trouver (aussi dans Mes envies)', k) : T('Page faite')); }
        return;
      }
      if (o.trouver) { // cartes à trouver : seulement dans les cases vides de cette page
        const trous = libres.slice(); let env = false, k = 0;
        for (const c of o.cartes) { const i = trous.shift(); if (i == null) break; const it = exemplaireLibre(c.key, c2.cartes, deQui(c2)), id = it ? String(it.id) : 'k:' + c.key;
          if (!it && ajouterEnvie(c.key, deQui(c2))) env = true; while (c2.cartes.length < i) c2.cartes.push('-'); c2.cartes[i] = id; k++; }
        if (env) saveWish();
        if (ecrire(l)) { render(); toast(T(k > 1 ? '{0} cartes à trouver posées (aussi dans Mes envies)' : '1 carte à trouver posée (aussi dans Mes envies)', k)); }
        return;
      }
      poserSurPage(c2.cartes, p, par, o.its.map(it => String(it.id)));
      if (ecrire(l)) { garderPage(cl.id, p, o.nom); render(); toast(T('Page « {0} » faite : ses cartes ne seront plus déplacées par les idées.', o.nom)); }
    });
    d.showModal();
  }

  /* ---------- Une idée tirée de toute la collection, en haut de la liste (une seule, « Pas maintenant » = plus jamais) ---------- */
  const NON = 'mcIdeesNon';
  function ideeCollection() {
    if (!PKM) return null;
    let non = []; try { non = JSON.parse(localStorage.getItem(NON) || '[]'); } catch (e) { non = []; }
    const t = +(localStorage.getItem(NON + 'T') || 0); if (Date.now() - t < 3 * 864e5) return null; // une idée tous les quelques jours
    const xs = vtItems(colDe(quiVu())), classes = new Set(lire().liste.flatMap(cl => cl.cartes));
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
    const g = ideeCollection(); if (!g || plein(lire().liste)) return '';
    const im = g.g.slice().sort((a, b) => b.v - a.v).slice(0, 3).map(x => cimg(x.c, { it: x.it })).join('');
    return `<div class="pad"><div class="mc-prop"><span class="mc-eventail" aria-hidden="true">${im}</span><span class="mc-txt"><b>${esc(g.titre)}</b><span class="small">${esc(T('Tu veux un classeur autour de ça ?'))}</span><span class="mc-prop-b"><button type="button" class="btn small" data-mc="idee-oui" data-v="${esc(g.id)}">${esc(T('Créer le classeur'))}</button><button type="button" class="mc-lien" data-mc="idee-non" data-v="${esc(g.id)}">${esc(T('Pas maintenant'))}</button></span></span></div></div>`;
  }

  /* ---------- Scanner un vrai classeur, case par case (scan-continu.js) ---------- */
  // page : une photo par page (page-classeur.js), proposée d'abord ; sinon carte par carte
  // Chaque choix est dessiné (01/01/2027) : les cases de la page, une seule allumée pour « Carte par carte », et le chemin des cartes
  const grille = (co, ra, une) => `<svg viewBox="0 0 ${co * 12 - 3} ${ra * 15 - 3}" aria-hidden="true">${Array.from({ length: co * ra }, (_, i) => `<rect x="${i % co * 12}" y="${Math.floor(i / co) * 15}" width="9" height="12" rx="1.5" fill="currentColor"${une && i ? ' opacity=".35"' : ''}/>`).join('')}</svg>`;
  const CHEMIN = '<svg viewBox="0 0 33 42" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h27v15H3v15h24M22 31l5 5-5 5"/></svg>';
  const DOIGT = '<svg viewBox="0 0 33 42" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="12" height="16" rx="2"/><rect x="19" y="24" width="12" height="16" rx="2" fill="currentColor"/><rect x="19" y="2" width="12" height="16" rx="2" opacity=".35"/><rect x="2" y="24" width="12" height="16" rx="2" opacity=".35"/></svg>';
  const choixScan = (nom, titre, xs, pris) => `<div class="mc-dess" role="radiogroup" aria-label="${esc(T(titre))}">${xs.map(([v, t, im]) => `<label><input type="radio" name="${nom}" value="${v}"${v === pris ? ' checked' : ''}><span>${im}${esc(t)}</span></label>`).join('')}</div>`;
  function feuilleScan(page = 'page') {
    const pages = !!window.CallItPages;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in mc-form mc-scan" method="dialog"><b style="font-size:var(--t-l)">${esc(T('Scanner un classeur'))}</b>
      <input name="nom" class="fld" maxlength="28" autocomplete="off" aria-label="${esc(T('Nom du classeur'))}" placeholder="${esc(T('Nom du classeur'))}">
      ${choixScan('fmt', 'Format', Object.keys(FORMATS).map(f => [f, fmtLabel(f), grille(...FORMATS[f])]), '3x3')}
      ${pages ? choixScan('mode', 'Photos', [['page', T('Page entière'), grille(3, 3)], ['carte', T('Carte par carte'), grille(3, 3, true)]], page === 'page' ? 'page' : 'carte') : ''}
      <div class="mc-parcarte"${pages && page === 'page' ? ' hidden' : ''}>${choixScan('ordre', 'Cases', [['S', T('Dans cet ordre'), CHEMIN], ['main', T('Je choisis'), DOIGT]], 'S')}</div>
      <div class="btns"><button class="btn" value="cancel">${esc(T('Annuler'))}</button><button class="btn primary" value="ok">${esc(T('Commencer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('change', e => { if (e.target.name === 'mode') d.querySelector('.mc-parcarte').hidden = e.target.value === 'page'; });
    d.addEventListener('close', () => {
      const f = d.querySelector('form'), v = d.returnValue; d.remove(); if (v !== 'ok') return;
      const l = lire().liste; if (plein(l)) return;
      const cl = aQui({ id: 'm' + Date.now().toString(36), nom: (f.nom.value.trim() || T('Mon classeur')).slice(0, 28), couleur: COULEURS[0][0], format: f.fmt.value, cartes: [] });
      l.push(cl); if (!ecrire(l)) return;
      CallItScanAlbum.classeur({ id: cl.id, nom: cl.nom, format: cl.format, debut: 0, ordre: f.ordre.value, page: pages && f.mode.value === 'page' });
    });
    d.showModal();
  }
  // « Un classeur » de la fenêtre du scan (24/12/2026) : lequel ? Pas encore de classeur : on en crée un tout de suite
  function choisirScan() {
    const { liste: tous, brut } = lire(), liste = vus(tous); if (!liste.length) { feuilleScan(); return; }
    const m = parId(), hors = brut.hors || {}, d = document.createElement('dialog'); d.className = 'sheet mc-ranger';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(T('Scanner un classeur'))}</b>
      <div class="mc-liste">${liste.map(cl => { const cs = cases(cl, m, hors); return `<button class="mc-ligne" value="${esc(cl.id)}">${couverture(cl, cs.find(x => x && x.c))}<span class="mc-txt"><b data-noi18n>${esc(cl.nom || T('Mon classeur'))}</b><span class="small">${esc(nbLabel(nbCartes(cs)))} · ${esc(fmtLabel(cl.format))}</span></span></button>`; }).join('')}</div>
      <div class="btns">${!plein(tous) ? `<button class="btn" value="neuf">+ ${esc(T('Nouveau classeur'))}</button>` : ''}<button class="btn" value="">${esc(T('Annuler'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => { const v = d.returnValue; d.remove(); if (v === 'neuf') feuilleScan(); else { const cl = v && lire().liste.find(x => x.id === v); if (cl) scanSuite(cl); } });
    d.showModal();
  }
  function scanSuite(cl) {
    const [co, ra] = FORMATS[cl.format], par = co * ra, debut = Math.ceil(cl.cartes.length / par) * par;
    CallItScanAlbum.classeur({ id: cl.id, nom: cl.nom || T('Mon classeur'), format: cl.format, debut, ordre: 'S', page: !!window.CallItPages });
  }
  // la fin du scan : les cartes ajoutées à la collection prennent leur case (scan-continu.js appelle ceci)
  function poserScan(clId, places) { // places : [[case, idExemplaire]]
    const l = lire().liste, cl = l.find(x => x.id === clId); if (!cl) return false;
    for (const [i, id] of places) { if (i < 0 || i >= MAX_CARTES) continue; while (cl.cartes.length < i) cl.cartes.push('-'); cl.cartes[i] = String(id); }
    for (let i = 0; i < cl.cartes.length; i++) if (cl.cartes[i] == null) cl.cartes[i] = '-';
    while (cl.cartes.length && cl.cartes[cl.cartes.length - 1] === '-') cl.cartes.pop();
    pageDe = ''; return ecrire(l);
  }
  /* ---------- Ranger une carte depuis le Scanner (23/12/2026) ----------
     La carte va à sa place « à trouver » si le classeur l'attendait, sinon dans la première poche vide (jamais sur une page
     dédiée à une idée), sinon à la suite. Rien d'autre ne bouge. */
  function placePour(cl, key, m, hors) { // { i : place dans la liste, page }
    const [co, ra] = FORMATS[cl.format], par = co * ra, ded = pagesDediees(cl.id);
    let vus = 0, vide = null;
    for (let i = 0; i < cl.cartes.length; i++) {
      const id = cl.cartes[i]; if (id !== '-' && !carte(id, m, hors)) continue; // carte supprimée : pas affichée, ne compte pas
      const page = Math.floor(vus / par);
      if (id === 'k:' + key) return { i, page };
      if (id === '-' && !vide && !ded[page]) vide = { i, page };
      vus++;
    }
    if (vide) return vide;
    let n = vus; while (ded[Math.floor(n / par)]) n = (Math.floor(n / par) + 1) * par;
    const i = cl.cartes.length + n - vus;
    return i < MAX_CARTES ? { i, page: Math.floor(n / par) } : null;
  }
  function ouEst(itId) {
    const { liste, brut } = lire(), id = String(itId), m = parId(), hors = brut.hors || {};
    for (const cl of liste) {
      const i = cl.cartes.indexOf(id); if (i < 0) continue;
      const [co, ra] = FORMATS[cl.format], avant = cl.cartes.slice(0, i).filter(x => x === '-' || carte(x, m, hors)).length;
      return { id: cl.id, nom: cl.nom || T('Mon classeur'), page: Math.floor(avant / (co * ra)) + 1 };
    }
    return null;
  }
  const sansFin = xs => { while (xs.length && xs[xs.length - 1] === '-') xs.pop(); return xs; };
  // dernier rangement fait d'ici : ce qu'il y avait à cette place, remis si l'on change de classeur
  let dernier = null;
  function ranger(itId, clId) {
    const { liste, brut } = lire(), id = String(itId), it = collection.find(x => String(x.id) === id), cl = liste.find(x => x.id === clId); if (!it || !cl || deQui(it) !== deQui(cl)) return false;
    if (cl.cartes.includes(id)) return true;
    const p = placePour(cl, it.key, parId(), brut.hors || {}); if (!p) return false;
    for (const x of liste) x.cartes = x.cartes.includes(id) ? sansFin(x.cartes.map(y => y === id ? (dernier && dernier.it === id && dernier.cl === x.id ? dernier.avant : '-') : y)) : x.cartes;
    const avant = cl.cartes[p.i] || '-';
    while (cl.cartes.length < p.i) cl.cartes.push('-');
    cl.cartes[p.i] = id;
    if (!ecrire(liste)) return false;
    dernier = { it: id, cl: cl.id, avant }; pageDe = ''; return true;
  }
  function feuilleRanger(itId, fini) {
    const { liste: tous, brut } = lire(), it = collection.find(x => String(x.id) === String(itId)); if (!it) return;
    const liste = tous.filter(x => deQui(x) === deQui(it)); // les classeurs de la personne à qui est la carte
    const m = parId(), hors = brut.hors || {}, ici = ouEst(itId), d = document.createElement('dialog'); d.className = 'sheet mc-ranger';
    let neuf = !liste.length, fmt = '3x3', nom = '';
    const ligne = cl => {
      const cs = cases(cl, m, hors), la = ici && ici.id === cl.id, p = la ? null : placePour(cl, it.key, m, hors), plein = !la && !p;
      return `<button type="button" class="mc-ligne" data-rg="${esc(cl.id)}"${plein ? ' disabled' : ''}${la ? ' aria-current="true"' : ''}>${couverture(cl, cs.find(x => x && x.c))}<span class="mc-txt"><b data-noi18n>${esc(cl.nom || T('Mon classeur'))}</b><span class="small">${esc(nbLabel(nbCartes(cs)))} · ${esc(plein ? T('Plein') : T('Page {0}', la ? ici.page : p.page + 1))}</span></span>${la ? `<span class="mc-rg-ok" aria-hidden="true">✓</span>` : ''}</button>`;
    };
    const dessine = () => {
      d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(T(neuf ? 'Nouveau classeur' : 'Ranger dans un classeur'))}</b>` + (neuf
        ? `<input class="fld" name="nom" maxlength="28" autocomplete="off" aria-label="${esc(T('Nom du classeur'))}" placeholder="${esc(T('Nom du classeur'))}" value="${esc(nom)}">
          <div class="mc-rang"><span class="mc-lab">${esc(T('Format'))}</span><div class="face mc-fmt" role="group">${Object.keys(FORMATS).map(f => `<button type="button" data-rgf="${f}" aria-pressed="${f === fmt}">${esc(fmtLabel(f))}</button>`).join('')}</div></div>
          <div class="btns"><button type="button" class="btn" data-rg="non">${esc(T('Annuler'))}</button><button type="submit" class="btn primary">${esc(T('Créer et ranger'))}</button></div>`
        : `<div class="mc-liste">${liste.map(ligne).join('')}</div>
          <div class="btns">${!plein(tous, deQui(it)) ? `<button type="button" class="btn" data-rg="neuf">+ ${esc(T('Nouveau classeur'))}</button>` : ''}<button type="button" class="btn" data-rg="non">${esc(T('Annuler'))}</button></div>`) + '</form>';
    };
    const poser = id => { if (id && ranger(itId, id)) { d.close(); fini(); } };
    dessine(); document.body.appendChild(d);
    d.addEventListener('click', e => {
      const f = e.target.closest('[data-rgf]');
      if (f) { fmt = f.dataset.rgf; d.querySelectorAll('[data-rgf]').forEach(b => b.setAttribute('aria-pressed', b === f)); return; }
      const b = e.target.closest('[data-rg]'); if (!b) return;
      const v = b.dataset.rg;
      if (v === 'non') { if (neuf && liste.length) { neuf = false; dessine(); } else d.close(); }
      else if (v === 'neuf') { neuf = true; dessine(); d.querySelector('[name="nom"]').focus(); }
      else poser(v);
    });
    d.addEventListener('submit', e => { e.preventDefault(); if (!neuf) return; nom = d.querySelector('[name="nom"]').value.trim(); poser(creer({ nom, format: fmt, qui: deQui(it) })); });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }
  // pour Mes envies : « Pour « Unys », page 1 »
  function pour(key) {
    for (const cl of vus(lire().liste)) { const i = cl.cartes.indexOf('k:' + key); if (i >= 0) { const [co, ra] = FORMATS[cl.format]; return sansTr(T('Pour « {0} », page {1}', cl.nom || T('Mon classeur'), Math.floor(i / (co * ra)) + 1)); } }
    return '';
  }
  // pour l'import d'une collection (import-collection.js, 13/12/2026) : créer des classeurs, places libres, retirer ceux d'un import annulé
  function creer(o) {
    const { liste } = lire(), qui = o.qui == null ? quiVu() : o.qui; if (plein(liste, qui)) return null;
    let id = 'm' + Date.now().toString(36); while (liste.some(x => x.id === id)) id = 'm' + (parseInt(id.slice(1), 36) + 1).toString(36);
    const coul = COULEURS[(liste.length + 1) % COULEURS.length][0];
    liste.push(aQui({ id, nom: String(o.nom || T('Mon classeur')).slice(0, 28), couleur: o.couleur || coul, format: FORMATS[o.format] ? o.format : '3x3', cartes: (o.cartes || []).slice(0, MAX_CARTES).map(String) }, qui));
    return ecrire(liste) ? id : null;
  }
  const libres = () => Math.max(0, MAX - lire().liste.filter(x => deQui(x) === quiVu()).length);
  function supprimer(ids) { const l = lire().liste.filter(x => !ids.includes(x.id)); oublier(ids); ecrire(l); if (window.CallItDessin) ids.forEach(id => CallItDessin.garder(id, null)); }
  Object.assign(window.CallItClasseurs, { choisirScan, poserScan, feuilleScan, pour, FORMATS, creer, libres, supprimer, ouEst, feuilleRanger, partie, deClasseur });

  /* ---------- Gestes ---------- */
  const ici = () => /^#\/classeurs(\/|$)/.test(ADR.hash);
  const redessine = () => render();
  document.addEventListener('click', e => { // à qui est ce classeur : enregistré avec le reste, « Enregistrer »
    const b = ici() && ed && e.target.closest('#app [data-act="mcqui"]'); if (!b) return;
    const nom = document.getElementById('mc-nom'); if (nom) ed.nom = nom.value;
    menuBouton(b, F('À qui'), procheNoms().map(([id, n]) => [id, n, null, procheVign(colDe(id)), true]), ed.qui, v => { ed.qui = v; redessine(); });
  });
  document.addEventListener('click', e => {
    if (!ici()) return;
    const t = e.target.closest('[data-mc],[data-mcf],[data-mcc],[data-mcid],[data-mck],[data-mct],[data-mcs],[data-mcsug]'); if (!t || !app.contains(t)) return;
    const majListe = () => {
      const box = document.getElementById('mc-choix'), y = box ? box.scrollTop : 0;
      if (box) { box.innerHTML = choixHtml(); box.scrollTop = y; }
      const p = document.getElementById('mc-pied-txt'); if (p) p.textContent = piedTxt();
      const sg = document.getElementById('mc-sugg'); if (sg) sg.innerHTML = suggHtml();
    };
    if (t.dataset.mcsug) {
      const id = t.dataset.mcsug; if (ed.cartes.includes(id)) return;
      if (ed.cartes.length >= MAX_CARTES) { toast(tr('1 000 cartes au plus par classeur.')); return; }
      if (ed.remplace != null && ed.cartes[ed.remplace] === '-') { ed.cartes[ed.remplace] = id; ed.remplace = null; } else ed.cartes.push(id);
      majListe(); return;
    }
    if (t.dataset.mcs) { edSrc = t.dataset.mcs; redessine(); const q = document.getElementById('mc-q'); if (q && edSrc === 'toutes' && !edQ) q.focus(); return; }
    if (t.dataset.mct) { const i = placeDe(t.dataset.mct); if (i >= 0 && /^[kn]:/.test(ed.cartes[i])) ed.cartes[i] = (ed.cartes[i][0] === 'k' ? 'n:' : 'k:') + t.dataset.mct; majListe(); return; }
    if (t.dataset.mck) {
      const key = t.dataset.mck, i = placeDe(key);
      if (i >= 0) ed.cartes.splice(i, 1);
      else if (ed.cartes.length >= MAX_CARTES) { toast(tr('1 000 cartes au plus par classeur.')); return; }
      else { const it = exemplaireLibre(key, ed.cartes, ed.qui), id = it ? String(it.id) : 'k:' + key; if (ed.remplace != null && ed.cartes[ed.remplace] === '-') { ed.cartes[ed.remplace] = id; ed.remplace = null; } else ed.cartes.push(id); }
      majListe(); return;
    }
    if (t.dataset.mcid) {
      const id = t.dataset.mcid, i = ed.cartes.indexOf(id);
      if (i >= 0) ed.cartes.splice(i, 1);
      else if (ed.cartes.length >= MAX_CARTES) { toast(tr('1 000 cartes au plus par classeur.')); return; }
      else ed.cartes.push(id);
      // seulement la liste, les suggestions et le pied : le champ de recherche garde le clavier
      majListe(); return;
    }
    if (t.dataset.mcf) { ed.format = t.dataset.mcf; redessine(); return; }
    if (t.dataset.mcc) { ed.couleur = t.dataset.mcc; redessine(); return; }
    const a = t.dataset.mc;
    if (a === 'prec' || a === 'suiv') { page += a === 'suiv' ? 1 : -1; redessine(); return; }
    const clIci = () => { const m = /^#\/classeurs\/([^/?]+)/.exec(ADR.hash); return m && lire().liste.find(x => x.id === m[1]); };
    if (a === 'trou') { const cl = clIci(); if (cl) feuilleTrou(cl, +t.dataset.mci); return; }
    if (a === 'idees') { const cl = clIci(); if (cl) feuilleIdees(cl); return; }
    if (a === 'nouveau') { feuilleDepart(); return; }
    if (a === 'sugg-autre') { suggN++; const sg = document.getElementById('mc-sugg'); if (sg) sg.innerHTML = suggHtml(); return; }
    if (a === 'scan-suite') { const cl = clIci(); if (cl) scanSuite(cl); return; }
    if (a === 'idee-non') { let non = []; try { non = JSON.parse(localStorage.getItem(NON) || '[]'); } catch (er) { non = []; } non.push(t.dataset.v); try { localStorage.setItem(NON, JSON.stringify(non.slice(-200))); localStorage.setItem(NON + 'T', String(Date.now())); } catch (er) { /* rien */ } redessine(); return; }
    if (a === 'idee-oui') {
      const g = ideeCollection(); if (!g || g.id !== t.dataset.v) return;
      const l = lire().liste; if (plein(l)) return;
      const cl = aQui({ id: 'm' + Date.now().toString(36), nom: String(g.nom).slice(0, 28), couleur: COULEURS[0][0], format: '3x3', cartes: g.g.slice(0, MAX_CARTES).map(x => String(x.it.id)) });
      l.push(cl); if (ecrire(l)) ADR.hash = '#/classeurs/' + cl.id;
      return;
    }
    if (a === 'dessin' || a === 'photos') {
      const nom = document.getElementById('mc-nom'); if (nom) ed.nom = nom.value;
      const moi = ed; CallItDessin.ouvrir(ed.dessin, ed.couleur, a).then(d => { if (d === undefined || ed !== moi) return; ed.dessin = d; redessine(); });
      return;
    }
    if (a === 'couv-plus') {
      feuilleActions(T('Couverture'), [['part', 'share', T('Partager')], ['non', 'bin', T('Retirer'), 1]], v => {
        if (!ed) return; if (v === 'non') { ed.dessin = null; redessine(); return; }
        const nom = document.getElementById('mc-nom'); CallItDessin.partager(ed.dessin, (nom ? nom.value.trim() : ed.nom) || T('Mon classeur'), ed.couleur);
      });
      return;
    }
    if (a === 'menu-partage') { const cl = lire().liste.find(x => x.id === t.dataset.mcpid); if (cl) menuPartage(cl); return; }
    if (a === 'suppr') { edConf = true; redessine(); return; }
    if (a === 'non') { edConf = false; redessine(); return; }
    if (a === 'oui') {
      const l = lire().liste.filter(x => x.id !== ed.id);
      if (ecrire(l)) { oublier([ed.id]); const n = ed.nom; if (window.CallItDessin) CallItDessin.garder(ed.id, null); ed = null; ADR.hash = '#/classeurs'; toast(sansTr(F('Classeur « {0} » supprimé', n || T('Mon classeur')))); }
      return;
    }
    if (a === 'ok') {
      const nom = (document.getElementById('mc-nom') || {}).value; if (nom != null) ed.nom = nom;
      ed.nom = ed.nom.trim().slice(0, 28);
      const l = lire().liste;
      let id = ed.id;
      if (plein(l.filter(x => x.id !== id), ed.qui)) { toast(tr('21 classeurs au plus.')); return; }
      // « Je l'ai » : la carte entre dans ma collection ; « à trouver » : elle va dans mes envies
      let col = false, env = false;
      const cartes = ed.cartes.slice(0, MAX_CARTES).map(x => {
        if (x.startsWith('n:')) { const c = BYKEY.get(x.slice(2)); if (!c) return null; col = true; if (retirerEnvie(c.key, ed.qui)) env = true; return String(nouvelExemplaire(c, ed.qui).id); }
        if (x.startsWith('k:') && BYKEY.get(x.slice(2)) && ajouterEnvie(x.slice(2), ed.qui)) env = true;
        return x;
      }).filter(Boolean);
      while (cartes.length && cartes[cartes.length - 1] === '-') cartes.pop();
      // Le classeur est à quelqu'un d'autre : ses cartes le suivent, et quittent les classeurs de l'ancienne personne
      const m = parId(), suivent = cartes.filter(x => m.has(x) && deQui(m.get(x)) !== ed.qui), passe = id && deClasseur(id) !== ed.qui;
      const obj = aQui({ id, nom: ed.nom, couleur: ed.couleur, format: ed.format, cartes }, ed.qui);
      suivent.forEach(x => aQui(m.get(x), ed.qui));
      if (col || suivent.length) { saveCol(); recordHistory(); }
      if (env) saveWish();
      if (id) { const i = l.findIndex(x => x.id === id); if (i >= 0) l[i] = obj; else return; }
      else { id = obj.id = 'm' + Date.now().toString(36); l.push(obj); }
      if (suivent.length) accorder(l, suivent);
      if (ecrire(l)) {
        if (window.CallItDessin) CallItDessin.garder(id, ed.dessin);
        if (passe) { const qui = ed.qui, n = suivent.length; procheVu = procheVu === '*' ? '*' : qui; if (window.CallItColScreen) CallItColScreen.reset(); toast(qui ? sansTr(n ? F(n > 1 ? 'Chez {0}, avec ses {1} cartes' : 'Chez {0}, avec sa carte', nomProche(qui), n) : F('Chez {0}', nomProche(qui))) : tr('Revenu dans tes classeurs')); }
        ed = null; pageDe = ''; ADR.hash = '#/classeurs/' + id; }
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
    CallItPhotos.fichier(f).then(ph => { if (!ph || ed !== moi) return; ed.dessin = CallItDessin.avecPhoto(ed.dessin, ph); redessine(); });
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
  addEventListener('hashchange', () => { if (!/^#\/classeurs\/(nouveau|[^/]+\/modifier)/.test(ADR.hash)) ed = null; });
})();
