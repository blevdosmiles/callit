// Essayer une idée SUR LA VRAIE APPLI, avant / après, et la contrôler. Jamais de maquette redessinée à côté.
//   node outils/identite/essai.mjs '#/reglages' --css /tmp/idee.css --js /tmp/idee.js
// Ouvre l'écran tel qu'il est sur main (avant), puis avec le code du dossier de travail + --css + --js (après), au téléphone et sur
// ordinateur, en clair et en sombre. Écrit planche.png (à regarder, puis à montrer) et la liste de ce que l'« après » AJOUTE hors de l'identité.
// Options : --clic '.sel' (toucher avant la photo, plusieurs fois possible) · --stock f.json (localStorage : { "callit.v1.…": … }) · --langue it
//   --vues tel-clair,ordi-sombre · --haut 1400 (hauteur de la photo) · --attente 2500 · --avant <commit> · --apres <commit> (relire une PR sans la prendre) · --sortie <dossier>
//   --appli (l'écran tel que dans l'appli du téléphone) · --sans-nebuleuse (plus rapide, pour chercher ; jamais pour montrer) · « /fr/… » à la place de « #/… » : une page du site
// Rien n'est écrit en ligne : seules les lectures passent.
import http from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { tmpdir } from 'node:os';
import * as REGLES from './regles.mjs';
import { visibles } from './visibles.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const A = process.argv.slice(2), ecran = A[0], opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }, tous = k => A.flatMap((x, i) => x === '--' + k ? [A[i + 1]] : []);
if (!ecran || ecran.startsWith('--')) { console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n')); process.exit(1); }
const racine = path.resolve(new URL('../../', import.meta.url).pathname), git = (...a) => execFileSync('git', ['-C', racine, ...a], { maxBuffer: 1 << 29 });
const base = opt('avant') || git('merge-base', 'origin/main', 'HEAD').toString().trim();
const autres = ref => new Set(git('diff', '--name-only', ref).toString().split('\n').filter(Boolean)); // ce qui diffère du dossier de travail
const sortie = path.resolve(opt('sortie', path.join(tmpdir(), 'essai-identite'))), cache = path.join(tmpdir(), 'essai-identite-images'); mkdirSync(sortie, { recursive: true }); mkdirSync(cache, { recursive: true });
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/json', wasm: 'application/wasm', glb: 'model/gltf-binary' };
const sert = ref => new Promise(ok => { const changes = ref && autres(ref), s = http.createServer((q, r) => {
  let p = path.posix.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/+/, ''); if (!p || p.endsWith('/')) p += 'index.html';
  let b; try { b = ref && changes.has(p) ? git('show', `${ref}:${p}`) : statSync(path.join(racine, p)).isFile() ? readFileSync(path.join(racine, p)) : null; } catch { b = null; }
  r.writeHead(b ? 200 : 404, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b || '404');
}).listen(0, '127.0.0.1', () => ok(s)); });

