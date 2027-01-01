/* CallIt! · reflets de la carte 3D de la fiche (idée du 05/12/2026) : le recto brille selon la finition de la
   carte, et les reflets bougent quand on la tourne au doigt (pas le capteur du téléphone).
   La finition vient de la rareté de la base (et du drapeau holo) ; le reverse vient de mes exemplaires ou du petit
   bouton « Reverse ». Les effets sont de simples couches CSS posées sur l'image (dégradés, trame, paillettes dessinées
   une fois dans un canvas), avec un masque sur la fenêtre de l'illustration pour les holos et les reverses.
   Depuis le 01/01/2027, ces couches CSS ne servent plus que si l'appareil ne sait pas faire mieux : la carte est repeinte par carte-foil.js
   (motif holo de l'époque, gravure en relief, reflet de la couleur de l'encre). Ici, on choisit quoi dessiner. */
(() => {
  // Fenêtre de l'illustration (en % de la carte), mesurée sur les images officielles de chaque époque (reprise le 01/01/2027 : à
  // 2 % près, le foil débordait sur le cadre). Les mêmes que FEN dans outils/masques_holo.py. Évolutions reprend le Set de Base.
  const FEN = { wotc: [10.8, 11.6, 78.5, 40], ecard: [10.7, 12.2, 86, 36.7], ex: [6, 9.5, 88, 36.7], dp: [5.7, 9.3, 88.9, 40.6], hgss: [2.3, 10, 95.4, 42],
    bw: [7.4, 10.5, 85, 38.9], evo: [10.5, 14.2, 79.3, 39], sm: [6.5, 9.3, 86.8, 38.2], sv: [7.4, 10.3, 85, 37.7] };
  const fenetre = c => {
    const se = (c.set && c.set.serie) || '', id = (c.set && c.set.id) || '';
    const k = id === 'xy12' ? 'evo' : /^(ecard|e)$/.test(se) ? 'ecard' : /^(base|gym|neo|lc|si|wotc|PMCG|VS|web)/.test(se) ? 'wotc' : /^(ex|pop|ADV|PCG)/.test(se) ? 'ex' : /^(dp|pl|DP)/.test(se) ? 'dp'
      : /^(hgss|col|L$)/.test(se) ? 'hgss' : /^(bw|xy|BW|XY)/.test(se) ? 'bw' : /^(sm|SM)/.test(se) ? 'sm' : (c.set && (c.set.date || '9') < '2003-06') ? 'wotc' : 'sv';
    return FEN[k];
  };
  const R = s => new RegExp(s, 'i');

  // Finition à dessiner. or/arcenciel pour les rares secrètes : décidé d'après les couleurs de l'image (voir dore()).
  function finition(c) {
    const r = (rar(c) || '').trim(), f = PKM && typeof finitionCarte === 'function' ? finitionCarte(c) : null;
    if (f && f.cristal) return 'cristal';
    if (PKM) {
      if (R('radiant').test(r)) return 'cristal';
      if (R('gold').test(r)) return 'or';
      if (R('hyper rare|secret rare|rainbow|amazing').test(r)) return 'secret'; // or ou arc-en-ciel selon l'image (les « hyper rares » Soleil et Lune sont arc-en-ciel, celles d'Écarlate et Violet dorées)
      if (R('rgb').test(r)) return 'rgb';
      if (R('special illustration|illustration rare|full art|character (super )?rare|shiny ultra|ultra rare|triple rare|black white rare|mega attack|rgb').test(r)) return 'texture';
      if (R('shiny').test(r)) return 'paillettes';
      if (R('double rare|holo rare v|vmax|vstar|lv\\.x|prime|legend|ace spec|futuristic|pikachu rare|classic collection').test(r)) return 'pleine';
      if (R('holo').test(r) || (c.f & 1)) return /[ -](EX|GX|V|VMAX|VSTAR|V-UNION)$/.test(c.n && c.n.en || '') ? 'pleine' : 'holo'; // promos EX, GX, V : foil sur toute la carte
      return '';
    }
    // Autres jeux : d'après le nom de la rareté
    if (R('gold|or\\b|trésor').test(r)) return 'or';
    if (R('starlight|ghost|prismatic|quarter century|platinum|enchant|iconique|fabuleuse|marvel|secrète|secret|parallèle spéciale').test(r)) return 'secret';
    if (R('ultimate|mosaic|shatter|starfoil|collector|parallel|parallèle|légendaire|legendary|majestique|vitrine|mythique').test(r)) return 'texture';
    if (R('ultra|super|épique').test(r)) return 'pleine';
    return '';
  }
  // La carte existe-t-elle en reverse (Pokémon) ? Une règle commune avec le Scanner et l'Analyse (enReverse).
  // La cote reverse peut arriver après l'ouverture de la fiche (prix chargés plus tard) : on regarde aussi la règle
  // des sets anglais depuis mai 2002, où les communes, peu communes et rares existent en reverse.
  const aReverse = (c, fin) => {
    if (!PKM || !c.set) return false;
    if (typeof enReverse === 'function' && enReverse(c)) return true; // les holos rares aussi (Ectoplasma 11/110 : 134 € ou 1 530 €, 02/01/2027)
    if (fin) return false;
    if (typeof quoteHolo === 'function' && quoteHolo(c)) return true;
    return c.set.reg === 'en' && (c.set.date || '') >= '2002-05-24' && /^(common|uncommon|rare)$/i.test((rar(c) || '').trim());
  };
  // Époque de la reverse (15/12/2026 : « au plus proche de la réalité ») : comparée sur des photos d'annonces eBay
  // de chaque époque. lc = feux d'artifice (paillettes) ; ecard = miroir arc-en-ciel doux ; ex = arc-en-ciel vif jusque sur
  // le bord jaune ; dp = arc-en-ciel franc ; bw (Noir et Blanc, XY) = miroir argenté, peu de couleurs ; sm = miroir qui
  // avive les couleurs de la carte ; swsh = argenté un peu gris. Par la série, sinon par la date (kits, McDonald's…).
  const epoqueRev = c => {
    const se = (c.set && c.set.serie) || '', d = (c.set && c.set.date) || '9';
    if (c.set && c.set.id === 'lc') return 'lc';
    if (/^(ecard|e)$/.test(se)) return 'ecard';
    if (/^(ex|pop|ADV|PCG)$/.test(se)) return 'ex';
    if (/^(dp|pl|hgss|col|DP|L)$/.test(se)) return 'dp';
    if (/^(bw|xy|BW|XY)$/.test(se)) return 'bw';
    if (/^(sm|SM)$/.test(se)) return 'sm';
    if (/^(swsh|S)$/.test(se)) return 'swsh';
    return d < '2003-07' ? 'ecard' : d < '2007-05' ? 'ex' : d < '2011-04' ? 'dp' : d < '2017-02' ? 'bw' : d < '2020-02' ? 'sm' : 'swsh';
  };
  const monReverse = c => collection.some(it => it.key === c.key && it.rev);

  // Rare secrète : dorée si la plupart des couleurs de l'image sont jaune-or, sinon arc-en-ciel
  function dore(u) {
    return new Promise(ok => {
      if (!u) return ok(false);
      const im = new Image(); im.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = 24; cv.height = 34; const g = cv.getContext('2d'); g.drawImage(im, 0, 0, 24, 34);
          const d = g.getImageData(0, 0, 24, 34).data; let or = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i] / 255, v = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, v, b), mn = Math.min(r, v, b); n++;
            if (mx < .35 || mx - mn < .18) continue;
            let h = mx === r ? (v - b) / (mx - mn) : mx === v ? 2 + (b - r) / (mx - mn) : 4 + (r - v) / (mx - mn); h = (h * 60 + 360) % 360;
            if (h > 28 && h < 62) or++;
          }
          ok(or / n > .38);
        } catch (e) { ok(false); }
      };
      im.onerror = () => ok(false); im.src = u;
    });
  }

  // Paillettes et éclats : dessinés une seule fois, gardés en image
  const tuiles = {};
  function tuile(nom) {
    if (tuiles[nom]) return tuiles[nom];
    const cv = document.createElement('canvas'), T = cv.width = cv.height = 160, g = cv.getContext('2d');
    let s = nom === 'eclats' ? 7 : 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (nom === 'eclats') {
      for (let i = 0; i < 70; i++) {
        const x = rnd() * T, y = rnd() * T, a = rnd() * 6.28, l = 10 + rnd() * 26, w = 4 + rnd() * 12;
        g.fillStyle = `hsla(0,0%,100%,${.08 + rnd() * .5})`; g.beginPath();
        g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineTo(x + Math.cos(a + 1.2) * w, y + Math.sin(a + 1.2) * w); g.closePath(); g.fill();
      }
    } else {
      for (let i = 0; i < 420; i++) {
        const x = rnd() * T, y = rnd() * T, r = rnd() < .9 ? .5 + rnd() * .7 : 1.2 + rnd() * 1.1;
        g.fillStyle = `rgba(255,255,255,${.25 + rnd() * .75})`; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
      }
    }
    return (tuiles[nom] = cv.toDataURL('image/png'));
  }

  // Pose les couches sur le recto et renvoie la fonction appelée à chaque image avec l'angle de la carte
  // Textures du jeu (choix du 06/12/2026) : pour les cartes Écarlate et Violet et Méga-Évolution, le vrai masque
  // du foil (où la carte brille), la gravure des cartes texturées et le masque reverse, carte par carte
  // (outils/textures_jeu.py). Les autres cartes gardent les reflets dessinés selon la rareté.
  // Appli des stores : le dossier textures/ n'est pas livré avec elle, on le lit sur le site (sinon la carte retombait
  // sur les reflets dessinés, arc-en-ciel compris, ex. Méga-Darkrai-ex 116 tout noir, 07/12/2026)
  const site = () => window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com/' : '';
  let TEX = null;
  const textures = () => TEX || (TEX = fetch(site() + 'textures/index.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));
  const fichierTex = (c, v) => `${site()}textures/${encodeURIComponent(c.set.id)}/${encodeURIComponent(String(c.num).replace(/^0+(?=.)/, ''))}.${v}.webp`;
  const recente = c => PKM && c.set && c.set.reg === 'en' && /^(sv|me)$/.test(c.set.serie || '');
  if (window.fetch) setTimeout(textures, 1500); // chargé en avance, après l'ouverture de l'appli

  /* Motif du foil selon l'époque (01/01/2027, relevé sur les images officielles et les pages de collectionneurs) : étoiles du Set de Base à
     Fossile ; ronds et points « cosmos » de Set de Base 2 à L'Appel des Légendes (et sur les premières japonaises) ; traits couchés de Noir et
     Blanc ; bandes en biais de XY ; toile d'eau de Soleil et Lune ; lignes verticales d'Épée et Bouclier ; balayage ensuite. */
  const motifHolo = c => { const id = (c.set && c.set.id) || '', d = (c.set && c.set.date) || '9';
    return c.set && c.set.reg === 'en' && /^base[123]$/.test(id) ? 'etoiles' : d < '2011-04' ? 'cosmos' : d < '2013-11-07' ? 'tinsel' : d < '2017-02' ? 'sheen' : d < '2019-11-10' ? 'toile' : d < '2023-03-30' ? 'lignes' : 'balayage'; };
  const MOTIF_JEU = { b: 'balayage', p: 'piliers', g: 'grave', m: 'miroir', c: 'cosmos', t: 'tinsel', i: 'glace', o: 'or', v: 'rgb' };
  const MOTIF_FIN = { pleine: 'piliers', texture: 'grave', arcenciel: 'secret', or: 'or', paillettes: 'paillettes', cristal: 'cristal', rgb: 'rgb' };
  // Décor et Pokémon séparés sur les holos d'avant 2023 (outils/masques_holo.py) : en vrai, seul le décor brille
  let HOLOS = null;
  const holos = () => HOLOS || (HOLOS = fetch(site() + 'textures/holos.json').then(r => r.ok ? r.json() : {}).then(x => { for (const k in x) x[k] = new Set(x[k]); return x; }).catch(() => ({})));
  const parCallit = u => (site() || '/') + 'api/image?u=' + encodeURIComponent(u), MALIE = 'https://cdn.malie.io/file/malie-io/tcgl/cards/png/';

  window.CallItReflets = (c, face, el, couleurs) => {
    let fin = finition(c), rev = aReverse(c, fin);
    if (!fin && !rev && !recente(c)) return null;
    const fx = document.createElement('div'); fx.className = 'f3d-fx'; fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = '<i class="fx-arc"></i><i class="fx-tex"></i><i class="fx-pail"></i>';
    const et = document.createElement('b'); et.className = 'fx-etch'; et.setAttribute('aria-hidden', 'true'); et.innerHTML = '<i></i>'; // gravure : hors du masque du foil
    const [x, y, w, h] = fenetre(c);
    face.style.setProperty('--ax', x + '%'); face.style.setProperty('--ay', y + '%'); face.style.setProperty('--aw', w + '%'); face.style.setProperty('--ah', h + '%');
    face.style.setProperty('--mx', (x / (100 - w) * 100).toFixed(1) + '%'); face.style.setProperty('--my', (y / (100 - h) * 100).toFixed(1) + '%');
    face.style.setProperty('--t-pail', `url(${tuile('pail')})`); face.style.setProperty('--t-ecl', `url(${tuile('eclats')})`);
    // Relief du papier : chaque trait gravé a un côté éclairé et un côté dans l'ombre, qui changent avec la lumière
    const om = document.createElement('b'); om.className = 'fx-etch-ombre'; om.setAttribute('aria-hidden', 'true');
    const lu = document.createElement('b'); lu.className = 'fx-etch-lum'; lu.setAttribute('aria-hidden', 'true');
    face.dataset.rv = epoqueRev(c);
    face.insertBefore(fx, face.querySelector('.f3d-spec')); face.insertBefore(om, fx.nextSibling); face.insertBefore(lu, om.nextSibling); face.insertBefore(et, lu.nextSibling);
    const ancienne = !recente(c) && PKM && c.set && c.set.reg === 'en' && fin === 'holo', nc = String(c.num).replace(/^0+(?=.)/, '');
    let beau = !!(window.CallItFoil && CallItFoil.pret()), attend = beau && (recente(c) || ancienne), foil = null, decor = false, jeu = {};
    if (beau) face.dataset.foil = '1';
    // La carte repeinte par carte-foil.js ; la précédente (Normale / Reverse) reste dessous le temps du fondu
    const peindre = f => {
      const avant = foil; foil = null; if (!beau || attend) { foil = avant; return; }
      if (!f) { if (avant) avant.retirer(); return; }
      const src = face.querySelector('img').src, v = f === 'reverse' ? 'r' : 'h', j = vrai.includes(v) ? jeu[v] : null, rv = f === 'reverse' && !j;
      // Le foil contourne le texte imprimé : celui de la langue affichée d'abord (le texte français brillait en forme de texte anglais)
      const lg = (/\/(fr|de|it|es|pt)\//.exec(src) || [])[1], autreLg = x => x.replace(/^en\//, lg + '/').replace('_en_', `_${lg}_`);
      const o = { carte: [src, /^https:/.test(src) ? parCallit(src) : null], fenetre: fenetre(c), ou: rv ? 'autour' : f === 'holo' && !j ? 'fenetre' : 'carte',
        motif: f === 'or' || f === 'arcenciel' && j ? (f === 'or' ? 'or' : 'grave') : j ? MOTIF_JEU[j[0]] || 'piliers' : rv ? (epoqueRev(c) === 'lc' ? 'gerbes' : 'miroir') : f === 'holo' ? motifHolo(c) : MOTIF_FIN[f],
        rev: rv ? epoqueRev(c) : '', teinte: ({ R: 355, G: 135, B: 220 })[String(c.num).toUpperCase()] ?? 280,
        masque: j ? [lg ? parCallit(MALIE + autreLg(j[1]) + '.foil.png') : null, parCallit(MALIE + j[1] + '.foil.png'), fichierTex(c, v)] : decor && f === 'holo' ? [`${site()}textures/holos/${encodeURIComponent(c.set.id)}/${encodeURIComponent(nc)}.webp`] : null,
        grave: j && v === 'h' && vrai.includes('e') ? [hd ? parCallit(MALIE + hd) : null, fichierTex(c, 'e')] : null, relief: !j && /^(texture|arcenciel|or)$/.test(f) };
      if (avant) o.pose = () => avant.retirer();
      foil = CallItFoil.poser(face, o, () => { beau = false; delete face.dataset.foil; if (avant) avant.retirer(); });
      if (foil && derA != null) foil.dessiner(derA, derT);
    };
    let derA = null, derT = 0;
    let vrai = '', hd = ''; // variantes du jeu pour cette carte : h (holo), e (gravure), r (reverse) ; hd : gravure en pleine définition
    const mettre = f => {
      face.dataset.fx = f;
      const m = f === 'reverse' ? (vrai.includes('r') ? 'r' : '') : f && vrai.includes('h') ? 'h' : '';
      if (m) { face.dataset.vrai = '1'; face.style.setProperty('--m', `url(${fichierTex(c, m)})`); } else delete face.dataset.vrai;
      if (f && f !== 'reverse' && vrai.includes('e')) {
        // Gravure : en pleine définition (ses traits font 1 à 2 px), lue chez malie.io par callitcards.com ; sinon la copie réduite
        face.dataset.etch = hd && (site() || location.protocol === 'https:') ? 'hd' : '1';
        face.style.setProperty('--e', `url(${face.dataset.etch === 'hd' ? (site() || '/') + 'api/image?u=' + encodeURIComponent('https://cdn.malie.io/file/malie-io/tcgl/cards/png/' + hd) : fichierTex(c, 'e')})`);
      } else delete face.dataset.etch;
      peindre(f);
    };
    const normale = () => {
      if (fin === 'secret') { mettre('arcenciel'); if (couleurs) couleurs().then(dore).then(o => { if (o && face.dataset.fx === 'arcenciel') mettre('or'); }); }
      else if (fin === 'rgb') { mettre('rgb'); face.style.setProperty('--rgb-h', ({ R: 355, G: 135, B: 220 })[String(c.num).toUpperCase()] ?? 280); }
      else mettre(fin);
    };
    let bouton = null;
    const choix = () => {
      if (!rev || bouton) return;
      // Deux choix côte à côte, « Normale » et « Reverse », pour voir tout de suite laquelle est montrée ;
      // « Reverse » d'office si j'ai un exemplaire reverse
      const b = bouton = document.createElement('div'); b.className = 'f3d-rev'; b.setAttribute('role', 'group');
      b.innerHTML = `<button type="button" data-v="0">${esc(tr('Normale'))}</button><button type="button" data-v="1">${esc(tr('Reverse'))}</button>`;
      const pose = on => { if (on) mettre('reverse'); else normale(); if (window.CallItFicheRev) CallItFicheRev(c, on); b.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.v === '1') === on))); };
      pose(monReverse(c));
      ['pointerdown', 'pointerup', 'click'].forEach(t => b.addEventListener(t, e => e.stopPropagation()));
      b.addEventListener('click', e => { const x = e.target.closest('button'); if (x) pose(x.dataset.v === '1'); });
      el.appendChild(b);
    };
    normale(); choix();
    if (recente(c)) textures().then(ix => {
      const v = (ix[c.key] || '').split('|'); vrai = v[0]; hd = v[1] || ''; attend = false;
      for (const k of [2, 3]) if (v[k]) jeu[v[k][0]] = [v[k][1], v[k].slice(2)]; // motif et adresse du foil : « hpen/me1/me1_en_133_std »
      if (!face.isConnected) return;
      if (!vrai) { if (face.dataset.fx) peindre(face.dataset.fx); return; }
      if (!fin && vrai.includes('h')) fin = 'holo'; // carte holo dans le jeu (ex. communes holo du 30ᵉ Anniversaire)
      if (vrai.includes('r')) rev = true; // version reverse dans le jeu (les rares holo en ont une aussi)
      const r = face.dataset.fx === 'reverse';
      if (r) mettre('reverse'); else normale();
      choix();
    });
    if (ancienne) holos().then(x => { decor = !!(x[c.set.id] && x[c.set.id].has(nc)); attend = false; if (face.isConnected) peindre(face.dataset.fx); });
    const [arc, tex, pail] = fx.children, etch = et.firstChild;
    let pa = null, pt = null;
    const bouger = (A, tilt) => {
      derA = A; derT = tilt; if (beau) { if (foil) foil.dessiner(A, tilt); return; }
      if (Math.abs(A - pa) < .15 && Math.abs(tilt - pt) < .15) return; pa = A; pt = tilt;
      const s = Math.sin(A * Math.PI / 180), y = Math.max(-40, Math.min(40, tilt * .7));
      // La lumière glisse sur la carte quand elle tourne (un peu plus haut ou bas selon l'inclinaison) : on déplace
      // seulement les couches, ce que le téléphone fait sans rien redessiner
      arc.style.transform = `translate3d(${(s * 30).toFixed(2)}%,${y.toFixed(2)}%,0)`;
      tex.style.transform = `translate3d(${(s * 6).toFixed(2)}%,0,0)`;
      pail.style.transform = `translate3d(${(s * -14).toFixed(2)}%,${(-y * .5).toFixed(2)}%,0)`;
      etch.style.transform = `translate3d(${(s * 38).toFixed(2)}%,${(y * .6).toFixed(2)}%,0)`;
      // La lumière vient du côté vers lequel la carte tourne : l'éclat des traits se décale vers elle, l'ombre à l'opposé
      const lx = Math.max(-1, Math.min(1, s * 2.2)), ly = Math.max(-1, Math.min(1, -(tilt - 5) / 40));
      const k = face.dataset.etch === 'hd' ? .35 : .9; // traits fins : petit décalage, sinon l'ombre recouvre le trait voisin
      lu.style.transform = `translate3d(${(-lx * k).toFixed(2)}px,${(-ly * k).toFixed(2)}px,0)`;
      om.style.transform = `translate3d(${(lx * k + .3).toFixed(2)}px,${(ly * k + .3).toFixed(2)}px,0)`;
      const t = Math.abs(Math.sin((tilt - 5) * Math.PI / 180)); // couchée, la carte prend aussi la lumière
      face.style.setProperty('--li', (.45 + .55 * Math.min(1, Math.max(Math.abs(s) * 2.4, t * 1.6))).toFixed(2));
    };
    bouger.image = () => { if (face.dataset.fx) peindre(face.dataset.fx); }; // autre langue de la même carte : l'image a changé, la repeindre
    return bouger;
  };
})();
