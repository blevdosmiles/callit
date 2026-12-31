// CallIt! · Essai des gros plans découpés dans la photo d'origine (gros-plans.js, redresse.js finesse), 31/12/2026.
// Une fausse carte (dessin au hasard, croix rouges, traits très fins) est posée sur une grande photo, un peu tournée, puis suit
// le vrai chemin : carte à plat pour l'écran, gros plans pour l'Analyse. On vérifie :
// 1. les croix rouges sont au même endroit sur les gros plans et sur la carte à plat (mêmes repères, mêmes contours) ;
// 2. les traits fins, effacés sur la carte à plat, se voient sur les gros plans ; photo tournée d'un quart de tour, fichier
//    disparu (photo gardée par l'appli) : pareil ;
// 3. une photo qui n'est pas celle de la carte n'est jamais utilisée ;
// 4. un zoom ajouté est posé à sa place, avec la finesse de sa photo ;
// 5. sans Worker (vieux navigateur), les images sont les mêmes ; une photo pleine de grain reste sous la limite d'envoi.
// Usage : node outils/essai_gros_plans.mjs   (lance un petit serveur local et ouvre l'appli dans Chromium, 20 s environ)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(RACINE, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = srv.address().port;

// Dans la page : la fausse carte, et de quoi mesurer les images rendues
function outils() {
  const ld = s => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = s; }), toile = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
  const CROIX = [[12, 9], [80, 22], [35, 48], [66, 71], [15, 90]], RAIES = [60, 78, 24, 10]; // en % de la carte ; RAIES : x, y, largeur, hauteur
  // La carte sur sa photo : W × H, de largeur cw, tournée de deg. fin : largeur d'un trait, en pixels de la photo
  function photo({ W = 3000, H = 4000, cw = 2500, deg = 2, fin = 2, graine = 7, grain = 0 } = {}) {
    let a = graine; const al = () => (a = (a * 16807) % 2147483647) / 2147483647, c = toile(W, H), g = c.getContext('2d'), ch = cw * 88 / 63, t = deg * Math.PI / 180;
    g.fillStyle = '#2b2b30'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); g.rotate(t); g.translate(-cw / 2, -ch / 2); g.fillStyle = '#e8c93a'; g.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgb(${al() * 120 | 0},${60 + al() * 190 | 0},${60 + al() * 190 | 0})`; g.fillRect(cw * (0.05 + al() * 0.82), ch * (0.04 + al() * 0.86), cw * (0.01 + al() * 0.07), ch * (0.01 + al() * 0.05)); }
    const [x, y, w, h] = RAIES.map((v, i) => v / 100 * (i % 2 ? ch : cw)); g.fillStyle = '#777'; g.fillRect(x - 20, y - 20, w + 40, h + 40); g.fillStyle = '#eee'; for (let i = 0; i < w - fin; i += 2 * fin) g.fillRect(x + i, y, fin, h);
    g.fillStyle = '#f00'; for (const [u, v] of CROIX) g.fillRect(u / 100 * cw - cw * 0.006, v / 100 * ch - cw * 0.006, cw * 0.012, cw * 0.012);
    if (grain) { g.setTransform(1, 0, 0, 1, 0, 0); const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] += (al() - 0.5) * grain; g.putImageData(d, 0, 0); }
    const q = [[0, 0], [cw, 0], [cw, ch], [0, ch]].map(([X, Y]) => { const u = X - cw / 2, v = Y - ch / 2; return [(u * Math.cos(t) - v * Math.sin(t) + W / 2) / W, (u * Math.sin(t) + v * Math.cos(t) + H / 2) / H]; });
    return { c, q, cw };
  }
  const fichier = c => new Promise(r => c.toBlob(b => r(new File([b], 'photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.95));
  const px = async s => { const i = await ld(s), c = toile(i.naturalWidth, i.naturalHeight), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
  // Contours de la carte à plat, comme CTR.L (le cadre intérieur est sans effet ici)
  const contours = async url => { const [a, b, c, d] = (await CallItRedresse.finesse(url)).r.map(v => v * 100); return [a, a + 5, c - 5, c, b, b + 4, d - 4, d]; };
  const blocsDe = p => p.images.slice(-p.blocs.length);
  /* Ce que montrent les blocs : la plus grande distance entre une croix rouge et sa place (en % de la carte), et le contraste des
     traits fins qui reste (en % de celui du dessin). */
  async function mesure(p, L, { fin = 2, cw = 2500 } = {}) {
    let ecart = 0, vues = 0, reste = 0; const [bx, by, bw, bh] = p.box, enCarte = (B, D, x, y) => [((bx + (B[0] + x / D.width * B[2]) / 100 * bw) - L[0]) / (L[3] - L[0]) * 100, ((by + (B[1] + y / D.height * B[3]) / 100 * bh) - L[4]) / (L[7] - L[4]) * 100];
    const surBloc = (B, D, u, v) => [(((L[0] + u / 100 * (L[3] - L[0])) - bx) / bw * 100 - B[0]) / B[2] * D.width, (((L[4] + v / 100 * (L[7] - L[4])) - by) / bh * 100 - B[1]) / B[3] * D.height];
    for (const [k, s] of blocsDe(p).entries()) {
      const D = await px(s), B = p.blocs[k], d = D.data;
      for (const c of CROIX) {
        const [x, y] = surBloc(B, D, ...c), r = D.width / B[2] * 1.4; if (x < r || y < r || x > D.width - r || y > D.height - r) continue; let sx = 0, sy = 0, n = 0;
        for (let Y = Math.floor(y - r); Y < y + r; Y++) for (let X = Math.floor(x - r); X < x + r; X++) { const j = (Y * D.width + X) * 4; if (d[j] > 170 && d[j + 1] < 90 && d[j + 2] < 90) { sx += X + 0.5; sy += Y + 0.5; n++; } }
        if (!n) { ecart = 99; continue; } vues++; const [u, v] = enCarte(B, D, sx / n, sy / n); ecart = Math.max(ecart, Math.abs(u - c[0]), Math.abs(v - c[1]));
      }
      const [x0, y0] = surBloc(B, D, RAIES[0] + 1, RAIES[1] + 1), [x1, y1] = surBloc(B, D, RAIES[0] + RAIES[2] - 1, RAIES[1] + RAIES[3] - 1); if (x0 < 1 || y0 < 1 || x1 > D.width - 1 || y1 > D.height - 1) continue;
      const N = Math.floor(x1 - x0), f0 = (RAIES[2] - 2) / 100 * cw / (2 * fin) / (x1 - x0); let som = 0, nb = 0;
      for (let y = Math.ceil(y0); y < y1; y += 9) { let m = 0, best = 0; const l = Array.from({ length: N }, (_, i) => { const j = (y * D.width + Math.round(x0) + i) * 4; const v = (d[j] + d[j + 1] + d[j + 2]) / 3; m += v / N; return v; });
        for (let e = -4; e <= 4; e++) { let re = 0, im = 0; const f = f0 * (1 + e * 0.004); l.forEach((v, i) => { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)); re += (v - m) * w * Math.cos(2 * Math.PI * f * i); im += (v - m) * w * Math.sin(2 * Math.PI * f * i); }); best = Math.max(best, 4 / N * Math.hypot(re, im)); } som += best; nb++; }
      reste = Math.max(reste, som / nb / ((238 - 119) / 2 * 4 / Math.PI) * 100);
    }
    return { ecart: +ecart.toFixed(2), vues, traits: Math.round(reste), blocs: p.blocs.length };
  }
  // Écart moyen entre deux séries d'images (0 : les mêmes)
  const pareil = async (a, b) => { let m = 0; for (const [i, s] of a.images.entries()) { const x = await px(s), y = await px(b.images[i]); if (x.width !== y.width || x.height !== y.height) return 99; let t = 0; for (let j = 0; j < x.data.length; j += 4) t += Math.abs(x.data[j] - y.data[j]) + Math.abs(x.data[j + 1] - y.data[j + 1]) + Math.abs(x.data[j + 2] - y.data[j + 2]); m = Math.max(m, t / (x.data.length * 0.75)); } return +m.toFixed(2); };
  window.__e = { ld, toile, photo, fichier, contours, mesure, pareil, poids: p => p.images.reduce((a, u) => a + u.length, 0) };
}

const nav = await chromium.launch(), cas = [];
async function ouvrir(avant) {
  const page = await nav.newPage(); await page.route(u => !u.href.startsWith('http://localhost:' + port) && !/^(data|blob):/.test(u.href), r => r.abort()); // rien ne sort : seul le code local tourne
  if (avant) await page.addInitScript(avant);
  await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => window.CallItGrosPlans && window.CallItRedresse && CallItRedresse.finesse && window.CallItZooms && window.CallItEmpreinte, null, { timeout: 30000 });
  await page.evaluate(outils); return page;
}
const suite = async page => page.evaluate(async () => {
  const E = window.__e, R = CallItRedresse, G = CallItGrosPlans, out = {}, alerte = []; console.warn = (...a) => /gros plans/.test(a[0]) && alerte.push(a.join(' '));
  const P = E.photo(), f = await E.fichier(P.c), im = await R.aPlatFace(await E.ld(URL.createObjectURL(f)), P.q, null, f), i0 = await E.ld(im), L = await E.contours(im);
  const plat = await G.planches(i0, L), fin = await G.planches(i0, L, { url: im }); out.plat = await E.mesure(plat, L); out.fin = await E.mesure(fin, L); out.ecart = +fin.ecart.toFixed(1);
  window.__fin = fin; window.__cas = { i0, L, im }; out.alerteFin = alerte.splice(0).join();
  // La carte entière à plat, aussi fine que la photo (lecture habituelle)
  const g = await G.entiere(i0, im), t = i => [i.naturalWidth || i.width, i.naturalHeight || i.height]; out.entiere = [t(i0), t(g)];
  if (window.OffscreenCanvas === undefined) return out;
  // Un quart de tour par l'appli : la photo d'avant sert toujours. q : la même carte, dans la photo tournée
  const f2 = await CallItEmpreinte.quart(f, 1), im2 = R.aPlatFace(await E.ld(URL.createObjectURL(f2)), P.q.map(([x, y]) => [1 - y, x]), null, f2), i2 = await E.ld(im2), t2 = await G.planches(i2, await E.contours(im2), { url: im2 });
  out.tournee = await E.mesure(t2, await E.contours(im2)); out.tourneeEcart = await E.pareil(fin, t2);
  // Fichier disparu : la photo gardée par l'appli. Puis une autre photo rangée par erreur : jamais utilisée
  const r = (await R.finesse(im)).r, garde = P.c.toDataURL('image/jpeg', 0.95); alerte.length = 0;
  R.noteFin(im, { f: new Blob(['x']), src: garde, q: P.q, r }); out.disparu = await E.mesure(await G.planches(i0, L, { url: im }), L);
  const autre = E.photo({ graine: 99, deg: -3 }); R.noteFin(im, { f: await E.fichier(autre.c), q: autre.q, r }); const faux = await G.planches(i0, L, { url: im }); out.autre = await E.pareil(plat, faux); out.alerteAutre = alerte.splice(0).length;
  R.noteFin(im, { f, q: P.q.map((_, i) => P.q[(i + 2) % 4]), r }); out.envers = await E.pareil(plat, await G.planches(i0, L, { url: im })); R.noteFin(im, { f, q: P.q, r });
  // Un zoom sur les traits fins (photo 2 fois plus fine), rangé comme au Scanner : image réduite à 2 000 px, son fichier à côté
  const Z = E.photo({ W: 6000, H: 8000, cw: 5000, deg: 0, fin: 4 }), zx = 0.45, zy = 0.62, zw = 0.5, zh = 0.3, cw = 5000, ch = cw * 88 / 63, c = E.toile(zw * cw, zh * ch); c.getContext('2d').drawImage(Z.c, 500 + zx * cw, (8000 - ch) / 2 + zy * ch, zw * cw, zh * ch, 0, 0, c.width, c.height);
  const fz = await E.fichier(c), k = 2000 / Math.max(c.width, c.height), p = E.toile(c.width * k, c.height * k); p.getContext('2d').drawImage(c, 0, 0, p.width, p.height); const uz = p.toDataURL('image/jpeg', 0.9); R.vientDe(uz, fz);
  const lp = (L[3] - L[0]) / 100 * i0.naturalWidth, hp = (L[7] - L[4]) / 100 * i0.naturalHeight, s = p.width / zw / lp, h = [s, 0, -zx * p.width / zw, 0, p.height / zh / hp, -zy * p.height / zh, 0, 0, 1];
  const petit = E.photo({ W: 1200, H: 1600, cw: 1000, deg: 2, fin: 0.8 }), fp = await E.fichier(petit.c), ip = R.aPlatFace(await E.ld(URL.createObjectURL(fp)), petit.q, null, fp), jp = await E.ld(ip), Lp = await E.contours(ip), kp = (Lp[3] - Lp[0]) / 100 * jp.naturalWidth / lp, hz = [h[0] / kp, 0, h[2], 0, h[4] / kp, h[5], 0, 0, 1];
  out.sansZoom = await E.mesure(await G.planches(jp, Lp, { url: ip }), Lp, { fin: 0.8, cw: 1000 }); out.zoom = await E.mesure(await G.planches(jp, Lp, { url: ip, zooms: [{ url: uz, h: hz, box: [zx * 100, zy * 100, zw * 100, zh * 100] }] }), Lp, { fin: 0.8, cw: 1000 });
  // Photo pleine de grain : la demande reste sous la limite du relais (6 millions de signes en tout)
  const B = E.photo({ grain: 150 }), fb = await E.fichier(B.c), ib = R.aPlatFace(await E.ld(URL.createObjectURL(fb)), B.q, null, fb); out.poids = [fin, await G.planches(await E.ld(ib), await E.contours(ib), { url: ib })].map(E.poids); out.alertes = alerte;
  return out;
});
const [a, b] = await Promise.all([ouvrir(), ouvrir(() => { Object.defineProperty(window, 'OffscreenCanvas', { value: undefined }); })]), [r, v] = await Promise.all([suite(a), suite(b)]);
// Les deux pages rendent les mêmes images : la 2e est relue dans la 1re
const page = await b.evaluate(() => ({ images: window.__fin.images })), memes = await a.evaluate(async p => window.__e.pareil(window.__fin, p), page);
const ok = m => m.ecart < 0.15 && m.vues >= 5, dit = JSON.stringify;
cas.push(['grande photo : 4 blocs, chaque croix à sa place (0,15 % près), sur la carte à plat comme sur les gros plans (' + dit([r.plat, r.fin]) + ')', ok(r.plat) && ok(r.fin) && r.fin.blocs === 4 && r.plat.blocs === 4]);
cas.push([`traits très fins : ${r.plat.traits} % du contraste sur la carte à plat, ${r.fin.traits} % sur les gros plans${r.alerteFin ? ', ALERTE ' + r.alerteFin : ''}`, r.fin.traits > 60 && r.fin.traits > 1.5 * r.plat.traits && !r.alerteFin]);
cas.push(['photo tournée d\'un quart de tour par l\'appli : mêmes images (écart ' + r.tourneeEcart + ' ; ' + dit(r.tournee) + ')', ok(r.tournee) && r.tournee.traits > 60 && r.tourneeEcart < 3]);
cas.push(['fichier disparu : la photo gardée par l\'appli sert à sa place (' + dit(r.disparu) + ')', ok(r.disparu) && r.disparu.traits > 60]);
cas.push([`photo d'une autre carte, ou carte à l'envers : écartée, les gros plans viennent de la carte à plat (écarts ${r.autre} et ${r.envers})`, r.autre === 0 && r.envers === 0 && r.alerteAutre === 1]);
cas.push(['zoom ajouté : à sa place, avec la finesse de sa photo (' + dit([r.sansZoom, r.zoom]) + ')', ok(r.zoom) && r.zoom.traits > 60 && r.zoom.traits > 2 * r.sansZoom.traits]);
cas.push(['lecture habituelle : la même carte à plat, plus fine (' + dit(r.entiere) + ')', r.entiere[1][0] > r.entiere[0][0] * 1.4 && r.entiere[1][0] <= 3136 && Math.abs(r.entiere[1][0] / r.entiere[1][1] - r.entiere[0][0] / r.entiere[0][1]) < 0.002]);
cas.push(['sans Worker : les mêmes images, calculées dans la page (écart ' + memes + ')', memes < 0.6 && ok(v.fin) && v.fin.traits > 60]);
cas.push(['poids d\'une demande : ' + r.poids.map(n => (n / 1e6).toFixed(1)).join(' et ') + ' millions de signes (photo pleine de grain), 5,5 au plus', r.poids.every(n => n <= 5.5e6)]);
let rate = 0; for (const [nom, bon] of cas) { console.log((bon ? 'OK   ' : 'RATÉ ') + nom); if (!bon) rate++; }
await nav.close(); srv.close();
if (rate) { console.error(`\n${rate} cas ratés`); process.exit(1); }
