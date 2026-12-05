/* CallIt! · reflets de la carte 3D de la fiche (05/12/2026, idée de Jérémie) : le recto brille selon la finition de la
   carte, et les reflets bougent quand on la tourne au doigt (pas le capteur du téléphone).
   La finition vient de la rareté de la base (et du drapeau holo) ; le reverse vient de mes exemplaires ou du petit
   bouton « Reverse ». Les effets sont de simples couches CSS posées sur l'image (dégradés, trame, paillettes dessinées
   une fois dans un canvas), avec un masque sur la fenêtre de l'illustration pour les holos et les reverses.
   Aucune image n'est retouchée : seules des couches transparentes passent par-dessus. */
(() => {
  // Fenêtre de l'illustration (en % de la carte) : cartes Wizards jusqu'en 2003, puis cartes plus récentes
  const fenetre = c => (c.set && (c.set.date || '9') < '2003-06') ? [10.5, 10.6, 79, 38.6] : [8.2, 10.6, 83.6, 40.4];
  const R = s => new RegExp(s, 'i');

  // Finition à dessiner. or/arcenciel pour les rares secrètes : décidé d'après les couleurs de l'image (voir dore()).
  function finition(c) {
    const r = (rar(c) || '').trim(), f = PKM && typeof finitionCarte === 'function' ? finitionCarte(c) : null;
    if (f && f.cristal) return 'cristal';
    if (PKM) {
      if (R('radiant').test(r)) return 'cristal';
      if (R('gold').test(r)) return 'or';
      if (R('hyper rare|secret rare|rainbow|amazing').test(r)) return 'secret'; // or ou arc-en-ciel selon l'image (les « hyper rares » Soleil et Lune sont arc-en-ciel, celles d'Écarlate et Violet dorées)
      if (R('special illustration|illustration rare|full art|character (super )?rare|shiny ultra|ultra rare|triple rare|black white rare|mega attack|rgb').test(r)) return 'texture';
      if (R('shiny').test(r)) return 'paillettes';
      if (R('double rare|holo rare v|vmax|vstar|lv\\.x|prime|legend|ace spec|futuristic|pikachu rare|classic collection').test(r)) return 'pleine';
      if (R('holo').test(r) || (c.f & 1)) return 'holo';
      return '';
    }
    // Autres jeux : d'après le nom de la rareté
    if (R('gold|or\\b|trésor').test(r)) return 'or';
    if (R('starlight|ghost|prismatic|quarter century|platinum|enchant|iconique|fabuleuse|marvel|secrète|secret|parallèle spéciale').test(r)) return 'secret';
    if (R('ultimate|mosaic|shatter|starfoil|collector|parallel|parallèle|légendaire|legendary|majestique|vitrine|mythique').test(r)) return 'texture';
    if (R('ultra|super|épique').test(r)) return 'pleine';
    return '';
  }
  // La carte existe-t-elle en reverse (Pokémon) ? On regarde seulement les cartes sans holo propre.
  const aReverse = (c, fin) => PKM && !fin && typeof quoteHolo === 'function' && !!quoteHolo(c);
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
  window.CallItReflets = (c, face, el, couleurs) => {
    const fin = finition(c), rev = aReverse(c, fin);
    if (!fin && !rev) return null;
    const fx = document.createElement('div'); fx.className = 'f3d-fx'; fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML = '<i class="fx-arc"></i><i class="fx-tex"></i><i class="fx-pail"></i>';
    const [x, y, w, h] = fenetre(c);
    face.style.setProperty('--ax', x + '%'); face.style.setProperty('--ay', y + '%'); face.style.setProperty('--aw', w + '%'); face.style.setProperty('--ah', h + '%');
    face.style.setProperty('--mx', (x / (100 - w) * 100).toFixed(1) + '%'); face.style.setProperty('--my', (y / (100 - h) * 100).toFixed(1) + '%');
    face.style.setProperty('--t-pail', `url(${tuile('pail')})`); face.style.setProperty('--t-ecl', `url(${tuile('eclats')})`);
    face.insertBefore(fx, face.querySelector('.f3d-spec'));
    const mettre = f => { face.dataset.fx = f; };
    if (fin === 'secret') { mettre('arcenciel'); if (couleurs) couleurs().then(dore).then(o => { if (o) mettre('or'); }); }
    else if (fin) mettre(fin);
    if (rev) {
      // Petit bouton pour voir la version reverse ; allumé d'office si j'ai un exemplaire reverse
      const b = document.createElement('button'); b.type = 'button'; b.className = 'f3d-rev';
      const pose = on => { mettre(on ? 'reverse' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = tr('Reverse'); };
      pose(monReverse(c));
      ['pointerdown', 'pointerup', 'click'].forEach(t => b.addEventListener(t, e => e.stopPropagation()));
      b.addEventListener('click', () => pose(face.dataset.fx !== 'reverse'));
      el.appendChild(b);
    }
    let pa = null, pt = null;
    return (A, tilt) => {
      if (A === pa && tilt === pt) return; pa = A; pt = tilt;
      const s = Math.sin(A * Math.PI / 180);
      // Lumière qui glisse sur la carte quand elle tourne ; un peu plus haut ou bas selon l'inclinaison
      face.style.setProperty('--lx', (50 - s * 120).toFixed(1) + '%');
      face.style.setProperty('--ly', (50 + tilt * 3).toFixed(1) + '%');
      face.style.setProperty('--li', (.45 + .55 * Math.min(1, Math.abs(s) * 2.4)).toFixed(3));
    };
  };
})();
