/* CallIt! · « Remplacer la photo » : la photo d'origine remplace, au zoom, celle d'un lien déjà partagé. */
'use strict';

/* 01/01/2027 : « on peut pas remplacer la photo avec une de meilleure qualité et garder le défaut au même endroit ? » Les défauts et
   les avis sont placés en % de la photo du lien : la photo choisie est donc calée exactement sur elle, même cadrage, avant de partir
   comme version fine (app/lien-analyse.js, ctrFine). La photo que tout le monde voyait ne change pas.
   Seulement la même photo, en plus fin : une autre photo, même de la même carte, est refusée, car les avis ont été donnés sur celle-là.
   Le calage : la carte est trouvée dans la photo, puis des carreaux répartis sur la carte sont comparés aux deux images, du grossier
   au fin, et la perspective est recalculée. */
const nettePixels = (im, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; c.width = 1; return { o, w, h }; };
const netteVers = (H, x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };
// Perspective qui passe au plus près de tous les couples [u, v, X, Y] (moindres carrés, de 0 à 1)
function netteAjuste(l) {
  const M = Array.from({ length: 8 }, () => new Float64Array(9));
  for (const [u, v, X, Y] of l) for (const [r, b] of [[[u, v, 1, 0, 0, 0, -u * X, -v * X], X], [[0, 0, 0, u, v, 1, -u * Y, -v * Y], Y]]) for (let i = 0; i < 8; i++) { for (let j = 0; j < 8; j++) M[i][j] += r[i] * r[j]; M[i][8] += r[i] * b; }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; } }
  return [...M.map((r, i) => r[8] / r[i]), 1];
}
/* lien, photo : images ouvertes ; H : de la photo du lien (0 à 1) à la photo choisie (0 à 1). Rend { H, accord (ressemblance des
   carreaux, 1 = identiques), ecart (en % de la largeur) } ou null. */
