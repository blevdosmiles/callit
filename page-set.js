// Page d'un set (outils/pages_seo.py, corps_set) : onglets Cartes / Scellés / Taux, filtre par rareté, tri, grille ou liste, comme dans l'appli.
// Sans JavaScript, tout reste lisible : les trois parties se suivent, les cartes les plus chères d'abord.
(function () {
  var ap = document.querySelector('.ap'); if (!ap) return;
  var tous = function (s) { return Array.prototype.slice.call(ap.querySelectorAll(s)); };
  var ul = ap.querySelector('.ap-g'), lis = Array.prototype.slice.call(ul.children), onglets = tous('.face a'), h2 = ap.querySelector('.res h2');
  var total = h2.textContent;
  var choisir = function (l, b, attr) { l.forEach(function (x) { x.setAttribute(attr, String(x === b)); }); };
  // Un seul onglet à l'écran ; l'adresse (#scelles) l'ouvre directement
  var montrer = function (id) {
    var b = onglets.filter(function (x) { return x.hash === '#' + id; })[0] || onglets[0]; if (!b) return;
    choisir(onglets, b, 'aria-selected');
    Array.prototype.slice.call(ap.querySelectorAll(':scope > section')).forEach(function (s) { s.hidden = '#' + s.id !== b.hash; });
  };
  onglets.forEach(function (b) { b.addEventListener('click', function (ev) { ev.preventDefault(); history.replaceState(null, '', b.hash); montrer(b.hash.slice(1)); }); });
  addEventListener('hashchange', function () { montrer(location.hash.slice(1)); });
  montrer(location.hash.slice(1));
  // Un nom un peu trop long rapetisse au lieu d'être coupé (cartes-set.js, noms())
  var noms = function () {
    var l = tous('.ap-g:not(.l) .nm'); l.forEach(function (x) { x.style.fontSize = ''; });
    var k = l.map(function (x) { return x.clientWidth ? x.scrollWidth / x.clientWidth : 1; });
    l.forEach(function (x, i) { if (k[i] > 1) x.style.fontSize = Math.max(10.5, 13 / k[i] - .2).toFixed(1) + 'px'; });
  };
  var puces = tous('.chip');
  puces.forEach(function (b) { b.addEventListener('click', function () {
    choisir(puces, b, 'aria-pressed'); var n = 0;
    lis.forEach(function (li) { li.hidden = b.dataset.r !== '' && li.dataset.r !== b.dataset.r; if (!li.hidden) n++; });
    h2.textContent = b.dataset.r === '' ? total : total.replace(/\d+/, n); noms();
  }); });
  ap.querySelector('.res select').addEventListener('change', function () {
    var v = this.value, p = function (x) { return +x.dataset.p; }, n = function (x) { return +x.dataset.n; };
    lis.slice().sort(function (a, b) {
      return v === 'n' ? n(a) - n(b) : v === 'c' ? (p(a) ? 0 : 1) - (p(b) ? 0 : 1) || p(a) - p(b) || n(a) - n(b) : p(b) - p(a) || n(a) - n(b);
    }).forEach(function (li) { ul.appendChild(li); });
  });
  var vues = tous('.vue button');
  vues.forEach(function (b) { b.addEventListener('click', function () { choisir(vues, b, 'aria-pressed'); ul.classList.toggle('l', b.dataset.vue === 'l'); noms(); }); });
  (document.fonts && document.fonts.ready || Promise.resolve()).then(noms); addEventListener('resize', noms);
})();
