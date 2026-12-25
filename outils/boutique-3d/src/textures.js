// Matières dessinées : parquet, enduit, chêne, panneau perforé, noyer en lames, pierre. Toujours les mêmes d'une visite à l'autre.
import * as THREE from 'three';
import { MATIERES } from './scene.js';
let graine = 7; const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
const entre = (a, b) => a + alea() * (b - a);
const vers = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055));
const teinte = (m, k = 1, chaud = 0) => { const [r, g, b] = MATIERES[m]; return `rgb(${vers(Math.min(1, r * k * (1 + chaud)))},${vers(Math.min(1, g * k))},${vers(Math.min(1, b * k * (1 - chaud)))})`; };
function toile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return [c, c.getContext('2d')]; }
function matiere(c, lm, hm, rendu) { // lm × hm : taille réelle de l'image, en mètres
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / lm, 1 / hm); t.anisotropy = Math.min(8, rendu.capabilities.getMaxAnisotropy()); return t;
}
// veines du bois : longs traits fins et un peu ondulés, dans le sens de la hauteur
function veines(x, x0, y0, l, h, n, sombre, clair) {
  x.save(); x.beginPath(); x.rect(x0, y0, l, h); x.clip();
  for (let i = 0; i < n; i++) {
    const a = x0 + alea() * l, o = entre(-1, 1) * l * .05, k = alea(); x.globalAlpha = entre(.03, .13); x.strokeStyle = k < .7 ? sombre : clair; x.lineWidth = entre(.5, 2.4);
    x.beginPath(); x.moveTo(a, y0 - 4); x.bezierCurveTo(a + o, y0 + h * .3, a - o * 1.4, y0 + h * .7, a + o * .4, y0 + h + 4); x.stroke();
  }
  x.restore();
}
export function parquet(rendu) {
  const [c, x] = toile(1024, 1024), N = 12, lp = 1024 / N; // lames de 14 cm, dans la profondeur ; image de 1,68 × 3,2 m
  for (let i = 0; i < N; i++) {
    const coupe = [entre(.05, .45), entre(.55, .95)].map(v => v * 1024), bouts = [[coupe[1] - 1024, coupe[0]], [coupe[0], coupe[1]], [coupe[1], coupe[0] + 1024]];
    const tons = [entre(.80, 1.16), entre(.80, 1.16)];
    bouts.forEach(([a, b], j) => {
      const t = tons[j % 2 ? 1 : 0]; x.fillStyle = teinte('sol', t, (t - 1) * .18); x.fillRect(i * lp, a, lp, b - a); const g0 = graine; graine = 1000 + i * 31 + (j % 2) * 7;
      veines(x, i * lp, a, lp, b - a, 26, '#3a2413', '#e9c79a'); graine = g0; x.globalAlpha = 1;
      x.fillStyle = 'rgba(28,17,9,.55)'; x.fillRect(i * lp, a, lp, 1.5); x.fillStyle = 'rgba(255,226,186,.10)'; x.fillRect(i * lp, a + 1.5, lp, 1.5);
    });
    x.fillStyle = 'rgba(28,17,9,.6)'; x.fillRect(i * lp - .8, 0, 1.6, 1024); x.fillStyle = 'rgba(255,226,186,.09)'; x.fillRect(i * lp + 1, 0, 1.4, 1024);
  }
  return matiere(c, 1.68, 3.2, rendu);
}
export function enduit(rendu) {
  const [c, x] = toile(512, 512); x.fillStyle = teinte('mur'); x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) { const a = alea() * 512, b = alea() * 512, r = entre(30, 110), s = alea() < .5; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { const X = a + dx, Y = b + dy; if (X < -r || X > 512 + r || Y < -r || Y > 512 + r) continue; const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, s ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.05)'); g.addColorStop(1, s ? 'rgba(255,255,255,0)' : 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, 2 * r, 2 * r); } }
  const d = x.getImageData(0, 0, 512, 512), p = d.data; for (let i = 0; i < p.length; i += 4) { const k = (alea() - .5) * 7; p[i] += k; p[i + 1] += k; p[i + 2] += k; } x.putImageData(d, 0, 0);
  return matiere(c, 1.6, 1.6, rendu);
}
export function chene(rendu) { // veines dans le sens de la longueur (axe horizontal de l'image)
  const [c, x] = toile(1024, 256); x.fillStyle = teinte('planche'); x.fillRect(0, 0, 1024, 256); x.save(); x.translate(1024, 0); x.rotate(Math.PI / 2);
  veines(x, 0, 0, 256, 1024, 190, '#5a3a1c', '#f3dcb6'); x.restore();
  return matiere(c, 1.24, .42, rendu);
}
export function perfore(rendu) { // un trou tous les 5 cm
  const [c, x] = toile(512, 512); x.fillStyle = teinte('perfore'); x.fillRect(0, 0, 512, 512); veines(x, 0, 0, 512, 512, 120, '#6b4a26', '#f0d9b2'); x.globalAlpha = 1;
  const pas = 512 / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const X = (i + .5) * pas, Y = (j + .5) * pas; x.fillStyle = 'rgba(255,236,204,.5)'; x.beginPath(); x.arc(X, Y + 1.6, 6.6, 0, 7); x.fill(); x.fillStyle = '#2a1b0f'; x.beginPath(); x.arc(X, Y, 6, 0, 7); x.fill(); }
  return matiere(c, .4, .4, rendu);
}
export function lames(rendu) { // noyer : tasseaux verticaux de 4 cm
  const [c, x] = toile(512, 512), n = 8, l = 512 / n; x.fillStyle = '#0d0805'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) { const g = x.createLinearGradient(i * l, 0, i * l + l * .74, 0), k = entre(.85, 1.25); g.addColorStop(0, teinte('noyer', k * .55)); g.addColorStop(.12, teinte('noyer', k * 1.5)); g.addColorStop(.8, teinte('noyer', k * 1.25)); g.addColorStop(1, teinte('noyer', k * .5)); x.fillStyle = g; x.fillRect(i * l, 0, l * .74, 512); veines(x, i * l, 0, l * .74, 512, 14, '#120905', '#a9794c'); x.globalAlpha = 1; }
  return matiere(c, .32, .9, rendu);
}
export function pierre(rendu) {
  const [c, x] = toile(512, 512); x.fillStyle = teinte('pierre'); x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { const r = entre(.6, 4.5), k = alea(); x.fillStyle = k < .5 ? `rgba(210,205,190,${entre(.1, .4)})` : k < .8 ? `rgba(120,140,128,${entre(.15, .45)})` : 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(alea() * 512, alea() * 512, r, r * entre(.5, 1), alea() * 3, 0, 7); x.fill(); }
  return matiere(c, .7, .7, rendu);
}
