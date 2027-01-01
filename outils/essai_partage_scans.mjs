// CallIt! · « Aider à améliorer le scan ? » (partage-scans.js, 01/01/2027) : rien ne part sans « Oui », et ce qui part est bien la carte seule.
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/essai_partage_scans.mjs photo.jpg
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const photo = process.argv[2]; if (!photo) { console.log('Il faut la photo d’une carte'); process.exit(1); }
const b = await chromium.launch(), page = await (await b.newContext({ locale: 'fr-FR', serviceWorkers: 'block', viewport: { width: 390, height: 844 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.route(/goatcounter|supabase\.co/, r => r.abort());
await page.addInitScript(() => { localStorage.setItem('onboarded', '1'); localStorage.setItem('callit.v1.settings', JSON.stringify({ face: 'galerie', langsSet: true, game: 'pkm' })); });
await page.goto('http://localhost:8765/#/recherche');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItPartageScans && window.CallItRedresse, null, { timeout: 120000 });
const r = await page.evaluate(async b64 => {
  const envois = []; window.supa = async () => ({ from: t => ({ insert: async x => { envois.push({ t, ...x }); return {}; } }) });
  const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), f = new File([u8], 'carte.jpg', { type: 'image/jpeg' });
  const P = window.CallItPartageScans, cle = CARDS[0].key, pause = ms => new Promise(f => setTimeout(f, ms)), out = {};
  const attendre = async n => { for (let i = 0; i < 100 && envois.length < n; i++) await pause(200); };
  out.sansImage = P.question() === '';
  P.garder('a', f, 'scan', 'image'); out.question = P.question().includes('data-partage="oui"');
  P.valider('a', cle, 'gardee'); await pause(1500); out.avant = envois.length;
  P.choisir('oui'); await attendre(1); out.oui = envois.length; out.plus = P.question() === '';
  const e = envois[0] || {}; out.ligne = { ...e, image: (e.image || '').length, bas: (e.bas || '').length };
  const im = new Image(); im.src = e.image || ''; await im.decode().catch(() => {}); out.forme = im.width / im.height; out.image = e.image; out.bas = e.bas;
  P.garder('ia', f, 'live', 'ia'); P.valider('ia', cle, 'suite');
  const vide = document.createElement('canvas'); vide.width = 800; vide.height = 1100; vide.getContext('2d').fillRect(0, 0, 800, 1100);
  P.garder('v', vide, 'album', 'album'); P.valider('v', cle, 'gardee');
  await pause(4000); out.rien = envois.length;
  P.garder('c', f, 'scan', 'image'); P.choisir('non'); P.valider('c', cle, 'gardee'); await pause(1500); out.non = envois.length;
  // « Ne plus me demander » : sans la case, rien n'est gardé ; avec, la réponse l'est, oui comme non
  const repond = (v, coche) => { localStorage.removeItem('callit.partageScans'); P.choisir('', false); P.garder('q', f, 'scan', 'image'); const d = document.createElement('div'); d.innerHTML = P.question(); document.body.append(d); const c = d.querySelector('[data-partage=verrou]'), libre = !c.checked; if (coche) c.click(); d.querySelector(`[data-partage=${v}]`).click(); d.remove(); return [libre, localStorage.getItem('callit.partageScans') || '', P.choix()].join(); };
  out.verrou = [repond('oui', false), repond('non', false), repond('oui', true), repond('non', true)].join(' ');
  return out;
}, fs.readFileSync(photo).toString('base64'));
const ok = [], t = (n, v) => { ok.push(!!v); console.log((v ? 'OK   ' : 'RATÉ ') + n); };
for (const k of ['image', 'bas']) if (process.env.SORTIE && r[k]) fs.writeFileSync(`${process.env.SORTIE}/partage-${k}.jpg`, Buffer.from(r[k].split(',')[1], 'base64'));
console.log(JSON.stringify(r.ligne));
t('pas de question sans image', r.sansImage);
t('question après une carte lue', r.question);
t('rien ne part avant la réponse', r.avant === 0);
t('« Oui » : la carte confirmée part', r.oui === 1 && r.ligne.t === 'scans_partages');
t('la question ne revient pas', r.plus);
t('c’est la carte seule, à la bonne forme', r.forme > 0.6 && r.forme < 0.8);
t('ni la réponse de l’IA sans confirmation, ni une image sans carte', r.rien === 1);
t('« Non » : plus rien ne part', r.non === 1);
t('« Ne plus me demander » : décochée au départ, garde la réponse seulement si on la coche', r.verrou === 'true,,oui true,,non true,oui,oui true,non,non' || (console.log(r.verrou), false));
t('aucune erreur dans la page', !errs.length || (console.log(errs), false));
await b.close(); process.exit(ok.every(Boolean) ? 0 : 1);
