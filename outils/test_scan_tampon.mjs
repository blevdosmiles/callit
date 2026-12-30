// CallIt! · Réimpressions à tampon anniversaire (Pikachu « 25 » ou « 30 ») au scan, à vitesse de téléphone (29/12/2026).
// Bug : le tampon n'était cherché qu'après toutes les lectures de texte ; sur téléphone, la limite de 10 s tombait avant et la
// Lugia 30 ans donnait « Laquelle est-ce ? » avec l'Aquapolis en tête. Ici, page et lecteur de texte sont ralentis (3 fois).
// Usage : python3 -m http.server 8765 (racine du dépôt), puis node outils/test_scan_tampon.mjs photo.jpg clé [photo2.jpg clé2 …]
// Clé « a+b » : l'une ou l'autre doit être demandée (25 ou 30 ans illisible), rien d'autre. « !a » : a ne doit pas être affirmée.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const LENT = +(process.env.LENT || 3), args = process.argv.slice(2);
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost' } } : {});
const page = await (await b.newContext({ locale: 'fr-FR', viewport: { width: 412, height: 900 }, bypassCSP: true, serviceWorkers: 'block' })).newPage();
await page.route(/goatcounter/, r => r.abort());
await page.addInitScript(() => localStorage.setItem('onboarded', '1'));
await page.goto((process.env.SITE || 'http://localhost:8765/') + '#/recherche');
await page.waitForFunction(() => typeof CARDS !== 'undefined' && CARDS.length > 1000 && window.CallItTampon, null, { timeout: 120000 });
await page.evaluate(async lent => {
  const w = await getOcr(), r = w.recognize.bind(w); await chargerAttaques(); await CallItEmpreinte.load();
  w.recognize = async (...a) => { const t = performance.now(), x = await r(...a); await new Promise(ok => setTimeout(ok, (performance.now() - t) * (lent - 1))); return x; };
}, LENT);
await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: LENT });
let rate = 0;
for (let i = 0; i + 1 < args.length; i += 2) {
  const o = await page.evaluate(async b64 => {
    const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'a.jpg', { type: 'image/jpeg' }), t = performance.now();
    await runScan(f, { reste: true }); const s = scanState;
    return { ms: Math.round(performance.now() - t), sure: !!s.sure, res: (s.results || []).slice(0, 4).map(c => c.key), langue: s.langue || '' };
  }, fs.readFileSync(args[i]).toString('base64'));
  const cle = args[i + 1], eds = cle.split('+');
  const ok = cle[0] === '!' ? !(o.sure && o.res[0] === cle.slice(1)) : eds.length > 1 ? !o.sure && o.res.length === eds.length && eds.every(k => o.res.includes(k)) : o.sure && o.res[0] === cle;
  if (!ok) rate++;
  console.log((ok ? 'OK   ' : 'RATÉ ') + args[i].split('/').pop() + ' : ' + o.res.join(' ') + (o.sure ? ' (sûre)' : ' (à choisir)') + ' ' + o.langue + ' ' + o.ms + ' ms');
}
console.log(rate ? rate + ' raté(s)' : 'Tout est bon');
await b.close(); process.exit(rate ? 1 : 0);
