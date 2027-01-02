// CallIt! · « Tu connais bien Mew ? » : trois niveaux puis un autre Pokémon (02/01/2027).
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_quiz_sujets.mjs [tel|ordi]   (IMG=dossier : photos ; SOMBRE=1)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ordi = process.argv[2] === 'ordi', IMG = process.env.IMG, b = await chromium.launch(), site = process.env.SITE || 'http://localhost:8765/';
const cx = await b.newContext({ locale: 'fr-FR', serviceWorkers: 'block', colorScheme: process.env.SOMBRE ? 'dark' : 'light', deviceScaleFactor: 2, viewport: ordi ? { width: 1280, height: 800 } : { width: 390, height: 844 }, hasTouch: !ordi, isMobile: !ordi });
const page = await cx.newPage(), errs = []; let ko = 0; page.on('pageerror', e => errs.push(e.message));
await page.route(/goatcounter|supabase/, r => r.abort());
await page.route(/\/quiz\.js/, r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(new URL('../quiz.js', import.meta.url), 'utf8').replace('let P = null; //', 'window.__P = () => P; let P = null; //') }));
await page.addInitScript(() => { if (localStorage.getItem('onboarded')) return; localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
const dit = (nom, ok, quoi = '') => { if (!ok) ko++; console.log(ok ? 'ok' : 'RATÉ', nom, quoi); };
const photo = async (n, sel) => { if (!IMG) return; if (sel) { await page.locator(sel).evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(700); } await page.screenshot({ path: `${IMG}/${ordi ? 'ordi' : 'tel'}${process.env.SOMBRE ? '-sombre' : ''}-${n}.png` }); };
const bloc = async () => { await page.waitForSelector('.j-quizpokemon:not(.acq-att)', { timeout: 60000 }); return page.evaluate(() => { const e = document.querySelector('.j-quizpokemon'); return { t: e.querySelector('.acp-t').textContent, s: 'Niveau ' + e.querySelectorAll('.n3 .on').length + ' sur 3', j: e.querySelector('[data-j]').dataset.j, id: e.querySelector('[data-id]').dataset.id, im: [...e.querySelectorAll('img')].map(i => i.src).join() }; }); };
const joue = async justes => { // répond juste aux premières questions, faux ensuite
  await page.waitForSelector('.qz-q'); const q = await page.evaluate(() => __P().qs.map(x => ({ t: x.t, k: x.cartes.map(c => c.key) })));
  for (let i = 0; i < q.length; i++) {
    await page.waitForFunction(i => __P() && __P().i === i && __P().t0, i); await page.waitForTimeout(450);
    await page.evaluate(ok => { const P = __P(), k = P.qs[P.i].opts.findIndex(o => o.ok === ok); document.querySelector(`[data-qz="rep"][data-k="${k}"]`).click(); }, i < justes);
    await page.waitForTimeout(500); await page.evaluate(() => [...document.querySelectorAll('[data-qz="suivante"]')].find(x => x.offsetParent).click());
  }
  await page.waitForSelector('.qz-res'); await page.waitForTimeout(900); return q;
};
const fin = () => page.evaluate(() => ({ h: (document.querySelector('.qz-su') || {}).textContent, p: (document.querySelector('.qz-su-p') || {}).textContent, b: document.querySelector('.qz-res .btn.primary').textContent }));
await page.goto(site + '?bloc=quizpokemon#/');
const b1 = await bloc(); dit('accueil, niveau 1', b1.s === 'Niveau 1 sur 3', b1.t); await photo('1-accueil', '.j-quizpokemon');
// Répondre sur l'accueil : la partie s'ouvre, déjà commencée, avec la même question ; au retour, une autre attend
const etat = () => page.evaluate(() => ({ i: __P().i, choisi: __P().choisi, n: __P().rep.length, r: __P().qs[0].opts.map(o => o.l).join() }));
const reps = await page.$$eval('.j-quizpokemon .acj-rs button', l => l.map(b => b.textContent).join());
await page.click('.j-quizpokemon .acj-rs [data-r="2"]'); await page.waitForSelector('.qz-q'); await page.waitForTimeout(900); let e1 = await etat();
dit('réponse donnée sur l’accueil', e1.choisi === 2 && e1.n === 1 && e1.r === reps, JSON.stringify(e1)); await photo('1b-reponse');
await page.goBack(); await page.waitForTimeout(1200); const b1b = await bloc(); dit('au retour, une autre question', b1b.j !== b1.j && b1b.id === b1.id && b1b.s === b1.s);
await page.$eval('.j-quizpokemon .acj-rs [data-r="1"]', b => { b.dataset.j = 'ancien'; b.click(); }); await page.waitForSelector('.qz-q'); await page.waitForTimeout(600); e1 = await etat(); dit('ancien accueil : ouvre sans répondre', e1.choisi === -1 && e1.n === 0);
await page.goBack(); await page.waitForTimeout(1200); await bloc();
await page.click('.j-quizpokemon [data-acpa="sujet"]');
const q1 = await joue(3); let f = await fin(); dit('3 sur 5 : pas passé', f.b === 'Rejouer' && /^4/.test(f.p), JSON.stringify(f)); await photo('2-pas-passe');
await page.click('[data-qz="resujet"]'); const q1b = await joue(4); f = await fin(); dit('4 sur 5 : niveau 2 ouvert', f.b === 'Niveau 2' && f.h === 'Niveau 1 validé', JSON.stringify(f)); await photo('3-niveau1');
await page.click('.top [data-qz="sortir"]'); const b2 = await bloc(); dit('accueil : niveau 2, autre question', b2.s === 'Niveau 2 sur 3' && b2.id === b1.id && b2.j !== b1.j); await photo('4-accueil-niveau2', '.j-quizpokemon');
await page.reload(); const b2r = await bloc(); dit('gardé après rechargement', b2r.s === 'Niveau 2 sur 3' && b2r.id === b1.id);
await page.click('.j-quizpokemon [data-acpa="sujet"]'); const q2 = await joue(5); await page.click('[data-qz="resujet"]');
const q3 = await joue(5); f = await fin(); dit('niveau 3 réussi', /^Tu connais bien/.test(f.h) && /^Suivant/.test(f.b), JSON.stringify(f)); await photo('5-reussi');
const blocDe = async t => { const s = `.j-${t}:not(.acq-att)`; await page.waitForSelector(s, { timeout: 30000 }); return page.$eval(s, e => [e.querySelector('.acp-t').textContent, 'Niveau ' + e.querySelectorAll('.n3 .on').length + ' sur 3'].join(' · ')); };
await page.click('.top [data-qz="sortir"]'); let t = await blocDe('quizillustrateur'); dit('accueil : un illustrateur', t.includes(f.b.split(/:\s/)[1]) && t.endsWith('Niveau 1 sur 3'), t); await photo('6-illustrateur', '.j-quizillustrateur');
const finir = async () => { for (let n = 0; n < 3; n++) { await joue(5); if (n < 2) await page.click('[data-qz="resujet"]'); } f = await fin(); };
await page.click('.j-quizillustrateur [data-acpa="sujet"]'); await finir(); await photo('7-illustrateur-reussi'); await page.click('.top [data-qz="sortir"]');
t = await blocDe('quizserie'); dit('puis un set', t.includes(f.b.split(/:\s/)[1]), t); await photo('8-set', '.j-quizserie');
await page.reload(); dit('gardé après rechargement', await blocDe('quizserie') === t);
await page.click('.j-quizserie [data-acpa="sujet"]'); await finir(); await page.click('[data-qz="sujetsuivant"]'); await page.waitForSelector('.qz-q');
const der = await page.evaluate(() => __P().sujet); dit('puis un autre Pokémon, lancé depuis la fin', der.type === 'dex' && der.id !== b1.id, JSON.stringify(der));
// Dracaufeu a assez de cartes ; un Pokémon qui en a peu (Giratina) finit par en revoir
const k = await page.evaluate(() => [1, 1, 2, 3, 3].flatMap(n => CallItQuiz.questionsSujet('dex', '6', n).flatMap(q => q.cartes.map(c => c.key)))); dit('aucune carte ne revient tant qu’il en reste', k.length > 20 && new Set(k).size === k.length, k.length + ' cartes');
console.log([q1b, q2, q3].map(q => q.map(x => x.t).join(' ')).join(' | '));
// Le défi du jour : toucher un dessin ouvre sans répondre, toucher un nom répond à la même question
const defi = async sel => { await page.evaluate(() => { location.hash = '#/'; }); await page.waitForSelector('.acq-vs'); await page.waitForTimeout(700); const noms = await page.$$eval('.acq-q .acj-rs button', l => l.map(b => b.textContent).join()); await page.click(sel); await page.waitForSelector('.qz-q'); await page.waitForTimeout(700); return { ...await etat(), noms }; };
let d = await defi('.acq-vs .g'); dit('dessin du duel : ouvre sans répondre', d.choisi === -1 && d.n === 0);
await page.evaluate(() => { location.hash = '#/'; }); await page.waitForSelector('.acq-vs'); await photo('9-duel', '.acq-q');
d = await defi('.acq-q .acj-rs button:nth-child(2)'); dit('nom du duel : répond', d.choisi === 1 && d.n === 1 && d.r === d.noms, JSON.stringify(d)); await photo('10-duel-reponse');
// Un geste de carte par question : répondre en plein mouvement ne le coupe pas, et rien ne reste posé sur la carte ensuite
const gestes = {}; for (let n = 0; n < 9; n++) { await page.evaluate(() => [...document.querySelectorAll('[data-qz="suivante"]')].find(x => x.offsetParent).click()); const i = n + 1; await page.waitForFunction(i => __P().i === i && !__P().passe, i); await page.waitForTimeout(420);
  const m = () => page.evaluate(() => document.querySelector('.qz-q').getAnimations({ subtree: true }).filter(a => !a.animationName && !a.transitionProperty).length); const ty = await page.evaluate(() => __P().qs[__P().i].t), a = await m();
  await page.evaluate(() => document.querySelector('[data-qz="rep"]').click()); const c = await m(); await page.waitForTimeout(1600); gestes[ty] = a > 0 && c > 0 && await page.evaluate(() => !document.querySelector('.qz-dos, .qz-pas, .qz-file') && __P().choisi === 0 && !document.querySelector('.qz-q').getAnimations({ subtree: true }).some(a => a.playState === 'running' && !a.animationName && a.effect.getTiming().iterations === 1)); }
dit('un geste par question', Object.entries(gestes).every(([t, v]) => v || t === 'anec') && Object.values(gestes).filter(Boolean).length >= 3, JSON.stringify(gestes));
// Chaque Pokémon, des illustrateurs et des sets : 5 questions à chaque niveau ?
const courts = await page.evaluate(async () => { const o = []; for (const [t, ids] of [['dex', SCAN_STARS], ['ill', topArtists().slice(0, 15).map(a => a.i)], ['set', CallItQuiz.series().map(i => DB.sets[i].id)]]) for (const id of ids) for (const n of [1, 2, 3]) { localStorage.setItem('callit.v1.quizSujets', JSON.stringify({ pkm: { [t + ':' + (t === 'ill' ? DB.ills[id] : id)]: [n - 1, 1] } })); const q = CallItQuiz.questionsSujet(t, String(id), n); if (q.length < 5) o.push(t + ' ' + id + ' n' + n + ' : ' + q.length); } return o; });
dit('5 questions partout', !courts.length, courts.join(', '));
console.log(errs.length ? 'ERREURS ' + errs.join(' | ') : 'aucune erreur de page', '·', ko, 'raté(s)'); await b.close(); process.exit(ko || errs.length ? 1 : 0);
