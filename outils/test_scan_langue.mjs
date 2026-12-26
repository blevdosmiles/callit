// CallIt! · La langue des cartes de « Scanner mon album » (26/12/2026) : une carte Dresseur italienne au même nom en anglais
// était notée anglaise sans rien dire. Les tournures des cartes Dresseur sont apprises ; si rien ne dit la langue, on demande.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_scan_langue.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const page = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route(/tcgdex|goatcounter/, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('photoAuto', '0'); /* question posée tout de suite ; avec la photo automatique, elle attend « Terminer la session » */ localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/scan');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItScanAlbum, null, { timeout: 120000 });
await page.evaluate(() => chargerAttaques());
await page.getByText('Commencer le scan').click(); await page.waitForSelector('#sc-ask', { state: 'attached' });
await page.waitForFunction(() => CallItScanAlbum.V.on, null, { timeout: 20000 });
const r = await page.evaluate(() => {
  const A = window.CallItScanAlbum, { SS, V } = A, C = k => BYKEY.get(k), TAR = 'en:me03:085', SHA = 'en:me03:003', AUT = 'en:sv08:009';
  const neuf = () => { SS.items.length = 0; SS.lang = ''; SS.askLang = false; SS.askCond = false; Object.assign(V, { ask: null, askC: false, seen: null, unsure: 0, view: 'cam', on: false, photos: 0, gone: 2, again: null }); };
  const scan = (k, text) => { const c = C(k), n = SS.items.length; A.onText(text, true, { how: 'carte', weak: false, sure: true, best: 8, gap: 40, group: [c], list: [{ c, d: 8 }] }); A.demandeLangue(); return SS.items.length > n ? SS.items[n] : null; };
  const etat = () => ({ items: SS.items.map(x => `${x.lang}${x.lp ? '+' : ''}${x.ld ? '?' : ''}`), ask: V.ask && V.ask.step, id: V.ask && SS.items.findIndex(x => x.id === V.ask.id) });
  const lu = { it: 'Prendi fino a quattro fra Pok By e carte Energia base 5 / alle carte che ha y Puol glocare una sola carta Aluto durante',
    en: 'Put up to 4 from your discard pile into your hand. You may play only 1 Supporter card during your turn',
    fr: 'Ajoutez-les à votre main. Vous ne pouvez jouer qu’une seule carte Supporter pendant votre tour',
    de: 'Nimm sie auf die Hand. Du darfst während deines Zuges nur 1 Unterstützerkarte spielen',
    es: 'Pon hasta 4 cartas en tu mano. Solo puedes jugar 1 carta de Partidario durante tu turno',
    pt: 'Coloque-as na sua mão. Você só pode jogar 1 carta de Apoiador durante o seu turno' };
  const o = { langs: C(TAR).langs, phrases: Object.fromEntries(Object.entries(lu).map(([l, t]) => [l, langueTexte(t)])) };
  neuf(); scan(TAR, 'Tarragon\n' + lu.it); o.italien = etat();
  neuf(); scan(SHA, 'Shaymin 70'); o.rien = etat();
  A.answer('lang', 'it'); o.repondu = etat();
  scan(AUT, 'x'); o.suivante = etat();
  neuf(); scan(SHA, 'Shaymin 70'); A.answer(); o.garde = etat();
  neuf(); scan(TAR, 'Tarragon\n' + lu.it); scan('en:me03:106', lu.en); scan(SHA, 'Shaymin 70'); o.melange = etat();
  neuf(); SS.lang = 'it'; scan(SHA, 'Shaymin 70'); o.choisie = etat();
  neuf(); V.photos = 2; scan(SHA, 'Shaymin 70'); scan(AUT, 'x'); o.photosAvant = etat(); V.photos = 0; A.demandeLangue(); o.photosApres = etat(); A.answer('lang', 'it'); o.photosFin = etat();
  neuf(); { const it = scan(SHA, 'Shaymin 70'); V.ask = null; delete it.lp; it.prov = 1; it.ld = 1; A.demandeLangue(); o.enLecture = etat(); }
  // Illumise japonaise au milieu d'un classeur italien : le dessin est le même, son nom lu en japonais décide
  const ILL = ['en:30th:004', 'ja:M6a:004'].map(C), imI = { how: 'carte', weak: false, sure: true, best: 34, gap: 18, group: ILL, list: [{ c: ILL[0], d: 34 }, { c: ILL[1], d: 46 }] };
  const ill = t => { neuf(); scan(TAR, 'Tarragon\n' + lu.it); SS.items[0].reg = 'en'; A.onText(t, true, imI); return SS.items.slice(1).map(x => x.key + '/' + x.lang).join(); };
  o.illJa = ill('ト 村 症 イル ミー ゼ 80@ 議'); o.illFlou = ill('イル ニー ゼ 80@ 議'); o.illBruit = ill('ト 村 症 ーー ウッ ルン 間 アッ ノ'); o.illIt = ill('Illumise 80\nDebolezza Ritirata ル ミー ゼ');
  // HP, PV, KP ou PS à côté des points de vie (idée de Jérémie)
  const G = A.SIGLES, L = t => { neuf(); scan(SHA, t); return etat(); };
  o.kp = L('Shaymin 70\n' + G.KP); o.pv = L('Shaymin 70\n' + G.PV); o.ps = L('Shaymin 70\n' + G.PS);
  neuf(); scan(TAR, 'Tarragon\n' + lu.it); scan(SHA, 'Shaymin 70\n' + G.PS); o.psItalien = etat();
  neuf(); scan(TAR, 'Tarragon\n' + lu.it); scan(SHA, 'Shaymin 70\n' + G.KP); o.kpItalien = etat();
  { const cv = document.createElement('canvas'); cv.width = 500; cv.height = 700; o.vide = CallItSigle.lire(cv).sigle; }
  o.vieux = [CallItSigle.possibles(['en', 'fr', 'it'], 'PV', '2012-05-09'), CallItSigle.possibles(['en', 'fr', 'it'], 'PV', '2026-01-01')].join('|');
  { neuf(); scan(TAR, 'Tarragon\n' + lu.it); SS.items[0].reg = 'en'; V.on = false; for (let i = 0; i < 3 && !V.ask; i++) A.onText('80\n' + G.HP, false, imI); o.hp = [V.ask && V.ask.step, (V.ask && V.ask.cands || []).join(), SS.items.length]; }
  neuf(); scan(SHA, 'Shaymin 70');
  return o;
});
if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });
const visible = await page.evaluate(() => { const q = [...document.querySelectorAll('[data-sc="setlang"]')]; return { n: q.length, on: q.filter(x => x.classList.contains('on')).length }; });
await page.evaluate(() => document.querySelector('[data-sc="setlang"][data-v="it"]').click());
const clic = await page.evaluate(() => ({ l: CallItScanAlbum.SS.items[0].lang, ask: CallItScanAlbum.V.ask }));
const ok = [], t = (n, v) => { ok.push(v); console.log((v ? 'OK   ' : 'RATÉ ') + n); }, e = (x, items, ask) => x.items.join() === items && x.ask === ask;
for (const [l, v] of Object.entries(r.phrases)) t(`carte Dresseur ${l} reconnue`, v === l);
t('Tarragon italienne : italien, aucune question', e(r.italien, 'it+', null));
t('rien ne dit la langue : ajoutée, puis « Quelle langue ? »', r.rien.items[0].endsWith('?') && r.rien.ask === 'lang');
t('réponse « italien » gardée', e(r.repondu, 'it+', null));
t('même classeur ensuite : italien sans redemander', e(r.suivante, 'it+,it', null));
t('« Garder » confirme la langue proposée', r.garde.items[0].endsWith('+') && r.garde.ask === null);
t('classeur de deux langues : on demande', r.melange.items.slice(0, 2).join() === 'it+,en+' && r.melange.ask === 'lang' && r.melange.id === 2);
t('langue choisie au départ : aucune question', e(r.choisie, 'it+', null));
t('plusieurs photos : une seule question, à la fin', r.photosAvant.ask === null && r.photosApres.ask === 'lang' && e(r.photosFin, 'it+,it', null));
t('texte encore en lecture : on attend', r.enLecture.ask === null);
t('Illumise japonaise au milieu d’italiennes : japonaise', r.illJa === 'ja:M6a:004/ja' && r.illFlou === 'ja:M6a:004/ja');
t('quelques kana au hasard, ou de l’italien lu : elle suit le classeur', r.illBruit === 'en:30th:004/it' && r.illIt === 'en:30th:004/it');
t('« KP » : allemande ; « PV » : française, sans question', e(r.kp, 'de+', null) && e(r.pv, 'fr+', null));
t('« PS » seul : on demande, sans proposer l’anglais', r.ps.ask === 'lang' && /^(it|es|pt)/.test(r.ps.items[0]));
t('« PS » dans un classeur italien : italienne, sans question', e(r.psItalien, 'it+,it', null));
t('« KP » dans un classeur italien : allemande quand même', e(r.kpItalien, 'it+,de+', null));
t('image vide : pas de sigle', r.vide === '');
t('« PV » sur une carte de 2012 : française ou italienne', r.vieux === 'fr,it|fr');
t('« HP » dans un classeur italien : on demande laquelle, anglaise ou japonaise', r.hp[0] === 'pick' && r.hp[1].includes('ja:M6a:004') && r.hp[2] === 1);
t('la question est à l’écran, une langue déjà choisie, et le bouton répond', visible.n > 1 && visible.on === 1 && clic.l === 'it' && clic.ask === null);
if (ok.includes(false)) console.log(JSON.stringify(r), visible, clic);
if (errs.length) console.log('Erreurs de la page :', errs.slice(0, 3));
await b.close();
process.exit(ok.includes(false) || errs.length ? 1 : 0);
