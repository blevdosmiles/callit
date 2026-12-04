// Icône 512 × 512 et bannière 1024 × 500 pour la fiche Google Play (dans mobile/store/).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const svg = fs.readFileSync(path.join(__dirname, '..', '..', 'icons', 'icon.svg'), 'utf8');
const sansFond = svg.replace('<rect width="100" height="100"', '<rect width="100" height="100" rx="22"'); // pastille arrondie sur la bannière
// Même police que l'appli pour « CallIt! » (Fraunces, intégrée à la page)
const fraunces = fs.readFileSync(path.join(__dirname, '..', '..', 'polices', 'fraunces-latin.woff2')).toString('base64');
const OUT = path.join(__dirname, '..', 'store'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setViewportSize({ width: 512, height: 512 });
  await p.setContent(`<style>body{margin:0}</style>${svg.replace('<svg ', '<svg width="512" height="512" ')}`);
  await p.screenshot({ path: path.join(OUT, 'icone-512.png') });
  await p.setViewportSize({ width: 1024, height: 500 });
  await p.setContent(`<style>
    @font-face{font-family:Fraunces;font-weight:500 700;src:url(data:font/woff2;base64,${fraunces}) format('woff2')}
    body{margin:0;width:1024px;height:500px;background:#ebebe8;display:flex;align-items:center;gap:44px;padding:0 80px;box-sizing:border-box;font-family:Fraunces,Georgia,serif;color:#16161a}
    h1{font-size:92px;margin:0;line-height:1;letter-spacing:-.02em;font-variation-settings:"opsz" 40} h1 b{color:#0a7a44}
    p{font:500 30px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;margin:18px 0 0;color:#3a3a36}
  </style>${sansFond.replace('<svg ', '<svg width="230" height="230" ')}<div><h1>Call<b>It!</b></h1><p>Ta collection de cartes,<br>pensée pour l'Europe.</p></div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(OUT, 'banniere-1024x500.png') });
  await b.close();
})();
