// Pages statiques (outils/pages_seo.py) : tri des listes de cartes par ordre d'origine (numéro ou date) ou par cote.
// Sans JavaScript, la liste reste dans son ordre d'origine et les boutons restent cachés.
(function () {
  document.querySelectorAll('.tri').forEach(function (p) {
    var ul = p.nextElementSibling;
    if (!ul || !ul.classList.contains('liste')) return;
    var lis = Array.prototype.slice.call(ul.children);
    lis.forEach(function (li, i) { li.dataset.o = i; });
    p.hidden = false;
    p.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-tri]');
      if (!b) return;
      var k = b.dataset.tri;
      p.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      lis.slice().sort(function (a, c) {
        return k === 'p' ? (+c.dataset.p - +a.dataset.p) || (+a.dataset.o - +c.dataset.o) : +a.dataset.o - +c.dataset.o;
      }).forEach(function (li) { ul.appendChild(li); });
    });
  });
})();
