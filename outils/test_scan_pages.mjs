// CallIt! · Une photo par page de classeur (page-grille.js, page-classeur.js, 26/12/2026) : une page dessinée (9 poches, dont une
// vide), photographiée de biais. Les cartes sont trouvées, prennent la bonne case, les questions se posent, les photos s'effacent.
// La lecture des cartes est remplacée par des réponses écrites ici : elle a ses propres tests.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_scan_pages.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), page = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.setDefaultTimeout(20000);
await page.route(/tcgdex|goatcounter/, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); if (!localStorage.getItem('callit.v1.settings')) localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
const pret = () => page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItScanAlbum && window.CallItPages && window.CallItClasseurs, null, { timeout: 60000 });
await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/scan'); await pret();
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log(`${v ? 'ok ' : 'KO '} ${n}${v ? '' : ' : ' + JSON.stringify(d)}`); };

// La page dessinée : fond sombre, cartes claires au dessin varié, la 6e poche est vide ; vue un peu de biais
const photo = () => page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 1500; c.height = 2000; const g = c.getContext('2d'); g.fillStyle = '#5b4636'; g.fillRect(0, 0, 1500, 2000);
  g.setTransform(1, 0.03, -0.02, 1, 60, -10); g.fillStyle = '#141416'; g.fillRect(90, 150, 1290, 1700);
  for (let k = 0; k < 9; k++) {
    const x = 120 + (k % 3) * 415, y = 180 + (k / 3 | 0) * 552; g.fillStyle = k === 5 ? '#1b1b1e' : '#e8e2c8'; g.fillRect(x, y, 378, 528); if (k === 5) continue;
    for (let j = 0; j < 40; j++) { g.fillStyle = `hsl(${(j * 47 + k * 31) % 360} 60% ${30 + (j * 13) % 40}%)`; g.fillRect(x + 30 + (j % 8) * 40, y + 60 + (j / 8 | 0) * 42, 38, 40); }
    g.fillStyle = '#222'; for (let j = 0; j < 8; j++) g.fillRect(x + 30, y + 310 + j * 22, 200 + (j * 37) % 110, 8);
  }
  const f = new File([await new Promise(o => c.toBlob(o, 'image/jpeg', 0.92))], 'page.jpg', { type: 'image/jpeg' }), d = new DataTransfer(); d.items.add(f);
  const i = document.querySelector('#pc-photos'); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true }));
});
// Ce que « lit » l'appli, carte après carte : 6 sûres (dont une à langue inconnue), une à choisir entre deux, une pas trouvée
const KEYS = ['en:me03:008', 'en:sv06:008', 'en:me03:005', 'en:me03:003', 'en:me03:106', 'en:sv08:009'];
const lecture = () => page.evaluate(KEYS => {
  const A = CallItScanAlbum, C = k => BYKEY.get(k), sure = k => ({ how: 'carte', weak: false, sure: true, best: 8, gap: 40, group: [C(k)], list: [{ c: C(k), d: 8 }] });
  const it = 'Debolezza Resistenza Ritirata', deux = ['en:me03:085', 'en:me03:116'].map(C);
  const rs = [...KEYS.map((k, i) => ({ im: sure(k), text: i === 3 ? 'x' : it })), { im: { how: 'carte', weak: false, sure: false, best: 38, gap: 1, group: deux, list: deux.map(c => ({ c, d: 38 })) }, text: 'Tarragon' }, { im: null, text: '' }];
  let n = 0; A.lirePhoto = async () => rs[n++ % rs.length];
}, KEYS);
const etat = () => page.evaluate(() => { const S = CallItScanAlbum.SS; return S.cl.pages.map(p => ({ n: p.n, flou: p.flou, e: p.cases.map(x => x.e).join(''), cases: p.cases.map(x => (S.items.find(i => i.id === x.it) || {}).case ?? null) })); });
const attend = n => page.waitForFunction(n => { const q = CallItScanAlbum.SS.cl.pages; return q.length === n && q.every(p => p.cases.length === 9) && !CallItPages.enLecture(); }, n);
const cles = () => page.evaluate(() => new Promise(o => { const r = indexedDB.open('callit-pages', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => { const q = r.result.transaction('p').objectStore('p').getAllKeys(); q.onsuccess = () => o(q.result.length); }; }));

await page.click('[data-sc=pages]'); ok('« Page entière » choisie d’avance, réglage des cases caché', await page.evaluate(() => document.querySelector('dialog [name=mode]:checked').value === 'page' && document.querySelector('.mc-parcarte').hidden));
await page.fill('dialog [name=nom]', 'Essai'); await page.click('dialog [value=ok]'); await page.waitForFunction(() => document.querySelector('#pc-photos') && !document.querySelector('#pc-video')); // sans caméra ici
ok('caméra tout de suite, sans passer par les réglages', true);
await page.click('[data-pc=regler]'); ok('langue et état : bouton du haut', !!(await page.$('.sc-defs select'))); await page.click('[data-sc=nouveau]'); await page.waitForSelector('#pc-photos', { state: 'attached' });
await lecture(); await photo(); await attend(1);
let e = await etat(); ok('6 validées, 1 poche vide, 1 à confirmer, 1 pas trouvée', e[0].e === 'vvvvvxvwn' && !e[0].flou, e);
ok('chaque carte dans sa case', e[0].cases.join() === '0,1,2,3,4,,6,,', e);
const ecran = await page.evaluate(() => [document.querySelectorAll('.pc-k').length, document.querySelector('.pc-nb').innerText.replace(/(\d)\s*/g, '$1 ').replace(/\s+/g, ' ').trim()]);
ok('marques et compte à l’écran', ecran[0] === 9 && ecran[1] === '6 validées 1 à confirmer 1 pas trouvée', ecran); // langue inconnue : celle des voisines
await page.click('[data-pc=suivante]'); await page.waitForFunction(() => document.querySelector('#pc-photos') && !document.querySelector('#pc-video')); await lecture(); await photo(); await attend(2); e = await etat();
ok('2e page : cases 9 à 17', e[1].cases.filter(x => x != null).join() === '9,10,11,12,13,15', e);
await page.reload(); await pret(); await page.click('[data-sc=start]'); e = await etat(); ok('appli fermée puis rouverte : les deux pages sont là', e.length === 2 && e[0].e === 'vvvvvxvwn', e);
ok('photos gardées tant qu’il reste des questions', (await cles()) > 0);
await page.click('[data-pc=fin]'); await page.waitForSelector('.pc-q');
// « Aucune des deux » (01/01/2027) : la recherche par nom s'ouvre tout de suite, sans « Poche vide »
await page.waitForSelector('[data-pc=choix]'); await page.click('[data-pc=aucune]');
ok('« Aucune des deux » : chercher par son nom, tout de suite', await page.evaluate(() => document.activeElement.id === 'pc-nom' && !document.querySelector('[data-pc=vide]') && !!document.querySelector('#pc-une')));
let tours = 0; const vues = [];
while (await page.$('.pc-q') && tours++ < 20) {
  vues.push(await page.$eval('.pc-q', x => (x.querySelector('.pc-qq') || x.querySelector('h2')).textContent));
  if (await page.$('[data-pc=choix]')) await page.click('[data-pc=choix]'); else if (await page.$('[data-pc=langue]')) await page.click('[data-pc=langue][data-v=it]'); else if (await page.$('[data-pc=ed]')) await page.click('[data-pc=ed]');
  else { if (await page.$('[data-pc=cherche]')) await page.click('[data-pc=cherche]'); await page.fill('#pc-nom', 'Mew'); await page.waitForSelector('#pc-res [data-pc=choix]'); await page.click('#pc-res [data-pc=choix]'); }
  await page.waitForTimeout(60);
}
ok('questions : choisir, puis chercher par son nom', vues.includes('Laquelle est-ce ?') && vues.includes('Carte pas trouvée'), vues);
await page.waitForSelector('[data-sc=ajouter], .sc-total'); e = await etat(); ok('tout est confirmé', e.every(p => p.e === 'vvvvvxvvv'), e);
await page.waitForTimeout(300); ok('photos des pages effacées', (await cles()) === 0, await cles());
await page.evaluate(() => [...document.querySelectorAll('#app button')].find(x => /^Ajouter/.test(x.textContent.trim())).click()); await page.waitForFunction(() => /classeurs\//.test(location.hash));
const cl = await page.evaluate(() => { const id = location.hash.split('/').pop(), c = JSON.parse(localStorage.getItem('callit-salle-3d-appli')).mesClasseurs.find(x => x.id === id); return c && c.cartes.map(x => (x === '-' ? '-' : (collection.find(i => i.id === x) || {}).key)); });
ok('classeur : 17 cases, même ordre que les pages, poches vides gardées', cl && cl.length === 18 && cl[5] === '-' && cl[14] === '-' && cl[0] === KEYS[0] && cl[9] === KEYS[0] && cl[4] === KEYS[4] && cl[6] === KEYS[5], cl);
ok('aucune erreur dans la page', !errs.length, errs);
await b.close(); console.log(ko ? `${ko} KO` : 'Tout est bon'); process.exit(ko ? 1 : 0);
