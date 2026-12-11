// CallIt! · Banc d'essai « Lire le live » : les faux écrans de outils/essai_live_images.mjs passent dans la vraie page de la
// bulle (#/bulle), dans un vrai navigateur, l'appli Android étant simulée (objet CallItBulleNatif). Les images arrivent dans
// l'ordre, carte après carte, comme pendant un live ; après les 3 images d'une carte on regarde ce que la bulle affiche :
// - juste : la bonne carte, ou une réimpression au même dessin (même empreinte officielle à ≤ 14 près) ;
// - fausse : une autre carte affichée comme la carte du moment (le pire : un prix faux) ;
// - rien : aucune carte, ou l'ancienne grisée (« dernière carte lue »).
// Usage : node outils/essai_live_bulle.mjs --dossier /tmp/essai-live --site http://localhost:8000/ [--max 200] [--sortie res.json]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../empreinte.js');
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const DIR = arg('--dossier', '/tmp/essai-live'), SITE = arg('--site', 'http://localhost:8000/'), MAX = +arg('--max', 200), OUT = arg('--sortie', '');
const rep = JSON.parse(fs.readFileSync(path.join(DIR, 'reponses.json'), 'utf8')).slice(0, MAX);
const IDX = JSON.parse(fs.readFileSync('data/empreintes.json', 'utf8')), H = E.decode(IDX.h), pos = new Map(IDX.k.map((k, i) => [k, i]));
const sameArt = (a, b) => { if (a === b) return true; const i = pos.get(a), j = pos.get(b); if (i == null || j == null) return false; return E.dist(Uint32Array.from(H.subarray(i * 6, i * 6 + 6)), H, j) <= 14; };

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const ctx = await browser.newContext({ viewport: { width: 330, height: 132 }, bypassCSP: true, locale: 'fr-FR' });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('  erreur de la page :', e.message));
await page.addInitScript(() => {
  localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' }));
  window.__pret = 0;
  window.CallItBulleNatif = { estNatif: () => true, peutCapturer: () => true, peutSuivre: () => true, capturer() {}, suivre() {}, pret() { window.__pret++; }, taille() {}, transparence() {}, pastille() {}, hauteur() {}, encore() {}, reduire() {}, fermer() {}, ouvrirAppli() {} };
});
await page.goto(SITE + '#/bulle', { waitUntil: 'load' });
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && document.querySelector('[data-b="lvgo"]'), null, { timeout: 120000 });
await page.click('[data-b="lvgo"]'); await page.evaluate(() => CallItBulle.suivi('marche'));
const rows = []; const zone = [0.04, 0.035, 0.96, 0.13];
for (const r of rep) {
  const ms = [], lect = [];
  // L'utilisateur dit « Nouvelle carte » avant chaque carte (la bulle reste figée sinon)
  await page.evaluate(() => CallItBulle.nouvelle());
  for (const f of r.files) {
    const b64 = fs.readFileSync(path.join(DIR, f)).toString('base64');
    const o = await page.evaluate(async ({ b64, zone }) => {
      const avant = window.__pret, t = performance.now();
      CallItBulle.image('data:image/jpeg;base64,' + b64, zone);
      while (window.__pret === avant && performance.now() - t < 30000) await new Promise(z => setTimeout(z, 10));
      return { ms: Math.round(performance.now() - t), e: CallItBulle.etat() };
    }, { b64, zone });
    ms.push(o.ms); lect.push(o.e.dernier);
  }
  const e = await page.evaluate(() => CallItBulle.etat());
  const verdict = e.key && !e.vieux ? (sameArt(e.key, r.key) ? 'juste' : 'fausse') : 'rien';
  // Après combien d'images la bonne carte s'affichait (pour savoir si 2 images suffiraient)
  rows.push({ key: r.key, affiche: e.key, vieux: e.vieux, verdict, ms, tenue: r.tenue, main: r.main, reflet: r.reflet, taille: r.taille, lect });
  const l = lect.map(x => x ? `${x.vue ? '' : '(carte pas repérée) '}${x.cherche ? '[cherchée] ' : ''}${x.via}${x.sure ? '+' : ''}${x.best != null ? ' d' + x.best + '/é' + x.gap : ''} ${x.keys[0] || '-'}${x.keys[0] && sameArt(x.keys[0], r.key) ? ' ✓' : ''}` : '∅').join(' | ');
  console.log(`${verdict.padEnd(6)} ${r.key} → ${e.key || '-'}${e.vieux ? ' (grisée)' : ''} · ${r.tenue}${r.main ? ', main ' + r.main : ''}${r.reflet ? ', reflet' : ''}, ${r.taille} % · ${ms.join('/')} ms · ${l}`);
}
const N = rows.length, c = v => rows.filter(r => r.verdict === v).length, pc = x => `${x}/${N} (${Math.round(100 * x / N)} %)`;
const par = k => [...new Set(rows.map(r => String(r[k])))].map(v => { const s = rows.filter(r => String(r[k]) === v); return `${v} ${s.filter(r => r.verdict === 'juste').length}/${s.length}`; }).join(', ');
const t = rows.flatMap(r => r.ms).sort((a, b) => a - b), q = p => t[Math.floor(p * (t.length - 1))];
const sum = { cartes: N, juste: pc(c('juste')), fausse: pc(c('fausse')), rien: pc(c('rien')), par_tenue: par('tenue'), par_main: par('main'), par_reflet: par('reflet'), temps_ms: `médiane ${q(0.5)}, 90 % ${q(0.9)}` };
console.log('\nRÉSUMÉ', JSON.stringify(sum, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ sum, rows }, null, 1));
await browser.close();
