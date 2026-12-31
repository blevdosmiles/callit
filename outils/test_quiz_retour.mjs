// CallIt! · Quitter le quiz (30/12/2026, Jérémie : « on peut pas revenir en arrière quand on lance le quiz »).
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_quiz_retour.mjs [tel|ordi]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ordi = process.argv[2] === 'ordi', IMG = process.env.IMG;
const b = await chromium.launch();
const cx = await b.newContext({ locale: 'fr-FR', colorScheme: process.env.SOMBRE ? 'dark' : 'light', deviceScaleFactor: 2, viewport: ordi ? { width: 1280, height: 800 } : { width: 390, height: 844 }, hasTouch: !ordi, isMobile: !ordi });
const page = await cx.newPage(), errs = []; let ko = 0;
page.on('pageerror', e => errs.push(e.message));
await page.route(/goatcounter|supabase/, r => r.abort());
await page.addInitScript(() => { if (localStorage.getItem('onboarded')) return; localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
const pret = () => page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItQuiz, null, { timeout: 60000 });
const etat = () => page.evaluate(() => { const b = document.querySelector('[data-qz="defi"]'); return { h: location.hash || '#/', q: !!document.querySelector('.qz-q'), n: document.querySelectorAll('.qz-etapes i.ok, .qz-etapes i.ko').length, defi: b ? b.textContent : '', fin: !!document.querySelector('.qz-res'), dlg: !!document.querySelector('dialog[open]') }; });
const verifie = async (nom, veut) => { await page.waitForTimeout(800); const e = await etat(), mal = Object.keys(veut).filter(k => e[k] !== veut[k]); if (mal.length) ko++; console.log(mal.length ? 'RATÉ' : 'ok', nom, mal.length ? JSON.stringify(e) : ''); };
const clic = s => page.click(s), photo = n => IMG && page.screenshot({ path: `${IMG}/${ordi ? 'ordi' : 'tel'}${process.env.SOMBRE ? '-sombre' : ''}-${n}.png` });
const repond = async () => { await page.waitForTimeout(700); await clic('[data-qz="rep"]'); await page.waitForTimeout(600); };
const suite = async () => { await page.evaluate(() => [...document.querySelectorAll('[data-qz="suivante"]')].find(x => x.offsetParent).click()); await page.waitForTimeout(900); };
const accueil = async () => { await page.waitForSelector('[data-acpa="quiz"]', { state: 'attached' }); await page.evaluate(() => document.querySelector('[data-acpa="quiz"]').click()); await page.waitForSelector('.qz-q'); };

await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/'); await pret();
await accueil(); await verifie('accueil → défi', { h: '#/quiz/partie', q: true, n: 0 });
await clic('[data-qz="quitter"]'); await verifie('flèche sans réponse → accueil, sans question', { h: '#/', dlg: false, q: false });
await accueil(); await page.goBack(); await verifie('retour du téléphone → accueil', { h: '#/', q: false });
await page.evaluate(() => { location.hash = '#/quiz'; }); await verifie('page Quiz libre', { h: '#/quiz', q: false, defi: 'Jouer le défi' });
await clic('[data-qz="defi"]'); await repond(); await suite(); await repond();
await page.goBack(); await verifie('retour après 2 réponses → page Quiz, défi gardé', { h: '#/quiz', q: false, defi: 'Reprendre le défi' }); await photo('reprendre');
await page.reload(); await pret(); await verifie('appli relancée', { h: '#/quiz', defi: 'Reprendre le défi' });
await clic('[data-qz="defi"]'); await verifie('reprise à la question 3', { h: '#/quiz/partie', q: true, n: 2 }); await photo('question');
await page.reload(); await pret(); await verifie('rechargée pendant la partie → page Quiz', { h: '#/quiz', q: false, defi: 'Reprendre le défi' });
await clic('[data-qz="entrainement"]'); await repond(); await clic('[data-qz="quitter"]'); await verifie('entraînement commencé : confirmation', { dlg: true, q: true });
await clic('dialog[open] [value="ok"]'); await verifie('Quitter → page Quiz', { h: '#/quiz', q: false, defi: 'Reprendre le défi' });
await clic('[data-qz="defi"]'); await page.waitForSelector('.qz-q');
for (let i = 2; i < 10; i++) { await repond(); await suite(); }
await verifie('fin du défi', { h: '#/quiz/partie', fin: true });
await clic('.top [data-qz="sortir"]'); await verifie('flèche du résultat → page Quiz', { h: '#/quiz', fin: false, defi: '' });
await clic('[data-qz="resultat"]'); await verifie('Voir mon résultat', { h: '#/quiz/resultat', fin: true });
await page.goBack(); await verifie('retour', { h: '#/quiz', fin: false });
await clic('.top [data-act="back"]'); await page.waitForTimeout(500); await verifie('flèche de la page Quiz', { q: false, fin: false });
await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(600);
await page.evaluate(() => { const c = CARDS.find(x => x.dex === 6); CallItQuiz.sujet('dex', c.dex); }); await page.waitForSelector('.qz-q');
for (let i = 0; i < 5; i++) { await repond(); await suite(); }
await clic('[data-qz="accueil"]'); await verifie('fin d’un quiz lancé de l’accueil, bouton Quiz', { h: '#/quiz', fin: false, q: false });
await page.goBack(); await verifie('puis retour → accueil', { h: '#/' });
console.log(errs.length ? 'ERREURS ' + errs.join(' | ') : 'aucune erreur de page', '·', ko, 'raté(s)');
await b.close(); process.exit(ko || errs.length ? 1 : 0);
