/* Traduction de la salle (29/11/2026) : mêmes dictionnaires que l'appli (../i18n/<langue>.json, clé = texte français).
   Écrit à part, sans variable globale, pour ne rien croiser avec salle.js. */
(function () {
  var L = { en: 1, fr: 1, de: 1, es: 1, it: 1 }, ui = '';
  try { var s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}'); if (s.ui && L[s.ui]) ui = s.ui; } catch (e) {}
  if (!ui) { var n = (navigator.languages || [navigator.language || 'en']).map(function (x) { return String(x).slice(0, 2).toLowerCase(); }).filter(function (x) { return L[x]; })[0]; ui = n || 'en'; }
  document.documentElement.lang = ui;
  if (ui === 'fr') return;
  var NUM = /[-+−]?(?:(?:[€$£¥]|CHF|N?[Kk]r|zł|Kč|Ft|lei)\s?)?\d(?:[\d   .,']*\d)?(?:\s?(?:[€$£¥%]|(?:CHF|N?[Kk]r|zł|Kč|Ft|lei)(?![A-Za-zÀ-ÿ])))?/g, W = /[0-9A-Za-zÀ-ÿ]/, D = null, SUB = [], cache = {};
  // Mots qui changent de sens dans la salle : pour l'appli, « Plante » est un type de Pokémon (la plante s'appelait « Grass ») et « Tous » parle de cartes, pas de murs.
  // Les deux phrases sont rangées sous une autre clé, loin des lignes que d'autres demandes de fusion ajoutent au même endroit des dictionnaires.
  var ICI = { 'Plante': 'Plante (déco)', 'Tous': 'Tous (murs)', 'La 3D ne peut pas s’afficher sur cet appareil.': 'Affichage 3D impossible sur cet appareil.',
    'Mets à jour l’appli pour choisir tes cartes ici.': 'Appli à mettre à jour pour choisir tes cartes ici.' };
  function mot(c) { var k = ICI[c]; return k && D[k] != null ? D[k] : D[c]; }
  // Phrases à trous (24/12/2026) : ce qui remplit le trou (un meuble, une taille, une note) est traduit à part, ou gardé tel quel.
  // Avant, elles restaient en français : « Buffet des gradées retiré de la salle », « Notée 9 par PSA. »
  var TROUS = [
    [/^« (.+) » supprimé$/, '« {0} » supprimé'],
    [/^(.+) retirée?s? de la salle$/, '{0} retiré de la salle'],
    [/^Remettre (?:le|la|les) .+$/, 'Remettre dans la salle'],
    [/^Néon « (.+) »$/, 'Néon « {0} »'],
    [/^Cadre (.+)$/, 'Cadre {0}'],
    [/^Modifier « (.+) »$/, 'Modifier « {0} »'],
    [/^La salle de (.+)$/, 'La salle de {0}'],
    [/^Notée (\S+) par (.+)\.$/, 'Notée {0} par {1}.'],
    [/^Notée (\S+)\.$/, 'Notée {0}.'],
    [/^À sa vraie taille : (.+)\. Tes produits de « Mes scellés » se rangent ici tout seuls\.$/, 'À sa vraie taille : {0}. Tes produits de « Mes scellés » se rangent ici tout seuls.'],
    [/^((?:Dans|Elle|Pas encore dans) [^.]+)\. Cote : (.+)\.$/, '{0}. Cote : {1}.'],
    [/^((?:Dans|Elle|Pas encore dans) [^.]+)\. Pas encore de cote\.$/, '{0}. Pas encore de cote.']
  ];
  function trou(c) {
    for (var i = 0; i < TROUS.length; i++) {
      var m = TROUS[i][0].exec(c), v = m && D[TROUS[i][1]];
      if (v) return v.replace(/\{(\d)\}/g, function (_, n) { return tr(m[+n + 1]); });
    }
    if (c.indexOf(' · ') > 0) { var q = c.split(' · ').map(tr).join(' · '); if (q !== c) return q; } // « Display · 36 boosters »
    var d = /^(.+) (\([^()]+\))$/.exec(c), e = d && mot(d[1]); if (e) return e + ' ' + d[2]; // « Dans ta collection (NM) »
    if (c.indexOf('+ ') === 0) return '+ ' + tr(c.slice(2));
    return null;
  }
  function tr(t) {
    if (!D || !t) return t;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t), c = m[2];
    if (!c || !/[A-Za-zÀ-ÿ]/.test(c)) return t;
    if (cache.hasOwnProperty(c)) return m[1] + cache[c] + m[3];
    var o = mot(c);
    if (o == null) { var ns = c.match(NUM); if (ns) { var v = D[c.replace(NUM, '{#}')]; if (v != null) { var k = 0; o = v.replace(/\{#\}/g, function () { return ns[k++] || ''; }); } } }
    if (o == null) o = trou(c);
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
    if (ui === 'en' && /\d,\d+ cm$|\d,\d+(?: × \d+(?:,\d+)?)* cm|^Graded \d+,\d/.test(o)) o = o.replace(/(\d),(\d)/g, '$1.$2'); // « 17.5 × 21 cm », « Graded 9.5 »
    cache[c] = o;
    return m[1] + o + m[3];
  }
  var A = ['placeholder', 'aria-label', 'title'];
  // Ce qu'on vient d'écrire ne repasse pas dans le traducteur : en italien, « 22 cartes » donne « 22 carte », qui est aussi du français
  // au singulier et devenait « 22 carta ».
  var FAIT = new WeakMap();
  function el(e) {
    if (!e.getAttribute) return;
    var f = FAIT.get(e) || {};
    for (var i = 0; i < A.length; i++) {
      var a = A[i], v = e.getAttribute(a); if (!v || f[a] === v) continue;
      f[a] = tr(v); if (f[a] !== v) e.setAttribute(a, f[a]);
    }
    FAIT.set(e, f);
  }
  function apply(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      var p = root.parentNode; if (p && p.closest && p.closest('script,style')) return;
      var z = root.nodeValue; if (FAIT.get(root) === z) return;
      if (z === 'Annuler' && p && p.closest && p.closest('#toast')) z = 'Annuler l’ajout'; // « … retiré de la salle » : « Undo », pas « Cancel »
      var v = tr(z); FAIT.set(root, v); if (v !== root.nodeValue) root.nodeValue = v;
      return;
    }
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
