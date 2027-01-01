// Lien d'inscription au test (01/01/2027) : son aperçu (Facebook, WhatsApp…) parle du test, dans la langue de l'adresse.
// callitcards.com/testeur = français, /tester (ou /testers) = anglais, /tester-it, /tester-es, /tester-de ; ?l=it marche aussi.
// Avant, l'adresse renvoyait vers l'accueil : l'aperçu était celui de l'accueil, en anglais pour tout le monde.
// La page est index.html, ouverte sur l'écran « Devenir testeur » ; l'appli reste dans la langue du navigateur du lecteur.
export const TESTEUR = /^\/(testeur|testers?)(?:-(fr|en|it|es|de))?\/?$/i;
const TEXTES = {
  fr: ['Installe l’appli CallIt! avant sa sortie', 'L’appli est encore en test. Rejoins-nous gratuitement, sur iPhone ou Android.', 'fr_FR'],
  en: ['Get the CallIt! app before its release', 'The app is still in testing. Join us for free, on iPhone or Android.', 'en_GB'],
  it: ['Installa l’app CallIt! prima dell’uscita', 'L’app è ancora in fase di test. Unisciti a noi gratis, su iPhone o Android.', 'it_IT'],
  es: ['Instala la app CallIt! antes de su lanzamiento', 'La app todavía está en pruebas. Únete gratis, en iPhone o Android.', 'es_ES'],
  de: ['Hol dir die CallIt! App vor dem Start', 'Die App ist noch in der Testphase. Mach kostenlos mit, auf iPhone oder Android.', 'de_DE'],
};
export function langueTesteur(url) {
  const m = TESTEUR.exec(url.pathname) || [], l = url.searchParams.get('l');
  return Object.hasOwn(TEXTES, l || '') ? l : (m[2] || '').toLowerCase() || (/^testeur$/i.test(m[1]) ? 'fr' : 'en');
}
// Facebook relit l'adresse écrite dans og:url : elle garde donc la langue
export const adresseTesteur = l => 'https://callitcards.com/' + (l === 'fr' ? 'testeur' : l === 'en' ? 'tester' : 'tester-' + l);
export function pageTesteur(url, reponse) {
  const l = langueTesteur(url), [titre, desc, locale] = TEXTES[l], met = v => ({ element(e) { e.setAttribute('content', v); } });
  return new HTMLRewriter()
    .on('html', { element(e) { e.setAttribute('lang', l); } })
    // Avant demarrage.js, qui lit l'adresse pour savoir quel écran ouvrir
    .on('head', { element(e) { e.prepend("<script>history.replaceState(null,'','/#/testeur')</script>", { html: true }); } })
    .on('title', { element(e) { e.setInnerContent(titre); } })
    // Google garde l'accueil, pas cette copie de la page
    .on('link[rel="canonical"]', { element(e) { e.remove(); } })
    .on('meta[property="og:site_name"]', { element(e) { e.after('<meta name="robots" content="noindex">', { html: true }); } })
    .on('meta[name="description"]', met(desc))
    .on('meta[property="og:title"]', met(titre)).on('meta[property="og:description"]', met(desc))
    .on('meta[property="og:url"]', met(adresseTesteur(l)))
    .on('meta[property="og:type"]', { element(e) { e.after(`<meta property="og:locale" content="${locale}">`, { html: true }); } })
    .transform(reponse);
}
