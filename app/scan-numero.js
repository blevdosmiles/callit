/* CallIt! · Scan, 3 : le numéro, le code du set et le cadre de la carte. */
'use strict';

// Numéro « 102/193 » lu sur la photo qui correspond à cette carte (numéro et nombre de cartes du set)
function scanNumLu(c, text) {
  const t = norm(text || '');
  return [...t.matchAll(/\b([a-z]{0,3}\d{1,3}[a-z]?|\d{4})\s*\/\s*([a-z]{0,3}\d{1,3})\b/g)].some(m => c.numN === m[1].replace(/^0+(?=\d)/, '') && totN(c) === m[2].replace(/^0+(?=\d)/, '').replace(/\D/g, ''));
}
const CODE_ZONES = { ygo: [0.68, 0.79], op: [0.88, 1], mtg: [0.87, 1], pkm: [0.86, 1] };
// O/0, I/L/1, S/5, B/8, Z/2 se confondent à la lecture : on les écrit pareil des deux côtés
const codeNorm = x => String(x || '').toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/[^A-Z0-9]/g, '');
function codeMotif(c) {
  // Pokémon : « 4/102 » (le numéro et le total du set) ; les promos sans total (SWSH241) par leur numéro
  /* Gem Pack chinois (« 1405/07☆ », 15/12/2026) : le symbole de rareté est collé au numéro et se lit comme un chiffre
     (« 1405/074% ») ; pour ces numéros à 4 chiffres, rien n'est exigé après « /07 ». */
  /* Gem Pack (16/12/2026, vraies photos) : chiffres en italique, la barre se lit souvent « 7 » ou « 1 » et un espace se glisse
     au milieu (« 120170748 », « 26 06/074 ») ; seules les versions d'un même Pokémon sont comparées. */
  if (PKM && c.tot && /^\d{4}$/.test(String(c.num || ''))) { const n = String(c.num), b = totN(c); const re = new RegExp('(^|[^0-9])' + n.slice(0, 2) + ' ?' + n.slice(2) + ' ?[/17|] ?0?' + b); re.slash = true; return re; }
  /* Numéro à lettres et son total (26/12/2026), lettres écrites comme dans TS (S → 5). « H20/H32 » se lit souvent « H20/M32 »,
     « H1M32 » ou « H1 1/H3Z » : la suite doit commencer par la barre, ou ressembler à « H32 ». C'est le H qui sépare la version
     holo (H1/H32) de la normale (2/144), au même dessin. Pour RC, SV, TG et GG, les lettres et le numéro suffisent. */
  if (PKM && c.imp && totN(c)) { const m = /^(\D+)0*(\d+)$/.exec(c.numN), l = codeNorm(m[1]), re = new RegExp(l === 'H' ? '(^|[^A-Z0-9])H ?' + m[2].split('').join(' ?') + ' ?(/|[HMN1]{1,2}[13][2Z])' : '(^|[^A-Z0-9])' + l + '0*' + m[2] + '([^0-9]|$)'); re.slash = true; return re; }
  if (PKM && !SANS_TOTAL.has(c.set.id)) { const a = String(c.numN || ''), b = totN(c); if (/^\d+$/.test(a) && /^\d+$/.test(b)) { const re = new RegExp('(^|[^0-9])0*' + a + '/0*' + b + '([^0-9]|$)'); re.slash = true; return re; } }
  // Promo ou énergie (« SVP FR 134 », « M-P 110 ») : trois chiffres seuls, tels quels (« aL i 0 » se lisait 110, 25/12/2026)
  if (PKM && /^\d{3}$/.test(String(c.num || ''))) { const re = new RegExp('(^|[^0-9/])' + c.num + '([^0-9/]|$)'); re.slash = true; return re; }
  if (GAME === 'ygo') { const m = String(c.num).match(/^([A-Z0-9]+)-([A-Z]{0,2})(\d+)$/i); if (m) return new RegExp(codeNorm(m[1]) + '[A-Z0-9]{0,2}' + codeNorm(m[3])); }
  const k = codeNorm(c.num); return k.length >= 3 ? new RegExp(k) : null;
}
/* Carte « couchée » trouvée dans une photo en hauteur (pochette de classeur, 13/12/2026 : le haut de la pochette et le bas de
   l'illustration pris pour une carte couchée) : on garde ses bords gauche et droit et on la prolonge vers le bas au format
   d'une carte, un peu plus long (le haut de la pochette est au-dessus de la carte). Sinon le cadre tel quel. */
function debout(img, q) {
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, w = (x1 - x0) * W, h = (y1 - y0) * H;
  if (!(H > W && w > h)) return q;
  const hh = Math.min(1 - y0, w * 88 / 63 * 1.15 / H);
  return [[x0, y0], [x1, y0], [x1, y0 + hh], [x0, y0 + hh]];
}
/* Le numéro « 115/162 » d'une carte lu dans le texte T à une faute près ? Nombre de chiffres différents (ajout, oubli, chiffre
   changé) entre « 115/162 » et le passage de T qui lui ressemble le plus. 9 : pas de numéro à comparer. */
