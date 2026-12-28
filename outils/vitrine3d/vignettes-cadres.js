/* Refait vitrine/3d/vignettes/cadre-*.webp : tous les cadres sur le même mur neutre, à la même échelle, sans néon.
   (28/12/2026, Jérémie : « le fait que les cadres soient posés sur des fonds différents ça prête à confusion »)
   Servir le dépôt sur http://localhost:8800, puis : node outils/vitrine3d/vignettes-cadres.js <image d'une carte> [dossier de sortie] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const L = 70, H = 86, MUR = { uni: 1, teinte: '#b9b4ab', expo: 1.9 };
(async () => {
  const [, , image, sortie = path.join(__dirname, '../../vitrine/3d/vignettes')] = process.argv;
  const src = fs.readFileSync(path.join(__dirname, '../../app.js'), 'utf8'), m = src.match(/const V3D_CADRES = (\{[\s\S]*?\n\});/);
  const cadres = new Function('return ' + m[1])(), carte = 'data:image/webp;base64,' + fs.readFileSync(image).toString('base64');
  const b = await chromium.launch(), p = await b.newPage();
  await p.route('**/vignettes-page', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/vitrine/3d/rendu.js"></script>' }));
  await p.goto('http://localhost:8800/vignettes-page');
  for (const [k, cadre] of Object.entries(cadres)) {
    const CARTE = cadre.boitier ? 38 : 27, h = CARTE * 88 / 63, haut = cadre.boitier ? 6 : 0; // le slab n'a pas de cadre autour : carte plus grande
    const d = await p.evaluate(async o => { const f = await window.CALLIT_V3D.rendre(o); return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(f); }); },
      { w: L, h: H, dpr: 2, base: '/vitrine/3d/', mur: MUR, cadre, cartes: [{ x: (L - CARTE) / 2, y: (H - h) / 2 + haut, w: CARTE, h, img: carte, gradee: cadre.boitier ? { note: '', teinte: cadre.teinte || 'blanc', coque: cadre.teinte, etq: { nom: 'Giratina V', set: 'Lost Origin', annee: '2022', num: '186' } } : null }], neon: null });
    fs.writeFileSync(path.join(sortie, `cadre-${k}.webp`), Buffer.from(d, 'base64')); console.log(k);
  }
  await b.close();
})();