async function netteCale(lien, photo, H) {
  const k = Math.min(1, Math.sqrt(6e6 / (photo.naturalWidth * photo.naturalHeight))), P = nettePixels(photo, Math.round(photo.naturalWidth * k), Math.round(photo.naturalHeight * k)); let accord = 0, ecart = 9;
  for (const [W, R, C] of [[240, 11, 14], [480, 5, 16], [960, 4, 20], [960, 2, 20]]) { // largeur de travail, recherche, demi-carreau
    await new Promise(r => setTimeout(r)); // l'écran reste vivant
    const B = nettePixels(lien, W, Math.round(W * lien.naturalHeight / lien.naturalWidth)), h = B.h, A = new Float32Array(W * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const [X, Y] = netteVers(H, (x + .5) / W, (y + .5) / h), a = X * P.w - .5, b = Y * P.h - .5, i = a | 0, j = b | 0; if (a < 0 || b < 0 || i >= P.w - 1 || j >= P.h - 1) continue; const u = a - i, v = b - j, q = j * P.w + i; A[y * W + x] = (P.o[q] * (1 - u) + P.o[q + 1] * u) * (1 - v) + (P.o[q + P.w] * (1 - u) + P.o[q + P.w + 1] * u) * v; }
    const pts = [], n = (2 * C + 1) ** 2;
    for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 7; gx++) {
      const m = C + R + 1, cx = Math.round(m + gx / 6 * (W - 1 - 2 * m)), cy = Math.round(m + gy / 8 * (h - 1 - 2 * m)); let sb = 0, sb2 = 0;
      for (let y = -C; y <= C; y++) for (let x = -C; x <= C; x++) { const b = B.o[(cy + y) * W + cx + x]; sb += b; sb2 += b * b; }
      const vb = sb2 - sb * sb / n; if (vb / n < 40) continue; // carreau uni : il ne dit rien
      const S = new Map(), note = (dx, dy) => { const q = dy * 99 + dx; if (S.has(q)) return S.get(q); let sa = 0, sa2 = 0, s = 0; for (let y = -C; y <= C; y++) for (let x = -C; x <= C; x++) { const a = A[(cy + y + dy) * W + cx + x + dx]; sa += a; sa2 += a * a; s += a * B.o[(cy + y) * W + cx + x]; } const va = sa2 - sa * sa / n, r = va > 0 ? (s - sa * sb / n) / Math.sqrt(va * vb) : 0; S.set(q, r); return r; };
      let best = -1, bx = 0, by = 0; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const r = note(dx, dy); if (r > best) { best = r; bx = dx; by = dy; } }
      if (Math.abs(bx) === R || Math.abs(by) === R) continue;
      const fin = (a, b, c) => { const d = a - 2 * b + c; return d < 0 ? Math.max(-.5, Math.min(.5, (a - c) / 2 / d)) : 0; }, dx = bx + fin(note(bx - 1, by), best, note(bx + 1, by)), dy = by + fin(note(bx, by - 1), best, note(bx, by + 1));
      pts.push([(cx + .5) / W, (cy + .5) / h, ...netteVers(H, (cx + .5 + dx) / W, (cy + .5 + dy) / h), best]);
    }
    let l = pts.filter(p => p[4] > .5); if (l.length < 12) return null; let H2 = netteAjuste(l); const err = p => { const [x, y] = netteVers(H2, p[0], p[1]); return Math.hypot((x - p[2]) * P.w, (y - p[3]) * P.h); };
    for (let t = 0; t < 2 && H2; t++) { const e = l.map(err).sort((a, b) => a - b), s = Math.max(.5, 2.5 * e[e.length >> 1]), m = l.filter(p => err(p) <= s); if (m.length < 12) break; l = m; H2 = netteAjuste(l); } if (!H2) return null;
    H = H2; const med = a => a.sort((x, y) => x - y)[a.length >> 1], large = Math.hypot(...[0, 1].map(i => (netteVers(H, 1, .5)[i] - netteVers(H, 0, .5)[i]) * (i ? P.h : P.w)));
    accord = med(pts.map(p => p[4])); ecart = med(l.map(err)) / large * 100;
  }
  return { H, accord, ecart };
}
const netteImage = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
/* La photo choisie, calée sur la face du lien à laquelle elle ressemble. Rend { face, lien, fine (la même, plus fine) } ou { non: pourquoi } */
async function netteCherche(l, marge, fichier) {
  const u = URL.createObjectURL(fichier);
  try {
    const photo = await netteImage(u), c = await CallItRedresse.carteDe(fichier, { vite: true }); if (!c || !c.ok) return { non: 'carte' };
    const { L } = CallItDefauts.surPhoto(marge ? 4 : 0), cadre = [[L[0], L[4]], [L[3], L[4]], [L[3], L[7]], [L[0], L[7]]], tours = [c.q, [2, 3, 0, 1].map(i => c.q[i])]; let m = null, vues = 0;
    for (const face of ['recto', 'verso']) {
      const d = await lienPhoto(l.code, face); if (!d) continue; vues++; const lien = await netteImage(d);
      for (const q of tours) { const r = await netteCale(lien, photo, netteAjuste(cadre.map((p, i) => [p[0] / 100, p[1] / 100, ...q[i]]))); if (r && (!m || r.accord > m.accord)) m = { ...r, face, d, lien }; if (m && m.accord > .95) break; }
      if (m && m.accord > .95) break;
    }
    if (!vues) return { non: 'reseau' }; if (!m || m.accord < .9 || m.ecart > .2) return { non: 'autre' };
    const [a, b] = [netteVers(m.H, 0, .5), netteVers(m.H, 1, .5)]; if (Math.hypot((b[0] - a[0]) * photo.naturalWidth, (b[1] - a[1]) * photo.naturalHeight) < m.lien.naturalWidth * 1.2) return { non: 'pareille' };
    CallItRedresse.noteFin(m.d, { f: fichier, src: null, q: [[0, 0], [1, 0], [1, 1], [0, 1]].map(p => netteVers(m.H, ...p)), r: [0, 0, 1, 1] });
    const F = await CallItGrosPlans.entiere(m.lien, m.d); if (F === m.lien) return { non: 'autre' }; // la lumière ou un reflet a changé : ce n'est pas cette photo-là
    return { ...m, fine: F, large: F.width };
  } finally { URL.revokeObjectURL(u); }
}
/* « Remplacer la photo », dans « Avis des visiteurs » : la photo choisie, puis le même endroit avant et après ; rien ne part avant « Remplacer ».
   vise : le défaut à montrer { f, x, y }, en % de la carte. */