// Dans la page : tout ce qui sort de l'identité, avec une clé stable pour ne garder que ce que l'« après » ajoute
function releve({ TEXTES, ARRONDIS, ECARTS, POLICES, NEON }) {
  const out = new Map(), nom = e => e.tagName.toLowerCase() + [...e.classList].slice(0, 2).map(c => '.' + c).join('');
  const dit = (niveau, e, quoi) => { const k = niveau + '|' + nom(e) + '|' + quoi; if (!out.has(k)) out.set(k, { niveau, ou: nom(e), quoi, texte: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), n: 0 }); out.get(k).n++; };
  const chargees = new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')));
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const vif = ([r, g, b, a]) => a > 200 && Math.max(r, g, b) - Math.min(r, g, b) > 60;
  const R = getComputedStyle(document.body), jetons = ['--gain', '--loss', '--ink', '--surface', '--bg', '--chip'].map(k => rgb(R.getPropertyValue(k).trim() || '#000'));
  const proche = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 40;
  const vert = jetons[0], W = innerWidth; let verts = 0;
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('svg') && e.tagName !== 'svg' || /^(SCRIPT|STYLE|OPTION|IFRAME|CANVAS)$/.test(e.tagName)) continue;
    const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2 || e.checkVisibility && !e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) || e.closest('.sr')) continue;
    const s = getComputedStyle(e), texte = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()), champ = /^(SELECT|INPUT|TEXTAREA)$/.test(e.tagName);
    const bouton = e.matches('button, [role=button], .btn, .chip') || (e.tagName === 'A' && (s.borderTopWidth !== '0px' || rgb(s.backgroundColor)[3] > 20) && b.height < 64 && b.height > 24);
    const fond = rgb(s.backgroundColor), plein = fond[3] > 20, bord = parseFloat(s.borderTopWidth) > 0 && rgb(s.borderTopColor)[3] > 20 && parseFloat(s.borderLeftWidth) > 0;
    if (texte || champ) {
      const fam = s.fontFamily.split(',')[0].replace(/["']/g, '').trim(), t = Math.round(parseFloat(s.fontSize) * 10) / 10;
      if (!POLICES.includes(fam) && !NEON.includes(fam)) dit('refus', e, `police « ${fam} »`);
      else if (!chargees.has(fam)) dit('refus', e, `police « ${fam} » demandée mais pas chargée sur cette page`);
      if (/^H[12]$/.test(e.tagName) && fam !== 'Fraunces') dit('refus', e, 'titre sans Fraunces');
      if (![...TEXTES, ...(champ ? [16] : [])].includes(t)) dit('à voir', e, `texte de ${t} px`);
      if (s.textTransform === 'uppercase') dit('refus', e, 'tout en majuscules');
      const c = rgb(s.color); if (vif(c) && !jetons.some(j => proche(j, c))) dit('à voir', e, `texte en couleur ${s.color}`);
    }
    if (e.tagName === 'SELECT' && !plein && !bord) dit('à voir', e, 'menu sans le style des champs');
    if (e.tagName === 'SELECT' && e.selectedOptions[0]) { cv.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; if (cv.measureText(e.selectedOptions[0].text).width > e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 14) dit('à voir', e, `menu trop étroit, « ${e.selectedOptions[0].text} » est coupé`); }
    if (/^(SELECT|BUTTON)$/.test(e.tagName) && s.borderTopStyle === 'outset') dit('refus', e, 'bouton ou menu du navigateur, sans style');
    const r = parseFloat(s.borderTopLeftRadius), pct = /%/.test(s.borderTopLeftRadius);
    if ((plein || bord) && !pct && b.height > 24 && !e.matches('img, .cimg, .cimg *')) {
      if (bouton && texte && b.height < 64 && ![8, 9, 12].includes(r) && !e.parentElement.closest('.tabs, .panel.rg-panel')) dit('à voir', e, `bouton à coins de ${r} px : 12`);
      else if (!bouton && !champ && r > 4 && r < b.height / 2 - 1 && !ARRONDIS.includes(r)) dit('à voir', e, `bloc à coins de ${r} px`);
    }
    if (plein && vif(fond) && b.width > 20 && b.height > 16) {
      if (proche(fond, vert)) { if (bouton && b.width > 80 && b.top < innerHeight) verts++; }
      else if (!jetons.some(j => proche(j, fond))) dit('à voir', e, `fond vif ${s.backgroundColor}`);
    }
    if (!e.matches('.top, .iconbtn, .btn, .chip, .face, .face *, .search, .tabs, .tabs *, .toast, .sheet-in')) for (const p of ['marginTop', 'marginBottom', 'paddingTop', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']) { const v = parseFloat(s[p]); if (v > 0 && v < 60 && v % 1 === 0 && !ECARTS.includes(v)) dit('à voir', e, `écart de ${v} px (${p})`); }
    if (b.right > W + 1 && s.position !== 'fixed' && texte && !e.closest('[class*=scroll], .tc-row') && document.documentElement.scrollWidth > W + 1) dit('refus', e, 'dépasse à droite de l’écran');
    if (bouton && texte && e.scrollWidth > e.clientWidth + 2 && s.overflowX === 'visible') dit('refus', e, 'texte plus large que son bouton');
    if (/^H[1-3]$/.test(e.tagName) || e.matches('.h2, .rg-h')) { // un titre est plus près de ce qu'il annonce que de ce qui précède
      const suit = e.nextElementSibling, av = e.previousElementSibling; if (suit && av) { const d = suit.getBoundingClientRect().top - b.bottom, h = b.top - av.getBoundingClientRect().bottom; if (d > 0 && h > 0 && d > h + 1) dit('à voir', e, `titre à ${Math.round(d)} px de son contenu, à ${Math.round(h)} px du bloc d'avant`); }
    }
  }
  if (verts > 1) out.set('verts' + verts, { niveau: 'à voir', ou: 'écran', quoi: `${verts} boutons verts pleins dans le premier écran : un seul`, texte: '', n: 1 });
  return [...out].map(([k, v]) => [k, v]);
}

// Dans la page, au téléphone : combien de boutons, de blocs, de mots et de lignes de texte d'affilée dans le premier écran
function densite() {
  const fen = [...document.querySelectorAll('dialog[open]')].pop(), barre = document.querySelector('.tabs'), bas = !fen && barre ? barre.getBoundingClientRect().top : innerHeight, clair = c => /, 0\)$|^transparent$/.test(c);
  const vu = e => { if (fen && !fen.contains(e) || e.closest('.tabs, .top, .sr') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && r.top < bas && r.bottom > 0 && r.left < innerWidth && r.right > 0; };
  const fond = e => { const s = getComputedStyle(e); return !clair(s.backgroundColor) || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) > 0 && !clair(s.borderTopColor); }, flotte = e => { for (let x = e; x && x !== document.body && x !== fen; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return true; return false; };
  const tous = [...document.body.querySelectorAll('*')].filter(e => !e.closest('svg') && vu(e)), boite = e => e.getBoundingClientRect();
  const boutons = tous.filter(e => e.matches('button, a[href], [role=button], .scd-go') && !e.matches('.chip') && !e.closest('.face, .chips, [role=tablist], .iconbtn') && !e.querySelector('img, .cimg') && boite(e).height < 64 && boite(e).width < 300 && boite(e).height > 24 && fond(e) && !flotte(e));
  const blocs = tous.filter(e => fond(e) && boite(e).width > innerWidth * .44 && boite(e).height > 56 && !e.matches('main, #app, canvas, img, dialog, button') && !flotte(e) && boite(e).height < 1600);
  let mots = 0, lignes = 0; for (const e of tous) { if (e.closest('.cimg, button, script, style')) continue; const n = [...e.childNodes].filter(x => x.nodeType === 3 && x.data.trim()); if (!n.length) continue; mots += n.reduce((s, x) => s + x.data.trim().split(/\s+/).length, 0);
    if (!/^H[1-6]$/.test(e.tagName)) { const r = document.createRange(); r.selectNodeContents(e); lignes = Math.max(lignes, new Set([...r.getClientRects()].filter(q => q.width > 2).map(q => Math.round(q.bottom / 8))).size); } }
  return { boutons: boutons.length, blocs: new Set(blocs.filter(e => !blocs.some(x => x !== e && x.contains(e))).map(e => blocs.filter(x => /^(A|I)$/.test(x.tagName) && x.closest('a, button')?.parentElement === e.closest('a, button')?.parentElement).length > 2 && e.closest('a, button') ? e.closest('a, button').parentElement : e)).size /* une grille d'images à toucher : un seul bloc */, mots, lignes };
}

const VUES = { 'tel-clair': [390, 844, 'light'], 'tel-sombre': [390, 844, 'dark'], 'ordi-clair': [1280, 900, 'light'], 'ordi-sombre': [1280, 900, 'dark'] };
const vues = opt('vues', Object.keys(VUES).join(',')).split(',').filter(v => VUES[v]), rapide = A.includes('--sans-nebuleuse'), T = Date.now();
const nav = await pw.chromium.launch({ ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } } : {}), args: rapide ? ['--disable-3d-apis', '--disable-gpu'] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const srv = { avant: await sert(base), apres: await sert(opt('apres')) }, erreurs = new Set(), manque = new Set();
async function photo(vue, quand) {
  const [w, h, schema] = VUES[vue], tel = w < 600, origine = `http://127.0.0.1:${srv[quand].address().port}`;
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tel ? 2 : 1, isMobile: tel, hasTouch: tel, colorScheme: schema, locale: opt('langue', 'fr'), serviceWorkers: 'block', bypassCSP: true });
  const stock = { 'callit.v1.settings': { face: 'galerie' }, ...(opt('stock') ? JSON.parse(readFileSync(opt('stock'), 'utf8')) : {}) };
  await ctx.addInitScript(s => { try { if (!localStorage.getItem('__essai')) { localStorage.setItem('__essai', '1'); for (const k in s) localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k])); } } catch {} }, stock);
  await ctx.route(u => u.origin !== origine || u.pathname.startsWith('/api/'), async route => {
    const q = route.request(), u = new URL(q.url()), local = u.origin === origine;
    if (!/^https?:$/.test(u.protocol)) return route.continue();
    if (q.method() !== 'GET' || /goatcounter|anthropic|supabase/.test(u.host)) return route.abort();
    const vers = local ? 'https://callitcards.com' + u.pathname + u.search : q.resourceType() === 'image' && !/callitcards\.com$|tcgdex\.net$|pokemontcg\.io$/.test(u.host) ? 'https://callitcards.com/api/image?u=' + encodeURIComponent(u.href) : u.href;
    const f = path.join(cache, createHash('md5').update(vers).digest('hex'));
    try {
      if (!existsSync(f + '.j')) { const r = await ctx.request.get(vers, { timeout: 15000 }); if (!r.ok()) throw 0; writeFileSync(f, await r.body()); writeFileSync(f + '.j', JSON.stringify(r.headers()['content-type'] || '')); }
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': JSON.parse(readFileSync(f + '.j', 'utf8')) }, body: readFileSync(f) });
    } catch { if (q.resourceType() === 'image') manque.add(u.host); await route.abort().catch(() => {}); }
  });
  if (A.includes('--appli')) await ctx.addInitScript(() => { // l'appli du téléphone, simulée : ses modules répondent « rien »
    const rien = () => new Proxy({}, { get: (_, k) => k === 'then' ? undefined : k === 'addListener' ? () => ({ remove() {} }) : () => Promise.resolve({}) }), P = new Proxy({}, { get: () => rien() });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: P, convertFileSrc: u => u, isPluginAvailable: () => true, registerPlugin: rien }; window.CallItNatif = { donnees: 2 };
  });
  const page = await ctx.newPage(); if (quand === 'apres') page.on('pageerror', e => erreurs.add(String(e).slice(0, 200)));
  await page.goto(origine + (ecran.startsWith('#') ? '/' + ecran : ecran), { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => { const a = document.getElementById('app'); return (!a || a.innerText.trim().length > 20) && document.fonts.status === 'loaded'; }, null, { timeout: 30000 }).catch(() => erreurs.add('écran vide : ' + ecran));
  await page.waitForTimeout(+opt('attente', 2500));
  if (quand === 'apres') {
    for (const c of tous('css')) for (const cadre of page.frames()) await cadre.addStyleTag({ content: readFileSync(c, 'utf8') }).catch(() => {});
    for (const j of tous('js')) await page.addScriptTag({ content: readFileSync(j, 'utf8') });
  }
  for (const c of tous('clic')) { await page.locator(c).first().click({ timeout: 8000 }).catch(e => erreurs.add(`${quand} : rien à toucher pour ${c}`)); await page.waitForTimeout(900); }
  await page.waitForTimeout(500);
  const vu = []; // les pages ouvertes dans un cadre (guides, accessoires, salle 3D) comptent aussi : leurs polices y manquaient
  for (const c of page.frames()) if (c === page.mainFrame() || await c.frameElement().then(e => e.isVisible()).catch(() => false)) vu.push(...await c.evaluate(releve, REGLES).catch(() => []));
  const net = (await page.screenshot({ timeout: 60000 })).toString('base64'); // chaque bouton se voit, se lit, se touche : mesuré sur la photo
  for (const x of await page.evaluate(visibles, [net, REGLES.VISIBLES]).catch(e => { erreurs.add('visibles : ' + String(e).slice(0, 160)); return []; })) if (tel || !x.quoi.startsWith('se touche')) vu.push([`visible|${x.ou}|${x.texte}|${x.quoi.split(',')[0].replace(/\d+ × \d+ px/, '')}`, { niveau: x.quoi.startsWith('texte') ? 'refus' : 'à voir', ou: x.ou, quoi: 'bouton : ' + x.quoi, texte: x.texte, n: 1 }]);
  const compte = tel ? await page.evaluate(densite).catch(() => null) : null;
  const f = path.join(sortie, `${vue}-${quand}.png`);
  const H = +opt('haut', 0); if (H) { await page.setViewportSize({ width: w, height: H }); await page.waitForTimeout(700); }
  await page.screenshot({ path: f, timeout: 60000 }); await ctx.close(); return { f, vu, compte };
}
const faits = {}, aFaire = vues.flatMap(v => ['avant', 'apres'].map(q => [v, q]));
const file = async () => { for (let x; (x = aFaire.shift());) faits[x.join()] = await photo(...x).catch(e => { erreurs.add(x.join(' ') + ' : ' + String(e).slice(0, 160)); return null; }); };
await Promise.all([file(), file(), file()]);

