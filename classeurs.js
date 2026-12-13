/* CallIt! · « Mes classeurs » dans Ma collection (12/12/2026, demande de Jérémie : « mes classeurs là où il y avait mes decks »).
   Les classeurs que l'on se fait soi-même (nom, couleur, format 2×2, 3×3 ou 4×3, cartes de sa collection) existaient
   seulement dans la salle 3D. Ici, ils s'ouvrent à plat, page par page, sans passer par la salle :
   - #/classeurs : la liste, « + Nouveau classeur » ;
   - #/classeurs/<id> : les pages du classeur (flèches ou glisser du doigt), toucher une carte ouvre sa fiche ;
   - #/classeurs/nouveau et #/classeurs/<id>/modifier : nom, couleur, format, choix des cartes, supprimer.
   Les classeurs restent au même endroit que ceux de la salle (clé locale callit-salle-3d-appli[-jeu], champ mesClasseurs) :
   un classeur fait ici est dans la salle, et inversement. Mêmes limites que la salle : 21 classeurs, 1 000 cartes, nom de 28 lettres.
   Les cartes « k:… » (ajoutées dans la salle depuis toute la base, sans les avoir) sont gardées et montrées avec ☆. */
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
  const cases = (cl, m, hors) => cl.cartes.map(id => carte(id, m, hors)).filter(Boolean);
  const nbLabel = n => n === 1 ? T('1 carte') : T('{0} cartes', n);
  const fmtLabel = f => f.replace('x', '×');

  // la couverture : son dessin en pixel art s'il y en a un (classeurs-dessin.js), sinon sa première carte en fenêtre
  const dessinDe = cl => (cl.dessin !== undefined ? cl.dessin : (window.CallItDessin && cl.id ? CallItDessin.lire(cl.id) : null));
  function couverture(cl, x) {
    const d = dessinDe(cl), u = d && CallItDessin.image(d);
    if (u) return `<span class="mc-cover a-dessin" style="--cl:${esc(cl.couleur)}" aria-hidden="true"><img class="mc-cover-px" src="${u}" alt=""></span>`;
    const im = x && x.c ? cimg(x.c, { it: x.it }) : '';
    return `<span class="mc-cover" style="--cl:${esc(cl.couleur)}" aria-hidden="true">${im ? `<span class="mc-cover-im">${im}</span>` : ''}</span>`;
  }

  /* ---------- Écrans ---------- */
  const entete = (titre, action) => `<div class="top">${backBtn('#/classeurs')}<h1 class="title">${esc(titre)}</h1>${action || ''}</div>`;

  function vueListe() {
    const { liste, brut } = lire(), m = parId(), hors = brut.hors || {};
    const head = `<div class="top"><h1 class="title">${esc(T('Ma collection'))}</h1></div>${colTabs('classeurs')}`;
    const salle = window.CallItSalle && CallItSalle.dispo() ? `<a class="mc-salle small" href="#/salle">${esc(T('Aussi dans ta salle 3D'))}</a>` : '';
    if (!collection.length && !liste.length) {
      return head + `<div class="pad"><div class="note impasse"><span>${esc(T('Ajoute des cartes à ta collection pour faire tes classeurs.'))}</span><a class="btn small primary" href="#/scanner">${esc(T('Scanner'))}</a></div></div>` + tabs('collection');
    }
    const nouveau = liste.length < MAX ? `<a class="btn primary" href="#/classeurs/nouveau">+ ${esc(T('Nouveau classeur'))}</a>` : `<span class="small">${esc(T('21 classeurs au plus.'))}</span>`;
    if (!liste.length) {
      return head + `<div class="pad mc-vide"><p>${esc(T('Range tes cartes comme dans un vrai classeur : un nom, une couleur et des pages de 4, 9 ou 12 cartes.'))}</p><div class="mc-actions">${nouveau}${salle}</div></div>` + tabs('collection');
    }
    const lignes = liste.map(cl => {
      const cs = cases(cl, m, hors), [co, ra] = FORMATS[cl.format], pages = Math.max(1, Math.ceil(cs.length / (co * ra)));
      return `<a class="mc-ligne" href="#/classeurs/${esc(cl.id)}">${couverture(cl, cs.find(x => x.c))}<span class="mc-txt"><b>${esc(cl.nom || T('Mon classeur'))}</b><span class="small">${esc(nbLabel(cs.length))} · ${esc(fmtLabel(cl.format))} · ${esc(pages === 1 ? T('1 page') : T('{0} pages', pages))}</span></span><span class="mc-chev" aria-hidden="true">›</span></a>`;
    }).join('');
    return head + `<div class="pad mc-actions">${nouveau}${salle}</div><div class="pad"><div class="mc-liste">${lignes}</div></div>` + tabs('collection');
  }

  let page = 0, pageDe = '';
  function vueClasseur(id) {
    const { liste, brut } = lire(), cl = liste.find(x => x.id === id);
    if (!cl) return entete(T('Mes classeurs')) + impasse(esc(T('Ce classeur n’existe plus.')), [['#/classeurs', 'Mes classeurs']]) + tabs('collection');
    const cs = cases(cl, parId(), brut.hors || {}), [co, ra] = FORMATS[cl.format], par = co * ra, pages = Math.max(1, Math.ceil(cs.length / par));
    if (pageDe !== id) { page = 0; pageDe = id; }
    page = Math.min(Math.max(0, page), pages - 1);
    const partage = cs.length || dessinDe(cl) ? `<button class="iconbtn mc-partage" data-mc="menu-partage" data-mcpid="${esc(cl.id)}" aria-label="${esc(T('Partager'))}" title="${esc(T('Partager'))}">${icon('share')}</button>` : '';
    const modif = `<span class="mc-tete-actions">${partage}<a class="btn small" href="#/classeurs/${esc(cl.id)}/modifier">${esc(T('Modifier'))}</a></span>`;
    const poche = x => {
      if (!x) return '<span class="mc-poche vide"></span>';
      if (!x.c) return `<span class="mc-poche envie"><span class="mc-nom">${esc(x.nom)}</span><span class="mc-star" aria-hidden="true">☆</span></span>`;
      return `<a class="mc-poche${x.envie ? ' envie' : ''}" href="#/carte/${esc(x.c.key)}" aria-label="${esc(cardName(x.c))}">${cimg(x.c, { it: x.it })}${x.envie ? '<span class="mc-star" aria-hidden="true">☆</span>' : ''}</a>`;
    };
    const feuille = Array.from({ length: par }, (_, i) => poche(cs[page * par + i])).join('');
    const nav = pages > 1 ? `<div class="mc-nav"><button class="iconbtn" data-mc="prec" aria-label="${esc(T('Page précédente'))}"${page ? '' : ' disabled'}>‹</button><span>${esc(T('Page {0} sur {1}', page + 1, pages))}</span><button class="iconbtn" data-mc="suiv" aria-label="${esc(T('Page suivante'))}"${page < pages - 1 ? '' : ' disabled'}>›</button></div>` : '';
    const vide = !cs.length ? `<p class="small mc-note">${esc(T('Ce classeur est vide. Touche « Modifier » pour choisir ses cartes.'))}</p>` : '';
    return entete(cl.nom || T('Mon classeur'), modif)
      + `<div class="pad"><div class="mc-ouvert" style="--ar:${(co * 63 / (ra * 88)).toFixed(3)}"><div class="mc-sous"><span>${esc(nbLabel(cs.length))} · ${esc(fmtLabel(cl.format))}</span>${nav}</div><div class="mc-classeur" style="--cl:${esc(cl.couleur)}" data-mc-glisse><div class="mc-page f${cl.format}">${feuille}</div></div>${vide}</div></div>` + tabs('collection');
  }

  /* L'éditeur : un brouillon, enregistré seulement avec le bouton du bas */
  let ed = null, edQ = '', edConf = false;
  function brouillon(id) {
    if (ed && ed.pour === (id || 'nouveau')) return ed;
    const cl = id && lire().liste.find(x => x.id === id);
    edQ = ''; edConf = false;
    ed = cl ? { pour: id, id, nom: cl.nom, couleur: cl.couleur, format: cl.format, cartes: cl.cartes.slice(), dessin: window.CallItDessin ? CallItDessin.lire(id) : null }
      : { pour: 'nouveau', id: '', nom: '', couleur: COULEURS[0][0], format: '3x3', cartes: [], dessin: null };
    return ed;
  }
  function choixHtml() {
    const items = typeof vtItems === 'function' ? vtItems() : [];
    const q = norm(edQ.trim()), pos = new Map(ed.cartes.map((id, i) => [id, i + 1]));
    const l = items.filter(x => !q || norm(cardName(x.c) + ' ' + setName(x.c.set) + ' ' + x.c.num).includes(q)).slice(0, 300);
    if (!l.length) return `<p class="small mc-note">${esc(items.length ? T('Aucune carte de ta collection ne correspond.') : T('Ajoute des cartes à ta collection pour faire tes classeurs.'))}</p>`;
    return l.map(x => { const id = String(x.it.id), n = pos.get(id); return `<button type="button" class="mc-choix${n ? ' on' : ''}" data-mcid="${esc(id)}" aria-pressed="${!!n}"><span class="mc-vign">${cimg(x.c, { it: x.it })}</span><span class="mc-txt"><b>${esc(cardName(x.c))}</b><span class="small">${esc(setName(x.c.set))} · ${esc(numLabel(x.c))}</span></span><span class="mc-num">${n || ''}</span></button>`; }).join('')
      + (l.length === 300 ? `<p class="small mc-note">${esc(T('Cherche une carte pour voir les autres.'))}</p>` : '');
  }
  const piedTxt = () => nbLabel(ed.cartes.length);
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
        ${window.CallItDessin ? `<div class="mc-rang"><span class="mc-lab">${esc(T('Dessin'))}</span><button type="button" class="btn small" data-mc="dessin">${esc(T(ed.dessin ? 'Modifier le dessin' : 'Dessiner la couverture'))}</button>${ed.dessin ? `<button type="button" class="iconbtn mc-partage" data-mc="partager" aria-label="${esc(T('Partager la couverture'))}" title="${esc(T('Partager la couverture'))}">${icon('share')}</button><button type="button" class="mc-lien-suppr" data-mc="sansdessin">${esc(T('Retirer'))}</button>` : `<span class="small mc-par">${esc(T('en pixel art'))}</span>`}</div>` : ''}
        <div class="mc-rang"><span class="mc-lab">${esc(T('Format'))}</span><div class="face mc-fmt" role="group">${fmt}</div><span class="small mc-par">${esc(T('{0} cartes par page', par))}</span></div>
        <div class="mc-cartes-tete"><b>${esc(T('Choisir les cartes'))}</b><span class="small">${esc(T('dans l’ordre où tu les touches'))}</span></div>
        <label class="ce-q mc-q"><span class="sr">${esc(T('Chercher dans ma collection'))}</span>${typeof icon === 'function' ? icon('search', 18) : ''}<input id="mc-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(T('Chercher…'))}" value="${esc(edQ)}"></label>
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

  /* ---------- Gestes ---------- */
  const ici = () => /^#\/classeurs(\/|$)/.test(location.hash);
  const redessine = () => render();
  document.addEventListener('click', e => {
    if (!ici()) return;
    const t = e.target.closest('[data-mc],[data-mcf],[data-mcc],[data-mcid]'); if (!t || !app.contains(t)) return;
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
      const obj = { id, nom: ed.nom, couleur: ed.couleur, format: ed.format, cartes: ed.cartes.slice(0, MAX_CARTES) };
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
