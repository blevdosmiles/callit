/* CallIt! · bouton « Mesurer le centrage » sur une annonce eBay.
   Il ne lit RIEN de la page d'eBay : seulement l'adresse (numéro de l'annonce). Les photos sont ensuite prises
   par CallIt! avec l'API officielle d'eBay. Un toucher = le panneau CallIt! s'ouvre à droite. */
(() => {
  if (!/\/itm\/(?:[^/?#]+\/)?\d{9,15}/.test(location.pathname) || document.getElementById('callit-mesurer')) return;
  const b = document.createElement('button');
  b.id = 'callit-mesurer'; b.type = 'button';
  b.innerHTML = '<span class="callit-logo">Call<b>It!</b></span><span></span>';
  b.lastChild.textContent = chrome.i18n.getMessage('bouton') || 'Mesurer le centrage';
  b.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'mesurer', url: location.href.split('#')[0] }));
  document.body.appendChild(b);
  // Le panneau suit l'annonce affichée
  chrome.runtime.sendMessage({ type: 'annonce', url: location.href.split('#')[0] });
})();