const liste = new Map();
for (const v of vues) { const a = faits[v + ',avant'], b = faits[v + ',apres']; if (!a || !b) continue; const deja = new Set(a.vu.map(x => x[0])); for (const [k, x] of b.vu) if (!deja.has(k)) { const y = liste.get(k) || { ...x, vues: [] }; y.vues.push(v); liste.set(k, y); } }
const tri = [...liste.values()].sort((a, b) => (a.niveau === 'refus' ? 0 : 1) - (b.niveau === 'refus' ? 0 : 1)), ko = tri.filter(x => x.niveau === 'refus').length;

// La planche : avant / après côte à côte, avec les polices de l'appli, téléphones aux coins arrondis
const img = f => 'data:image/png;base64,' + readFileSync(f).toString('base64'), pol = n => `data:font/woff2;base64,${readFileSync(path.join(racine, 'polices', n)).toString('base64')}`;
const bloc = v => { const [w] = VUES[v], tel = w < 600; return ['avant', 'apres'].map(q => faits[v + ',' + q]).every(Boolean) ? `<section>${['avant', 'apres'].map(q => `<figure><figcaption>${q === 'avant' ? 'Aujourd’hui' : 'Proposé'}</figcaption><img style="width:${tel ? 390 : 900}px" src="${img(faits[v + ',' + q].f)}"></figure>`).join('')}</section>` : ''; };
const pg = await (await nav.newContext({ viewport: { width: 1900, height: 900 }, deviceScaleFactor: 1.5 })).newPage();
await pg.setContent(`<style>@font-face{font-family:Fraunces;font-weight:500 700;src:url(${pol('fraunces-latin.woff2')})}body{margin:0;padding:32px;background:#ebebe8;color:#16161a;display:inline-flex;flex-wrap:wrap;gap:32px;max-width:1880px;box-sizing:border-box}section{display:flex;gap:24px}figure{margin:0}figcaption{font:600 20px Fraunces;margin:0 0 8px}img{display:block;border-radius:18px;box-shadow:0 0 0 1px #0001}</style>${vues.map(bloc).join('')}`);
await pg.evaluate(() => document.fonts.ready); await pg.locator('body').screenshot({ path: path.join(sortie, 'planche.png') });
await nav.close(); for (const s of Object.values(srv)) s.close();
for (const x of tri) console.log(`${x.niveau.padEnd(6)} ${x.ou}${x.n > 1 ? ' ×' + x.n : ''}  ${x.quoi}${x.texte ? `  « ${x.texte} »` : ''}  [${x.vues.join(' ')}]`);
const tel1 = vues.find(v => faits[v + ',avant']?.compte && faits[v + ',apres']?.compte);
if (tel1) { const a = faits[tel1 + ',avant'].compte, b = faits[tel1 + ',apres'].compte; for (const [k, max] of Object.entries(REGLES.DENSITE)) console.log(`${b[k] > a[k] + (k === 'mots' ? 5 : 0) ? 'à voir' : 'compte'} premier écran  ${k === 'lignes' ? 'lignes de texte d’affilée' : k} : ${a[k]} avant, ${b[k]} après${b[k] > a[k] ? b[k] > max ? ` : trop, ${max} est déjà le plafond` : ' : le moins possible, à enlever, à ranger ou à justifier' : ''}`); }
for (const e of erreurs) console.log('ERREUR ' + e);
if (manque.size) console.log('images non lues : ' + [...manque].join(', '));
console.log(`${ko} refus, ${tri.length - ko} à voir, ${erreurs.size} erreur(s) · ${path.join(sortie, 'planche.png')} · ${Math.round((Date.now() - T) / 1000)} s`);
console.log('Regarder la planche avant de la montrer : vide, texte sous un bouton, élément trop gros, deux vedettes sur un écran ?');
process.exit(ko || erreurs.size ? 1 : 0);
