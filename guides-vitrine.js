/* Guides CallIt! : vitrine eBay (photo, prix, lien partenaire) sous le premier lien eBay de l'article.
   Les annonces viennent de l'API officielle d'eBay (/api/ebay/vitrine, cloudflare/ebay.js), photos des vendeurs telles quelles.
   Si eBay ne répond pas, le bloc reste caché : le lien texte de l'article suffit. */
(function () {
  var b = document.querySelectorAll('section.vitrine[data-q]');
  for (var i = 0; i < b.length; i++) remplir(b[i]);
  function remplir(s) {
    var p = 'q=' + encodeURIComponent(s.getAttribute('data-q')) + '&m=' + s.getAttribute('data-m') + (s.getAttribute('data-sport') ? '&sport=1' : '');
    fetch('/api/ebay/vitrine?' + p).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.annonces || d.annonces.length < 2) return;
      var lang = document.documentElement.lang || 'fr', ul = s.querySelector('ul');
      var f = new Intl.NumberFormat(lang, { style: 'currency', currency: d.devise || 'EUR', maximumFractionDigits: 0 });
      var f2 = new Intl.NumberFormat(lang, { style: 'currency', currency: d.devise || 'EUR' });
      d.annonces.forEach(function (a) {
        var li = document.createElement('li'), l = document.createElement('a'), im = document.createElement('img'),
          t = document.createElement('span'), pr = document.createElement('b');
        l.href = a.url; l.rel = 'sponsored nofollow noopener'; l.target = '_blank';
        im.src = a.image; im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer';
        t.className = 't'; t.textContent = a.titre;
        pr.textContent = a.prix >= 10 ? f.format(Math.ceil(a.prix - 1e-9)) : f2.format(a.prix); // même arrondi que l'appli (arrondi dans app.js)
        l.appendChild(im); l.appendChild(t); l.appendChild(pr); li.appendChild(l); ul.appendChild(li);
      });
      s.hidden = false;
    }).catch(function () { /* bloc caché */ });
  }
})();
