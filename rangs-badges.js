/* Badges des 10 rangs (« Mon œil de grader »), validés par Jérémie le 29/11/2026 (« ok oui go ») : maquette
   apercus/profil-rangs/badges.js, recopiée telle quelle. Pin's en métal émaillé, dessins originaux, aucun logo de jeu.
   CallItBadge.svg(rang 0-9, taille en px, couleur du sceptre du Dark Grader, photo de la carte préférée) */
(function () {
'use strict';
// Badges des 10 rangs CallIt! — v3 (29/11/2026) : pin's en métal émaillé. Métal en relief (traits clairs/foncés),
// émail en aplats, une silhouette par palier, ruban avec le nom. Aucun halo, aucune brillance, aucun logo de jeu.
const RANGS = [
  { n: 'Débutant', m: 'acier', e: '#2f6f8f', f: 'rond' }, { n: 'Apprenti', m: 'acier', e: '#2f7d5b', f: 'rond' },
  { n: 'Œil de lynx', m: 'bronze', e: '#8c2f39', f: 'hexa' }, { n: 'Œil d’or', m: 'bronze', e: '#1f4f7a', f: 'hexa' },
  { n: 'Loupe d’argent', m: 'argent', e: '#3b3f8f', f: 'ecu' }, { n: 'Loupe d’or', m: 'or', e: '#1e5a4a', f: 'ecu' },
  { n: 'Fin connaisseur', m: 'argent', e: '#5a2a6e', f: 'blason' }, { n: 'Maître Grader', m: 'or', e: '#7a1f2b', f: 'blason' },
  { n: 'Empereur du Grade', m: 'or', e: '#14365c', f: 'couronne' }, { n: 'Dark Grader', m: 'noir', e: '#111114', f: 'dark' }];
const MET = { // clair, base, foncé
  acier: ['#e9eef3', '#a9b4bf', '#5d6873'], bronze: ['#f3c89a', '#b9773f', '#6d3f18'],
  argent: ['#ffffff', '#c9ced6', '#7b828d'], or: ['#fff0b3', '#d9a933', '#8a5f0c'], noir: ['#f7dc84', '#c99a2e', '#6e4b0a'] };
const FORMES = {
  rond: 'M80 22a54 54 0 1 1 0 108a54 54 0 1 1 0-108z', // plus petit que l'hexagone : le rang 1 ne doit pas paraître plus gros
  hexa: 'M80 10l60 34v66l-60 34l-60-34v-66z',
  ecu: 'M24 18h112v58c0 38-26 60-56 72c-30-12-56-34-56-72z',
  blason: 'M80 8l18 10h38v58c0 38-26 60-56 72c-30-12-56-34-56-72v-58h38z',
  couronne: 'M24 18h112v58c0 38-26 60-56 72c-30-12-56-34-56-72z',
  dark: 'M24 18h112v58c0 38-26 60-56 72c-30-12-56-34-56-72z' };

// Sceptre orné : pommeau, fût torsadé avec bagues, collerette à feuilles, griffes qui tiennent une pierre taillée
// (facettes en 4 tons de la couleur choisie), petites perles sur les côtés.
const teinte = (hex, k) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const f = v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)); return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join(''); };
function sceptreSVG(g, M, met, id) {
  const fonce = M[2], clair = M[0];
  const torsade = Array.from({ length: 6 }, (_, k) => `<path d="M-2.6 ${-2 + k * 6}q2.6 -2.6 5.2 -1.2" fill="none" stroke="${fonce}" stroke-width="1" opacity=".8"/>`).join('');
  const bague = (y, w) => `<rect x="${-w}" y="${y}" width="${2 * w}" height="3.2" rx="1.6" fill="${met}" stroke="${fonce}" stroke-width=".7"/>`;
  const feuille = sg => `<path transform="scale(${sg} 1)" d="M0 0c3-1 8-4 9-9c-1 2-4 3-6 3c2-2 3-5 2-8c-1 4-4 7-7 8z" fill="${met}" stroke="${fonce}" stroke-width=".7" stroke-linejoin="round"/>`;
  const griffe = sg => `<path transform="scale(${sg} 1)" d="M1.5 -2c4-2 7-7 6.5-13c-.3 3-2 5-4 6.5c.5-2 .3-4-.4-5.6" fill="none" stroke="${met}" stroke-width="2" stroke-linecap="round"/><path transform="scale(${sg} 1)" d="M1.5 -2c4-2 7-7 6.5-13" fill="none" stroke="${fonce}" stroke-width=".6" stroke-linecap="round" opacity=".7"/>`;
  // pierre taillée (vue de face, en goutte), centre à y=-20
  const P = [[0, -33], [7.5, -24], [6.5, -14], [0, -9], [-6.5, -14], [-7.5, -24]], c = [0, -21];
  const tons = [teinte(g, .55), teinte(g, .25), g, teinte(g, -.35), teinte(g, -.5), teinte(g, .1)];
  const facettes = P.map((p, k) => { const q = P[(k + 1) % 6]; return `<path d="M${c[0]} ${c[1]}L${p[0]} ${p[1]}L${q[0]} ${q[1]}z" fill="${tons[k]}"/>`; }).join('');
  const table = `<path d="M0 -27l3.6 4-1 5.5h-5.2l-1-5.5z" fill="${teinte(g, .35)}" stroke="${teinte(g, .7)}" stroke-width=".5"/>`;
  const contour = `<path d="${'M' + P.map(p => p.join(' ')).join('L') + 'z'}" fill="none" stroke="${teinte(g, -.6)}" stroke-width="1"/>`;
  const perle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${met}" stroke="${fonce}" stroke-width=".6"/><circle cx="${x - r * .35}" cy="${y - r * .35}" r="${r * .35}" fill="${clair}" opacity=".9"/>`;
  return `<g transform="translate(117 63) rotate(12) scale(1.22)">
    <g transform="translate(0 0)">
      <rect x="-2.6" y="-4" width="5.2" height="38" rx="2.4" fill="${met}" stroke="${fonce}" stroke-width=".9"/>${torsade}
      ${bague(9, 4)}${bague(21, 4)}
      <path d="M-4.5 34h9l-1.5 4h-6z" fill="${met}" stroke="${fonce}" stroke-width=".7"/>${perle(0, 41.5, 3.6)}
      ${bague(-6, 5)}${perle(0, -7.5, 2)}
      <g transform="translate(0 -9)">${feuille(1)}${feuille(-1)}</g>
      ${perle(-6.5, -14.5, 1.6)}${perle(6.5, -14.5, 1.6)}
      <g transform="translate(0 -6)">${griffe(1)}${griffe(-1)}</g>
      ${facettes}${table}${contour}
      <path d="M-3.8 -27.5l2.2-2.6" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".85"/>
      ${perle(0, -35.5, 1.8)}
    </g></g>`;
}
// Couronne à fleurons ciselés — dessinée dans un repère 0..200 x 0..120, base du bandeau vers y=110
const crownSVG = function (M, met, st, gemsCol) {
  const S = (w = 1) => `stroke="${M[2]}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const H = (w = .9, o = .85) => `stroke="${M[0]}" stroke-width="${w}" fill="none" opacity="${o}" stroke-linecap="round"`;
  // Fleuron : feuille centrale en fer de lance à nervure, deux feuilles latérales enroulées en volute, bague et boule à la base
  const fleuron = (x, y, k, fonce) => { const mt = fonce ? '#a8761a' : met; return `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M0 0C-3-6-11-9-16-14C-21-19-20-27-14-29C-9-30-6-26-8-22C-9-19-12-19-13-21C-12-18-8-16-5-17C-3-12-1-6 0 0z" fill="${mt}" ${S(1)}/>
    <path d="M0 0C3-6 11-9 16-14C21-19 20-27 14-29C9-30 6-26 8-22C9-19 12-19 13-21C12-18 8-16 5-17C3-12 1-6 0 0z" fill="${mt}" ${S(1)}/>
    <path d="M-14-27C-17-25-17-20-13-17" ${H()}/><path d="M14-27C17-25 17-20 13-17" ${H(.9, .5)}/>
    <path d="M0-2C-6-12-8-22-6-32C-5-38-2-44 0-48C2-44 5-38 6-32C8-22 6-12 0-2z" fill="${mt}" ${S(1.1)}/>
    <path d="M0-6V-44" stroke="${M[2]}" stroke-width=".8" opacity=".75"/><path d="M-1.6-10C-3.6-20-3.8-30-1.4-41" ${H(1)}/>
    <path d="M-4-22C-2-24-1-27 0-30M4-22C2-24 1-27 0-30" stroke="${M[2]}" stroke-width=".6" fill="none" opacity=".6"/>
    <ellipse cx="0" cy="-2" rx="6.5" ry="3" fill="${mt}" ${S(.9)}/><path d="M-5-3h10" ${H(.7)}/>
    <circle cx="0" cy="-50.5" r="3.4" fill="#f7f2e6" ${S(.8)}/><circle cx="-1" cy="-51.6" r="1.1" fill="#fff"/>
  </g>`; };
  // Pointe intermédiaire : tige fine avec deux petites feuilles et une perle
  const perle = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M0 0C-1.6-8-1.6-16 0-24C1.6-16 1.6-8 0 0z" fill="${met}" ${S(.8)}/>
    <path d="M0-8C-4-10-7-14-7-18C-4-16-1-13 0-10zM0-8C4-10 7-14 7-18C4-16 1-13 0-10z" fill="${met}" ${S(.7)}/>
    <circle cx="0" cy="-27.5" r="3.6" fill="#f7f2e6" ${S(.8)}/><circle cx="-1.1" cy="-28.6" r="1.2" fill="#fff"/></g>`;
  // Arc du haut du bandeau (perspective) : y(x)
  const yb = x => 70 + 11 * (1 - ((x - 100) / 92) ** 2), yk = x => 70 - 12 * (1 - ((x - 100) / 92) ** 2);
  const fl = [[16, .78], [58, .95], [100, 1.12], [142, .95], [184, .78]];
  const pe = [[37, .8], [79, .9], [121, .9], [163, .8]];
  // Fond (intérieur du bandeau visible) + fleurons de l'arrière, plus sombres
  const back = `<path d="M8 70Q100 46 192 70L192 66Q100 40 8 66z" fill="${M[2]}"/>`;
  const fBack = [[37, .62], [79, .72], [121, .72], [163, .62]].map(([x, k]) => fleuron(x, yk(x) + 2, k, 1)).join('');
  // Bandeau : galbé, cordelette torsadée en haut et en bas, chatons sertis
  const band = `<path d="M8 70Q100 92 192 70L192 94Q100 116 8 94z" fill="${met}" ${S(1.4)}/>`;
  const corde = (yo) => Array.from({ length: 30 }, (_, k) => { const x = 11 + k * 6.1, y = yo + 11 * (1 - ((x - 100) / 92) ** 2) * 1.0; return `<path d="M${x - 2.4} ${y + 1.2}Q${x} ${y - 2.2} ${x + 2.6} ${y - .6}" stroke="${M[2]}" stroke-width=".9" fill="none"/>`; }).join('');
  const chaton = (x, c, forme) => { const y = 82 + 11 * (1 - ((x - 100) / 92) ** 2);
    const pierre = forme === 'o' ? `<ellipse cx="${x}" cy="${y}" rx="7" ry="5.6" fill="${c[2]}"/><path d="M${x - 7} ${y}A7 5.6 0 0 1 ${x + 7} ${y}L${x + 3.5} ${y + .6}H${x - 3.5}z" fill="${c[1]}"/><path d="M${x - 3.6} ${y - 2.6}h7.2l1.4 3h-10z" fill="${c[0]}"/><path d="M${x - 4} ${y - 3.4}l1.8-.9" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>`
      : `<path d="M${x} ${y - 6.4}L${x + 5.4} ${y}L${x} ${y + 6.4}L${x - 5.4} ${y}z" fill="${c[2]}"/><path d="M${x} ${y - 6.4}L${x + 5.4} ${y}H${x - 5.4}z" fill="${c[1]}"/><path d="M${x} ${y - 3}L${x + 2.4} ${y}H${x - 2.4}z" fill="${c[0]}"/>`;
    return `<ellipse cx="${x}" cy="${y}" rx="${forme === 'o' ? 9 : 8}" ry="${forme === 'o' ? 7.6 : 8.6}" fill="${met}" ${S(.9)}/>${pierre}${[-1, 1].map(sg => `<circle cx="${x + sg * (forme === 'o' ? 9.6 : 8.4)}" cy="${y}" r="1.4" fill="#f7f2e6" ${S(.4)}/>`).join('')}`; };
  const gemmes = `${chaton(30, gemsCol.b, 'l')}${chaton(65, gemsCol.v, 'o')}${chaton(100, gemsCol.r, 'o')}${chaton(135, gemsCol.v, 'o')}${chaton(170, gemsCol.b, 'l')}`;
  const ciselure = `<path d="M12 73.5Q100 95.5 188 73.5M12 90.5Q100 112.5 188 90.5" ${H(1.1, .9)}/>`;
  const front = fl.map(([x, k]) => fleuron(x, yb(x) + 2, k)).join('') + pe.map(([x, k]) => perle(x, yb(x) + 1.5, k)).join('');
  return back + fBack + front + band + corde(70) + corde(91) + ciselure + gemmes;
};

