// Les boutons se voient-ils, se lisent-ils, se touchent-ils ? Mesuré sur les pixels de l'écran affiché, nébuleuse et fond compris.
// Idées reprises du skill Impeccable (licence Apache 2.0), réglées pour CallIt! : IDENTITE.md, « Un bouton qui se voit ». Appelé par essai.mjs.
// À passer à page.evaluate : [photo de l'écran en base64, VISIBLES de regles.mjs]
export async function visibles([photo, { texte: TEXTE, forme: FORME, doigt: DOIGT }]) {
  const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + photo)).blob()), k = im.width / innerWidth;
  const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0);
  const px = c.getImageData(0, 0, im.width, im.height).data, lu = (x, y) => { x = Math.round(x * k); y = Math.round(y * k); if (x < 0 || y < 0 || x >= im.width || y >= im.height) return null; const i = (y * im.width + x) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const lum = q => { const [r, g, b] = q.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ecart = (a, b) => { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const milieu = l => { l = l.filter(Boolean).sort((a, b) => lum(a) - lum(b)); return l[l.length >> 1]; };
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const out = [];
  for (const e of document.querySelectorAll('button, a[href], [role=button], select, summary')) {
    const b = e.getBoundingClientRect(), s = getComputedStyle(e), mx = b.left + b.width / 2, my = b.top + b.height / 2;
    if (b.width < 8 || b.height < 8 || b.top < 2 || b.bottom > innerHeight - 2 || b.left < 2 || b.right > innerWidth - 2 || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const dessus = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t) || t.closest('label')?.contains(e)); }; if (!dessus(mx, my)) continue;
    const nom = (e.innerText || e.getAttribute('aria-label') || e.title || '').trim().replace(/\s+/g, ' ').slice(0, 40), ou = e.tagName.toLowerCase() + [...e.classList].slice(0, 2).map(x => '.' + x).join(''), dit = quoi => out.push({ ou, texte: nom, quoi, x: b.left, y: b.top, w: b.width, h: b.height });
    // Zone du doigt : jusqu'où l'appui compte encore (un ::before invisible qui l'agrandit est bien compté)
    const loin = (dx, dy) => { let n = 0; while (n < 30 && dessus(mx + dx * (n + 1), my + dy * (n + 1))) n++; return n; }, tw = Math.max(b.width, loin(-1, 0) + loin(1, 0) + 1), th = loin(0, -1) + loin(0, 1) + 1;
    const ligne = s.display === 'inline' && !!e.parentElement.innerText.replace(e.innerText, '').trim();
    if (!ligne && Math.min(tw, th) < DOIGT) dit(`se touche sur ${Math.round(tw)} × ${Math.round(th)} px : ${DOIGT} au moins`);
    if (e.matches(':disabled, [aria-disabled=true]') || b.height > 90 || e.querySelector('img, canvas, .cimg')) continue;
    // Dedans : juste à l'intérieur du bord ; dehors : juste à côté
    const bord = [], dedans = [], dehors = []; for (let i = 1; i < 12; i++) { const x = b.left + b.width * (.15 + .7 * i / 12); for (const [y, v] of [[b.top + 4, 1], [b.bottom - 4, -1]]) { dedans.push(lu(x, y)); dehors.push(lu(x, y - v * 8)); } bord.push(lu(x, b.top + .5), lu(x, b.bottom - .5)); }
    for (let i = 1; i < 24; i++) for (let j = 1; j < 8; j++) dedans.push(lu(b.left + b.width * i / 24, b.top + 2 + (b.height - 4) * j / 8));
    const fond = milieu(dedans), autour = milieu(dehors); if (!fond || !autour) continue;
    const mot = [...e.querySelectorAll('*'), e].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !x.closest('.sr') && x.checkVisibility({ checkOpacity: true })).sort((a, z) => z.textContent.length - a.textContent.length)[0];
    if (mot) { const t = getComputedStyle(mot), [r, g, bl, a] = rgb(t.color), q = [r, g, bl].map((v, i) => v * a / 255 + fond[i] * (1 - a / 255)), n = ecart(q, fond), grand = parseFloat(t.fontSize) >= 24 || parseFloat(t.fontSize) >= 18.6 && +t.fontWeight >= 700; if (n < (grand ? 3 : TEXTE) - .05) dit(`texte peu lisible, ${n.toFixed(1)} pour ${grand ? 3 : TEXTE}`); }
    const forme = Math.max(ecart(fond, autour), ecart(milieu(bord), autour)), aForme = e.matches('.btn, .chip, .iconbtn') && !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0;
    if (aForme && forme < FORME) dit(`se fond dans ce qui l'entoure, ${forme.toFixed(2)} pour ${FORME}`);
  }
  return out;
}
