/* Traduction de la salle (29/11/2026) : mêmes dictionnaires que l'appli (../i18n/<langue>.json, clé = texte français).
   Écrit à part, sans variable globale, pour ne rien croiser avec salle.js. */
(function () {
  var L = { en: 1, fr: 1, de: 1, es: 1, it: 1 }, ui = '';
  try { var s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}'); if (s.ui && L[s.ui]) ui = s.ui; } catch (e) {}
  if (!ui) { var n = (navigator.languages || [navigator.language || 'en']).map(function (x) { return String(x).slice(0, 2).toLowerCase(); }).filter(function (x) { return L[x]; })[0]; ui = n || 'en'; }
  document.documentElement.lang = ui;
  if (ui === 'fr') return;
  var NUM = /[-+−]?(?:(?:[€$£¥]|CHF|N?[Kk]r|zł|Kč|Ft|lei)\s?)?\d(?:[\d   .,']*\d)?(?:\s?(?:[€$£¥%]|(?:CHF|N?[Kk]r|zł|Kč|Ft|lei)(?![A-Za-zÀ-ÿ])))?/g, W = /[0-9A-Za-zÀ-ÿ]/, D = null, SUB = [], cache = {};
  function tr(t) {
    if (!D || !t) return t;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t), c = m[2];
    if (!c || !/[A-Za-zÀ-ÿ]/.test(c)) return t;
    if (cache.hasOwnProperty(c)) return m[1] + cache[c] + m[3];
    var o = D[c];
    if (o == null) { var ns = c.match(NUM); if (ns) { var v = D[c.replace(NUM, '{#}')]; if (v != null) { var k = 0; o = v.replace(/\{#\}/g, function () { return ns[k++] || ''; }); } } }
    if (o == null) {
      var x = c, hit = false;
      SUB.forEach(function (key) {
        if (x.indexOf(key) < 0) return;
        var i = 0, r = '', j;
        while ((j = x.indexOf(key, i)) >= 0) {
          var ok = !(W.test(x[j - 1] || '') && W.test(key[0])) && !(W.test(x[j + key.length] || '') && W.test(key[key.length - 1]));
          r += x.slice(i, j) + (ok ? D[key] : key); i = j + key.length; if (ok) hit = true;
        }
        x = r + x.slice(i);
      });
      o = hit ? x : c;
    }
    cache[c] = o;
    return m[1] + o + m[3];
  }
  var A = ['placeholder', 'aria-label', 'title'];
  function el(e) { for (var i = 0; i < A.length; i++) { var v = e.getAttribute && e.getAttribute(A[i]); if (v) { var t = tr(v); if (t !== v) e.setAttribute(A[i], t); } } }
  function apply(root) {
    if (!root) return;
    if (root.nodeType === 3) { var p = root.parentNode; if (p && p.closest && p.closest('script,style')) return; var v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
    if (root.nodeType !== 1 || root.closest('script,style')) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), ns = [];
    while (w.nextNode()) ns.push(w.currentNode);
    ns.forEach(apply);
    el(root); root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(el);
  }
  fetch('../i18n/' + ui + '.json').then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) {
    D = d || {};
    SUB = Object.keys(D).filter(function (k) { return k.length >= 8 && / /.test(k) && k.indexOf('{#}') < 0; }).sort(function (a, b) { return b.length - a.length; });
    var go = function () {
      apply(document.body); document.title = tr(document.title);
      new MutationObserver(function (ms) {
        ms.forEach(function (m) {
          if (m.type === 'characterData') apply(m.target);
          else if (m.type === 'attributes') el(m.target);
          else m.addedNodes.forEach(apply);
        });
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: A });
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }).catch(function () {});
})();
