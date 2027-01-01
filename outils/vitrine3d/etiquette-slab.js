/* L'étiquette et la gravure du slab CallIt!, communes à la vitrine (rendu-src.js) et à la salle 3D (src/salle.js, qui en a une copie). */
// Étiquette du slab CallIt! (28/12/2026, dessin choisi) : faux QR code à gauche (décor, il ne mène nulle part), nom et set,
// les 4 notes si elles sont remplies, la note en grand à droite. CallIt! est gravé en bas du boîtier.
// Écriture toute blanche sur le noir et le vert sombre, toute noire sur le doré (plus proposé depuis le 29/12/2026).
const TEINTES_ETIQUETTE = { blanc: ['#f7f7f4', '#16161a'], noir: ['#121214', '#ffffff'], or: ['#c9a24a', '#000000'], vert: ['#0d4431', '#ffffff'] };
// 19 carreaux de côté : un vrai QR code en a au moins 21, celui-ci ne peut donc pas être lu ; dessin propre à chaque carte
function fauxQr(g, graine, x, y, cote, encre) {
  const N = 19, u = cote / N; let s = 7; for (const l of graine) s = (s * 31 + l.charCodeAt(0)) % 2147483646 + 1; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) R();
  g.fillStyle = encre; const carre = (i, j, n = 1) => g.fillRect(x + i * u, y + j * u, n * u + .2, n * u + .2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = R() < .5; if ((i < 8 && j < 8) || (i > 10 && j < 8) || (i < 8 && j > 10)) continue; if (p) carre(i, j); }
  for (const [a, b] of [[0, 0], [12, 0], [0, 12]]) { for (let k = 0; k < 6; k++) { carre(a + k, b); carre(a + 6, b + k); carre(a + 1 + k, b + 6); carre(a, b + 1 + k); } carre(a + 2, b + 2, 3); }
}
export function dessinerEtiquette({ etq, note, sous, est }, teinte, cadre) {
  const E = etq || {}, c = document.createElement('canvas'); c.width = 1280; c.height = 320; const g = c.getContext('2d'); g.scale(2, 2);
  const [fond, encre] = TEINTES_ETIQUETTE[teinte] || TEINTES_ETIQUETTE.blanc, X = 162;
  g.fillStyle = fond; g.fillRect(0, 0, 640, 160);
  if (teinte === 'or') { const lg = g.createLinearGradient(0, 0, 640, 160); lg.addColorStop(0, 'rgba(255,240,190,.5)'); lg.addColorStop(.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(90,60,10,.28)'); g.fillStyle = lg; g.fillRect(0, 0, 640, 160); }
  // le trait vert de la première étiquette, même épaisseur et mêmes verts, sans toucher les bords (29/12/2026) ; le reste est réduit juste au-dessus
  const vif = teinte === 'noir' || teinte === 'vert' ? '#4cc98a' : '#2f9e6a', [mx, my, k, ty] = cadre ? [26, 22, .87, 140] : [18, 14, .9, 139], D = 18 + (640 - 2 * mx) / k;
  g.fillStyle = vif; if (cadre) { g.fillRect(14, ty, 612, 6); g.strokeStyle = teinte === 'noir' || teinte === 'vert' ? '#ffffff' : '#1d1d22'; g.lineWidth = 6; g.strokeRect(8, 8, 624, 144); } else g.fillRect(18, ty, 604, 6);
  g.translate(mx, my); g.scale(k, k); g.translate(-18, -18);
  fauxQr(g, [E.nom, E.set, E.num].join('|'), 18, 18, 124, encre);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = encre; let fin = D;
  if (note) { // calée sur la hauteur réelle des chiffres
    const pol = px => { g.font = `700 ${px}px Fraunces, Georgia, serif`; const m = g.measureText(note); return { m, l: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent }; };
    const r = pol(100), q = pol(100 * Math.min(124 / r.h, 180 / r.l)); g.fillText(note, D - q.l + q.m.actualBoundingBoxLeft, 80 + (q.m.actualBoundingBoxAscent - q.m.actualBoundingBoxDescent) / 2); fin = D - q.l - 24;
  }
  const L = fin - X, ligne = (t, poids, px, min, y) => { if (!t) return; let f = px; do g.font = `${poids} ${f}px Fraunces, Georgia, serif`; while (g.measureText(t).width > L && --f >= min); g.fillText(t, X, y, L); };
  if (sous && sous.length) {
    ligne(E.nom, 700, 42, 20, 54); ligne(est ? [E.num, est].filter(Boolean).join(', ') : [E.set, E.num].filter(Boolean).join(' '), 500, 21, 15, 84);
    let f = 16; const larg = () => { g.font = `500 ${f}px Fraunces, Georgia, serif`; return sous.map(x => g.measureText(x[0]).width); }; let l = larg(); const tot = () => l.reduce((a, v) => a + v, 0);
    while (tot() + 10 * (sous.length - 1) > L && f > 11) { f -= .5; l = larg(); }
    const esp = sous.length > 1 ? Math.max(6, Math.min(26, (L - tot()) / (sous.length - 1))) : 0; let x = X;
    sous.forEach(([nom, n], i) => { g.font = '700 25px Fraunces, Georgia, serif'; g.fillText(n, x, 121); g.font = `500 ${f}px Fraunces, Georgia, serif`; g.fillText(nom, x, 141); x += l[i] + esp; });
  } else if (!note) { // aucune note : le nom prend toute la place, le numéro va au bout de la ligne
    ligne(E.nom, 700, 64, 24, 86); g.font = '500 26px Fraunces, Georgia, serif'; const n = E.num ? g.measureText(E.num).width : 0; g.textAlign = 'right'; g.fillText(E.num || '', fin, 128); g.textAlign = 'left';
    const t = [E.set, E.annee].filter(Boolean).join(' '), l = L - n - 16; let f = 26; while (g.measureText(t).width > l && f > 15) g.font = `500 ${--f}px Fraunces, Georgia, serif`; g.fillText(t, X, 128, l);
  } else { ligne(E.nom, 700, 42, 20, 68); ligne([E.set, E.annee].filter(Boolean).join(' '), 500, 22, 15, 101); ligne([E.num, est].filter(Boolean).join(', '), 500, 22, 15, 130); }
  return c;
}
// CallIt! gravé en bas du boîtier
export function dessinerGravure() {
  const c = document.createElement('canvas'); c.width = 760; c.height = 190; const g = c.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
  g.font = '700 150px Fraunces, Georgia, serif'; const a = g.measureText('Call').width, m = g.measureText('CallIt!'), x = 380 - (a + g.measureText('It!').width) / 2, y = 95 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; // centré sur la hauteur réelle des lettres
  g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('Call', x, y); g.fillStyle = '#5fe3a1'; g.fillText('It!', x + a, y); return c;
}
