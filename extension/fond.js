/* CallIt! · fond de l'extension : retient l'annonce de chaque onglet et ouvre le panneau. */
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onMessage.addListener((m, from) => {
  const tab = from.tab && from.tab.id; if (tab == null || !m || !m.url) return;
  chrome.storage.session.set({ ['annonce-' + tab]: m.url });
  if (m.type === 'mesurer') chrome.sidePanel.open({ tabId: tab }).catch(() => {});
});
chrome.tabs.onRemoved.addListener(tab => chrome.storage.session.remove('annonce-' + tab));
