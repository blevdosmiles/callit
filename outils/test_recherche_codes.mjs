// CallIt! · Recherche dans les autres jeux : code imprimé sur la carte et nom (31/12/2026, revue des parcours : « OP01-001 » ne trouvait rien,
// « luffy » montrait d'abord Inazuma, d'un set qui porte ce mot).
// Usage : python3 outils/donnees_appli.py && python3 -m http.server 8765 (racine du dépôt), puis node outils/test_recherche_codes.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const CAS = { // recherche → début du numéro de la première carte, ou un mot de son nom
  op: [['OP01-001', 'OP01-001'], ['op05 119', 'OP05-119'], ['luffy', 'Luffy'], ['monkey d luffy', 'Luffy']], ygo: [['ALIN-EN042', 'ALIN-EN042'], ['ALIN-FR042', 'ALIN-EN042'], ['lob 005', 'LOB-']],
  dg: [['BT13-063', 'BT13-063'], ['bt4-73', 'BT4-073']], gun: [['gd01-069', 'GD01-069']], fab: [['wtr150', 'WTR150']], rb: [['ogn-202/298', '202']], lor: [['elsa 42/204', '42']],
};
const b = await chromium.launch(); let ko = 0;
await Promise.all(Object.entries(CAS).map(async ([g, l]) => {
  const page = await (await b.newContext({ locale: 'fr-FR', serviceWorkers: 'block' })).newPage();
  await page.route(/goatcounter/, r => r.abort());
  await page.addInitScript(g => localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', ui: 'fr', country: 'FR', nameLang: 'fr', games: [g, 'pkm'], game: g })), g);
  await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/recherche');
  await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 100, null, { timeout: 60000 });
  const r = await page.evaluate(l => l.map(([q]) => { const c = (searchCards(new URLSearchParams({ q })) || [])[0]; return c ? c.num + ' ' + cardName(c) : 'rien'; }), l);
  l.forEach(([q, v], i) => { const ok = r[i].includes(v); if (!ok) ko++; console.log((ok ? 'OK   ' : 'RATÉ ') + g + ' « ' + q + ' » : ' + r[i]); });
}));
await b.close(); process.exit(ko ? 1 : 0);