// Diadème en filigrane (inspiré de la 2e photo de Jérémie) : repère 0..200 en x, bandeau en bas à y 100..110
const tiaraSVG = function (M, met, ruby) {
  const R = ruby || ['#ff7a8a', '#d01c35', '#6e0716'];
  const L = (d, w = 2.2) => `<path d="${d}" fill="none" stroke="${M[2]}" stroke-width="${w + 1.3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${met}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${M[0]}" stroke-width="${w * .3}" stroke-linecap="round" opacity=".7" transform="translate(-.3 -.4)"/>`;
  const diam = (x, y, r = 1.9) => `<circle cx="${x}" cy="${y}" r="${r + .7}" fill="${met}" stroke="${M[2]}" stroke-width=".4"/><circle cx="${x}" cy="${y}" r="${r}" fill="#eef3f8"/><path d="M${x - r * .7} ${y}L${x} ${y - r * .7}L${x + r * .7} ${y}L${x} ${y + r * .7}z" fill="#c4ced9"/><circle cx="${x - r * .35}" cy="${y - r * .35}" r="${r * .3}" fill="#fff"/>`;
  const rubis = (x, y, rx, ry) => { let f = `<ellipse cx="${x}" cy="${y}" rx="${rx + 2}" ry="${ry + 2}" fill="${met}" stroke="${M[2]}" stroke-width=".8"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${R[2]}"/>`;
    const n = 10, pts = Array.from({ length: n }, (_, k) => { const a = -Math.PI / 2 + k * 2 * Math.PI / n; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; });
    const tb = pts.map(([px, py]) => [x + (px - x) * .5, y + (py - y) * .5]);
    const tons = [R[0], R[1], R[1], R[2], R[2], R[2], R[1], R[1], R[0], R[0]];
    pts.forEach((p, k) => { const q = pts[(k + 1) % n]; f += `<path d="M${p}L${q}L${tb[(k + 1) % n]}L${tb[k]}z" fill="${tons[k]}"/>`; });
    f += `<path d="M${tb.map(p => p.join(' ')).join('L')}z" fill="${R[1]}"/><path d="M${tb[8]}L${tb[9]}L${tb[0]}L${x} ${y}z" fill="${R[0]}" opacity=".9"/><ellipse cx="${x - rx * .35}" cy="${y - ry * .5}" rx="${rx * .18}" ry="${ry * .1}" fill="#fff" opacity=".9" transform="rotate(-30 ${x - rx * .35} ${y - ry * .5})"/>`;
    // couronne de petits diamants autour
    const m = Math.max(10, Math.round((rx + ry) * 1.2)); for (let k = 0; k < m; k++) { const a = k * 2 * Math.PI / m; f += diam(x + (rx + 4) * Math.cos(a), y + (ry + 4) * Math.sin(a), 1.05); }
    return f; };
  // Un pic : cadre en goutte (deux courbes), volutes de chaque côté, rubis au centre, fleuron de diamants au sommet
  const pic = (cx, h, w, rr) => { const b = 100, top = b - h;
    let f = L(`M${cx - w} ${b}C${cx - w * 1.05} ${b - h * .45} ${cx - w * .35} ${b - h * .7} ${cx} ${top}C${cx + w * .35} ${b - h * .7} ${cx + w * 1.05} ${b - h * .45} ${cx + w} ${b}`, 2);
    // volutes en S de part et d'autre
    [-1, 1].forEach(sg => { const x0 = cx + sg * w * .95;
      f += L(`M${x0} ${b - 2}C${x0 + sg * 8} ${b - 4} ${x0 + sg * 12} ${b - h * .3} ${x0 + sg * 6} ${b - h * .42}C${x0 + sg * 2} ${b - h * .48} ${x0 - sg * 2} ${b - h * .38} ${x0 + sg * 1} ${b - h * .32}C${x0 + sg * 3} ${b - h * .28} ${x0 + sg * 6} ${b - h * .33} ${x0 + sg * 5} ${b - h * .38}`, 1.5);
      f += L(`M${cx + sg * w * .55} ${b - h * .62}C${cx + sg * w * .95} ${b - h * .75} ${cx + sg * w * .9} ${b - h * .95} ${cx + sg * w * .55} ${b - h * .92}C${cx + sg * w * .35} ${b - h * .9} ${cx + sg * w * .4} ${b - h * .78} ${cx + sg * w * .55} ${b - h * .8}`, 1.3);
      f += diam(x0 + sg * 6, b - h * .42, 1.3) + diam(cx + sg * w * .55, b - h * .92 - 1, 1.2); });
    f += rubis(cx, b - h * .45, rr * .78, rr);
    // fleuron du sommet : goutte de diamant + 2 petits
    f += `<path d="M${cx} ${top - 9}C${cx - 3.4} ${top - 4} ${cx - 3} ${top + 1} ${cx} ${top + 2}C${cx + 3} ${top + 1} ${cx + 3.4} ${top - 4} ${cx} ${top - 9}z" fill="#eef3f8" stroke="${M[2]}" stroke-width=".6"/><path d="M${cx} ${top - 8}L${cx - 1.6} ${top - 2}L${cx} ${top + 1}z" fill="#c4ced9"/>` + diam(cx, top - 11.5, 1.6) + diam(cx - 5, top - 3, 1.2) + diam(cx + 5, top - 3, 1.2);
    // petits diamants le long du cadre
    for (let k = 1; k < 6; k++) { const t = k / 6, xx = cx - w * (1 - t) * .95, yy = b - h * (t * t * .2 + t * .72); f += diam(xx, yy, 1) + diam(2 * cx - xx, yy, 1); }
    return f; };
  // Arceaux bas entre les pics, avec un petit rubis et des diamants
  const arceau = (x, w, h) => L(`M${x - w} 100C${x - w * .6} ${100 - h} ${x + w * .6} ${100 - h} ${x + w} 100`, 1.4) + L(`M${x - w * .55} 99C${x - w * .3} ${100 - h * .55} ${x + w * .3} ${100 - h * .55} ${x + w * .55} 99`, 1)
    + `<ellipse cx="${x}" cy="${100 - h * .72}" rx="2.8" ry="3.4" fill="${met}" stroke="${M[2]}" stroke-width=".6"/><ellipse cx="${x}" cy="${100 - h * .72}" rx="1.9" ry="2.5" fill="${R[1]}"/><circle cx="${x - .6}" cy="${100 - h * .72 - .9}" r=".6" fill="#fff"/>` + diam(x, 100 - h - 2.4, 1.1);
  // Bandeau : deux filets d'or et une rangée de rubis ronds
  let band = `<rect x="4" y="99" width="192" height="11" rx="2" fill="${met}" stroke="${M[2]}" stroke-width="1"/><path d="M5 101H195M5 108H195" stroke="${M[0]}" stroke-width=".6" opacity=".8"/>`;
  for (let k = 0; k < 31; k++) { const x = 8 + k * 6.13; band += `<circle cx="${x}" cy="104.5" r="2.3" fill="${R[2]}" stroke="${M[2]}" stroke-width=".4"/><circle cx="${x}" cy="104.5" r="1.5" fill="${R[1]}"/><circle cx="${x - .6}" cy="103.8" r=".55" fill="#fff" opacity=".85"/>`; }
  return arceau(32, 9, 18) + arceau(71, 10, 24) + arceau(129, 10, 24) + arceau(168, 9, 18)
    + pic(16, 32, 8.5, 5.6) + pic(184, 32, 8.5, 5.6) + pic(50, 52, 13, 8.5) + pic(150, 52, 13, 8.5) + pic(100, 76, 17, 12) + band;
};