function presque(c, T) {
  const a = String(c.numN || ''), b = totN(c); if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) return 9;
  const P = a + '/' + b, n = P.length; let prev = new Array(n + 1).fill(0).map((_, j) => j), best = n;
  for (let i = 1; i <= T.length; i++) {
    const cur = [0]; // début libre dans T
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (T[i - 1] === P[j - 1] ? 0 : 1));
    if (cur[n] < best) best = cur[n]; prev = cur;
  }
  return best;
}
/* Numéro des Gem Pack chinoises (« 0803/07 » : Pokémon, version, volume), foncé et cerné de blanc (23/12/2026, vraies photos :
   lu 2 fois sur 4 dans une zone entière). On cherche la tache claire qui entoure le numéro, tout ce qui est autour
   devient blanc, son bord sombre est rogné, et elle est lue seule. Le numéro complet ne désigne qu'une carte, tous volumes
   confondus : la reconnaissance du dessin n'est pas nécessaire. Gardé s'il est lu 2 fois pareil, ou 3 fois si le dessin ne
   ressemble pas à ce Pokémon (im). Sans tache claire de la bonne forme (autres cartes), rien n'est lu. */
let gemParNum = null, gemBase = null; // gemBase : la liste de cartes dont vient gemParNum (elle change avec le jeu ou une mise à jour)
function gemCarte(t) {
  if (gemBase !== CARDS) gemBase = CARDS, gemParNum = new Map(CARDS.filter(c => c.tot && /^\d{4}$/.test(String(c.num || '')) && /^0?[1-9]$/.test(totN(c))).map(c => [c.num + '0' + (+totN(c)), c]));
  const m = String(t).replace(/\s+/g, '').match(/^(\d{4})[/17]?(0\d)$/); return m ? gemParNum.get(m[1] + m[2]) || null : null;
}
/* parmi (28/12/2026) : ces cartes-là au lieu des Gem Pack. Sur les cartes récentes sans bordure, le numéro est écrit pareil, foncé
   cerné de blanc (Mew-ex 30 ans « 152/128 », net sur une vraie photo mais jamais lu dans une zone entière). Numéro ET total
   doivent être ceux d'une seule de ces cartes. Sert quand la carte a été cadrée par la personne (file.callitQ). */
async function scanGem(file, im, worker, parmi) {
  const carteDe = !parmi ? gemCarte : t => { const x = String(t).replace(/\s+/g, '').match(/^0*(\d{1,3})\/0*(\d{2,3})$/), ok = x ? parmi.filter(c => String(c.numN) === x[1] && totN(c) === x[2]) : []; return ok.length === 1 ? ok[0] : null; };
  if (!PKM || !window.CallItRedresse || !file) return null;
  // Dessin net d'une autre carte, aucune Gem ressemblante : rien à chercher (la place est laissée à la lecture de son numéro)
  if (!parmi && im && im.sure && im.best < DESSIN_NET && !im.list.slice(0, 12).some(x => x.c.tot && /^\d{4}$/.test(String(x.c.num || '')))) return null;
  const card = await carteDroite(file); if (!card) return null; // déjà redressée pour les autres lectures
  const vu = await numeroVu(file); if (vu && (parmi || vu.p >= NUM_NET)) { const xs = (parmi || CARDS.filter(c => c.tot && /^\d{4}$/.test(String(c.num || '')))).filter(c => aNumero(c, vu)); if (xs.length === 1) return xs[0]; }
  const W = card.naturalWidth, H = card.naturalHeight, cw = Math.round(0.36 * W), ch = Math.round(0.1 * H), n = cw * ch;
  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const g = toile(cw, ch).getContext('2d', { willReadFrequently: true }); g.drawImage(card, 0.1 * W, 0.885 * H, cw, ch, 0, 0, cw, ch);
  const px = g.getImageData(0, 0, cw, ch).data, L = new Uint8Array(n), I = new Float64Array((cw + 1) * (ch + 1));
  for (let y = 0; y < ch; y++) for (let x = 0, s = 0; x < cw; x++) { const i = y * cw + x; L[i] = Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); s += L[i]; I[(y + 1) * (cw + 1) + x + 1] = I[y * (cw + 1) + x + 1] + s; }
  // Taches plus claires que leur voisinage (k fois la moyenne), de la forme du numéro
  const r = Math.round(W * 0.022), taches = [];
  for (const k of [1.15, 1, 1.35]) {
    const B = new Uint8Array(n), S = new Int32Array(n); let id = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const a = Math.max(0, x - r), b = Math.min(cw, x + r + 1), d = Math.max(0, y - r) * (cw + 1), e = Math.min(ch, y + r + 1) * (cw + 1);
      B[y * cw + x] = L[y * cw + x] > (I[e + b] - I[d + b] - I[e + a] + I[d + a]) / ((b - a) * ((e - d) / (cw + 1))) * k + 2 ? 1 : 0;
    }
    for (let i = 0; i < n; i++) if (B[i] && !S[i]) {
      id++; S[i] = id; const pile = [i]; let x0 = cw, x1 = 0, y0 = ch, y1 = 0;
      while (pile.length) {
        const j = pile.pop(), x = j % cw, y = (j - x) / cw; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (let v = Math.max(0, y - 1); v <= Math.min(ch - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(cw - 1, x + 1); u++) { const t = v * cw + u; if (B[t] && !S[t]) { S[t] = id; pile.push(t); } }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (bw > 0.085 * W && bw < 0.15 * W && bh > 0.014 * H && bh < 0.034 * H && bw / bh > 3) taches.push({ S, id, x0, y0, bw, bh });
    }
  }
  if (!taches.length) return null;
  // La tache seule sur fond blanc, bord rogné de « rogne » pixels, agrandie à 56 px de haut (penchee : chiffres redressés)
  const image = ({ S, id, x0, y0, bw, bh }, rogne, penchee) => {
    const w = bw + 2, h = bh + 2; let M = new Uint8Array(w * h); const pile = [0]; M[0] = 1;
    while (pile.length) {
      const j = pile.pop(), x = j % w, y = (j - x) / w;
      for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (u < 0 || v < 0 || u >= w || v >= h || M[v * w + u] || (u && v && u <= bw && v <= bh && S[(y0 + v - 1) * cw + x0 + u - 1] === id)) continue;
        M[v * w + u] = 1; pile.push(v * w + u);
      }
    }
    for (let e = 0; e < rogne; e++) { const N = M.slice(); for (let y = 1; y <= bh; y++) for (let x = 1; x <= bw; x++) { const i = y * w + x; if (M[i - 1] || M[i + 1] || M[i - w] || M[i + w]) N[i] = 1; } M = N; }
    const val = i => L[(y0 + (i / w | 0) - 1) * cw + x0 + i % w - 1], vs = []; for (let i = 0; i < M.length; i++) if (!M[i]) vs.push(val(i));
    if (!vs.length) return null; vs.sort((a, b) => a - b);
    const lo = vs[vs.length * 0.04 | 0], hi = Math.max(lo + 1, vs[vs.length * 0.7 | 0]), c = toile(w, h), cg = c.getContext('2d'), D = cg.createImageData(w, h);
    for (let i = 0; i < M.length; i++) { const v = M[i] ? 255 : Math.max(0, Math.min(255, (val(i) - lo) * 255 / (hi - lo))); D.data.set([v, v, v, 255], i * 4); }
    cg.putImageData(D, 0, 0);
    const z = 56 / h, o = toile(Math.round(w * z) + 60, 96), og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, 96); og.imageSmoothingQuality = 'high';
    og.setTransform(z, 0, penchee ? 0.2 * z : 0, z, penchee ? 20 - 5.6 : 20, 20); og.drawImage(c, 0, 0); return o;
  };
  const lire = await lecteurDe(worker), vivant = scanVivant(), voix = new Map(), pix = Math.round(W / 280);
  const proche = c => !!(im && im.list && im.list.some(x => x.c.set === c.set && String(x.c.num).slice(0, 2) === String(c.num).slice(0, 2)));
  let bon = null;
  try {
    for (const [rogne, penchee] of [[pix, 0], [pix, 1], [Math.round(pix * 0.6), 0], [0, 0]]) {
      if (!voix.size && penchee === 0 && rogne < pix) break; // rien lu deux fois de suite : ce n'est pas une Gem lisible
      if (!vivant()) break;
      for (const lu of await Promise.all(taches.map(t => { const o = image(t, rogne, penchee); return o ? lire(o, '7', '0123456789/', vivant) : ''; }))) { const c = carteDe(lu); if (c) voix.set(c, (voix.get(c) || 0) + 1); }
      // deux numéros différents lus : le plus lu, seulement s'il a au moins deux voix d'avance
      const xs = [...voix].sort((a, b) => b[1] - a[1]);
      if (xs.length && xs[0][1] >= (proche(xs[0][0]) ? 2 : 3) && (!xs[1] || xs[0][1] - xs[1][1] >= 2)) { bon = xs[0][0]; break; }
    }
  } catch (e) { bon = null; }
  return bon;
}
/* Cartes internationales depuis Écarlate et Violet : un petit cadre noir en bas à gauche porte le code du set et la langue en
   blanc (« CRI FR »), toujours au même endroit. La lecture du coin en gris clair le perd souvent (texte blanc sur noir dans une
   bande claire) : on cherche le cadre lui-même, puis on le lit seul, en négatif. card : la carte redressée. Le code doit exister
   dans CODES_INT, sinon rien. Rend { code, l } (l vide si la langue n'est pas lue) ou null. (25/12/2026) */
