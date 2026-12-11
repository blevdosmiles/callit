// Fiches des cartes (outils/pages_seo.py), bandeau nébuleuse (11/12/2026) :
// 1. la carte s'incline sous le doigt ou la souris, avec un reflet qui suit (sans JavaScript, elle reste penchée, immobile) ;
// 2. la nébuleuse prend les couleurs de la carte, lues comme sur l'accueil (accueil-top5.js) sur une copie de 48 × 68 pixels :
//    quelques millisecondes, une seule fois, pas d'animation ; si l'image ne se lit pas, elle garde la couleur du type ;
// 3. la courbe de la cote : choix de la durée (7 j, 1 mois, 3 mois, 1 an, tout), seulement celles couvertes par le relevé.
(function () {
  var vit = document.querySelector('.vit');
  if (!vit) return;
  var r = vit.querySelector('.rel');

  // 1. Relief
  if (r && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var box = r.parentNode;
    var mv = function (e) {
      var b = box.getBoundingClientRect();
      var x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height));
      r.style.transform = 'perspective(800px) rotateY(' + ((x - .5) * 24).toFixed(1) + 'deg) rotateX(' + ((.5 - y) * 20).toFixed(1) + 'deg)';
      r.style.setProperty('--mx', (x * 100).toFixed(0) + '%');
      r.style.setProperty('--my', (y * 100).toFixed(0) + '%');
      r.classList.add('on');
    };
    var fin = function () { r.style.transform = ''; r.classList.remove('on'); };
    box.addEventListener('pointermove', mv);
    box.addEventListener('pointerdown', mv);
    box.addEventListener('pointerleave', fin);
    box.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') fin(); });
  }

  // 2. Couleurs de la carte (même calcul que teintesDe de l'accueil, en plus court)
  var dist = function (a, b) { return Math.min(Math.abs(a - b), 360 - Math.abs(a - b)); };
  function teintes(px) {
    var bins = new Array(36).fill(0), cx = new Array(36).fill(0), cy = new Array(36).fill(0), tot = 0, i, k, j;
    for (i = 0; i < px.length; i += 4) {
      var R = px[i], G = px[i + 1], B = px[i + 2], mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
      if (mx < 40 || d / mx < .12) continue;
      var h = ((mx === R ? (G - B) / d : mx === G ? 2 + (B - R) / d : 4 + (R - G) / d) * 60 + 360) % 360, w = d / mx * (i < 34 * 48 * 4 ? 2 : 1);
      k = Math.floor(h / 10) % 36; bins[k] += w; cx[k] += w * Math.cos(h * Math.PI / 180); cy[k] += w * Math.sin(h * Math.PI / 180); tot += w;
    }
    var out = [];
    if (tot > 0) for (var n = 0; n < 3; n++) {
      var best = -1, bw = 0;
      for (k = 0; k < 36; k++) {
        var hk = k * 10 + 5; if (out.some(function (o) { return dist(o, hk) < 40; })) continue;
        var s = 0; for (j = -1; j <= 1; j++) s += bins[(k + j + 36) % 36]; if (s > bw) { bw = s; best = k; }
      }
      if (best < 0 || (out.length && bw / tot < .08)) break;
      var x = 0, y = 0; for (j = -1; j <= 1; j++) { var q = (best + j + 36) % 36; x += cx[q]; y += cy[q]; }
      var hh = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
      out.push(Math.round(hh >= 38 && hh < 72 ? 38 : hh >= 72 && hh < 115 ? 125 : hh)); // or et vert franc plutôt que jaune et olive
    }
    return out;
  }
  function lire(src, ok) {
    var im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = function () {
      try {
        var cv = document.createElement('canvas'); cv.width = 48; cv.height = 68; var g = cv.getContext('2d');
        g.drawImage(im, im.width * .1, im.height * .08, im.width * .8, im.height * .84, 0, 0, 48, 68);
        ok(teintes(g.getImageData(0, 0, 48, 68).data));
      } catch (e) { ok(null); }
    };
    im.onerror = function () { ok(null); };
    im.src = src + (src.indexOf('?') < 0 ? '?' : '&') + 'cors=1';
  }
  var img = r && r.querySelector('img');
  if (img && /^https:/.test(img.src)) {
    var poser = function (hs) {
      if (!hs || !hs.length) return false;
      for (var i = 0; i < 3; i++) vit.style.setProperty('--h' + (i + 1), hs[i] != null ? hs[i] : (hs[0] + (i === 1 ? 18 : -18) + 360) % 360);
      return true;
    };
    lire(img.src, function (hs) {
      if (!poser(hs) && location.protocol === 'https:') lire('/api/image?u=' + encodeURIComponent(img.src), poser);
    });
  }

  // 3. Courbe : durée au choix
  var gr = vit.querySelector('.gr[data-p]');
  if (!gr) return;
  var start = new Date(gr.dataset.start + 'T12:00:00'), lg = gr.dataset.l, lab = gr.dataset.lab.split('|');
  var pts = gr.dataset.p.split(',').map(function (t) { return t.split(':').map(Number); });
  var last = pts[pts.length - 1][0], du = gr.querySelector('.du'), svg = gr.querySelector('svg'), gp = gr.querySelector('.gp');
  var HX = { fr: ['depuis le ', 'stable depuis le '], en: ['since ', 'stable since '], de: ['seit ', 'stabil seit '], es: ['desde el ', 'estable desde el '], it: ['dal ', 'stabile dal '] }[lg];
  var loc = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', es: 'es-ES', it: 'it-IT' }[lg];
  var jour = function (i) { return new Date(start.getTime() + i * 864e5).toLocaleDateString(loc, { day: 'numeric', month: lg === 'en' ? 'long' : 'short' }); };
  var choix = [[7, lab[0]], [30, lab[1]], [90, lab[2]], [365, lab[3]]].filter(function (c) { return c[0] < last - pts[0][0]; }).concat([[1e9, lab[4]]]);
  if (choix.length < 2) return;
  function trace(n) {
    var p = pts.filter(function (q) { return q[0] >= last - n; }); if (p.length < 2) return;
    var x0 = p[0][0], ys = p.map(function (q) { return q[1]; }), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    var X = function (i) { return 3 + (i - x0) / ((last - x0) || 1) * 294; }, Y = function (v) { return y1 > y0 ? 64 - (v - y0) / (y1 - y0) * 58 : 35; };
    var l = p.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join(' ');
    svg.querySelector('polygon').setAttribute('points', X(x0).toFixed(1) + ',70 ' + l + ' ' + X(last).toFixed(1) + ',70');
    svg.querySelector('polyline').setAttribute('points', l);
    var pc = (ys[ys.length - 1] - ys[0]) / ys[0] * 100, cl = Math.abs(pc) < 1 ? 'eq' : pc > 0 ? 'up' : 'dn';
    gr.className = 'gr ' + cl;
    gp.textContent = cl === 'eq' ? HX[1] + jour(x0) : (pc > 0 ? '+' : '−') + Math.abs(pc).toFixed(0) + (lg === 'en' ? '% ' : ' % ') + HX[0] + jour(x0);
  }
  du.innerHTML = choix.map(function (c, k) { return '<button type="button" data-n="' + c[0] + '" aria-pressed="' + (k === choix.length - 1) + '">' + c[1] + '</button>'; }).join('');
  du.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    du.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
    trace(+b.dataset.n);
  });
})();
