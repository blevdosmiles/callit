// Images des guides (img/guides/<id>.webp et <id>-l.webp) : rend les scènes de scenes.html sur la nébuleuse, en quelques secondes.
//   npm i --prefix /tmp/trois three@0.169
//   node outils/images_guides/rendre.cjs [id…]
//   node outils/images_guides/rendre.cjs --gestes [id…]   le geste en haut de l'article (<id>.mp4, demande ffmpeg ; joué par guide-geste.js)
// Nouveau guide : ajouter sa scène dans scenes.html (objet S), puis son titre court dans GPARTIES (outils/pages_seo.py).
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '../..'), TROIS = process.env.TROIS || '/tmp/trois/node_modules/three';
const TCG = { zard: 'en/base/base1/4', umb: 'en/swsh/swsh7/215', pika: 'en/base/base1/58', zsir: 'en/sv/sv03.5/199', lugia: 'en/neo/neo1/9', gengar: 'en/base/base3/5',
  blast: 'en/base/base1/2', venu: 'en/base/base1/15', jp: 'ja/SV/SV2a/201', it: 'it/sv/sv03.5/199', mew: 'en/sv/sv03.5/205', ba: 'en/sv/sv03.5/200', ve: 'en/sv/sv03.5/198',
  psy: 'en/sv/sv03.5/175', pk: 'en/sv/sv03.5/173', al: 'en/sv/sv03.5/201', za: 'en/sv/sv03.5/202', ni: 'en/sv/sv03.5/174', ray: 'en/swsh/swsh7/218',
  m30: 'fr/me/30th/152', g30: 'fr/me/30th/154', p30: 'fr/me/30th/150' };
const ICI = { luffy: 'img/op/OP05-119_p1.webp', beb: 'img/ygo/89631139.webp', dm: 'img/ygo/46986414.webp', dos: 'img/dos-pokemon.webp', neb: 'pages-nebuleuse.webp' };
const vues = {};
const image = n => vues[n] || (vues[n] = ICI[n] ? fs.promises.readFile(path.join(ROOT, ICI[n]))
  : fetch('https://callitcards.com/api/image?u=' + encodeURIComponent('https://assets.tcgdex.net/' + TCG[n] + '/high.webp')).then(async r => { if (!r.ok) throw new Error(n + ' ' + r.status); return Buffer.from(await r.arrayBuffer()); }));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const srv = http.createServer(async (q, r) => {
  try {
    const u = q.url.split('?')[0];
    const b = u.startsWith('/t/') ? await image(u.slice(3)) : await fs.promises.readFile(u.startsWith('/three/') ? path.join(TROIS, u.slice(7)) : path.join(ROOT, u));
    r.writeHead(200, { 'content-type': u.startsWith('/t/') ? 'image/webp' : TYPE[path.extname(u)] || 'application/octet-stream' }); r.end(b);
  } catch (e) { r.writeHead(404); r.end(String(e)); }
});
srv.listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage(); p.on('pageerror', e => console.log('ERREUR', e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/outils/images_guides/scenes.html`); await p.waitForFunction('window.ok');
    const gestes = process.argv.includes('--gestes'), voulus = process.argv.slice(2).filter(x => !x.startsWith('--')), ids = (await p.evaluate('ids')).filter(i => !voulus.length || voulus.includes(i));
    if (process.argv.includes('--heurts')) { await p.evaluate(() => go('vendre', 854, 480)); console.log(await p.evaluate(() => verif())); return; }
    if (gestes) for (const i of ids) {
      // Un geste de 2,6 s en général, joué une fois (guide-geste.js) ; la dernière vue est la même que la première
      const PAS = +process.env.PAS || 30, dir = fs.mkdtempSync('/tmp/geste-');
      await p.evaluate(i => go(i, 854, 480), i);
      if (!await p.evaluate(() => pose(0))) { console.log(i, ': pas de geste'); continue; } // « Le matériel » n'affiche pas l'image
      const N = Math.round(await p.evaluate('duree') * PAS);
      for (let n = 0; n <= N; n++) {
        const d = await p.evaluate(t => pose(t), n === N ? 0 : n / PAS);
        fs.writeFileSync(`${dir}/${String(n).padStart(3, '0')}.png`, Buffer.from(d.split(',')[1], 'base64'));
      }
      if (process.env.VUES) { console.log(i, dir); continue; }
      // Première vue = image fixe ; couleurs marquées (bt709), sinon l'iPhone les éclaircit
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', PAS, '-i', dir + '/%03d.png', '-vf', 'scale=854:480:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', path.join(ROOT, 'img/guides', i + '.mp4')].map(String));
      fs.rmSync(dir, { recursive: true });
    } else for (const i of ids) for (const [fin, w] of [['', 640], ['-l', 854]]) {
      const d = await p.evaluate(([i, w]) => go(i, w, 480), [i, w]);
      fs.writeFileSync(path.join(ROOT, 'img/guides', i + fin + '.webp'), Buffer.from(d.split(',')[1], 'base64'));
    }
    console.log(ids.length + ' guides');
  } finally { await b.close(); srv.close(); }
});