const ETOILES_CARTE = [[[0, 0, 1.15]], [[-4, 5, .95], [6, -11, .62]], [[0, -2, 1], [-8, 12, .55], [8, -14, .55]], [[0, -1, .95], [-8, 12, .52], [8, -14, .52], [-8, -14, .42]], [[0, 0, .9], [-8, -14, .45], [8, -14, .45], [-8, 13, .45], [8, 13, .45]]]; // étoiles de la petite carte : une de plus par rang (1 à 5)
const DY_SANS = { rond: 14, hexa: 10, ecu: 9, blason: 10, couronne: 6, dark: 4 }; // sans ruban : dessin descendu au centre de la forme
const badgeSVG = function (i, size, sceptre, photo, nom) { // nom === false : sans ruban (le nom est écrit à côté, traduit)
  let nc = 0;
  const r = RANGS[i], M = MET[r.m], E = r.e, id = 'p' + i + Math.random().toString(36).slice(2, 7), dark = r.f === 'dark';
  const met = `url(#${id}m)`;
  // trait métal en relief : ombre foncée, métal, filet clair
  const relief = (d, w) => `<path d="${d}" fill="none" stroke="${M[2]}" stroke-width="${w + 2}" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${met}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${M[0]}" stroke-width="${Math.max(.8, w * .25)}" stroke-linejoin="round" stroke-linecap="round" opacity=".8" transform="translate(-.6 -.6)"/>`;
  const forme = FORMES[r.f];
  // Carte émaillée (illustration ciel + soleil + colline, cadre métal)
  // Petite carte : la carte préférée du joueur (sa photo) si elle est donnée, sinon un motif holo
  const carte = (x, y, s, rot = 0) => { const cid = id + 'k' + (nc++);
    const face = photo
      ? `<clipPath id="${cid}"><rect x="-15.5" y="-22.5" width="31" height="45" rx="2"/></clipPath><image href="${photo}" x="-15.5" y="-22.5" width="31" height="45" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"/>`
      : `<linearGradient id="${cid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9dcff"/><stop offset=".3" stop-color="#f0c2ea"/><stop offset=".55" stop-color="#d4c4ff"/><stop offset=".8" stop-color="#b8eed8"/><stop offset="1" stop-color="#c6d2ff"/></linearGradient>
        <rect x="-15.5" y="-22.5" width="31" height="45" rx="2" fill="url(#${cid})"/>
        ${[-6, 4].map(o => `<path d="M${o - 8} 23L${o + 6} -23" stroke="#fff" stroke-width="1.6" opacity=".35"/>`).join('')}
        ${(ETOILES_CARTE[i] || ETOILES_CARTE[2]).map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-9l2.2 6.8L9 0l-6.8 2.2L0 9l-2.2-6.8L-9 0l6.8-2.2z" fill="#f4c64e" stroke="#9a6a18" stroke-width="${.9 / k}" stroke-linejoin="round"/>`).join('')}`; // carte holo : étoiles dorées bien visibles, plus de bande
    return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><rect x="-17" y="-24" width="34" height="48" rx="3" fill="#f2c94c"/>${face}${relief('M-17 -21a3 3 0 0 1 3-3h28a3 3 0 0 1 3 3v42a3 3 0 0 1-3 3h-28a3 3 0 0 1-3-3z', 2.2)}</g>`; };
  const pochette = (x, y) => `<rect x="${x - 21}" y="${y - 29}" width="42" height="58" rx="3" fill="#ffffff" opacity=".18"/>${relief(`M${x - 21} ${y - 26}v55h42v-55`, 2)}`;
  const toploader = (x, y) => `<rect x="${x - 23}" y="${y - 31}" width="46" height="62" rx="2" fill="#dff3ff" opacity=".22"/>${relief(`M${x - 23} ${y - 31}h46v62h-46z`, 2.6)}<path d="M${x - 8} ${y - 27}h16" stroke="${M[2]}" stroke-width="3" stroke-linecap="round"/>`;
  const classeur = (x, y) => { let c = `<rect x="${x - 40}" y="${y - 26}" width="80" height="52" rx="4" fill="#3a2418"/>`;
    for (let k = 0; k < 2; k++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const cx = x - 33 + k * 40 + a * 15, cy = y - 21 + b * 24;
      c += `<rect x="${cx}" y="${cy}" width="12" height="18" rx="1.5" fill="#f3ead2"/><rect x="${cx + 1.5}" y="${cy + 1.5}" width="9" height="7" fill="${['#7fb2d9', '#e08a6b', '#8fcf9a', '#c9a6e8'][(a + b * 2 + k) % 4]}"/>`; }
    return c + relief(`M${x - 40} ${y - 22}a4 4 0 0 1 4-4h72a4 4 0 0 1 4 4v44a4 4 0 0 1-4 4h-72a4 4 0 0 1-4-4z`, 2.6) + relief(`M${x} ${y - 26}v52`, 2.4); };
  const etui = (x, y, s, noir) => `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-22" y="-32" width="44" height="64" rx="4" fill="${noir ? '#0b0b0d' : '#dfeaf2'}" opacity="${noir ? 1 : .35}"/>
    <rect x="-18" y="-28" width="36" height="12" rx="1.5" fill="${noir ? '#0b0b0d' : '#f6f2e6'}"/>
    <text x="11" y="-19" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="700" font-size="9" fill="${noir ? M[1] : '#8a1f2b'}">10</text>
    <path d="M-14.5 -24.5h12M-14.5 -21.5h8" stroke="${noir ? M[2] : '#6b6252'}" stroke-width="1.4" stroke-linecap="round"/>${[0, 1.4, 2.2, 3.8, 4.6, 6.2, 7.4].map(o => `<path d="M${-14.5 + o} -19.6v1.8" stroke="${noir ? M[2] : '#6b6252'}" stroke-width=".6"/>`).join('')}<path d="M6 -26.4v9" stroke="${noir ? M[2] : '#cfc6b0'}" stroke-width=".6"/>
    </g>${carte(x, y + 7 * s, 0.62 * s)}<g transform="translate(${x} ${y}) scale(${s})">${relief('M-22 -28a4 4 0 0 1 4-4h36a4 4 0 0 1 4 4v56a4 4 0 0 1-4 4h-36a4 4 0 0 1-4-4z', 2.8)}${relief('M-18 -16h36', 1.4)}</g>`;
  const ruban = () => { if (nom === false) return ''; const y = r.f === 'rond' || r.f === 'hexa' ? 124 : 122; const n = (typeof F === 'function' ? F(r.n) : r.n).toUpperCase();
    return `<path d="M14 ${y - 9}h14l-5 9l5 9h-14z" fill="${M[2]}"/><path d="M146 ${y - 9}h-14l5 9l-5 9h14z" fill="${M[2]}"/>
    <rect x="24" y="${y - 11}" width="112" height="22" rx="2" fill="${dark ? '#26060c' : E}"/>${relief(`M24 ${y - 11}h112v22h-112z`, 1.8)}
    <text x="80" y="${y + 4}" text-anchor="middle" font-family="Geist, system-ui, sans-serif" font-weight="700" font-size="${n.length > 14 ? 8.6 : 10}" letter-spacing=".8" fill="${M[0]}">${n}</text>`; };
  const etoiles = (n, y, emaux) => Array.from({ length: n }, (_, k) => { const x = 80 + (k - (n - 1) / 2) * 13; return `<path transform="translate(${x} ${y})" d="M0-5.5l1.6 3.5 3.8.4-2.9 2.6.8 3.8-3.3-1.9-3.3 1.9.8-3.8-2.9-2.6 3.8-.4z" fill="${emaux ? E : met}" stroke="${emaux ? met : M[2]}" stroke-width="${emaux ? 1.3 : .8}" stroke-linejoin="round"/>`; }).join('');
  // Lauriers : tige courbe, feuilles en amande avec nervure, baies
  const feuilleL = (x, y, a, t) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${t})"><path d="M0 0C3.6-3 4-9.5 0-15C-4-9.5-3.6-3 0 0z" fill="${met}" stroke="${M[2]}" stroke-width=".7"/><path d="M0-1.5Q.7-7.5 0-13" stroke="${M[2]}" stroke-width=".5" fill="none" opacity=".8"/></g>`;
  const lauriers = () => [-1, 1].map(sg => { let out = `<path d="M-22 118C-50 104-58 72-50 40" fill="none" stroke="${M[2]}" stroke-width="2.6" stroke-linecap="round"/><path d="M-22 118C-50 104-58 72-50 40" fill="none" stroke="${met}" stroke-width="1.6" stroke-linecap="round"/>`;
    for (let k = 0; k < 7; k++) { const t = k / 6, x = -22 - 38 * Math.sin(t * 1.9) * (1 - t * .25), y = 116 - 76 * t, sz = 1 - t * .35;
      out += feuilleL(x - 1, y, -60 + t * 40, sz) + feuilleL(x + 2, y - 3, 30 + t * 20, sz * .9); if (k % 2) out += `<circle cx="${x + 4}" cy="${y + 2}" r="1.6" fill="#c8203a" stroke="${M[2]}" stroke-width=".4"/>`; }
    return `<g transform="translate(80 0) scale(${sg} 1)">${out}</g>`; }).join('');
  const GEM = { r: ['#ff8a9b', '#d8263f', '#7d0d1f'], v: ['#8be3b3', '#25a067', '#0b4d2f'], b: ['#9cd0ff', '#2f7fd0', '#123f73'] };
  // Trois grosses pierres taillées serties sur le haut de l'écusson (remplace la couronne, demande du 29/11)
  const pierreTaillee = (x, y, rx, ry, c) => { const t = k => teinte(c, k), pts = [];
    for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + k * Math.PI / 4; pts.push([x + rx * Math.cos(a), y + ry * Math.sin(a)]); }
    const tb = pts.map(([px, py]) => [x + (px - x) * .48, y + (py - y) * .48 - ry * .08]);
    const tons = [.35, .1, -.25, -.45, -.3, -.05, .2, .45];
    let f = `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${t(-.4)}"/>`;
    for (let k = 0; k < 8; k++) { const p1 = pts[k], p2 = pts[(k + 1) % 8], q1 = tb[k], q2 = tb[(k + 1) % 8];
      f += `<path d="M${p1}L${p2}L${q2}L${q1}z" fill="${t(tons[k])}"/>`; }
    f += `<path d="M${tb.map(p => p.join(' ')).join('L')}z" fill="${t(.25)}"/><path d="M${tb[7].join(' ')}L${tb[0].join(' ')}L${tb[1].join(' ')}L${x} ${y - ry * .08}z" fill="${t(.55)}"/>`;
    f += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${t(-.65)}" stroke-width=".8"/><path d="M${x - rx * .55} ${y - ry * .55}l${rx * .22} ${-ry * .12}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".9"/>`;
    return f; };
  const serti = (x, y, rx, ry, c) => `<path d="M${x - rx - 4} ${y + ry * .35}C${x - rx - 9} ${y + ry + 6} ${x - rx * .3} ${y + ry + 7} ${x} ${y + ry + 9}C${x + rx * .3} ${y + ry + 7} ${x + rx + 9} ${y + ry + 6} ${x + rx + 4} ${y + ry * .35}" fill="${met}" stroke="${M[2]}" stroke-width=".9"/>`
    + `<ellipse cx="${x}" cy="${y}" rx="${rx + 2.6}" ry="${ry + 2.4}" fill="${met}" stroke="${M[2]}" stroke-width="1"/><ellipse cx="${x}" cy="${y}" rx="${rx + 1.4}" ry="${ry + 1.2}" fill="none" stroke="${M[0]}" stroke-width=".6" opacity=".8"/>`
    + pierreTaillee(x, y, rx, ry, c)
    + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => `<path d="M${x + sx * rx * .78} ${y + sy * ry * .82}l${sx * 3.2} ${sy * 2.6}l${sx * -.6} ${sy * -3.4}z" fill="${met}" stroke="${M[2]}" stroke-width=".5"/>`).join('');
  // Diadème en filigrane posé sur le haut plat de l'écusson, bandeau à la largeur du cadre
  const couronne = () => { const c = i === 9 ? (sceptre || '#8e5bd6') : '#d01c35';
    return `<g transform="translate(20 -51.5) scale(.6)">${tiaraSVG(M, met, [teinte(c, .45), c, teinte(c, -.55)])}</g>`; };
  // Fond émaillé : couleur + fines rayures guillochées
  const fond = `<path d="${forme}" fill="${E}"/><g clip-path="url(#${id}c)" opacity="${dark ? .5 : .16}">${Array.from({ length: 24 }, (_, k) => `<path d="M${-20 + k * 9} 160L${60 + k * 9} 0" stroke="${dark ? '#3a2a12' : '#ffffff'}" stroke-width="1"/>`).join('')}</g>`;
  let ic = '', dessus = '', sertis = '';
  const loupe = (x, y, s2) => `<g transform="translate(${x} ${y}) rotate(-35) scale(${s2})">
    <rect x="-3.4" y="15" width="6.8" height="26" rx="3" fill="#5a3418" stroke="#2e1a0b" stroke-width=".9"/>
    <path d="M-3.4 22h6.8M-3.4 28h6.8M-3.4 34h6.8" stroke="#3b220f" stroke-width="1"/>
    <rect x="-4.6" y="12" width="9.2" height="5" rx="1.5" fill="${met}" stroke="${M[2]}" stroke-width=".8"/>
    <rect x="-4.2" y="39" width="8.4" height="4" rx="2" fill="${met}" stroke="${M[2]}" stroke-width=".8"/>
    <circle r="16" fill="#cfe9f7" opacity=".42"/><path d="M-9 -7a11 11 0 0 1 8 -6" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".9"/>
    <circle r="16" fill="none" stroke="${M[2]}" stroke-width="6.4"/><circle r="16" fill="none" stroke="${met}" stroke-width="4.6"/><circle r="17.6" fill="none" stroke="${M[0]}" stroke-width=".7" opacity=".8"/>
    ${[0, 90, 180, 270].map(a => `<circle cx="${16 * Math.cos(a * Math.PI / 180)}" cy="${16 * Math.sin(a * Math.PI / 180)}" r="1.4" fill="${M[0]}"/>`).join('')}</g>`;
  if (i === 0) ic = carte(80, 66, 1.1);
  else if (i === 1) ic = carte(75, 66, 1.05) + `<g transform="translate(97 86)"><circle r="11" fill="#2f9a5a"/>${relief('M-5 0l3.5 3.5 7-7', 2.2)}<circle r="11" fill="none" stroke="${M[2]}" stroke-width="2"/></g>`;
  else if (i === 2) { ic = carte(80, 68, 1.15) + pochette(80, 68); dessus = `<g transform="translate(80 7) scale(1.9) translate(-80 -7)">${etoiles(1, 7, true)}</g>`; } // une étoile, puis deux : un cran au-dessus des ronds
  else if (i === 3) { ic = carte(80, 70, 1.05) + toploader(80, 70); dessus = [[56, 23], [104, 23]].map(([x, y]) => `<path transform="translate(${x} ${y}) scale(2)" d="M0-5.5l1.6 3.5 3.8.4-2.9 2.6.8 3.8-3.3-1.9-3.3 1.9.8-3.8-2.9-2.6 3.8-.4z" fill="#f0c348" stroke="#7a4a12" stroke-width=".7" stroke-linejoin="round"/>`).join(''); } // deux étoiles d'or (Œil d'or) sur les pentes du haut
  else if (i === 4) { ic = carte(66, 70, 1.0, -14) + carte(78, 66, 1.0, 0) + carte(90, 70, 1.0, 14); dessus = loupe(98, 62, 1.0); }
  else if (i === 5) { ic = classeur(76, 66); dessus = loupe(104, 66, 1.0); }
  else if (i === 6) ic = etui(80, 68, 1.1) + etoiles(2, 22);
  else if (i === 7) ic = lauriers() + etui(80, 68, 1.05) + etoiles(3, 22);
  else if (i === 8) { ic = lauriers() + etui(80, 70, 1.0); dessus = couronne(); }
  else { const g = sceptre || '#8e5bd6';
    // Cape drapée : velours (plis en S, ombres et reflets), galon d'or sur les bords, col d'hermine avec mouchetures
    const pli = (x0, x1, c, w, o) => `<path d="M${x0} 50C${x0 - 2} 66 ${x1 + 4} 80 ${x1} 108" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
    const moucheture = (x, y) => `<path d="M${x} ${y}c-.8 1.4-.8 2.6 0 3.6c.8-1 .8-2.2 0-3.6z" fill="#111"/><circle cx="${x - 1}" cy="${y - .4}" r=".45" fill="#111"/><circle cx="${x + 1}" cy="${y - .4}" r=".45" fill="#111"/>`;
    ic = `<path d="M46 44C38 66 32 90 26 110Q80 118 134 110C128 90 122 66 114 44C102 51 92 53 80 53C68 53 58 51 46 44z" fill="#6a1024"/>`
      + pli(50, 38, '#4a0a19', 5, .9) + pli(57, 50, '#86203a', 2.4, .7) + pli(62, 58, '#4a0a19', 4, .8) + pli(110, 122, '#4a0a19', 5, .9) + pli(103, 110, '#86203a', 2.4, .7) + pli(98, 102, '#4a0a19', 4, .8)
      + `<path d="M26 110Q80 118 134 110" fill="none" stroke="${M[2]}" stroke-width="3.4"/><path d="M26 110Q80 118 134 110" fill="none" stroke="${met}" stroke-width="2"/>`
      + `<path d="M46 44C38 66 32 90 26 110M114 44C122 66 128 90 134 110" fill="none" stroke="${M[2]}" stroke-width="2.6"/><path d="M46 44C38 66 32 90 26 110M114 44C122 66 128 90 134 110" fill="none" stroke="${met}" stroke-width="1.4"/>`
      + `<path d="M40 41C52 50 66 54 80 54S108 50 120 41L118 48C106 56 94 59 80 59S54 56 42 48z" fill="#f4efe4" stroke="#b9ae98" stroke-width=".7"/>`
      + [[46, 47], [54, 51.5], [64, 54], [96, 54], [106, 51.5], [114, 47]].map(([x, y]) => moucheture(x, y)).join('')
      + etui(80, 72, 1.0, true);
    dessus = couronne() + sceptreSVG(g, M, met, id); }
  const defs = `<defs><linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${M[0]}"/><stop offset=".5" stop-color="${M[1]}"/><stop offset="1" stop-color="${M[2]}"/></linearGradient><clipPath id="${id}c"><path d="${forme}"/></clipPath></defs>`;
  const cadre = `<path d="${forme}" fill="none" stroke="${M[2]}" stroke-width="9" stroke-linejoin="round"/><path d="${forme}" fill="none" stroke="${met}" stroke-width="6.5" stroke-linejoin="round"/><path d="${forme}" fill="none" stroke="${M[0]}" stroke-width="1" stroke-linejoin="round" opacity=".7" transform="translate(80 78) scale(.955) translate(-80 -78)"/>`;
  const ombre = `<path d="${forme}" fill="#000" opacity=".18" transform="translate(0 3)"/>`;
  // Évolution de l'écusson : double filet (rang 2+), rivets (3+), fleuron en haut (5+), ailes derrière (6+, plus de plumes en montant)
  const aileN = i >= 9 ? 8 : i >= 8 ? i - 2 : i >= 5 ? Math.min(5, i - 2) : 0, aileX = i >= 8 ? (i - 7) * 16 : 0;
  // Ailes : plumes courbes en éventail, avec tuyau et barbes, plus nombreuses en montant
  const plume = (len, w) => `<path d="M0 0C${-len * .3}-${w} ${-len * .75}-${w * 1.1} ${-len}-${w * .2}C${-len * .8} ${w * .5} ${-len * .35} ${w * .6} 0 ${w * .35}z" fill="${met}" stroke="${M[2]}" stroke-width=".9" stroke-linejoin="round"/><path d="M-2 .2C${-len * .4}-${w * .2} ${-len * .7}-${w * .2} ${-len * .92}-${w * .15}" fill="none" stroke="${M[2]}" stroke-width=".6" opacity=".8"/>` + Array.from({ length: 4 }, (_, k) => { const x = -len * (.25 + k * .17); return `<path d="M${x} ${-w * .16}l${-len * .06} ${w * .55}" stroke="${M[2]}" stroke-width=".4" opacity=".55"/>`; }).join('');
  const ailes = aileN ? [-1, 1].map(sg => `<g transform="translate(80 0) scale(${sg} 1)">${Array.from({ length: aileN + 1 }, (_, k) => { const n = aileN + 1, a = -50 - aileX * .9 + k * ((80 + aileX * .95 + (i >= 9 ? 12 : 0)) / Math.max(1, n - 1)), len = 40 + aileN * 3.5 + aileX - k * 2.5;
    return `<g transform="translate(-46 ${58 - aileX * .3 + k * 3}) rotate(${a})">${plume(len, 8 + aileX / 8)}</g>`; }).reverse().join('')}</g>`).join('') : '';
  const filet = i >= 1 ? `<path d="${forme}" fill="none" stroke="${met}" stroke-width="1.6" transform="translate(80 76) scale(.86) translate(-80 -76)" opacity=".9"/>` : '';
  const PTS = [[0.1, 0.5], [0.9, 0.5], [0.5, 0.06], [0.22, 0.2], [0.78, 0.2], [0.16, 0.74], [0.84, 0.74]];
  const pierre = k => i < 8 ? null : i === 9 ? (sceptre || '#8e5bd6') : ['#c8203a', '#2f7fd0'][k % 2];
  const rivets = i >= 2 ? PTS.slice(0, i >= 8 ? 7 : Math.min(5, i)).filter(p => !(i >= 8 && p[1] < .1)).map(([u, v], k) => { const x = 14 + u * 132, y = 12 + v * 120, pc = pierre(k);
    return pc ? `<g transform="translate(${x} ${y})">${[45, 135, 225, 315].map(a => `<path d="M0 0l1-4.6h-2z" transform="rotate(${a}) translate(0 -.8)" fill="${met}" stroke="${M[2]}" stroke-width=".4"/>`).join('')}<ellipse rx="3.9" ry="3.3" fill="${met}" stroke="${M[2]}" stroke-width=".7"/><ellipse rx="2.9" ry="2.4" fill="${teinte(pc, -.35)}"/><path d="M-2.9 0A2.9 2.4 0 0 1 2.9 0L1.6 .3H-1.6z" fill="${teinte(pc, .15)}"/><path d="M-1.6-.9h3.2l.6 1.2h-4.4z" fill="${teinte(pc, .45)}"/><ellipse cx="0" cy="1.4" rx="1.8" ry=".7" fill="${teinte(pc, -.55)}" opacity=".7"/><path d="M-1.6-1.5l.8-.5" stroke="#fff" stroke-width=".6" stroke-linecap="round"/></g>`
      : `<circle cx="${x}" cy="${y}" r="2.2" fill="${met}" stroke="${M[2]}" stroke-width=".7"/>`; }).join('') : '';
  // second cadre extérieur pour les deux derniers rangs
  const cadre2 = i >= 8 ? `<path d="${forme}" fill="none" stroke="${M[2]}" stroke-width="3.4" transform="translate(80 76) scale(1.07) translate(-80 -76)"/><path d="${forme}" fill="none" stroke="${met}" stroke-width="2" transform="translate(80 76) scale(1.07) translate(-80 -76)"/>` : '';
  // Fleuron en haut (5+) : bouton de fleur en volutes, perle ou pierre au centre
  const fleuron = i >= 4 && i !== 8 && i !== 9 ? `<g transform="translate(80 8)"><path d="M0 4C-3 1-9 1-11 -3C-12-6-9-8-7-6C-8-4-6-2-3-2C-4-6-3-11 0-15C3-11 4-6 3-2C6-2 8-4 7-6C9-8 12-6 11-3C9 1 3 1 0 4z" fill="${met}" stroke="${M[2]}" stroke-width=".9" stroke-linejoin="round"/><path d="M0-12C-1.4-8-1.4-4 0-1" stroke="${M[0]}" stroke-width=".7" fill="none" opacity=".8"/><circle cy="-4" r="2" fill="${i >= 6 ? '#c8203a' : '#f6f1e4'}" stroke="${M[2]}" stroke-width=".5"/></g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-72 -56 304 218" width="${size}" height="${Math.round(size * 218 / 304)}">${defs}${ailes}${ombre}${cadre2}${nom === false ? `<g class="bfond">${fond}</g><g class="bic" transform="translate(0 ${DY_SANS[r.f] || 0})">${ic}</g>` : fond + ic}${filet}${cadre}${sertis}${rivets}${fleuron}${dessus}${ruban()}</svg>`;
};

window.CallItBadge = { svg: badgeSVG, rangs: RANGS };
})();