async function scanBoite(card, lire) {
  if (!PKM || !card) return null;
  const W = card.naturalWidth, H = card.naturalHeight, x0 = 0.045 * W, y0 = 0.915 * H, sw = 0.19 * W, sh = 0.07 * H, k = 520 / sw;
  const c = document.createElement('canvas'); c.width = 520; c.height = Math.round(sh * k);
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(card, x0, y0, sw, sh, 0, 0, c.width, c.height);
  const cw = c.width, ch = c.height, px = g.getImageData(0, 0, cw, ch).data, n = cw * ch, L = new Uint8Array(n);
  for (let i = 0; i < n; i++) L[i] = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  // Le cadre : une tache foncée de la bonne taille (environ 0,065 de la largeur de la carte) et de la bonne forme
  const attendu = 0.062 * W * k, boites = [], file = new Int32Array(n);
  for (const s of [70, 95, 120, 145]) {
    const vu = new Uint8Array(n);
    for (let d = 0; d < n; d++) {
      if (vu[d] || L[d] > s) continue;
      let a = 0, b = 0, xa = cw, xb = 0, ya = ch, yb = 0; file[b++] = d; vu[d] = 1;
      while (a < b) {
        const i = file[a++], x = i % cw, y = (i / cw) | 0; if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y;
        if (x && !vu[i - 1] && L[i - 1] <= s) { vu[i - 1] = 1; file[b++] = i - 1; }
        if (x < cw - 1 && !vu[i + 1] && L[i + 1] <= s) { vu[i + 1] = 1; file[b++] = i + 1; }
        if (y && !vu[i - cw] && L[i - cw] <= s) { vu[i - cw] = 1; file[b++] = i - cw; }
        if (y < ch - 1 && !vu[i + cw] && L[i + cw] <= s) { vu[i + cw] = 1; file[b++] = i + cw; }
      }
      const bw = xb - xa + 1, bh = yb - ya + 1;
      if (bw < attendu * 0.75 || bw > attendu * 1.3 || bw / bh < 1.35 || bw / bh > 2.4 || b < bw * bh * 0.35) continue;
      if (!boites.some(o => Math.abs(o[0] - xa) + Math.abs(o[1] - ya) + Math.abs(o[2] - bw) + Math.abs(o[3] - bh) < 10)) boites.push([xa, ya, bw, bh]);
    }
  }
  let code = '', l = '', fois = 0;
  // Lettres prises l'une pour l'autre dans ce petit cadre (« JIG » pour JTG, « SYP » pour SVP) : aucun code ne se confond avec un autre
  const connus = [...new Set(Object.values(CODES_INT))], pareil = x => x.replace(/0/g, 'O').replace(/[1T]/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/Y/g, 'V');
  try {
    const essais = boites.slice(0, 3).flatMap(b => [[b, 0.07, '7'], [b, 0.03, '7'], [b, 0.07, '6']]), vivant = scanVivant();
    await lireEnOrdre(essais.length, lire.n, (i, utile) => {
      const [[xa, ya, bw, bh], m, psm] = essais[i];
      const z = document.createElement('canvas'), zh = 110, ih = bh * (1 - 2 * m), iw = bw - 2 * m * bh, zw = Math.round(zh * iw / ih); z.width = zw + 60; z.height = zh + 60;
      const h = z.getContext('2d'); h.fillStyle = '#fff'; h.fillRect(0, 0, z.width, z.height); h.imageSmoothingQuality = 'high';
      h.filter = 'grayscale(1) invert(1) contrast(1.5)'; h.drawImage(card, x0 + (xa + m * bh) / k, y0 + (ya + m * bh) / k, iw / k, ih / k, 30, 30, zw, zh); h.filter = 'none';
      return lire(z, psm, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', () => utile() && vivant());
    }, lu => {
      const t = lu.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const ok = connus.filter(x => pareil(t).startsWith(pareil(x)) || pareil(t.slice(1)).startsWith(pareil(x)));
      if (ok.length !== 1 || (code && ok[0] !== code)) return false;
      code = ok[0];
      // La langue, plus petite, perd souvent sa première lettre : « N » seul = EN, « R » seul = FR ; les autres sont lues en entier
      const r = t.slice(t.length > code.length && pareil(t[0]) !== pareil(code[0]) ? code.length + 1 : code.length);
      l = /^(EN|FR|DE|IT|ES|PT)$/.test(r) ? r.toLowerCase() : r === 'N' ? 'en' : /^RR?$/.test(r) ? 'fr' : '';
      return !!l || ++fois >= 4;
    }, vivant);
  } catch (e) { /* rien lu */ }
  return code ? { code, l } : null;
}
// La carte de la photo remise droite, pour lire son petit texte du bas ; redressée une seule fois par photo (30/12/2026), sauf
// si la personne vient de la cadrer (callitQ)
const DROITES = new WeakMap();
function carteDroite(file, souple) {
  const vu = DROITES.get(file) || [], x = vu.find(v => v.souple === !!souple && v.q === file.callitQ); if (x) return x.p;
  const p = redresserCarte(file, souple); DROITES.set(file, [...vu.filter(v => v.q === file.callitQ), { souple: !!souple, q: file.callitQ, p }]);
  return p;
}
async function redresserCarte(file, souple) {
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const R = window.CallItRedresse; if (!R) return null;
  // Outil commun (redresse.js carteDe) : coins validés au calage (file.callitQ), sinon contour et sens trouvés une seule fois par photo
  try {
    // Carte reconnue à son image (signature.js), même de peu : ses 4 coins sont déjà trouvés, on ne la cherche pas une deuxième fois
    const v = window.CallItSignature ? await CallItSignature.coins(file) : null; if (v) return await ld(R.warp(await R.enImage(file), v, 0, 1400));
    const c = await R.carteDe(file); let q = c.ok ? c.q : null;
    if (!q && souple) { const f = R.reperer(c.im); if (f.ok) q = debout(c.im, f.q); }
    return q ? await ld(R.warp(c.im, q, 0, 1400)) : null;
  } catch (e) { return null; }
}
// Le petit cadre « CRI FR » de cette photo, lu une seule fois par photo
const CADRES = new WeakMap(), CADRES_LUS = new WeakMap();
function scanCadre(file, card, lire) {
  if (!CADRES.has(file)) {
    const vivant = scanVivant(), p = (async () => { try { return await scanBoite(card || await carteDroite(file), lire || await lecteurDe()); } catch (e) { return null; } })();
    // CADRES_LUS : la réponse, pour langueCadre ; un scan arrêté en route ne garde rien
    CADRES.set(file, p); p.then(r => { if (r || vivant()) CADRES_LUS.set(file, r); else CADRES.delete(file); });
  }
  return CADRES.get(file);
}
// La langue du cadre, si le cadre est bien celui du set de cette carte
const langueCadre = (c, file) => { const x = c && CADRES_LUS.get(file); return x && x.l && c.set.reg === 'en' && codeImprime(c.set) === x.code ? x.l : ''; };
/* Le numéro lu sans rien supposer de la carte (30/12/2026). scanCode ne compare le numéro qu'aux cartes déjà proposées par le
   dessin ; sur une dorée brillante, la bonne n'y est pas, et « 130/094 », bien lisible, ne servait à rien. Le coin bas gauche
   est agrandi et lu jusqu'à cinq fois (canal clair, canal foncé, gris ; deux tailles), puis cherché dans toute la base. La barre
   se lit souvent « 7 » ou « 1 » (« 1307094 ») : admis seulement entre deux groupes de trois chiffres. Renvoie null, ou
   { num, cartes, fois, code } : les cartes qui portent ce numéro, le nombre de lectures d'accord, et si le code de leur set
   (« PFL ») est lu à côté. Deux numéros à égalité : rien. */
/* Le numéro lu par le petit modèle fait pour lui (signature.js numero, 01/01/2027), une seule fois par photo. p : sa
   probabilité. À partir de NUM_NET il se cherche dans toute la base ; moins sûr (0,4), il ne sert qu'entre des cartes déjà ressemblantes. */
const NUM_NET = 0.9, NUMS_VUS = new WeakMap(), numPlat = x => String(x || '').toLowerCase().replace(/^([a-z]*)0+(?=\d)/, '$1');
function numeroVu(file) {
  if (!PKM || !file || !window.CallItSignature || !CallItSignature.numero) return Promise.resolve(null);
  const vu = NUMS_VUS.get(file); if (vu && vu.q === file.callitQ) return vu.p;
  const p = carteDroite(file).then(c => c && CallItSignature.numero(c)).catch(() => null);
  NUMS_VUS.set(file, { q: file.callitQ, p }); return p;
}
// Ce numéro est-il celui de cette carte ? Le total aussi, sauf pour les promos, qui n'en ont pas
const aNumero = (c, r) => !c.x && numPlat(c.numN) === numPlat(r.a) && (r.b ? totN(c) === numPlat(r.b).replace(/\D/g, '') : !/\//.test(numImprime(c)) || SANS_TOTAL.has(c.set.id));
let NUMEROS = null;
function numerosIndex() {
  if (NUMEROS && NUMEROS.cartes === CARDS) return NUMEROS.m;
  const m = new Map();
  for (const c of CARDS) { const a = String(c.numN || ''), b = totN(c); if (c.x || c.imp || !/^\d{1,3}$/.test(a) || !/^\d{2,3}$/.test(b) || SANS_TOTAL.has(c.set.id)) continue; const k = +a + '/' + +b; if (!m.has(k)) m.set(k, []); m.get(k).push(c); }
  NUMEROS = { cartes: CARDS, m }; return m;
}
function numerosLus(raw) {
  const t = String(raw || '').toUpperCase().replace(/\s*\/\s*/g, '/'), out = new Set();
  for (const x of t.matchAll(/(?<!\d)(\d{1,3})\/(\d{2,3})(?!\d)/g)) out.add(+x[1] + '/' + +x[2]);
  for (const x of t.matchAll(/(?<!\d)(\d{3})[17|](\d{3})(?!\d)/g)) out.add(+x[1] + '/' + +x[2]);
  return out;
}
// Le nom de cette carte est-il dans le texte lu, même collé à ses voisins (« DracaufeuX ») ? Hors Pokémon cité (sansEvolution)
function nomDans(c, text) {
  const t = norm(sansEvolution(text) || '').replace(/[^a-z0-9]+/g, '');
  return Object.values(c.n || {}).some(n => { const mots = nomPlat(n).split(/[\s-]+/).filter(x => x.length >= 5 && /^[a-z]+$/.test(x)); return mots.length > 0 && mots.every(x => t.includes(x)); });
}
async function scanNumLibre(file) {
  if (!PKM) return null;
  const card = await carteDroite(file); if (!card) return null;
  const vu = await numeroVu(file); if (vu && vu.p >= NUM_NET) { const cartes = CARDS.filter(c => aNumero(c, vu)); if (cartes.length) return { num: vu.a + '/' + vu.b, cartes, fois: 2, code: false, net: true }; }
  const lire = await lecteurDe(), vivant = scanVivant(), index = numerosIndex(), voix = new Map();
  const W = card.naturalWidth, H = card.naturalHeight, x0 = 0.03 * W, y0 = 0.9 * H, sw = 0.39 * W, sh = 0.07 * H;
  const clair = (a, b, c) => Math.max(a, b, c), fonce = (a, b, c) => Math.min(a, b, c), gris = (a, b, c) => (a + b + c) / 3;
  // Lettres prises l'une pour l'autre dans le petit cadre (comme scanBoite) ; le code doit être un mot à part
  const pareil = x => x.toUpperCase().replace(/0/g, 'O').replace(/[1T]/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B');
  const codeLu = (c, mots) => { const k = c.set.reg === 'en' && codeImprime(c.set); return !!k && ((cadre && cadre.code === k) || mots.some(m => m === pareil(k) || (m.length <= k.length + 2 && m.startsWith(pareil(k))))); };
  const tri = () => {
    const xs = [...voix].map(([num, v]) => {
      const tous = index.get(num).filter(c => !cadre || c.set.reg !== 'en' || !codeImprime(c.set) || codeImprime(c.set) === cadre.code), du = tous.filter(c => codeLu(c, v.mots));
      return { num, fois: v.fois, code: du.length > 0, cartes: du.length ? du : tous };
    }).filter(x => x.cartes.length).sort((a, b) => b.code - a.code || b.fois - a.fois);
    return xs.length && !(xs[1] && xs[1].code === xs[0].code && xs[1].fois === xs[0].fois) ? xs[0] : null;
  };
  let cadre = null, cadreP = null; // le petit cadre du code se lit en même temps que le numéro
  if (vu && index.has(vu.a + '/' + vu.b)) voix.set(vu.a + '/' + vu.b, { fois: 1, mots: [] }); // lu sans être net : une voix, comme une lecture de texte
  const Z = [[1400, clair], [1400, fonce], [1400, gris], [900, gris], [900, clair]]; let net = null;
  await lireEnOrdre(Z.length, lire.n, (i, utile) => {
    const [lw, f] = Z[i], c = document.createElement('canvas'); c.width = lw; c.height = Math.round(sh * lw / sw);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(card, x0, y0, sw, sh, 0, 0, c.width, c.height);
    const D = g.getImageData(0, 0, c.width, c.height), px = D.data;
    for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = f(px[i], px[i + 1], px[i + 2]);
    g.putImageData(D, 0, 0);
    const p = lire(c, '11', '', () => utile() && vivant()); if (!cadreP) cadreP = scanCadre(file, card, lire); return p;
  }, async raw => {
    cadre = await cadreP; const mots = pareil(raw).split(/[^A-Z0-9]+/).filter(m => m.length >= 3);
    for (const n of numerosLus(raw)) if (index.has(n)) { const v = voix.get(n) || { fois: 0, mots: [] }; v.fois++; v.mots.push(...mots); voix.set(n, v); }
    const x = tri(); if (x && x.fois >= 2 && x.code) net = x; return !!net;
  }, vivant);
  if (net) return net;
  return tri();
}
/* L'image hésite (signature.js) : son numéro, lu tout de suite sur la carte redressée avec les coins de la signature (01/01/2027 :
   avant, on cherchait d'abord les bords autrement, 7 s au téléphone). Renvoie { carte, libre } si ce numéro, lu deux fois ou avec le
   code du set, désigne une seule des cartes ressemblantes ; sinon { libre } seulement, à ne pas relire, et la recherche continue. */
async function scanNumSignature(file, a) {
  if (!PKM) return null;
  const vu = await numeroVu(file); if (vu) {
    /* Parmi les ressemblantes, la seule qui porte ce numéro, ou la première si les autres ressemblent bien moins. Chiffre qui prête à
       confusion (188 lu 168) : seulement si la lecture est nette. */
    const xs = a.list.filter(x => aNumero(x.c, vu)).sort((x, y) => x.d - y.d), c = xs.length && (!xs[1] || xs[1].d - xs[0].d >= 8) ? xs[0].c : null, net = vu.p >= NUM_NET;
    // net : ce numéro suffit, lu sans hésiter ou porté par une carte presque aussi ressemblante que la première
    if (c && (net || !numeroDouteux(c, { list: a.list, parNum: true }))) return { carte: c, net: net || xs[0].d - Math.min(...a.list.map(x => x.d)) <= 8, libre: { num: vu.a + '/' + vu.b, cartes: [c], fois: 2, code: false } };
  }
  const libre = await scanNumLibre(file); if (!libre || !(libre.code || libre.fois >= 2)) return { libre };
  const cs = libre.cartes.filter(c => a.list.some(x => x.c === c));
  return cs.length === 1 ? { carte: cs[0], libre: { ...libre, cartes: cs } } : { libre };
}
/* Un 6 lu pour un 8, un 3 pour un 8 : le numéro devient celui d'une autre carte du même set (31/12/2026, dorée 188/132 affirmée 168/132).
   Vrai si une telle carte existe et que le dessin ne met pas celle-ci nettement devant : le numéro seul ne suffit plus. */
function numeroDouteux(c, im) {
  const n = String(c.numN), P = { 3: '8', 6: '8', 8: '36', 0: '8' }, v = [...n].flatMap((x, i) => [...(P[x] || '')].map(y => n.slice(0, i) + y + n.slice(i + 1)));
  const xs = CARDS.filter(x => x.set === c.set && !x.x && v.includes(String(x.numN))); if (!xs.length) return false;
  const d = im && (im.parNum ? new Map(im.list.map(x => [x.c, x.d])) : CallItEmpreinte.proche(im, [c, ...xs])), a = d && d.get(c);
  return a == null || xs.some(x => !((d.get(x) ?? 99) >= a + 8));
}
// L'image officielle de cette carte se retrouve-t-elle dans la photo ? (contour-ref.js) null : image pas chargée
async function scanImageVue(file, c) {
  if (!window.CallItContourRef) return null;
  const charge = (src, co) => new Promise((ok, ko) => { const i = new Image(); if (co) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const u = URL.createObjectURL(file);
  try { const l = imgOrder(c, prefLang(c))[0]; if (!l) return null; const [ph, ref] = await Promise.all([charge(u), charge(imgUrl(c, l, 'high'), true)]); const r = CallItContourRef.trouver(ph, ref); return r ? r.s : 0; }
  catch (e) { return null; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
const LUS = new WeakMap();
async function scanCode(file, cands, opt) {
  const fonce = !!(opt && opt.fonce); // fonce : seulement la lecture en canal foncé, parmi toutes les cartes d'un set (jusqu'à 400)
  const zone = CODE_ZONES[GAME]; if (!zone || !cands || cands.length < 2 || cands.length > (fonce ? 400 : 60)) return null; // 23/12/2026 : la limite était de 12, le numéro du Dracaufeu 4/102 (14 éditions possibles) n'était donc jamais lu
  const vu = await numeroVu(file); if (vu) { const xs = cands.filter(c => aNumero(c, vu)); if (xs.length === 1) return xs[0]; }
  const motifs = cands.map(c => [c, codeMotif(c)]).filter(x => x[1]); if (motifs.length < 2) return null;
  const souple = !!(opt && opt.souple), card = await carteDroite(file, souple); if (!card) return null;
  // largeur de lecture : 1800 px par défaut ; « Scanner mon album » lit en 1200 px (2 fois plus rapide, 09/12/2026 : sur téléphone
  // la lecture à 1800 px dépassait souvent les 3 s permises, et les M2a n'étaient jamais départagées)
  const LW = (opt && opt.large) || 1800;
  const W = card.naturalWidth, H = card.naturalHeight;
  /* Pokémon : le code et le numéro sont en bas à gauche sur les cartes récentes (« M2a 070/193 »). Toute la bande du bas
     noyait ce petit texte dans le reste (illustrateur, © Nintendo) : Kirlia M2a 070/193 jamais lue (11/12/2026). On lit d'abord
     le coin bas gauche, agrandi, puis toute la bande (cartes anciennes : numéro en bas à droite). Essai sur photo simulée :
     coin « 070/193 » lu 3 fois sur 3, bande entière 0 fois sur 4. */
  /* Avant Soleil et Lune (2017), le numéro est en bas à DROITE (« 4/102 ») : ce coin d'abord pour ces cartes, en dernier pour les
     autres (23/12/2026 : « faut toujours lire le numéro de la carte »). */
  const DROITE = [[0.5, 1, 0.9, 1, 0.5, ['6', '11']], [0.55, 1, 0.925, 0.975, 0.78, ['6', '7']], [0.72, 0.98, 0.93, 0.965, 0.5, ['7', '6']]];
  const vieux = PKM && !souple && String((cands[0].set || {}).date || '9') < '2017';
  const zones = souple && PKM ? [[0, 0.42, 0.935, 0.995, 1], [0, 0.55, 0.72, 1, 1], [0, 0.55, 0.72, 1, 1.5]] : PKM ? (z => vieux ? [...DROITE, ...z] : [...z, DROITE[0]])([[0, 0.42, 0.935, 0.995], [0, 0.5, 0.9, 1], [0, 1, zone[0], zone[1]]]) : [[0, 1, zone[0], zone[1]]];
  // opt.worker : un lecteur à part (« Scanner mon album » lit le code pendant que l'autre lecteur lit tout le texte)
  const lire = await lecteurDe(opt && opt.worker), vivant = opt && opt.worker ? () => true : scanVivant();
  // Le code du set d'abord (« CRI FR ») : il départage à lui seul les éditions au même dessin, sinon il ne laisse que celles de son set
  if (PKM && !fonce && cands.some(c => c.set.reg === 'en' && CODES_INT[c.set.id])) {
    const cadre = await scanCadre(file, card, lire);
    if (cadre) {
      const du = cands.filter(c => c.set.reg === 'en' && codeImprime(c.set) === cadre.code); if (du.length < 2) return du[0] || null;
      cands = du; for (let i = motifs.length - 1; i >= 0; i--) if (!du.includes(motifs[i][0])) motifs.splice(i, 1);
    }
  }
  let found = null; const proches = new Map(), lusD = [];
  try {
    // 5e valeur d'une zone (souple) : lue aussi plus grand (× 1,5), le petit numéro sous un reflet se lit parfois mieux
    const fin = opt && opt.max ? performance.now() + opt.max : Infinity; // opt.max : temps permis (ms), la lecture en cours se termine
    const wl = opt && opt.chiffres ? '0123456789/' : ''; // scanNumeroNom
    const essais = (fonce ? [] : zones).flatMap((z, i) => (z[5] || ['11', '6']).map((psm, j) => ({ z, i, j, psm }))).sort((a, b) => a.j - b.j), toiles = []; // chaque zone une fois, puis une 2e fois autrement
    // La zone i de la carte, agrandie, en gris (une seule fois pour ses deux lectures)
    const toile = i => {
      if (toiles[i]) return toiles[i];
      const [x0, x1, y0, y1, gr] = zones[i];
      const lw = Math.round(LW * (gr || 1)), c = document.createElement('canvas'), sw = (x1 - x0) * W, sh = (y1 - y0) * H, k = lw / sw;
      c.width = lw; c.height = Math.max(8, Math.round(sh * k));
      const g = c.getContext('2d'); g.drawImage(card, x0 * W, y0 * H, sw, sh, 0, 0, c.width, c.height);
      /* Gris = le canal le plus clair (max R, V, B) : un fond coloré (violet, rouge, bleu) reste clair et le texte noir ressort.
         (« gris + contraste » rendait le fond violet presque noir : M2a 070/193 illisible, 30/11/2026.) Puis on étire les niveaux. */
      const D = g.getImageData(0, 0, c.width, c.height), px = D.data, n = px.length / 4, L = new Uint8Array(n), hist = new Uint32Array(256);
      for (let i = 0; i < n; i++) { const v = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); L[i] = v; hist[v]++; }
      const pct = f => { let a = 0; for (let v = 0; v < 256; v++) { a += hist[v]; if (a >= n * f) return v; } return 255; };
      const lo = pct(0.03), hi = Math.max(lo + 1, pct(0.9));
      for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, (L[i] - lo) * 255 / (hi - lo))); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; }
      g.putImageData(D, 0, 0);
      return toiles[i] = c;
    };
    const dejaLus = LUS.get(file) || new Map(); LUS.set(file, dejaLus); // une zone déjà lue sur cette photo ne l'est pas deux fois
    await lireEnOrdre(essais.length, lire.n, (n, utile) => {
      const { z, i, psm } = essais[n], cle = [z.slice(0, 5), LW, !!souple, psm, wl, file.callitQ || ''].join();
      let x = dejaLus.get(cle);
      if (x) x.pour.push(utile);
      else {
        x = { pour: [utile], lu: !!(opt && opt.worker) }; dejaLus.set(cle, x);
        x.p = lire(toile(i), psm, wl, () => vivant() && x.pour.some(f => f()) && (x.lu = true));
        x.p.then(() => { if (!x.lu) dejaLus.delete(cle); }, () => dejaLus.delete(cle)); // laissée de côté : à relire si besoin
      }
      return x.p;
    }, (raw, n) => {
      const psms = essais[n].z[5], T = codeNorm(raw);
      /* Avec la barre : « 4/102 » (Pokémon), chiffres mal lus corrigés, barre gardée. Les espaces autour de la barre sont
         retirés, les autres gardés : tout recoller faisait de « 070/193 ©2025 » « 070/1930025 », qui ne correspondait plus
         (même chose devant : « Rni0 070/193 » → « RN10070/193 »), 11/12/2026. */
      const TS = String(raw).toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ');
      let ok = motifs.filter(([, re]) => re.test(re.slash ? TS : T)).map(x => x[0]);
      if (psms) lusD.push(TS);
      if (opt && opt.lus) opt.lus.push(TS); // bouts de numéro (scanMorceaux)
      /* Souple (quelques cartes déjà désignées par deux indices lus) : un chiffre mal lu est permis, si une seule carte est
         aussi proche. « 115/162 » de la Metagross en pochette (13/12/2026) se lisait « 115/164 » ou « K71715/162 ». */
      if (souple && !ok.length) {
        for (const c of cands) { const d = presque(c, TS); if (d < (proches.get(c) ?? 9)) proches.set(c, d); }
        const xs = [...proches].sort((a, b) => a[1] - b[1]);
        if (xs.length && xs[0][1] <= 1 && (!xs[1] || xs[1][1] > xs[0][1])) ok = [xs[0][0]];
      }
      if (ok.length === 1) found = ok[0];
      return !!found;
    }, () => vivant() && performance.now() <= fin, !(opt && (opt.worker || opt.lus)) && !cands.some(c => c.tot && /^\d{4}$/.test(String(c.num || '')))); // Gem Pack : versions à un chiffre près, la zone la plus nette garde la priorité
    /* Coin bas droit : la barre se lit parfois « 1 » ou « 7 » (« 41102 », « 47102 » pour 4/102) ou le petit numéro est mal lu mais
       pas le total (« 9/102 »). Entre des éditions au même dessin, un total qu'une seule d'elles porte suffit. */
    if (!found && lusD.length && !(opt && opt.strict)) {
      const seul = f => { const ok = cands.filter(c => /^\d+$/.test(String(c.numN || '')) && /^\d{2,3}$/.test(totN(c)) && lusD.some(t => f(c).test(t))); return ok.length === 1 ? ok[0] : null; };
      found = seul(c => new RegExp('(^|[^0-9])0*' + c.numN + '[17]' + totN(c) + '([^0-9]|$)')) || (opt && opt.total ? seul(c => new RegExp('[0-9]/' + totN(c) + '([^0-9]|$)')) : null);
    }
    /* Dernier essai (Pokémon) : gris = le canal le plus FONCÉ (min R, V, B), en bandes étroites (3 % de la hauteur de la carte)
       qui descendent sur le bas gauche, chacune lue seule en une ligne à 60 px de haut. Un numéro foncé cerné de blanc sous les
       reflets d'une pochette (Gem Pack « 0803/07 », 16/12/2026) disparaissait dans le canal clair (8 lu 5 ou 3) ; lu dans tout
       le coin, même en canal foncé, il restait illisible (« 0503707 ») ; seul dans sa bande, il est lu « 08037074 ».
       Seulement pour « fonce » (dessin faible, cartes du set de la session) : lu après les autres zones, une Gem 0605 simulée
       était prise pour 0603 (5 lu 3) alors que le dessin était net.
       Réglé sur cette seule photo. */
    const bande = async (c, psm) => {
      const raw = await lire(c, psm, wl, vivant), T = codeNorm(raw);
      const TS = String(raw).toUpperCase().replace(/O/g, '0').replace(/[IL|!]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/\s*\/\s*/g, '/').replace(/\s+/g, ' ');
      const ok = motifs.filter(([, re]) => re.test(re.slash ? TS : T)).map(x => x[0]);
      return ok.length === 1 ? ok[0] : null;
    };
    if (!found && PKM && fonce) for (const [x0, x1] of [[0.17, 0.38], [0.04, 0.3]]) {
      for (let y = 0.87; y <= 0.975 && !found; y += 0.012) {
        const sw = (x1 - x0) * W, sh = 0.03 * H, m2 = document.createElement('canvas'); m2.height = 60; m2.width = Math.round(sw * 60 / sh);
        const g = m2.getContext('2d'); g.drawImage(card, x0 * W, y * H, sw, sh, 0, 0, m2.width, m2.height);
        const D = g.getImageData(0, 0, m2.width, m2.height), px = D.data;
        for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = Math.min(px[i], px[i + 1], px[i + 2]);
        g.putImageData(D, 0, 0);
        found = await bande(m2, '7');
      }
      if (found) break;
    }
  } catch (e) { if (!found) throw e; }
  return found;
}
// La photo en couleur, au plus 2000 px de côté, pour la lecture par l'IA (l'OCR, lui, lit une version grise)
function colorPhoto(file) {
  return new Promise(ok => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height)), cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src); ok(cv.toDataURL('image/jpeg', 0.9));
    }; img.onerror = () => ok(null); img.src = URL.createObjectURL(file);
  });
}
