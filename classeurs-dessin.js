/* CallIt! · Couverture de classeur en pixel art (idée du 12/12/2026 : « le joueur choisit la grille, la palette,
   et après il peut zoomer dedans »).
   - Grille 16×20, 24×30, 32×40, 48×60 ou 64×80 (la forme de la couverture) ; changer de grille garde le dessin (agrandi ou réduit).
   - Palettes au choix (Classique, Énergies, Pastel, Rétro, Néon) + une couleur à soi. Outils simplifiés (son retour du 12/12) :
     « Dessiner / Gommer / Remplir » écrits en toutes lettres (ce que fait le doigt) ; toucher une couleur revient à Dessiner ;
     Remplir sert une fois puis revient à Dessiner. Zoom : boutons posés sur le dessin.
   - Partir d'une image (une carte de sa collection ou une photo) : pixelisée dans la grille et la palette choisies, avec une
     palette « De l'image » (16 couleurs tirées de l'image). Tant qu'on n'a pas retouché, changer de grille ou de palette refait les cases.
   - Zoom : deux doigts (pincer, glisser), molette ou boutons − / + ; un doigt dessine.
   - Taille du pinceau et de la gomme, et motifs prêts à poser (23/12/2026, sa demande) : on déplace le motif, on règle sa taille
     avec la même rangée « Taille », puis « Poser ». Les fonds (damier, rayures…) ne remplissent que les cases vides.
     Motifs dessinés pour CallIt! : ni logo, ni Poké Ball, ni symbole officiel.
   - Une case vide laisse voir la couleur du classeur.
   Le dessin est gardé sur l'appareil, à part des classeurs (la salle 3D réécrit la liste des classeurs sans connaître
   ce champ) : clé callit-classeurs-dessins[-jeu], { <id du classeur>: { w, h, cols: [couleurs], p: 'cases' } },
   chaque case = un caractère (0 = vide, 1-9a-z = n° de couleur dans cols).
   13/12/2026 (« on avait dit qu'on laissait aussi la possibilité de rajouter une photo ») : une photo telle quelle
   peut faire la couverture ; le pixel art se dessine par-dessus (case vide = la photo).
   23/12/2026 (« le dessin reste par-dessus, il faudrait donner plus de liberté ») : jusqu'à 6 photos (classeurs-photos.js),
   champs photos, disp ('libre' ou le n° de la disposition) et pos (le dessin 'devant', 'derriere' ou 'masque'). L'ancien champ
   photo (une seule, 480×600) est encore lu. */
