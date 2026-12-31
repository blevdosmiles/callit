// Pages statiques (outils/pages_seo.py) : petite invitation à ouvrir CallIt!, en bas de l'écran, dans la langue de la page.
// Jamais montrée à quelqu'un connecté à son compte. Fermée (ou suivie) : elle ne revient pas avant 24 h.
(function () {
  var CLE = 'callit.invitation', JOUR = 24 * 3600e3, ATTENTE = 4000, S = '\u00a0';
  var T = {
    fr: ['Collection et centrage', 'Gratuit, illimité, sans' + S + 'pub, sans' + S + 'compte', 'Ouvrir ', '', 'Fermer'],
    en: ['Collection and centring', 'Free, unlimited, no' + S + 'ads, no' + S + 'account', 'Open ', '', 'Close'],
    de: ['Sammlung und Zentrierung', 'Gratis, unbegrenzt, werbefrei, ohne' + S + 'Konto', '', ' öffnen', 'Schließen'],
    es: ['Colección y centrado', 'Gratis, sin' + S + 'límites, sin' + S + 'anuncios' + S + 'ni' + S + 'cuenta', 'Abrir ', '', 'Cerrar'],
    it: ['Collezione e centratura', 'Gratis, senza' + S + 'limiti, pubblicità' + S + 'o' + S + 'account', 'Apri ', '', 'Chiudi']
  };
  var t = T[document.documentElement.lang];
  if (!t) return;
  // Sans stockage (navigation bloquée), on ne saurait pas qu'elle a été fermée : on ne la montre pas.
  function cachee() {
    try {
      var s = JSON.parse(localStorage.getItem('sb-gumeodpxjyjtkihynnsu-auth-token') || 'null');
      if (s && s.refresh_token) return true;
      var age = Date.now() - (+localStorage.getItem(CLE) || 0);
      return age >= 0 && age < JOUR;
    } catch (e) { return true; }
  }
  function noter() { try { localStorage.setItem(CLE, String(Date.now())); } catch (e) { /* stockage plein */ } }
  function compter(quoi) {
    try { window.goatcounter.count({ path: 'invitation/' + quoi, title: '', event: true }); } catch (e) { /* compteur bloqué */ }
  }
  function el(nom, classe, texte) {
    var x = document.createElement(nom);
    if (classe) x.className = classe;
    if (texte) x.textContent = texte;
    return x;
  }
  function montrer() {
    if (cachee()) return;
    var d = el('aside', 'inv'), p = el('p', '', t[0]), a = el('a', 'cta', t[2]), m = el('span', 'mq', 'Call'), b = el('button');
    d.setAttribute('aria-label', 'CallIt!');
    p.appendChild(el('small', '', t[1]));
    m.appendChild(el('span', 'it', 'It!'));
    a.href = '/';
    a.appendChild(m);
    a.appendChild(document.createTextNode(t[3]));
    b.type = 'button';
    b.setAttribute('aria-label', t[4]);
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    d.appendChild(p); d.appendChild(a); d.appendChild(b);
    document.body.appendChild(d);
    // Place gardée sous le pied de page, pour qu'il reste lisible
    document.body.style.paddingBottom = d.offsetHeight + 16 + 'px';
    void d.offsetHeight;
    d.classList.add('la');
    compter('vue');
    a.addEventListener('click', function () { noter(); compter('ouvrir'); });
    b.addEventListener('click', function () {
      noter(); compter('fermer');
      d.classList.remove('la');
      document.body.style.paddingBottom = '';
      setTimeout(function () { d.remove(); }, 250);
    });
  }
  if (!cachee()) setTimeout(montrer, ATTENTE);
})();
