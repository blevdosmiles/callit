// Les proches (app/proches.js) dans la vraie appli : node outils/essai_proches.mjs
// Cartes et prénoms inventés. Une carte, une envie, un classeur ne doivent jamais se perdre ni se mélanger, et rien d'un proche ne sort de chez moi.
import http from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const racine = new URL('../', import.meta.url).pathname, TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { let b = null; const p = path.posix.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/+/, '') || 'index.html'; try { b = readFileSync(path.join(racine, p)); } catch { /* 404 */ } r.writeHead(b ? 200 : 404, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' }); r.end(b || ''); });
await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${srv.address().port}/`, nav = await pw.chromium.launch(), ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce' });
await ctx.route('**/*', r => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
let rates = 0; const t = (nom, ok, vu) => { if (!ok) rates++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + JSON.stringify(vu))); };
const page = await ctx.newPage(), erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
const CLES = ['cm:691924', 'cm:857705', 'cm:859033', 'cm:751781', 'cm:760823', 'cm:733794'];
await page.addInitScript(k => { if (localStorage.getItem('callit.v1.collection')) return; const S = (a, b) => localStorage.setItem('callit.v1.' + a, JSON.stringify(b));
  S('settings', { face: 'galerie', langsSet: true, country: 'FR' }); S('faconVu', 1);
  S('collection', k.map((key, i) => ({ id: 'x' + i, key, lang: 'fr', cond: 'NM', rev: false, grader: '', grade: '', val: null, paid: null, cur: 'EUR', qty: 1, date: '2026-12-02', note: '' })));
  localStorage.setItem('callit-salle-3d-appli', JSON.stringify({ mesClasseurs: [{ id: 'm1', nom: 'À donner', couleur: '#24406e', format: '2x2', cartes: ['x0', 'x1'] }, { id: 'm2', nom: 'Le mien', couleur: '#1b1c20', format: '2x2', cartes: ['x1', 'x2'] }] })); }, CLES);
const E = (f, a) => page.evaluate(f, a), aller = async h => { await E(h => { ADR.hash = h; }, h); await page.waitForTimeout(500); }, pause = ms => page.waitForTimeout(ms);
await page.goto(url + '#/collection'); await page.waitForFunction(() => typeof DB !== 'undefined' && DB && document.querySelector('#ce-body'), null, { timeout: 60000 });
const titre = () => E(() => document.querySelector('#app .top').innerText.replace(/\s+/g, ' ').trim()), nb = () => E(() => document.querySelector('#ce-count')?.textContent);
t('sans proche : aucun bouton', !(await E(() => !!document.querySelector('[data-act="pfmenu"]'))));
t('sans proche : la liste elle-même', await E(() => colVue() === collection && colMoi() === collection));
// Ajouter Léo par le menu « … »
await page.click('[data-ce="menu"]'); await page.click('dialog [data-act="pfplus"]'); await page.fill('dialog[open] [name="nom"]', 'Léo'); await page.click('dialog[open] [value="ok"]'); await pause(500);
t('Léo ajouté, sa collection est ouverte et vide', /Collection Léo/.test(await titre()) && await E(() => colVue().length === 0 && collection.length === 6), await titre());
const leo = await E(() => procheVu);
// Ajouter une carte et une envie pour Léo
await E(k => { quickAdd(k); toggleWish(k2()); function k2() { return 'cm:907957'; } }, 'cm:725308');
t('une carte ajoutée va à Léo', await E(l => collection.length === 7 && colVue().length === 1 && collection[6].pour === l, leo));
t('une envie aussi', await E(() => enviesVues().length === 1 && enviesDe('').length === 0));
await aller('#/envies'); t('ses envies à l’écran', (await E(() => document.querySelectorAll('.env-grid .tile').length)) === 1, await titre());
// La même envie chez moi : deux lignes, chacune à sa personne
await E(() => { voirProche(''); toggleWish('cm:907957'); }); t('la même envie chez moi', await E(() => wish.items.length === 2 && enviesDe('').length === 1));
await E(() => quickAdd('cm:907957')); await pause(300); t('carte trouvée : seule mon envie part', await E(() => enviesDe('').length === 0 && enviesDe(PROCHES[0].id).length === 1)); await E(() => { const it = collection.pop(); markDeleted(it.id, 'card'); saveCol(); });
// Une carte change de personne depuis sa fenêtre, et quitte mon classeur
await aller('#/collection'); await E(() => openItemSheet('cm:859033', 'x2')); await page.click('dialog [data-act="pfde"]'); await page.click('.ce-pop [data-v="' + leo + '"]'); await pause(500);
t('le bouton dit Léo', (await page.innerText('dialog.sheet [data-act="pfde"]')).includes('Léo')); await page.click('dialog.sheet [value="ok"]'); await pause(300);
t('la carte est à Léo', await E(l => collection.find(x => x.id === 'x2').pour === l, leo)); t('elle a quitté mon classeur', await E(() => clLire('pkm').find(x => x.id === 'm2').cartes.join() === 'x1'), await E(() => clLire('pkm')));
// Le classeur passe à Léo avec ses cartes
await aller('#/classeurs/m1/modifier'); await page.click('[data-act="mcqui"]'); await page.click('.ce-pop [data-v="' + leo + '"]'); await pause(500); await page.click('[data-mc="ok"]'); await pause(500);
const cl = await E(() => clLire('pkm')); t('le classeur et ses 2 cartes sont à Léo', cl.find(x => x.id === 'm1').pour === leo && await E(l => ['x0', 'x1'].every(i => collection.find(x => x.id === i).pour === l), leo), cl);
t('m1 garde ses cartes, m2 les rend', cl.find(x => x.id === 'm1').cartes.join() === 'x0,x1' && cl.find(x => x.id === 'm2').cartes.length === 0, cl);
t('le classeur de Léo n’est pas dans la salle 3D', await E(() => JSON.parse(localStorage.getItem('callit-salle-3d-appli')).mesClasseurs.map(x => x.id).join() === 'm2'));
await aller('#/classeurs'); t('la liste ne montre que le sien', (await E(() => [...document.querySelectorAll('.mc-ligne b')].map(x => x.textContent).join())) === 'À donner');
await E(() => voirProche('*')); await pause(300); t('« Tous » montre les deux, avec le prénom', /Léo/.test(await E(() => document.querySelector('.mc-liste').innerText)) && (await E(() => document.querySelectorAll('.mc-ligne').length)) === 2);
await E(() => voirProche('')); await pause(300); t('le mien', (await E(() => [...document.querySelectorAll('.mc-ligne b')].map(x => x.textContent).join())) === 'Le mien');
// Ce qui se voit du public : seulement mes cartes, même quand je regarde Léo
await E(l => voirProche(l), leo); t('vitrine : mes cartes seulement', await E(() => vtItems().length === 3 && vtItems().every(x => !x.it.pour)), await E(() => vtItems().map(x => x.it.id)));
await aller('#/'); await pause(600); t('accueil : mes 3 cartes', /3 cartes/.test(await E(() => document.querySelector('.vt-foot')?.innerText || '')), await E(() => document.querySelector('.vt-foot')?.innerText));
// La valeur : la mienne plus la sienne font le tout
await aller('#/collection'); t('les valeurs s’additionnent', await E(() => { const v = q => portfolio(q === '*' ? collection : colDe(q), []).value; return Math.abs(v('') + v(PROCHES[0].id) - v('*')) < .01; }));
t('le compte affiché', /4 cartes/.test(await nb()), await nb());
// Fermer et rouvrir : rien de perdu, on revient chez soi
await page.reload(); await page.waitForFunction(() => typeof DB !== 'undefined' && DB && document.querySelector('#ce-body'), null, { timeout: 60000 });
t('rouvert : chez moi, 7 cartes en tout', await E(() => procheVu === '' && collection.length === 7 && colVue().length === 3));
// Retirer Léo : tout revient
await page.click('[data-act="pfmenu"]'); await page.click('.ce-pop [data-v="' + leo + '"]'); await pause(500); await page.click('[data-act="pfmenu"]'); await page.click('.ce-pop [data-act="pfdel"]'); await pause(500); await page.click('dialog.sheet [value="ok"]'); await pause(500);
t('Léo retiré : tout est chez moi', await E(() => !procheIds.size && colVue().length === 7 && collection.every(x => !x.pour) && wish.items.every(x => !x.pour) && clLire('pkm').every(x => !x.pour)));
t('ses 2 classeurs sont de nouveau dans la salle', await E(() => JSON.parse(localStorage.getItem('callit-salle-3d-appli')).mesClasseurs.length === 2));
t('aucune erreur', !erreurs.length, erreurs);
await nav.close(); srv.close(); console.log(rates ? rates + ' raté(s)' : 'Tout est bon'); process.exit(rates ? 1 : 0);