(function () {
  'use strict';
  const GRILLES = [[16, 20], [24, 30], [32, 40], [48, 60], [64, 80]];
  const PALETTES = [
    ['Classique', ['#000000', '#ffffff', '#7f7f7f', '#c3c3c3', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#3949ab', '#8e24aa', '#ec407a', '#6d4c41', '#ffccbc', '#80deea', '#c5e1a5']],
    ['Énergies', ['#a8a77a', '#ee8130', '#6390f0', '#7ac74c', '#f7d02c', '#96d9d6', '#c22e28', '#a33ea1', '#e2bf65', '#a98ff3', '#f95587', '#a6b91a', '#b6a136', '#735797', '#6f35fc', '#705746', '#b7b7ce', '#d685ad', '#111111', '#ffffff']],
    ['Pastel', ['#ffd1dc', '#ffb7b2', '#ffdac1', '#fff1a8', '#e2f0cb', '#b5ead7', '#c7ceea', '#a0c4ff', '#bdb2ff', '#ffc6ff', '#fffffc', '#9a8c98']],
    ['Rétro', ['#0f380f', '#306230', '#8bac0f', '#9bbc0f', '#e0f8d0', '#081820']],
    ['Néon', ['#ff2a8a', '#ff6b00', '#ffe600', '#39ff14', '#00f0ff', '#2d7bff', '#b026ff', '#ffffff', '#0b0b12']]
  ];
  const TAILLES = [1, 2, 3, 5, 8]; // cases de côté (pinceau, gomme)
  const ENCRE = '#1b1c20'; // le contour des motifs
  // [nom, couleurs, lignes] : une lettre = une couleur, un point = vide ; le contour est ajouté tout seul
  const MOTIFS = [
    ['Étoile', { a: '#fdd835', h: '#fff6b0', b: '#fb8c00' }, '.....a.....|....aaa....|....aaa....|aaahaaaaaab|.aahaaaaab.|..aaaaaab..|..aaaaaab..|.aaaabaaab.|.aab...aab.|.b.......b.'],
    ['Cœur', { a: '#e53935', h: '#ffb3ae', b: '#a31c1c' }, '..aa...aa..|.ahha.aaaa.|ahhaaaaaaab|ahaaaaaaaab|aaaaaaaaaab|.aaaaaaaab.|..aaaaaab..|...aaaab...|....aab....|.....b.....'],
    ['Éclair', { a: '#fdd835', h: '#fff6b0', b: '#fb8c00' }, '....aaaa.|...haaa..|...haa...|..haaa...|..haaaaa.|.haaaab..|....aab..|...aab...|...ab....|..ab.....|..b......'],
    ['Flamme', { a: '#e53935', b: '#fb8c00', c: '#fdd835' }, '....a....|...aa....|...aaa.a.|.a.aaaaa.|.aaabaaaa|aaabbbaaa|aabbbbbaa|aabbcbbaa|aabbccbaa|.abcccba.|..accca..'],
    ['Goutte', { a: '#1e88e5', h: '#a8dcff', b: '#12569c' }, '....a....|....a....|...aaa...|...aaa...|..aaaaa..|..haaaa..|.haaaaab.|.haaaaab.|.ahaaabb.|..aaabb..|...bbb...'],
    ['Feuille', { a: '#43a047', h: '#b7e07a', b: '#256b2a' }, '.......aaa|....aaaaha|..aaaaahaa|.aaaaahaa.|.aaaahaaa.|aaaahaaab.|aaahaaab..|aahaaab...|.haabb....|h.........'],
    ['Lune', { a: '#ffe58a', b: '#e0ab3a' }, '...aaaa..|..aaa....|.aaa.....|.aa......|aaa......|aaa......|aaab.....|.aaab...a|.aaaabbaa|..aaaaab.|....bbb..'],
    ['Fleur', { a: '#ec7fb0', b: '#c74c86', c: '#fdd835' }, '....aaa....|...aaaaa...|.aa.aaa.aa.|aaaaacaaaaa|aaaacccaaaa|.aaaacaaaa.|...aabaa...|..aaabaaa..|..aaa.aaa..|...a...a...'],
    ['Couronne', { a: '#fdd835', b: '#fb8c00', r: '#e53935', s: '#1e88e5' }, 'a....a....a|a....a....a|aa..aaa..aa|aaa.aaa.aaa|aaaaaaaaaaa|aaraasaaraa|aaaaaaaaaaa|bbbbbbbbbbb'],
    ['Diamant', { a: '#5cc8ea', h: '#d8f6ff', b: '#2b86b8' }, '..aahhhab..|.aahhhaaab.|aahhhaaaabb|bbbbbbbbbbb|.aahhhaabb.|..aahhabb..|...ahhab...|....hab....|.....b.....'],
    ['Nuage', { h: '#ffffff', a: '#c9dcea' }, '....hhh......|...hhhhh.hh..|.hhhhhhhhhhh.|hhhhhhhhhhhhh|hhhhhhhhhhhha|.aaaaaaaaaaa.'],
    ['Arc-en-ciel', { r: '#e53935', o: '#fb8c00', y: '#fdd835', g: '#43a047', b: '#1e88e5' }, '....rrrrr....|..rrooooorr..|.rooyyyyyoor.|.royygggyyor.|royygbbbgyyor|roygbb.bbgyor|roygb...bgyor'],
    ['Patte', { a: '#c98a5e', b: '#8d5a3a' }, '....aa...aa....|....aa...aa....|....bb...bb....|.aa.........aa.|.aa...aaa...aa.|.bb..aaaaa..bb.|....aaaaaaa....|...aaaaaaaaa...|...aaaaaaaaa...|...baaabaaab...|....bb...bb....']
  ].map(([nom, cols, txt]) => {
    const l = txt.split('|'), w = Math.max(...l.map(x => x.length)) + 2, h = l.length + 2, p = new Array(w * h).fill('');
    l.forEach((r, y) => [...r].forEach((c, x) => { if (cols[c]) p[(y + 1) * w + x + 1] = cols[c]; }));
    const plein = p.slice(); // contour : les cases vides qui touchent le motif par un côté
    p.forEach((c, i) => { const x = i % w; if (!c && ((x && plein[i - 1]) || (x < w - 1 && plein[i + 1]) || plein[i - w] || plein[i + w])) p[i] = ENCRE; });
    return { nom, w, h, p };
  });
  // fonds : quelles cases reçoivent la couleur choisie (u = l'unité, plus grande sur une grille fine)
  const FONDS = [
    ['Damier', (x, y, u) => ((x / (2 * u) | 0) + (y / (2 * u) | 0)) % 2 === 0],
    ['Rayures', (x, y, u) => (x / (2 * u) | 0) % 2 === 0],
    ['Diagonales', (x, y, u) => ((x + y) / (2 * u) | 0) % 2 === 0],
    ['Petits carrés', (x, y, u) => { const X = x / u | 0, Y = y / u | 0, k = (Y / 3 | 0) % 2 ? 3 : 0; return Y % 3 < 2 && (X + k) % 6 < 2; }],
    ['Losanges', (x, y, u) => { const X = (x / u | 0) % 8, Y = (y / u | 0) % 8, d = Math.abs(X - 4) + Math.abs(Y - 4); return d === 4; }],
    ['Vagues', (x, y, u) => ((y / u | 0) + [0, 0, 1, 2, 2, 2, 1, 0][(x / u | 0) % 8]) % 5 < 2]
  ];
  const unite = w => Math.max(1, Math.round(w / 24));
  const vignette = (w, h, p) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); p.forEach((q, i) => { if (q) { x.fillStyle = q; x.fillRect(i % w, (i / w) | 0, 1, 1); } }); return c.toDataURL('image/png'); };
  const CH = '0123456789abcdefghijklmnopqrstuvwxyz';
  const cleD = (g = GAME) => 'callit-classeurs-dessins' + (g && g !== 'pkm' ? '-' + g : '');
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  const e = s => (typeof esc === 'function' ? esc(s) : String(s));

  /* ---------- Garder et montrer ---------- */
  const P = () => window.CallItPhotos, POS = ['devant', 'derriere', 'masque'];
  const photosDe = d => P().de(d), posDe = d => (d && d.pos) || 'devant';
  const PLACE = 3600000; // caractères : au-delà, une photo de plus empêcherait d'enregistrer la collection sur cet appareil
  const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  const valide = d => d && (d.photo === undefined || (typeof d.photo === 'string' && d.photo.length < 400000 && PHOTO.test(d.photo))) && (d.photos === undefined || P().valide(d.photos)) && (d.pos === undefined || POS.includes(d.pos)) && Number.isInteger(d.w) && Number.isInteger(d.h) && GRILLES.some(([w, h]) => w === d.w && h === d.h)
    && Array.isArray(d.cols) && d.cols.length <= 35 && d.cols.every(c => /^#[0-9a-f]{6}$/i.test(c)) && typeof d.p === 'string' && d.p.length === d.w * d.h;
  function tous(g) { try { const o = JSON.parse(localStorage.getItem(cleD(g)) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (er) { return {}; } }
  const lire = id => { const d = tous()[id]; return valide(d) ? d : null; };
  function garder(id, d, g, recu) { // recu : vient du compte, à garder sans bruit
    const o = tous(g), avant = o[id]; if (d && valide(d) && (photosDe(d).length || /[1-9a-z]/.test(d.p))) o[id] = d; else delete o[id];
    try {
      if (o[id] && photosDe(d).length) { // il doit rester de la place pour le reste de l'appli
        let n = JSON.stringify(o).length; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== cleD(g)) n += k.length + (localStorage.getItem(k) || '').length; }
        if (n > PLACE && JSON.stringify(d).length > JSON.stringify(avant || '').length) throw new Error('place');
      }
      localStorage.setItem(cleD(g), JSON.stringify(o)); if (!recu) { if (avant && !o[id]) markDeleted('d:' + (g || GAME) + ':' + id, 'suivi'); synchroBientot(); } return true; } catch (er) { if (!recu && typeof toast === 'function') toast(T('Plus de place sur cet appareil pour la photo de couverture.')); return false; }
  }
  const cache = new Map();
  function image(d) { // les cases seulement (les photos : CallItPhotos.html)
    if (!valide(d) || !/[1-9a-z]/.test(d.p)) return '';
    const k = d.w + 'x' + d.h + d.cols.join('') + d.p; if (cache.has(k)) return cache.get(k);
    const c = document.createElement('canvas'); c.width = d.w; c.height = d.h;
    const x = c.getContext('2d');
    for (let i = 0; i < d.p.length; i++) { const n = CH.indexOf(d.p[i]); if (n > 0 && d.cols[n - 1]) { x.fillStyle = d.cols[n - 1]; x.fillRect(i % d.w, (i / d.w) | 0, 1, 1); } }
    const u = c.toDataURL('image/png'); if (cache.size > 60) cache.clear(); cache.set(k, u); return u;
  }

  // ajouter une photo (lue par CallItPhotos.fichier) à une couverture qui n'en a pas : elle prend toute la place
  function avecPhoto(d, ph) {
    const base = d && valide(d) ? Object.assign({}, d) : { w: GRILLES[1][0], h: GRILLES[1][1], cols: [], p: '0'.repeat(GRILLES[1][0] * GRILLES[1][1]) };
    delete base.photo; base.photos = P().ranger([ph], 0); base.disp = 0; return base;
  }
  // la couverture en HTML : les photos et les cases, dans l'ordre choisi ('' si elle est vide)
  function html(d) {
    if (!valide(d)) return ''; const l = photosDe(d), pos = l.length ? posDe(d) : 'devant', u = image(d), px = u && pos !== 'masque' ? `<img class="mc-cover-px" src="${u}" alt="">` : '';
    return pos === 'derriere' ? px + P().html(l) : P().html(l) + px;
  }

  /* ---------- L'atelier ---------- */
  // ouvrir(dessin ou null, couleur du classeur) → Promise : le dessin, null (tout effacé) ou undefined (annulé)
  function ouvrir(dessin, fond, onglet) {
    return new Promise(fin => {
      let [W, H] = dessin && valide(dessin) ? [dessin.w, dessin.h] : GRILLES[1];
      // les photos : copies, pour pouvoir annuler
      let photos = dessin && valide(dessin) ? photosDe(dessin).map(p => Object.assign({}, p)) : [], pos = dessin ? posDe(dessin) : 'devant', sel = -1, geP = null;
      let disp = !photos.length ? 0 : dessin.photos ? (dessin.disp === 'libre' || !(P().DISPOS[photos.length] || [])[dessin.disp] ? 'libre' : dessin.disp) : 0;
      const pileP = [];
      if (photos.length) P().charger(photos).then(() => dessiner());
      onglet = onglet === 'photos' ? 'photos' : 'dessin';
      // en mémoire : une couleur par case ('' = vide)
      let px = new Array(W * H).fill('');
      if (dessin && valide(dessin)) for (let i = 0; i < px.length; i++) { const n = CH.indexOf(dessin.p[i]); px[i] = n > 0 ? dessin.cols[n - 1] || '' : ''; }
      let pal = 0, couleur = PALETTES[0][1][0], outil = 'crayon', perso = '', taille = 1;
      let motif = null; // le motif qu'on est en train de placer : { m, k (agrandi k fois), x, y (sa case en haut à gauche) }
      let survol = -1; // la case sous la souris, pour montrer ce que le pinceau va toucher
      // partir d'une image : la source est gardée tant qu'on n'a pas retouché, pour refaire les cases si on change de grille ou de palette
      let source = null, cadre = null, retouche = false, palImg = null, illus = true;
      const listePal = () => (palImg ? [['De l’image', palImg]] : []).concat(PALETTES);
      const pile = []; // pour « Annuler » : l'état d'avant chaque geste
      const box = document.createElement('div'); box.className = 'px-atelier'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('Dessiner la couverture'));
      const ico = {
        crayon: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
        gomme: '<path d="M8 20h12"/><path d="M4.5 15.5l9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H7z"/>',
        remplir: '<path d="M10.5 3.5L3 11a1.8 1.8 0 0 0 0 2.6l5.4 5.4a1.8 1.8 0 0 0 2.6 0l7-7"/><path d="M9.2 2.2L18 11l3 .3"/><path d="M4 12.6h12.6l-5.9 5.9a1.4 1.4 0 0 1-2 0z" fill="currentColor" stroke="none"/><path d="M21 15c0 1.3 1.1 2.2 1.1 3.3a1.1 1.1 0 0 1-2.2 0c0-1.1 1.1-2 1.1-3.3z" stroke-width="1.4"/>',
        annuler: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
        vider: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
        moins: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/>',
        plus: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/>'
      };
      const svg = k => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ico[k]}</svg>`;
      box.innerHTML = `<div class="px-tete"><button type="button" class="btn small" data-px="annuler-tout">${e(T('Annuler'))}</button><b>${e(T('Couverture'))}</b><button type="button" class="btn small primary" data-px="ok">${e(T('Valider'))}</button></div>
        <div class="px-zone"><canvas></canvas><div class="px-motif" hidden><button type="button" class="btn small primary" data-px="poser">${e(T('Poser'))}</button><button type="button" class="btn small" data-px="motif-non">${e(T('Retirer'))}</button></div><div class="px-zoom"><button type="button" class="px-outil" data-px="moins" aria-label="${e(T('Dézoomer'))}">${svg('moins')}</button><button type="button" class="px-outil" data-px="plus" aria-label="${e(T('Zoomer'))}">${svg('plus')}</button></div></div>
        <div class="px-bas">
          <div class="px-ligne px-onglets"><div class="face" role="group" aria-label="${e(T('Couverture'))}"><button type="button" data-pxo="photos" aria-pressed="${onglet === 'photos'}">${e(T('Photos'))}</button><button type="button" data-pxo="dessin" aria-pressed="${onglet === 'dessin'}">${e(T('Dessin'))}</button></div><span class="px-sep"></span><button type="button" class="px-outil" data-ph="annuler" aria-label="${e(T('Annuler'))}" title="${e(T('Annuler'))}">${svg('annuler')}</button></div>
          <div class="px-pan px-pan-photos"></div>
          <div class="px-pan px-pan-dessin">
          <div class="px-ligne px-pos"><span class="px-lab">${e(T('Dessin'))}</span><div class="face" role="group" aria-label="${e(T('Dessin'))}">${[['devant', 'Devant'], ['derriere', 'Derrière'], ['masque', 'Masqué']].map(([k, l]) => `<button type="button" data-pxpos="${k}" aria-pressed="${k === pos}">${e(T(l))}</button>`).join('')}</div></div>
          <div class="px-outils"><div class="face px-modes" role="group" aria-label="${e(T('Ce que fait le doigt'))}"><button type="button" data-pxm="crayon" aria-pressed="true">${e(T('Dessiner'))}</button><button type="button" data-pxm="gomme" aria-pressed="false">${e(T('Gommer'))}</button><button type="button" data-pxm="remplir" aria-pressed="false">${e(T('Remplir'))}</button></div><span class="px-sep"></span><button type="button" class="px-outil" data-px="annuler" aria-label="${e(T('Annuler le dernier trait'))}" title="${e(T('Annuler le dernier trait'))}">${svg('annuler')}</button><button type="button" class="px-outil" data-px="vider" aria-label="${e(T('Tout effacer'))}" title="${e(T('Tout effacer'))}">${svg('vider')}</button></div>
          <div class="px-ligne"><span class="px-lab">${e(T('Taille'))}</span><div class="face px-tailles" role="group" aria-label="${e(T('Taille'))}">${TAILLES.map((n, i) => `<button type="button" data-pxt="${i}" aria-pressed="${n === taille}" aria-label="${i + 1}"><i style="--pt:${[4, 7, 10, 14, 19][i]}px"></i></button>`).join('')}</div></div>
          <div class="px-ligne px-import"><span class="px-lab">${e(T('Ajouter'))}</span><button type="button" class="btn small" data-px="carte">${e(T('Une carte'))}</button><label class="btn small px-photo">${e(T('Une photo'))}<input type="file" accept="image/*" data-px-fichier></label><button type="button" class="btn small" data-px="motifs">${e(T('Un motif'))}</button></div>
          <div class="px-pals" role="group" aria-label="${e(T('Palette'))}"></div>
          <div class="px-couleurs"></div>
          <div class="px-ligne"><span class="px-lab">${e(T('Grille'))}</span><div class="face px-grilles" role="group">${GRILLES.map(([w, h]) => `<button type="button" data-pxg="${w}" aria-pressed="${w === W}" aria-label="${w}×${h}" title="${w}×${h}">${w}</button>`).join('')}</div></div>
          </div>
        </div>`;
      document.body.appendChild(box); document.documentElement.classList.add('px-ouvert');
      const zone = box.querySelector('.px-zone'), cv = box.querySelector('canvas'), ctx = cv.getContext('2d');
      let dpr = 1, vw = 0, vh = 0, s = 1, ox = 0, oy = 0, base = 1;

      function couleurs() {
        box.querySelector('.px-pals').innerHTML = listePal().map(([n], i) => `<button type="button" data-pxpal="${i}" aria-pressed="${i === pal}">${e(T(n))}</button>`).join('');
        const l = listePal()[pal][1];
        box.querySelector('.px-couleurs').innerHTML = l.map(c => `<button type="button" class="px-c" data-pxc="${c}" style="--c:${c}" aria-label="${c}" aria-pressed="${c === couleur && outil !== 'gomme'}"></button>`).join('')
          + `<label class="px-c px-perso" style="--c:${perso || 'transparent'}" title="${e(T('Ma couleur'))}" aria-pressed="${!!perso && couleur === perso && !l.includes(perso)}"><span aria-hidden="true">+</span><input type="color" value="${perso || '#ff8800'}" aria-label="${e(T('Ma couleur'))}"></label>`;
      }
      // changer d'outil, de couleur ou de taille : seules les marques changent, rien n'est refait
      function marques() {
        const l = listePal()[pal][1], g = outil === 'gomme';
        box.querySelectorAll('[data-pxm]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pxm === outil)));
        box.querySelectorAll('[data-pxc]').forEach(b => b.setAttribute('aria-pressed', String(!g && b.dataset.pxc === couleur)));
        const pe = box.querySelector('.px-perso'); if (pe) pe.setAttribute('aria-pressed', String(!g && !!perso && couleur === perso && !l.includes(perso)));
        const n = motif ? motif.k - 1 : TAILLES.indexOf(taille);
        box.querySelectorAll('[data-pxt]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pxt === n)));
        box.querySelector('.px-motif').hidden = !motif;
      }
      /* ---------- Onglet Photos ---------- */
      const copie = () => ({ l: photos.map(p => Object.assign({}, p)), disp, sel }), garderP = c => { pileP.push(c || copie()); if (pileP.length > 40) pileP.shift(); };
      // changer de disposition ou échanger : les photos glissent de leur ancienne place à la nouvelle, sans fondu
      let gl = null; const CLES = ['x', 'y', 'w', 'h', 'cx', 'cy', 'cw', 'ch'];
      function glisser(fait) {
        const de = new Map(photos.map(p => [p, Object.assign({}, p)])); fait();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof calmMotion === 'function' && calmMotion())) { gl = null; return dessiner(); }
        gl = { de, t0: performance.now() }; const pas = () => { if (!gl || !box.isConnected) return; dessiner(); if (gl) requestAnimationFrame(pas); }; requestAnimationFrame(pas);
      }
      function vues() { // les photos telles qu'on les voit en ce moment
        if (!gl) return photos; const t = Math.min(1, Math.max(0, performance.now() - gl.t0) / 260), k = 1 - Math.pow(1 - t, 3), de = gl.de; if (t >= 1) { gl = null; return photos; }
        return photos.map(p => { const a = de.get(p); if (!a) return p; const v = Object.assign({}, p); CLES.forEach(c => { v[c] = a[c] + (p[c] - a[c]) * k; }); return v; });
      }
      function panneau() { // quel onglet, et les boutons de la photo choisie
        const ph = onglet === 'photos', n = photos.length, p = photos[sel];
        box.classList.toggle('sur-photos', ph);
        box.querySelectorAll('[data-pxo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pxo === onglet)));
        box.querySelectorAll('[data-pxpos]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pxpos === pos)));
        box.querySelector('.px-pan-photos').hidden = !ph; box.querySelector('.px-pan-dessin').hidden = ph;
        box.querySelector('.px-pos').hidden = !n; box.querySelector('[data-ph="annuler"]').hidden = !ph;
        if (!ph) return;
        const fichier = (l, k, plus) => `<label class="btn small px-photo">${e(T(l))}<input type="file" accept="image/*" data-ph-fichier="${k}"${plus ? ' multiple' : ''}></label>`;
        const mini = s => `<svg viewBox="0 0 24 30" width="21" height="26" aria-hidden="true">${s.map(([x, y, w, h]) => `<rect x="${(1 + x * 22 + (x ? .5 : 0)).toFixed(1)}" y="${(1 + y * 28 + (y ? .5 : 0)).toFixed(1)}" width="${(w * 22 - .5).toFixed(1)}" height="${(h * 28 - .5).toFixed(1)}" rx="1.5" fill="currentColor"/>`).join('')}</svg>`;
        box.querySelector('.px-pan-photos').innerHTML = (p ? `<div class="px-ligne px-choisie"><button type="button" class="btn small" data-ph="recadrer">${e(T('Recadrer'))}</button>${fichier('Changer', 'changer')}${n > 1 ? `<button type="button" class="btn small" data-ph="${disp === 'libre' ? 'devant' : 'echanger'}">${e(T(disp === 'libre' ? 'Devant' : 'Échanger'))}</button>` : ''}<button type="button" class="px-lien" data-ph="retirer">${e(T('Retirer'))}</button></div>` : '')
          + (n ? `<div class="px-ligne"><span class="px-lab">${e(T('Disposition'))}</span><div class="px-dispos">${(P().DISPOS[n] || []).map((s, i) => `<button type="button" class="px-dispo" data-ph-disp="${i}" aria-pressed="${disp === i}" aria-label="${e(T('Disposition'))} ${i + 1}">${mini(s)}</button>`).join('')}<button type="button" class="px-dispo libre" data-ph-disp="libre" aria-pressed="${disp === 'libre'}">${e(T('Libre'))}</button></div></div>` : '')
          + (n < P().MAX ? `<div class="px-ligne">${fichier('Ajouter une photo', 'ajouter', true)}</div>` : '');
      }
      function voir(o) { onglet = o; if (motif) poserMotif(); survol = -1; panneau(); ajuster(); }
      async function ajouterPhotos(fichiers, remplace) {
        const cible = remplace ? photos[sel] : null, lus = [];
        for (const f of fichiers.slice(0, remplace ? 1 : P().MAX - photos.length)) { const p = await P().fichier(f); if (p) lus.push(p); }
        if (!lus.length || !box.isConnected) return; const avant = copie();
        if (remplace) { const i = photos.indexOf(cible); if (i < 0) return; const { x, y, w, h } = cible; photos[i] = P().ajuster(Object.assign(lus[0], { x, y, w, h })); }
        else for (const p of lus) {
          if (disp === 'libre') { const a = p.iw / p.ih / P().COUV, k = photos.length % 4; p.w = a > 1 ? .6 : .6 * a; p.h = p.w / a; p.x = (1 - p.w) / 2 + (k - 1.5) * .06; p.y = (1 - p.h) / 2 + (k - 1.5) * .06; }
          photos.push(p); sel = photos.length - 1;
        }
        garderP(avant); if (disp !== 'libre') { if (!remplace) disp = 0; P().ranger(photos, disp); } panneau(); dessiner();
      }
      async function actionPhoto(a) {
        if (a === 'annuler') { const c = pileP.pop(); if (!c) return; gl = null; photos = c.l; disp = c.disp; sel = Math.min(c.sel, photos.length - 1); panneau(); dessiner(); return; }
        const p = photos[sel]; if (!p) return;
        if (a === 'recadrer') {
          const libre = disp === 'libre', v = await P().recadrer(box, p, libre); if (!v || !photos.includes(p)) return;
          garderP(); const forme = v.cw * v.iw / (v.ch * v.ih) / P().COUV; Object.assign(p, v);
          if (libre) { const cx = p.x + p.w / 2, cy = p.y + p.h / 2, aire = Math.sqrt(p.w * p.h); p.w = aire * Math.sqrt(forme); p.h = aire / Math.sqrt(forme); const k = Math.min(1, 1 / p.w, 1 / p.h); p.w *= k; p.h *= k; p.x = cx - p.w / 2; p.y = cy - p.h / 2; }
          dessiner(); return;
        }
        garderP();
        if (a === 'retirer') { photos.splice(sel, 1); sel = -1; if (disp !== 'libre' || !photos.length) { disp = 0; panneau(); return glisser(() => P().ranger(photos, 0)); } }
        if (a === 'devant') { photos.splice(sel, 1); photos.push(p); sel = photos.length - 1; }
        if (a === 'echanger') { const j = (sel + 1) % photos.length; photos[sel] = photos[j]; photos[j] = p; sel = j; panneau(); return glisser(() => P().ranger(photos, disp)); }
        panneau(); dessiner();
      }
      const surCouv = ([x, y]) => [(x - ox) / (W * s), (y - oy) / (H * s)];
      function coinSous([x, y]) { const p = photos[sel]; if (!p || disp !== 'libre') return -1; let b = -1, bd = 26; coins(p).forEach(([a, c], i) => { const d = Math.hypot(x - a, y - c); if (d < bd) { bd = d; b = i; } }); return b; }
      const coins = p => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => [ox + (p.x + i * p.w) * W * s, oy + (p.y + j * p.h) * H * s]);
      function toucherPhoto(ev) {
        const q = pos_(ev); gl = null;
        if (pts.size === 2 && photos[sel]) { const [[ax, ay], [bx, by]] = [...pts.values()]; geP = { t: 'pince', d: Math.hypot(bx - ax, by - ay) || 1, o: Object.assign({}, photos[sel]), avant: geP && geP.avant || copie() }; return; }
        if (pts.size > 1) return;
        const c = coinSous(q), [x, y] = surCouv(q);
        if (c < 0) { let i = photos.length - 1; while (i >= 0 && !(x >= photos[i].x && x <= photos[i].x + photos[i].w && y >= photos[i].y && y <= photos[i].y + photos[i].h)) i--; if (i !== sel) { sel = i; panneau(); } }
        dessiner(); if (sel < 0) { geP = null; return; }
        geP = { t: c >= 0 ? 'coin' : 'glisse', c, x, y, o: Object.assign({}, photos[sel]), avant: copie() };
      }
      function bougerPhoto(ev) {
        const p = photos[sel]; if (!geP || !p) return; const o = geP.o, B = P().borne, [x, y] = surCouv(pos_(ev)), dx = x - geP.x, dy = y - geP.y;
        const zoomer = k => { const w = B(o.cw * k, .05, 1), z = B(w / o.cw, .05 / o.ch, 1 / o.ch); p.cw = o.cw * z; p.ch = o.ch * z; p.cx = B(o.cx + (o.cw - p.cw) / 2, 0, 1 - p.cw); p.cy = B(o.cy + (o.ch - p.ch) / 2, 0, 1 - p.ch); };
        if (geP.t === 'pince') {
          if (pts.size < 2) return; const [[ax, ay], [bx, by]] = [...pts.values()], k = (Math.hypot(bx - ax, by - ay) || 1) / geP.d;
          if (disp === 'libre') { const z = B(k, .1 / Math.min(o.w, o.h), 3 / Math.max(o.w, o.h)); p.w = o.w * z; p.h = o.h * z; p.x = o.x + (o.w - p.w) / 2; p.y = o.y + (o.h - p.h) / 2; } else zoomer(1 / k);
        } else if (geP.t === 'coin') { // la photo garde ses proportions, le coin opposé ne bouge pas
          const g = geP.c % 2 === 0, h = geP.c < 2, k = B(Math.max((o.w + (g ? -dx : dx)) / o.w, (o.h + (h ? -dy : dy)) / o.h), .1 / Math.min(o.w, o.h), 3 / Math.max(o.w, o.h));
          p.w = o.w * k; p.h = o.h * k; p.x = g ? o.x + o.w - p.w : o.x; p.y = h ? o.y + o.h - p.h : o.y;
        } else if (disp === 'libre') { p.x = B(o.x + dx, .06 - o.w, .94); p.y = B(o.y + dy, .06 - o.h, .94); } // toujours un bout sur la couverture
        else { p.cx = B(o.cx - dx / o.w * o.cw, 0, 1 - o.cw); p.cy = B(o.cy - dy / o.h * o.ch, 0, 1 - o.ch); } // dans une disposition : on choisit la partie visible
        geP.bouge = true; planifier();
      }
      function ajuster() {
        const r = zone.getBoundingClientRect(); dpr = Math.min(3, devicePixelRatio || 1); vw = r.width; vh = r.height;
        cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
        base = Math.min((vw - 24) / W, (vh - 24) / H); s = base; ox = (vw - W * s) / 2; oy = (vh - H * s) / 2; dessiner();
      }
      function borner() {
        s = Math.min(Math.max(base * 3, 64), Math.max(base, s));
        const lw = W * s, lh = H * s;
        ox = lw <= vw ? (vw - lw) / 2 : Math.min(12, Math.max(vw - lw - 12, ox));
        oy = lh <= vh ? (vh - lh) / 2 : Math.min(12, Math.max(vh - lh - 12, oy));
      }
      function dessiner() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, vw, vh);
        ctx.fillStyle = fond || '#1b1c20'; ctx.fillRect(ox, oy, W * s, H * s);
        const surPhotos = onglet === 'photos', vus = vues(), cases = () => { for (let i = 0; i < px.length; i++) if (px[i]) { ctx.fillStyle = px[i]; ctx.fillRect(ox + (i % W) * s, oy + ((i / W) | 0) * s, Math.ceil(s), Math.ceil(s)); } };
        if (photos.length) {
          if (pos === 'derriere') { cases(); if (geste === 'dessin' || motif) ctx.globalAlpha = .35; } // pendant qu'on dessine derrière, les photos s'éclaircissent
          P().peindre(ctx, vus, ox, oy, W * s, H * s); ctx.globalAlpha = 1; if (pos === 'devant') cases();
        } else cases();
        if (surPhotos && photos[sel]) { // la photo choisie
          const p = vus[sel], [[a, b], , , [c, d]] = coins(p);
          ctx.save(); ctx.beginPath(); ctx.rect(ox - 8, oy - 8, W * s + 16, H * s + 16); ctx.clip();
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeRect(a, b, c - a, d - b); ctx.lineWidth = 2.5; ctx.strokeStyle = '#4cc98a'; ctx.strokeRect(a, b, c - a, d - b);
          if (disp === 'libre') for (const [x, y] of coins(p)) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#0a7a44'; ctx.stroke(); }
          ctx.restore(); ctx.lineWidth = 1;
        }
        if (s >= 7 && !surPhotos) { // la grille, seulement quand les cases sont assez grandes
          ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath();
          for (let x = 0; x <= W; x++) { const X = Math.round(ox + x * s) + .5; ctx.moveTo(X, oy); ctx.lineTo(X, oy + H * s); }
          for (let y = 0; y <= H; y++) { const Y = Math.round(oy + y * s) + .5; ctx.moveTo(ox, Y); ctx.lineTo(ox + W * s, Y); }
          ctx.stroke();
        }
        if (motif) { // le motif à placer, avec son cadre en pointillés
          const { m, k, x, y } = motif;
          ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, W * s, H * s); ctx.clip();
          m.p.forEach((c, i) => { if (c) { ctx.fillStyle = c; ctx.fillRect(ox + (x + (i % m.w) * k) * s, oy + (y + ((i / m.w) | 0) * k) * s, Math.ceil(k * s), Math.ceil(k * s)); } });
          ctx.restore();
          cadreDe(x, y, m.w * k, m.h * k, true);
        } else if (survol >= 0 && outil !== 'remplir') { const d = (taille - 1) >> 1; cadreDe(survol % W - d, ((survol / W) | 0) - d, taille, taille); }
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.strokeRect(ox - .5, oy - .5, W * s + 1, H * s + 1);
      }
      function cadreDe(x, y, w, h, tirets) { // blanc et noir : visible sur toutes les couleurs
        const r = [ox + x * s, oy + y * s, w * s, h * s];
        ctx.lineWidth = tirets ? 2 : 3; ctx.strokeStyle = tirets ? '#ffffff' : 'rgba(0,0,0,.55)'; ctx.strokeRect(...r);
        if (tirets) ctx.setLineDash([6, 6]); ctx.lineWidth = tirets ? 2 : 1; ctx.strokeStyle = tirets ? '#000000' : '#ffffff'; ctx.strokeRect(...r);
        ctx.setLineDash([]); ctx.lineWidth = 1;
      }
      let rq = 0; const planifier = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; dessiner(); }); };
      const caseSous = (x, y) => { const c = Math.floor((x - ox) / s), r = Math.floor((y - oy) / s); return c >= 0 && r >= 0 && c < W && r < H ? r * W + c : -1; };
      const poser = i => { // un carré de « taille » cases autour de la case touchée
        if (i < 0) return; const v = outil === 'gomme' ? '' : couleur, d = (taille - 1) >> 1, X = i % W - d, Y = ((i / W) | 0) - d;
        for (let y = Math.max(0, Y); y < Math.min(H, Y + taille); y++) for (let x = Math.max(0, X); x < Math.min(W, X + taille); x++) px[y * W + x] = v;
      };
      const garderAvant = () => { pile.push(px.slice()); if (pile.length > 40) pile.shift(); };
      /* ---------- Motifs ---------- */
      const centrer = () => { motif.x = Math.round((W - motif.m.w * motif.k) / 2); motif.y = Math.round((H - motif.m.h * motif.k) / 2); };
      function prendreMotif(m) { motif = { m, k: Math.min(TAILLES.length, Math.max(1, Math.round(W * .5 / m.w))), x: 0, y: 0 }; if (outil !== 'crayon') outil = 'crayon'; centrer(); marques(); dessiner(); }
      function poserMotif() {
        if (!motif) return; const { m, k, x, y } = motif; garderAvant(); retouche = true;
        for (let j = 0; j < m.h * k; j++) for (let i = 0; i < m.w * k; i++) { const c = m.p[((j / k) | 0) * m.w + ((i / k) | 0)], X = x + i, Y = y + j; if (c && X >= 0 && Y >= 0 && X < W && Y < H) px[Y * W + X] = c; }
        motif = null; marques(); dessiner();
      }
      function retirerMotif() { motif = null; marques(); dessiner(); }
      function poserFond(f) {
        const u = unite(W), n = px.map((c, i) => c || (f(i % W, (i / W) | 0, u) ? couleur : ''));
        if (n.every((c, i) => c === px[i])) { if (typeof toast === 'function') toast(T('Ton dessin remplit déjà toute la couverture.')); return; }
        garderAvant(); px = n; retouche = true; dessiner();
      }
      function choisirMotif() {
        const f = document.createElement('div'); f.className = 'px-feuille';
        const fonds = FONDS.map(([n, t], i) => { const w = 24, h = 24; return `<button type="button" class="px-mo" data-pxfo="${i}"><span class="px-mo-f" style="background-color:${e(fond || ENCRE)}"><img src="${vignette(w, h, Array.from({ length: w * h }, (_, j) => (t(j % w, (j / w) | 0, 1) ? couleur : '')))}" alt=""></span><span>${e(T(n))}</span></button>`; }).join('');
        f.innerHTML = `<div class="px-feuille-in"><div class="px-tete"><button type="button" class="btn small" data-pxf="fermer">${e(T('Annuler'))}</button><b>${e(T('Un motif'))}</b><span style="width:72px"></span></div>
          <div class="px-motifs"><b>${e(T('À poser'))}</b><div class="px-mos">${MOTIFS.map((m, i) => `<button type="button" class="px-mo" data-pxmo="${i}"><span class="px-mo-f"><img class="px-mo-i" src="${vignette(m.w, m.h, m.p)}" alt=""></span><span>${e(T(m.nom))}</span></button>`).join('')}</div>
          <b>${e(T('En fond, dans la couleur choisie'))}</b><div class="px-mos">${fonds}</div></div></div>`;
        box.appendChild(f);
        f.addEventListener('click', ev => {
          ev.stopPropagation();
          if (ev.target.closest('[data-pxf="fermer"]')) return f.remove();
          const b = ev.target.closest('.px-mo'); if (!b) return; f.remove(); poserMotif();
          if (b.dataset.pxmo) prendreMotif(MOTIFS[+b.dataset.pxmo]); else poserFond(FONDS[+b.dataset.pxfo][1]);
        });
      }
      function remplir(i) {
        if (i < 0) return; const de = px[i], vers = couleur; if (de === vers) return;
        const f = [i]; while (f.length) { const k = f.pop(); if (px[k] !== de) continue; px[k] = vers; const c = k % W;
          if (c > 0) f.push(k - 1); if (c < W - 1) f.push(k + 1); if (k >= W) f.push(k - W); if (k < W * (H - 1)) f.push(k + W); }
      }
      function trait(a, b) { // de la case a à la case b, sans trou quand le doigt va vite
        let x0 = a % W, y0 = (a / W) | 0; const x1 = b % W, y1 = (b / W) | 0, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let er = dx + dy;
        for (;;) { poser(y0 * W + x0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * er; if (e2 >= dy) { er += dy; x0 += sx; } if (e2 <= dx) { er += dx; y0 += sy; } }
      }

      // gestes : un doigt dessine ; deux doigts zooment et déplacent (le trait commencé est alors annulé)
      const pts = new Map(); let geste = null, der = -1, pinch = null, prise = null;
      const pos_ = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
      cv.addEventListener('pointerdown', ev => {
        cv.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, pos_(ev));
        if (onglet === 'photos') { ev.preventDefault(); return toucherPhoto(ev); }
        if (pts.size === 1) {
          const [x, y] = pos_(ev), i = caseSous(x, y); survol = -1;
          if (motif) { geste = 'motif'; prise = { x, y, mx: motif.x, my: motif.y }; ev.preventDefault(); return; }
          garderAvant();
          if (pos === 'masque' && photos.length) { pos = 'devant'; panneau(); } // on dessine : le dessin se montre
          geste = 'dessin'; retouche = true;
          if (outil === 'remplir') { remplir(i); geste = null; outil = 'crayon'; marques(); } else { poser(i); der = i; }
          dessiner();
        } else if (pts.size === 2) {
          if (geste === 'dessin') { px = pile.pop() || px; } geste = 'zoom';
          const [[ax, ay], [bx, by]] = [...pts.values()]; pinch = { d: Math.hypot(bx - ax, by - ay) || 1, cx: (ax + bx) / 2, cy: (ay + by) / 2, s, ox, oy }; dessiner();
        }
        ev.preventDefault();
      });
      cv.addEventListener('pointermove', ev => {
        if (!pts.has(ev.pointerId)) { if (onglet === 'photos') { cv.style.cursor = coinSous(pos_(ev)) >= 0 ? 'nwse-resize' : 'grab'; return; } cv.style.cursor = ''; if (ev.pointerType === 'mouse') { const i = caseSous(...pos_(ev)); if (i !== survol) { survol = i; planifier(); } } return; }
        pts.set(ev.pointerId, pos_(ev)); if (onglet === 'photos') return bougerPhoto(ev);
        if (geste === 'dessin') { const [x, y] = pos_(ev), i = caseSous(x, y); if (i >= 0 && i !== der) { if (der >= 0) trait(der, i); else poser(i); der = i; planifier(); } }
        else if (geste === 'motif' && motif) { // toujours un bout du motif sur la couverture
          const [x, y] = pos_(ev), { m, k } = motif;
          motif.x = Math.max(2 - m.w * k, Math.min(W - 2, prise.mx + Math.round((x - prise.x) / s))); motif.y = Math.max(2 - m.h * k, Math.min(H - 2, prise.my + Math.round((y - prise.y) / s))); planifier();
        }
        else if (geste === 'zoom' && pts.size >= 2 && pinch) {
          const [[ax, ay], [bx, by]] = [...pts.values()], d = Math.hypot(bx - ax, by - ay) || 1, cx = (ax + bx) / 2, cy = (ay + by) / 2;
          s = pinch.s * d / pinch.d; const k = s / pinch.s; ox = cx - (pinch.cx - pinch.ox) * k; oy = cy - (pinch.cy - pinch.oy) * k;
          borner(); planifier();
        }
      });
      const lacher = ev => {
        pts.delete(ev.pointerId); if (geP && (!pts.size || geP.t === 'pince')) { if (geP.bouge) garderP(geP.avant); geP = null; }
        if (!pts.size) { if (geste === 'dessin' && pos === 'derriere') planifier(); geste = null; der = -1; pinch = null; } };
      cv.addEventListener('pointerup', lacher); cv.addEventListener('pointercancel', lacher);
      cv.addEventListener('pointerleave', () => { if (survol >= 0) { survol = -1; planifier(); } });
      cv.addEventListener('wheel', ev => { ev.preventDefault(); if (onglet === 'photos') return; const [x, y] = pos_(ev), k = ev.deltaY < 0 ? 1.15 : 1 / 1.15, s0 = s; s *= k; borner(); const r = s / s0; ox = x - (x - ox) * r; oy = y - (y - oy) * r; borner(); dessiner(); }, { passive: false });
      const zoomer = k => { const s0 = s; s *= k; borner(); const r = s / s0; ox = vw / 2 - (vw / 2 - ox) * r; oy = vh / 2 - (vh / 2 - oy) * r; borner(); dessiner(); };

      /* ---------- Partir d'une image ---------- */
      const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
      const ecart = (a, b) => { const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2]; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; };
      // la moyenne de chaque case (image recadrée à la forme de la couverture, par le centre)
      function moyennes(img, w, h) {
        const k = 4, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const x = c.getContext('2d', { willReadFrequently: true });
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, r = w / h;
        // cadre : la partie de l'image à garder (l'illustration d'une carte), en fractions [x, y, l, h]
        const [fx, fy, fw, fh] = img === source && cadre ? cadre : [0, 0, 1, 1], bx = iw * fx, by = ih * fy, bw = iw * fw, bh = ih * fh;
        let sw = bw, sh = bw / r; if (sh > bh) { sh = bh; sw = bh * r; }
        x.imageSmoothingQuality = 'high'; x.drawImage(img, bx + (bw - sw) / 2, by + (bh - sh) / 2, sw, sh, 0, 0, w * k, h * k);
        const d = x.getImageData(0, 0, w * k, h * k).data, out = [];
        for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { let R = 0, G = 0, B = 0, A = 0;
          for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = ((y * k + j) * w * k + X * k + i) * 4, a = d[o + 3] / 255; R += d[o] * a; G += d[o + 1] * a; B += d[o + 2] * a; A += a; }
          out.push(A < k * k * .3 ? null : [R / A, G / A, B / A]); }
        return out;
      }
      // 16 couleurs tirées de l'image (k-moyennes sur les cases) : la palette « De l'image »
      function paletteImage(m) {
        const pts = m.filter(Boolean); if (!pts.length) return null;
        let c = Array.from({ length: Math.min(16, pts.length) }, (_, i) => pts[Math.floor(i * pts.length / Math.min(16, pts.length))].slice());
        for (let it = 0; it < 8; it++) {
          const som = c.map(() => [0, 0, 0, 0]);
          for (const p of pts) { let b = 0, bd = Infinity; c.forEach((q, i) => { const dd = ecart(p, q); if (dd < bd) { bd = dd; b = i; } }); som[b][0] += p[0]; som[b][1] += p[1]; som[b][2] += p[2]; som[b][3]++; }
          c = som.map((x, i) => x[3] ? [x[0] / x[3], x[1] / x[3], x[2] / x[3]] : c[i]);
        }
        return [...new Set(c.map(hex))];
      }
      function pixeliser() {
        if (!source) return;
        const m = moyennes(source, W, H), l = listePal()[pal][1].map(h => [h, rgb(h)]);
        px = m.map(p => { if (!p) return ''; let b = '', bd = Infinity; for (const [h, q] of l) { const dd = ecart(p, q); if (dd < bd) { bd = dd; b = h; } } return b; });
      }
      async function charger(url, zone) {
        const lire = u => new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = ko; im.src = u; });
        let im = null;
        try { im = await lire(url); moyennes(im, 2, 2); } catch (er) { im = null; } // une image d'un autre site sans permission ne se lit pas : on passe par callitcards.com
        if (!im && /^https:/.test(url)) { const site = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com' : ''; try { im = await lire(site + '/api/image?u=' + encodeURIComponent(url)); moyennes(im, 2, 2); } catch (er) { im = null; } }
        if (!im) { if (typeof toast === 'function') toast(T('Cette image ne s’ouvre pas. Essaie une autre.')); return; }
        pile.push(px.slice()); source = im; cadre = zone || null; retouche = false;
        palImg = paletteImage(moyennes(im, Math.min(W, 32), Math.min(H, 40)));
        pal = 0; couleur = palImg ? palImg[0] : couleur; // la palette « De l'image » d'abord : le rendu le plus proche
        pixeliser(); couleurs(); dessiner();
      }
      function choisirCarte() {
        const items = typeof vtItems === 'function' ? vtItems() : [];
        const f = document.createElement('div'); f.className = 'px-feuille';
        const liste = q => { const n = typeof norm === 'function' ? norm : (x => String(x).toLowerCase()); const qq = n(q.trim());
          const l = items.filter(x => !qq || n(cardName(x.c) + ' ' + setName(x.c.set)).includes(qq)).slice(0, 120);
          return l.length ? l.map((x, i) => `<button type="button" class="px-carte" data-pxi="${items.indexOf(x)}">${cimg(x.c, { it: x.it })}<span>${e(cardName(x.c))}</span></button>`).join('') : `<p class="small">${e(T(items.length ? 'Aucune carte de ta collection ne correspond.' : 'Ajoute des cartes à ta collection pour faire tes classeurs.'))}</p>`; };
        f.innerHTML = `<div class="px-feuille-in"><div class="px-tete"><button type="button" class="btn small" data-pxf="fermer">${e(T('Annuler'))}</button><b>${e(T('Une carte'))}</b><span style="width:72px"></span></div><div class="pad px-f-haut"><input class="fld" type="search" placeholder="${e(T('Chercher…'))}" data-pxf-q><div class="face" role="group"><button type="button" data-pxill="1" aria-pressed="${illus}">${e(T('L’illustration'))}</button><button type="button" data-pxill="0" aria-pressed="${!illus}">${e(T('Toute la carte'))}</button></div></div><div class="px-cartes">${liste('')}</div></div>`;
        box.appendChild(f);
        f.addEventListener('input', ev => { if (ev.target.matches('[data-pxf-q]')) f.querySelector('.px-cartes').innerHTML = liste(ev.target.value); });
        f.addEventListener('click', ev => {
          if (ev.target.closest('[data-pxf="fermer"]')) { f.remove(); return; }
          const t = ev.target.closest('[data-pxill]'); if (t) { illus = t.dataset.pxill === '1'; f.querySelectorAll('[data-pxill]').forEach(x => x.setAttribute('aria-pressed', String(x === t))); return; }
          const b = ev.target.closest('[data-pxi]'); if (!b) return;
          const x = items[+b.dataset.pxi]; f.remove();
          const l = (typeof imgOrder === 'function' ? imgOrder(x.c, x.it.lang || prefLang(x.c)) : [])[0];
          const u = l && imgUrl(x.c, l, 'high'); if (u) charger(u, illus ? [.1, .12, .8, .38] : null); // l'illustration : la fenêtre du haut de la carte
        });
      }
      function regrille(w) {
        const g = GRILLES.find(x => x[0] === w); if (!g || g[0] === W) return;
        pile.push(px.slice()); const [nw, nh] = g, n = new Array(nw * nh).fill('');
        for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) n[y * nw + x] = px[Math.floor(y * H / nh) * W + Math.floor(x * W / nw)];
        // annuler après un changement de grille : on revient à l'ancienne grille aussi
        pile[pile.length - 1] = { W, H, px: pile[pile.length - 1] };
        W = nw; H = nh; px = n; if (source && !retouche) pixeliser(); if (motif) { motif.k = Math.min(TAILLES.length, Math.max(1, Math.round(W * .5 / motif.m.w))); centrer(); marques(); } ajuster();
        box.querySelectorAll('[data-pxg]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pxg === W)));
      }
      function annuler() {
        if (motif) return retirerMotif();
        const p = pile.pop(); if (!p) return;
        if (Array.isArray(p)) px = p; else { W = p.W; H = p.H; px = p.px; ajuster(); box.querySelectorAll('[data-pxg]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.pxg === W))); }
        dessiner();
      }
      function resultat() {
        const avec = photos.length ? { photos, disp, pos } : {};
        if (!px.some(Boolean)) return photos.length ? Object.assign({ w: W, h: H, cols: [], p: '0'.repeat(W * H) }, avec) : null;
        // 35 couleurs au plus : les plus présentes ; les autres prennent la plus proche (avant, elles disparaissaient)
        const nb = new Map(); px.forEach(c => { if (c) nb.set(c, (nb.get(c) || 0) + 1); });
        const cols = [...nb].sort((a, b) => b[1] - a[1]).slice(0, 35).map(x => x[0]), rang = new Map(cols.map((c, i) => [c, i]));
        for (const c of nb.keys()) if (!rang.has(c)) { let b = 0, bd = Infinity; cols.forEach((q, i) => { const dd = ecart(rgb(c), rgb(q)); if (dd < bd) { bd = dd; b = i; } }); rang.set(c, b); }
        const d = { w: W, h: H, cols, p: px.map(c => (c ? CH[rang.get(c) + 1] : '0')).join('') };
        return Object.assign(d, avec);
      }
      // Retour du téléphone pendant le dessin (24/12/2026) : l'atelier restait ouvert par-dessus la page d'avant, et « Valider » n'y faisait plus rien
      const parti = () => fermer(undefined); addEventListener('hashchange', parti);
      function fermer(v) { if (ro) ro.disconnect(); removeEventListener('hashchange', parti); removeEventListener('resize', ajuster); removeEventListener('keydown', clavier, true); document.documentElement.classList.remove('px-ouvert'); box.remove(); fin(v); }
      const clavier = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); const f = box.querySelector('.px-feuille'); if (f) (f.fermer || (() => f.remove()))(); else if (motif) retirerMotif(); else fermer(undefined); } else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z') { ev.preventDefault(); if (box.querySelector('.px-feuille')) return; if (onglet === 'photos') actionPhoto('annuler'); else annuler(); } };
      box.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return;
        const a = b.dataset.px;
        if (a === 'ok') { poserMotif(); return fermer(resultat()); }
        if (a === 'annuler-tout') return fermer(undefined);
        if (b.dataset.pxo) return voir(b.dataset.pxo);
        if (b.dataset.pxpos) { pos = b.dataset.pxpos; panneau(); dessiner(); return; }
        if (b.dataset.ph) return actionPhoto(b.dataset.ph);
        if (b.dataset.phDisp) { const v = b.dataset.phDisp; if (String(disp) === v) return; garderP(); disp = v === 'libre' ? v : +v; if (sel < 0) sel = 0; panneau(); glisser(() => { if (v !== 'libre') P().ranger(photos, disp); }); return; }
        if (b.dataset.pxm) { poserMotif(); outil = b.dataset.pxm; marques(); return; }
        if (b.dataset.pxt) { const i = +b.dataset.pxt; if (motif) { const { m, k, x, y } = motif, cx = x + m.w * k / 2, cy = y + m.h * k / 2; motif.k = i + 1; motif.x = Math.round(cx - m.w * motif.k / 2); motif.y = Math.round(cy - m.h * motif.k / 2); dessiner(); } else taille = TAILLES[i]; marques(); return; }
        if (a === 'motifs') return choisirMotif();
        if (a === 'poser') return poserMotif();
        if (a === 'motif-non') return retirerMotif();
        if (a === 'carte') { retirerMotif(); choisirCarte(); return; }
        if (a === 'annuler') return annuler();
        if (a === 'moins') return zoomer(1 / 1.5);
        if (a === 'plus') return zoomer(1.5);
        if (a === 'vider') { retirerMotif(); pile.push(px.slice()); px = px.map(() => ''); dessiner(); return; }
        if (b.dataset.pxpal) { pal = +b.dataset.pxpal; couleur = listePal()[pal][1][0]; if (source && !retouche) { pile.push(px.slice()); pixeliser(); dessiner(); } couleurs(); return; }
        if (b.dataset.pxc) { couleur = b.dataset.pxc; if (outil === 'gomme') outil = 'crayon'; marques(); return; }
        if (b.dataset.pxg) regrille(+b.dataset.pxg);
      });
      box.addEventListener('change', ev => { const t = ev.target; if (!t.matches('[data-ph-fichier]') || !t.files.length) return; const l = [...t.files]; t.value = ''; ajouterPhotos(l, t.dataset.phFichier === 'changer'); });
      box.addEventListener('change', ev => { if (ev.target.matches('[data-px-fichier]') && ev.target.files[0]) { const f = ev.target.files[0]; ev.target.value = ''; const u = URL.createObjectURL(f); charger(u).finally(() => setTimeout(() => URL.revokeObjectURL(u), 2000)); } });
      box.addEventListener('input', ev => { if (ev.target.type === 'color') { perso = couleur = ev.target.value; if (outil === 'gomme') outil = 'crayon'; const l = ev.target.closest('.px-perso'); if (l) l.style.setProperty('--c', perso); marques(); } });
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => ajuster()) : null; if (ro) ro.observe(zone); else addEventListener('resize', ajuster);
      addEventListener('keydown', clavier, true);
      couleurs(); if (onglet === 'photos' && photos.length) sel = 0; panneau(); requestAnimationFrame(ajuster);
    });
  }

  // lire une image pour la dessiner dans un canvas : directement, sinon par callitcards.com (images d'autres sites)
  const lireUne = u => new Promise((ok, ko) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = ko; im.src = u; });
  const lisible = im => { try { const c = document.createElement('canvas'); c.width = c.height = 2; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 2, 2); x.getImageData(0, 0, 1, 1); return true; } catch (er) { return false; } };
  async function lireImage(url) {
    try { const im = await lireUne(url); if (lisible(im)) return im; } catch (er) {}
    if (!/^https:/.test(url)) return null;
    const site = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com' : '';
    try { const im = await lireUne(site + '/api/image?u=' + encodeURIComponent(url)); if (lisible(im)) return im; } catch (er) {}
    return null;
  }

  /* ---------- Partager : une image 1080×1350 (couverture en grand, son nom, CallIt!) ---------- */
  async function imagePartage(d, nom, fond) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
    x.fillStyle = '#18181b'; x.fillRect(0, 0, 1080, 1350);
    try { await document.fonts.load('600 64px Fraunces'); await document.fonts.load('500 30px Fraunces'); } catch (er) {}
    // la couverture : couleur du classeur, tranche plus sombre, dessin net (pas de flou entre les cases)
    const ch = 960, cw = Math.round(ch * d.w / d.h), cx = (1080 - cw) / 2, cy = 90;
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(cx + 14, cy + 18, cw, ch);
    x.fillStyle = fond || '#1b1c20'; x.fillRect(cx, cy, cw, ch);
    const l = photosDe(d), pos = l.length ? posDe(d) : 'devant', u = pos === 'masque' ? '' : image(d); await P().charger(l);
    const cases = async () => { if (!u) return; const im = new Image(); im.src = u; await im.decode().catch(() => null); x.imageSmoothingEnabled = false; x.drawImage(im, cx, cy, cw, ch); x.imageSmoothingEnabled = true; };
    if (pos === 'derriere') await cases(); P().peindre(x, l, cx, cy, cw, ch); if (pos !== 'derriere') await cases();
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(cx, cy, 26, ch);
    x.textAlign = 'center'; x.fillStyle = '#ececea'; x.font = '600 60px Fraunces, Georgia, serif';
    x.fillText(nom || T('Mon classeur'), 540, cy + ch + 100, 980);
    x.font = '600 40px Fraunces, Georgia, serif'; const a = 'Call', b = 'It!', wa = x.measureText(a).width, wb = x.measureText(b).width, gx = 540 - (wa + wb) / 2;
    x.textAlign = 'left'; x.fillStyle = '#ececea'; x.fillText(a, gx, 1300); x.fillStyle = '#4cc98a'; x.fillText(b, gx + wa, 1300);
    return new Promise(r => c.toBlob(r, 'image/png'));
  }
  async function partager(d, nom, fond) {
    if (!valide(d)) return;
    const blob = await imagePartage(d, nom, fond); if (!blob) return;
    const file = new File([blob], 'callit-classeur.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: T('Mon classeur fait avec CallIt!') + ' · https://callitcards.com' }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = 'callit-classeur.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  const suivi = { lire: g => Object.fromEntries(Object.entries(tous(g)).filter(([, d]) => valide(d))), garder: (g, id, d) => !(d && !valide(d)) && garder(id, d, g, true) }; // app/synchro.js
  window.CallItDessin = { suivi, ouvrir, image, lire, garder, valide, partager, imagePartage, lireImage, avecPhoto, html };
})();
