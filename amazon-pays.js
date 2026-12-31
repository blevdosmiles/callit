/* Guides CallIt! : les liens Amazon mènent à l'Amazon du pays du lecteur (pas seulement de la langue de la page).
   Pays : le fuseau horaire (là où se trouve le lecteur), sinon le pays choisi dans l'appli, sinon la langue du navigateur.
   Chaque lien porte data-q (recherche dans chaque langue) ; on garde l'identifiant partenaire du pays. */
(function () {
  var TAG = { fr: 'callitcards0b-21', it: 'callitcards-21', de: 'callitcards04-21', es: 'callitcards06-21', 'co.uk': 'callitcards0c-21',
    nl: 'callitcards0f-21', pl: 'callitcards03-21', se: 'callitcard076-21',
    com: 'callitcards-20' };
  var DOM = { FR: 'fr', MC: 'fr', LU: 'fr', BE: 'fr', IT: 'it', SM: 'it', VA: 'it', DE: 'de', AT: 'de', CH: 'de', LI: 'de', ES: 'es', AD: 'es', PT: 'es',
    GB: 'co.uk', IE: 'co.uk', MT: 'co.uk', CY: 'co.uk', IS: 'co.uk', NL: 'nl', PL: 'pl', SE: 'se', US: 'com' };
  var TZ = { 'Europe/Paris': 'FR', 'Europe/Monaco': 'FR', 'Europe/Luxembourg': 'LU', 'Europe/Brussels': 'BE', 'Europe/Rome': 'IT', 'Europe/San_Marino': 'IT',
    'Europe/Vatican': 'IT', 'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Vaduz': 'LI',
    'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Africa/Ceuta': 'ES', 'Europe/Andorra': 'AD', 'Europe/Lisbon': 'PT', 'Atlantic/Madeira': 'PT',
    'Atlantic/Azores': 'PT', 'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Malta': 'MT', 'Asia/Nicosia': 'CY', 'Atlantic/Reykjavik': 'IS',
    'Europe/Amsterdam': 'NL', 'Europe/Warsaw': 'PL', 'Europe/Stockholm': 'SE',
    'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Phoenix': 'US', 'America/Los_Angeles': 'US',
    'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US', 'America/Boise': 'US', 'America/Indiana/Indianapolis': 'US' };
  // Langue des recherches pour chaque Amazon (nl, pl, se, com : recherche en anglais)
  var QL = { fr: 'fr', it: 'it', de: 'de', es: 'es', 'co.uk': 'en', nl: 'en', pl: 'en', se: 'en', com: 'en' };
  // Le fuseau horaire passe AVANT le pays choisi dans l'appli : Amazon renvoie le visiteur vers l'Amazon du pays où il se trouve
  // (ex. lien amazon.fr ouvert en Italie → recherche sur amazon.it, la fiche est perdue). Vu par Jérémie le 04/12/2026.
  function pays() {
    try { var z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (TZ[z]) return TZ[z]; } catch (e) { /* rien */ }
    try { var s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}'); if (s && s.country) return s.country; } catch (e) { /* rien */ }
    var t = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < t.length; i++) { var m = /-([A-Za-z]{2})\b/.exec(t[i] || ''); if (m && DOM[m[1].toUpperCase()]) return m[1].toUpperCase(); }
    return null;
  }
  function appliquer(d) {
    if (!d) return;
    var liens = document.querySelectorAll('a[data-q][href*="amazon."]');
    for (var i = 0; i < liens.length; i++) {
      var a = liens[i], q;
      try { q = JSON.parse(a.getAttribute('data-q')); } catch (e) { continue; }
      var k = q[QL[d]] || q.en || q[document.documentElement.lang];
      if (k) a.href = 'https://www.amazon.' + d + '/s?k=' + encodeURIComponent(k).replace(/%20/g, '+') + '&tag=' + TAG[d];
    }
  }
  // Page « Le matériel » (31/12/2026) : chaque objet a un lien eBay et un lien Amazon, dans le pays choisi en haut de la page.
  var CHOIX = document.getElementById('matpays');
  if (CHOIX) { materiel(); return; }
  // 1) tout de suite : fuseau horaire / réglage ; 2) puis le pays de l'adresse IP (celui qu'Amazon utilise pour rediriger).
  appliquer(DOM[pays()]);
  var ip = null;
  try { ip = sessionStorage.getItem('callit.paysIP'); } catch (e) { /* rien */ }
  if (ip) { appliquer(DOM[ip]); return; }
  if (window.fetch) fetch('/api/pays').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !j.pays) return;
    try { sessionStorage.setItem('callit.paysIP', j.pays); } catch (e) { /* rien */ }
    appliquer(DOM[j.pays]);
  }).catch(function () { /* rien */ });

  function materiel() {
    // Site eBay de chaque pays et son identifiant partenaire (mêmes valeurs que encheres.js) ; pas d'eBay en Suède ni au Portugal
    var EB = { FR: 'fr', BE: 'be', LU: 'fr', IT: 'it', DE: 'de', AT: 'at', CH: 'ch', ES: 'es', PT: 'es', GB: 'co.uk', IE: 'ie', NL: 'nl', PL: 'pl', SE: 'com', US: 'com' };
    var ROT = { com: '711-53200-19255-0', 'co.uk': '710-53481-19255-0', de: '707-53477-19255-0', fr: '709-53476-19255-0', it: '724-53478-19255-0',
      es: '1185-53479-19255-0', at: '5221-53469-19255-0', ch: '5222-53480-19255-0', nl: '1346-53482-19255-0', be: '1553-53471-19255-0',
      ie: '5282-53468-19255-0', pl: '4908-226936-19255-0' };
    var PETITS = { MC: 'FR', SM: 'IT', VA: 'IT', LI: 'CH', AD: 'ES', MT: 'IE', CY: 'IE', IS: 'IE' };
    var ASIN_OK = { fr: 1, it: 1, 'co.uk': 1 }; // sites où les fiches ont été vérifiées (même liste dans outils/pages_seo.py)
    var CLE = 'callit.v1.materielPays', langue = document.documentElement.lang, garde = null;
    var norme = function (p) { p = PETITS[p] || p; return EB[p] ? p : null; };
    var enc = function (s) { return encodeURIComponent(s).replace(/%20/g, '+'); };
    function montrer(p) {
      p = norme(p); if (!p) return;
      CHOIX.value = p;
      var a = DOM[p], b = EB[p], lis = document.querySelectorAll('.mat li[data-q]');
      for (var i = 0; i < lis.length; i++) {
        var q; try { q = JSON.parse(lis[i].getAttribute('data-q')); } catch (e) { continue; }
        // La langue de la page là où on la parle, sinon celle du site
        var k = q[p === 'BE' || p === 'CH' || p === 'LU' ? (langue === 'de' || langue === 'fr' || (langue === 'it' && p === 'CH') ? langue : 'fr') : QL[a]] || q.en, asin = lis[i].getAttribute('data-asin');
        lis[i].querySelector('[data-ou="ebay"]').href = 'https://www.ebay.' + b + '/sch/i.html?_nkw=' + enc(k) + '&mkcid=1&mkrid=' + ROT[b] + '&campid=5339262505&toolid=10001&mkevt=1';
        lis[i].querySelector('[data-ou="amazon"]').href = 'https://www.amazon.' + a + (asin && ASIN_OK[a] ? '/dp/' + asin + '?tag=' : '/s?k=' + enc(q[QL[a]] || q.en) + '&tag=') + TAG[a];
      }
    }
    var noms = null; try { noms = new Intl.DisplayNames([langue], { type: 'region' }); } catch (e) { /* vieux navigateur : le code du pays */ }
    Object.keys(EB).map(function (c) { return [c, noms ? noms.of(c) : c]; }).sort(function (x, y) { return x[1].localeCompare(y[1], langue); })
      .forEach(function (x) { CHOIX.add(new Option(x[1], x[0])); });
    CHOIX.hidden = false;
    CHOIX.addEventListener('change', function () { garde = CHOIX.value; try { localStorage.setItem(CLE, garde); } catch (e) { /* rien */ } montrer(garde); });
    try { garde = norme(localStorage.getItem(CLE)); } catch (e) { /* rien */ }
    // Même ordre que les autres guides : choix gardé, sinon fuseau, puis pays de l'adresse IP ; sinon le pays de la langue de la page
    montrer({ fr: 'FR', it: 'IT', de: 'DE', es: 'ES' }[langue] || 'GB');
    montrer(garde || pays());
    if (garde || !window.fetch) return;
    fetch('/api/pays').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.pays && !garde) montrer(j.pays); }).catch(function () { /* rien */ });
  }
})();
