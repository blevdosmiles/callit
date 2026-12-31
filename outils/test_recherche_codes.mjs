// CallIt! · La carte cherchée ou écrite dans le titre d'une annonce : code imprimé des autres jeux, nom du set dans chaque langue (31/12/2026, revue
// des parcours : « OP01-001 » ne trouvait rien, « Luffy OP05-119 » donnait la version à 3 600 €, « Dracaufeu Set de Base » celui de Skyridge).
// Usage : python3 outils/donnees_appli.py && python3 -m http.server 8765 (racine du dépôt), puis node outils/test_recherche_codes.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const CAS = { // recherche → début du numéro de la première carte, ou un mot de son nom
  op: [['OP01-001', 'OP01-001 Ror'], ['op05 119', 'OP05-119 Mon'], ['luffy', 'Luffy'], ['monkey d luffy', 'Luffy']], ygo: [['ALIN-EN042', 'ALIN-EN042'], ['ALIN-FR042', 'ALIN-EN042'], ['lob 005', 'LOB-']],
  dg: [['BT13-063', 'BT13-063'], ['bt4-73', 'BT4-073']], gun: [['gd01-069', 'GD01-069 Str']], fab: [['wtr150', 'WTR150']], rb: [['ogn-202/298', '202']], lor: [['elsa 42/204', '42']], mtg: [],
  pkm: [['dracaufeu 4/102', '4 Dracaufeu']],
};
const TITRES = { // titre d'annonce → « numéro set » de la première carte ; '' : aucune
  pkm: [['Dracaufeu Set de Base holo 1999 FR', '4 base1 '], ['Tortank set de base 2 holo', '2 base4 '], ['Mewtwo Grundset holo', '10 base1 '], ['Dracolosse Fossile holo', '4 base3 '],
    ['1999 Pokemon GERMAN 1st Edition Base Set Glurak #4 PSA 8 NM-MT', '4 base1 '], ['1999 Pokemon Base Set 2 Charizard #4 PSA 8', '4 base4 '], ['Charizard ex #199 151 PSA 10', '199 sv03.5 ']],
  op: [['One Piece Roronoa Zoro OP01-001 Leader', 'OP01-001 OP-01'], ['Luffy OP05-119 SEC', 'OP05-119 OP-05'], ['Monkey D Luffy OP05-119 Alt Art', 'OP05-119 p1'], ['One Piece Display OP-05', '']],
  ygo: [['Dragon Blanc aux Yeux Bleus LDK2-FRK01 NM', 'LDK2-ENK01'], ['Yugioh Blue-Eyes White Dragon LOB-001 1st Edition', 'LOB-001 '], ['Elemental HERO RA04-EN087 Quarter Century Secret Rare', 'RA04-EN087 Quarter']],
  mtg: [['Lightning Bolt Alpha LEA 161', '161 lea'], ['Lightning Bolt 161', '161 lea'], ['Black Lotus Unlimited PSA 9', '233 2ed'], ['The One Ring 246 LTR', '246 ltr'], ['Lot de 100 cartes one 100', '']],
  fab: [['Command and Conquer ARC159', 'ARC159']], gun: [], dg: [], rb: [['Riftbound Jinx Rebel 202/298', '202 OGN']], lor: [["Elsa - Esprit de l'hiver 42/204", '42 1 '], ['Elsa Spirit of Winter 207/204 Enchanted', '207 1 ']],
};
// « Vérifier une annonce » : titre écrit → la carte dont la page donne la cote ; '?' : pas sûre, la page le dit et ne donne aucun verdict (31/12/2026 :
// « Dracaufeu 4/102 30 ans » prenait le prix de l'original, un Pikachu japonais commun celui d'une promo, « Luffy Leader » 3 673 €)
const ANNONCES = {
  pkm: [['Dracaufeu 4/102 holo Set de Base', 'base1:4'], ['Dracaufeu 4/102 30 ans holo', '30th-c'], ['Pikachu 024/098 S12 japonais', 'S12:024'], ['Pikachu promo 020/M-P japonais', 'M-P:020'], ['Pikachu holo japonais', '?'], ['Dracaufeu 58/102', '?'],
    ['Lot 10 cartes Pokémon Dracaufeu 4/102', '?'], ['Topps Pokémon Pikachu 1999', '?'], ['Mewtwo 10/102 1ère édition', 'base1:10'],
    ['Giratina et Carchacrok GX 112/150 chinoise', 'CSM2bC:112'], ['Pikachu 039/128 Celebrations Promo Holo 70 HP 17/30', '30th:039']],
  op: [['One Piece Monkey D. Luffy Leader 4 eme anniversaire français', '?'], ['Luffy OP05-119 SEC', 'OP-05:OP05-119']], lor: [["Lorcana Elsa Esprit de l'hiver 42/204", 'lor:1:42'], ['Lorcana Robin des Bois', '?']],
  mtg: [['Shivan Dragon 4th Edition NM', '4ed:220'], ['Dragon shivân', '?'], ['Black Lotus', '?']], ygo: [['Soldat Dragon Sombre aux Yeux Rouges RAR-BROL-FR094', 'BROL-EN094']],
};
const b = await chromium.launch(); let ko = 0;
const dit = (g, q, r, ok) => { if (!ok) ko++; console.log((ok ? 'OK   ' : 'RATÉ ') + g + ' « ' + q + ' » : ' + r); };
await Promise.all(Object.keys(CAS).map(async g => {
  const page = await (await b.newContext({ locale: 'fr-FR', serviceWorkers: 'block' })).newPage();
  await page.route(/goatcounter/, r => r.abort());
  await page.addInitScript(g => localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', ui: 'fr', country: 'FR', nameLang: 'fr', games: [g, 'pkm'], game: g })), g);
  await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/recherche');
  await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 100 && window.CallItLiveAPI, null, { timeout: 60000 });
  const [r, t] = await page.evaluate(([l, n]) => { ensureHay();
    return [l.map(([q]) => { const c = (searchCards(new URLSearchParams({ q })) || [])[0]; return c ? c.num + ' ' + cardName(c) : 'rien'; }),
      n.map(([q]) => { const c = CallItLiveAPI.liveMatch(q).results[0]; return c ? c.num + ' ' + c.set.id + ' ' + cardName(c) : ''; })]; }, [CAS[g], TITRES[g]]);
  CAS[g].forEach(([q, v], i) => dit(g, q, r[i], r[i].includes(v)));
  TITRES[g].forEach(([q, v], i) => dit(g, q, t[i], v ? t[i].startsWith(v) : !t[i]));
  for (const [q, v] of ANNONCES[g] || []) {
    await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/annonce?texte=' + encodeURIComponent(q));
    const x = await page.waitForSelector('.av-doute, a.av-name', { timeout: 20000 }).then(() => page.evaluate(() => document.querySelector('.av-doute') ? '?' : decodeURIComponent(document.querySelector('a.av-name').getAttribute('href').replace('#/carte/', '')))).catch(() => 'rien');
    dit(g, 'annonce ' + q, x, v === '?' ? x === '?' : x.includes(v));
  }
}));
await b.close(); process.exit(ko ? 1 : 0);