function photoNette(l, marge, defauts, fini) {
  const e = document.createElement('input'); e.type = 'file'; e.accept = 'image/*';
  e.onchange = async () => {
    const f = e.files[0]; if (!f) return; const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d); d.addEventListener('close', () => d.remove());
    const pose = h => { d.innerHTML = `<form class="sheet-in ctr-avs" method="dialog"><b style="font-size:var(--t-l)">${F('Remplacer la photo')}</b>${h}</form>`; }, fermer = `<button class="btn" value="cancel">${tr('Fermer')}</button>`;
    pose(`<div class="small" role="status">${F('Je place ta photo exactement sur celle du lien…')}</div><div class="btns">${fermer}</div>`); d.showModal();
    const r = await netteCherche(l, marge, f).catch(() => ({ non: 'carte' })); if (!d.open) return;
    if (r.non) { pose(`<div>${F({ carte: 'Je ne trouve pas la carte sur cette photo. Choisis la photo d’origine, entière.', autre: 'Ce n’est pas la même photo que celle de l’analyse. Les avis ont été donnés sur celle-là : pour une autre photo, refais une analyse.', pareille: 'Cette photo n’est pas plus nette que celle du lien.', reseau: 'Lecture impossible. Vérifie ta connexion.' }[r.non])}</div><div class="btns">${fermer}</div>`); return; }
    const { pp } = CallItDefauts.surPhoto(marge ? 4 : 0), x = defauts.find(y => y.f === r.face) || { x: 5, y: 4 };
    pose(`<div class="nette"><figure><canvas></canvas><figcaption class="small">${F('Maintenant')}</figcaption></figure><figure><canvas></canvas><figcaption class="small">${F('Avec ta photo')}</figcaption></figure></div><div class="btns"><button class="btn" value="cancel">${tr('Annuler')}</button><button class="btn primary" type="button">${F('Remplacer')}</button></div>`);
    d.querySelectorAll('canvas').forEach((c, i) => {
      const im = i ? r.fine : r.lien, W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, s = W * .16, cx = pp(x.x) / 100 * W, cy = pp(x.y) / 100 * H, X = Math.max(0, Math.min(W - s, cx - s / 2)), Y = Math.max(0, Math.min(H - s, cy - s / 2)), g = c.getContext('2d');
      c.width = c.height = 480; g.imageSmoothingQuality = 'high'; g.drawImage(im, X, Y, s, s, 0, 0, 480, 480);
      if (x.id) for (const [coul, ep] of [['#fff', 9], ['#d23b3b', 4]]) { g.beginPath(); g.arc((cx - X) / s * 480, (cy - Y) / s * 480, 130, 0, 7); g.strokeStyle = coul; g.lineWidth = ep; g.stroke(); } // le défaut pointé, comme dans le gros plan
    });
    d.querySelector('.btn.primary').onclick = async ev => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = F('Envoi…');
      const j = await ctrFineJpeg(r.fine, 0, 0, r.fine.width, r.fine.height), ok = !!j && await ctrPhotoSure(j) && await netteEnvoi(l, r.face, j);
      if (ok) { toast(F('Photo remplacée')); d.close(); if (fini) fini(); } else { b.disabled = false; b.textContent = F('Remplacer'); toast(F('Envoi impossible, réessaie.')); }
    };
  };
  e.click();
}
const netteEnvoi = (l, face, b) => avisFetch(l, 'fine-' + face, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: b }).then(r => r.ok, () => false);
