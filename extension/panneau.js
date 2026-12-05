/* CallIt! · panneau à droite de la page : la page « Vérifier une annonce eBay » de callitcards.com pour l'annonce
   de l'onglet ouvert (photos par l'API d'eBay, puis « Mesurer le centrage »). */
const SITE = 'https://callitcards.com/';
const cadre = document.getElementById('cadre'), vide = document.getElementById('vide');
{ const t = chrome.i18n.getMessage('vide'); if (t) document.getElementById('consigne').textContent = t; document.documentElement.lang = chrome.i18n.getUILanguage().slice(0, 2); }
let tabId = null, montre = '';
function montrer(url) {
  if (!url || url === montre) return;
  montre = url;
  cadre.src = SITE + '?source=extension#/annonce?lien=' + encodeURIComponent(url);
  cadre.hidden = false; vide.hidden = true;
}
async function lireOnglet() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!t) return; tabId = t.id;
  const d = await chrome.storage.session.get('annonce-' + tabId);
  montrer(d['annonce-' + tabId]);
}
chrome.storage.onChanged.addListener((ch, zone) => { if (zone === 'session' && tabId != null && ch['annonce-' + tabId]) montrer(ch['annonce-' + tabId].newValue); });
chrome.tabs.onActivated.addListener(() => lireOnglet());
lireOnglet();
