// Où est posé chaque produit : une liste { pid, p, coin, x, y, z, ry, rx, h, w, prof, etiq } calculée depuis boutique3d/rayons.json.
// (x, y, z) : milieu du bas de la face avant ; ry : orientation (0 = vers l'entrée, π/2 = vers la droite, -π/2 = vers la gauche).
import { ETAGERES_MUR, ILOT, LU, MARCHE, MESURES, NIVEAUX, EP, PANNEAU, TABLE, UNITES, VERRE, Z_AVANT } from './scene.js';
import { RECU } from './lumiere.js';

export const HAUTEURS = { display: .272, etb: .226, bundle: .2, tin: .245, tinL: .218, upc: .236, coffret: .232, booster: .232, blister: .2, bb: .185, vieux: .205, deck: .205, ancien: .205 };
const PI2 = Math.PI / 2;

// Remplit une planche avec les premiers produits de la file qui y tiennent, puis répartit l'espace entre eux
function rangee(file, P, l, h, vide, max = 99) {
  const pris = []; let reste = l;
  for (let i = 0; i < file.length && pris.length < max;) { const p = P[file[i]], w = p.ra * h(p); if (w + vide <= reste) { pris.push([file[i], w, h(p)]); reste -= w + vide; file.splice(i, 1); } else if (pris.length && reste > l * .2 && i < 3) i++; else break; }
  const jeu = (l - pris.reduce((s, a) => s + a[1], 0)) / Math.max(1, pris.length); let x = -l / 2;
  return pris.map(([pid, w, hh]) => { const c = x + jeu / 2 + w / 2; x += jeu + w; return { pid, u: c, w, h: hh }; });
}
export function placer(R, P) {
  const L = [], poser = (o) => { const p = P[o.pid]; if (!p) return; L.push({ rx: 0, ry: 0, ...o, p, prof: p.rc ? p.rc * o.h : p.m === 'd' ? (p.pli ? .055 : .05) : p.m === 'b' ? .07 : .004 }); };
  const S = Object.fromEntries(Object.entries(R).map(([k, l]) => [k, l.map(String).filter(i => P[i])]));
  // les trois meubles du fond, de haut en bas
  const H = t => () => HAUTEURS[t], utile = LU - .1, unite = (i, coin, files) => files.forEach(([file, h, vide, max], k) => {
    const n = NIVEAUX.length - 1 - k; for (const a of rangee(file, P, utile, h, vide, max)) poser({ pid: a.pid, coin, x: UNITES[i] + a.u, y: NIVEAUX[n] + EP / 2, z: Z_AVANT - .034, h: a.h, w: a.w, mes: `m${i}${n}`, etiq: { x: UNITES[i] + a.u, y: NIVEAUX[n] - .0085, z: Z_AVANT + .007, ry: 0 } });
  });
  const d = H('display'), e = H('etb'); unite(0, 'displays', [[S.displays, d, .02], [S.displays, d, .02], [S.displays, d, .02], [S.displays, d, .02], [S.displays, d, .02], [S.bundles, H('bundle'), .022]]);
  unite(1, 'etb', [0, 1, 2, 3, 4, 5].map(() => [S.etb, e, .022, 5]));
  unite(2, 'coffrets', [[S.tins, H('tin'), .02], [S.upc, H('upc'), .016], [S.coffrets, H('coffret'), .016], [S.upc, H('upc'), .016], [S.coffrets, H('coffret'), .016], [S.tins2, H('tinL'), .016]]);
  // le mur des boosters : du plus récent (en haut à gauche) au plus ancien
  { const Q = PANNEAU, n = 5, m = Math.ceil(Math.min(S.boosters.length, 80) / n), pasZ = (Q.z1 - Q.z0 - .06) / m, pasY = (Q.y1 - Q.y0 - .03) / n, h = HAUTEURS.booster;
    S.boosters.slice(0, n * m).forEach((pid, i) => { const c = i % m, r = i / m | 0, z = Q.z1 - .03 - (c + .5) * pasZ, y = Q.y1 - .03 - r * pasY - h; poser({ pid, coin: 'boosters', x: Q.x + .028, y, z, ry: PI2, h, w: h * P[pid].ra, mes: 'panneau', etiq: { x: Q.x + .012, y: y - .04, z, ry: PI2 } }); }); }
  // la table des nouveautés : les grandes boîtes derrière, le reste devant
  { const T = TABLE, t = (...k) => S.table.filter(i => k.includes(P[i].t)), etb = t('etb'), dis = t('display'), petits = [...t('bundle'), ...t('bb'), ...t('blister'), ...t('booster')], y = T.y;
    const fond = [etb[0], dis[0], etb[1]].filter(Boolean), hf = p => p.t === 'display' ? .315 : .262, M = MARCHE;
    rangee(fond, P, 1.3, hf, .03).forEach(a => poser({ pid: a.pid, coin: 'table', x: a.u, y: M.y, z: M.z1 - .03, h: a.h, w: a.w, mes: 'table', etiq: { x: a.u, y: M.y - .012, z: M.z1 + .004, ry: 0, monte: 1 } })); // monte : la table cache ce qui est plus bas
    const hp = p => p.t === 'blister' ? .2 : p.t === 'booster' ? .18 : .195;
    rangee(petits, P, 1.5, hp, .02).forEach(a => { const mince = P[a.pid].m === 'p'; poser({ pid: a.pid, coin: 'table', x: a.u, y, z: T.z1 - .15, rx: mince ? -.2 : 0, h: a.h, w: a.w, mes: 'table', etiq: { x: a.u, y: y + .002, z: T.z1 - .07, ry: 0, plat: 1 } }); });
    // sous la table : les autres sorties de l'année
    [S.ilot, S.ilot2].forEach((f, j) => rangee(f, P, 2 * ILOT.x - .06, p => HAUTEURS[p.t] || .22, .018).forEach(a => poser({ pid: a.pid, coin: 'table', x: a.u, y: ILOT.y[j] + EP / 2, z: ILOT.z1 - .034, h: a.h, w: a.w, mes: 'ilot' + j, etiq: { x: a.u, y: ILOT.y[j] - .0085, z: ILOT.z1 + .007, ry: 0 } }))); }
  // la vitrine : les displays d'époque ; au mur, les decks et les boosters d'époque. Du plus ancien (à gauche) au plus récent
  { const V = VERRE, E = ETAGERES_MUR, ry = -PI2;
    rangee(S.vitrine, P, V.z1 - V.z0 - .08, H('vieux'), .03).forEach(a => { const z = (V.z0 + V.z1) / 2 + a.u; poser({ pid: a.pid, coin: 'vintage', x: V.x0 + .2, y: V.y0, z, ry, rx: P[a.pid].pli ? 0 : -.18, h: a.h, w: a.w, mes: 'verre', etiq: { x: V.x0 + .07, y: V.y0 + .002, z, ry, plat: 1 } }); });
    [[S.decks, 'deck', 0], [S.anciens, 'ancien', 1]].forEach(([f, t, j]) => rangee(f, P, E.z1 - E.z0 - .06, H(t), .05).forEach(a => { const z = (E.z0 + E.z1) / 2 + a.u, y = E.y[j] + .014; poser({ pid: a.pid, coin: 'vintage', x: E.x0 + (t === 'deck' ? .045 : .06), y, z, ry, rx: t === 'ancien' ? -.1 : 0, h: a.h, w: a.w, mes: 'mur' + j, etiq: { x: E.x0 - .006, y: E.y[j] - .004, z, ry } }); })); }
  return L;
}

// Lumière reçue à l'endroit d'un produit, en bas et en haut : adoucie, pour que chaque boîte reste lisible et garde ses couleurs
const INDEX = Object.fromEntries(MESURES.map((m, i) => [m.id, i]));
export function eclairage(o, y) {
  const m = MESURES[INDEX[o.mes]], a = RECU[INDEX[o.mes]], pos = [o.x, y, o.z], lu = Math.hypot(...m.u), lv = Math.hypot(...m.v);
  const s = pos.reduce((t, x, k) => t + (x - m.o[k]) * m.u[k], 0) / lu / lu, t = pos.reduce((q, x, k) => q + (x - m.o[k]) * m.v[k], 0) / lv / lv;
  const X = Math.min(.999, Math.max(0, s)) * (m.nu - 1), Y = Math.min(.999, Math.max(0, t)) * (m.nv - 1), i = X | 0, j = Y | 0, fx = X - i, fy = Y - j;
  const v = c => { const g = (p, q) => a[(q * m.nu + p) * 3 + c]; return ((g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy) / Math.PI; };
  const c = [v(0), v(1), v(2)], l = .3 * c[0] + .6 * c[1] + .1 * c[2] + 1e-4, k = Math.min(1.5, .42 + .52 * Math.pow(l, .7)); return c.map(x => k * (1 + (x / l - 1) * .45));
}
