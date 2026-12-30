// Où est posé chaque produit : une liste { pid, p, coin, x, y, z, ry, rx, h, w, prof, etiq } calculée depuis boutique3d/rayons.json.
// (x, y, z) : milieu du bas de la face avant ; ry : orientation (0 = vers l'entrée, π/2 = vers la droite, -π/2 = vers la gauche).
import { COIN, ETAGERES_MUR, ILOT, LU, MARCHE, MESURES, NIVEAUX, EP, PANNEAU, PU, poseMur, TABLE, UNITES, VERRE, Z_AVANT } from './scene.js';
import { RECU } from './lumiere.js';

export const HAUTEURS = { display: .272, etb: .226, bundle: .2, tin: .245, tinL: .218, upc: .236, coffret: .232, blister: .2, bb: .185, vieux: .205, deck: .205, bl3: .262, djp: .236, cjp: .2, dcn: .204, gcn: .21, fcn: .24 };
const PI2 = Math.PI / 2;

// Remplit une planche avec les premiers produits de la file qui y tiennent, puis répartit l'espace entre eux
function rangee(file, P, l, h, vide, max = 99) {
  const pris = []; let reste = l;
  for (let i = 0; i < file.length && pris.length < max;) { const p = P[file[i]], w = p.ra * h(p); if (w + vide <= reste) { pris.push([file[i], w, h(p)]); reste -= w + vide; file.splice(i, 1); } else if (pris.length && reste > l * .2 && i < 3) i++; else break; }
  const jeu = (l - pris.reduce((s, a) => s + a[1], 0)) / Math.max(1, pris.length); let x = -l / 2;
  return pris.map(([pid, w, hh]) => { const c = x + jeu / 2 + w / 2; x += jeu + w; return { pid, u: c, w, h: hh }; });
}
export function placer(R, P, theme) { // theme : les boîtes du jour, au milieu de la table
  const L = [], poser = (o) => { const p = P[o.pid]; if (!p) return; L.push({ rx: 0, ry: 0, ...o, p, prof: p.rc ? p.rc * o.h : p.m === 'd' ? (p.pli ? .055 : .05) : p.m === 'b' ? .07 : .004 }); };
  const S = Object.fromEntries(Object.entries(R).filter(([, l]) => typeof l[0] !== 'object').map(([k, l]) => [k, l.map(String).filter(i => P[i])]));
  // les trois meubles du fond, de haut en bas
  const H = t => () => HAUTEURS[t], utile = LU - .1, unite = (i, coin, files) => files.forEach(([file, h, vide, max], k) => {
    const n = NIVEAUX.length - 1 - k; for (const a of rangee(file, P, utile, h, vide, max)) poser({ pid: a.pid, coin, x: UNITES[i] + a.u, y: NIVEAUX[n] + EP / 2, z: Z_AVANT - .034, h: a.h, w: a.w, mes: `m${i}${n}`, etiq: { x: UNITES[i] + a.u, y: NIVEAUX[n] - .0085, z: Z_AVANT + .007, ry: 0 } });
  });
  const d = H('display'), e = H('etb'); unite(0, 'displays', [[S.displays, d, .02, 4], [S.displays, d, .02, 4], [S.displays, d, .02, 4], [S.displays, d, .02, 4], [S.bundles, H('bundle'), .022, 5]]);
  unite(1, 'etb', [0, 1, 2, 3, 4].map(() => [S.etb, e, .022, 3]));
  unite(2, 'coffrets', [[S.tins, H('tin'), .02, 4], [S.upc, H('upc'), .016, 2], [S.coffrets, H('coffret'), .016, 3], [S.upc, H('upc'), .016, 2], [S.coffrets, H('coffret'), .016, 3]]);
  // le coin d'angle : R.japon et R.chine, cinq planches de haut en bas
  for (const n of ['japon', 'chine']) R[n].forEach((file, r) => { const M = COIN[n], j = NIVEAUX.length - 1 - r, ry = M.mur === 'gauche' ? PI2 : 0;
    rangee(file.map(String), P, M.l - .1, p => HAUTEURS[p.t] || HAUTEURS.cjp, .022, 3).forEach(a => { const v = poseMur(M, a.u, NIVEAUX[j] + EP / 2, PU - .034), e = poseMur(M, a.u, NIVEAUX[j] - .0085, PU + .007); poser({ pid: a.pid, coin: n, x: v[0], y: v[1], z: v[2], ry, h: a.h, w: a.w, mes: n + j, etiq: { x: e[0], y: e[1], z: e[2], ry } }); }); });
  // le mur des blisters de deux ou trois boosters : du plus récent (en haut à gauche) au plus ancien. Jamais de booster à l'unité (Jérémie, 25/12/2026)
  { const Q = PANNEAU, n = 4, m = 9, pasZ = (Q.z1 - Q.z0 - .05) / m, pasY = (Q.y1 - Q.y0 - .02) / n;
    S.blisters.slice(0, n * m).forEach((pid, i) => { const ra = P[pid].ra, h = Math.min(HAUTEURS.bl3, .292 / ra), c = i % m, r = i / m | 0, z = Q.z1 - .025 - (c + .5) * pasZ, y = Q.y1 - .026 - r * pasY - h; poser({ pid, coin: 'blisters', x: Q.x + .03, y, z, ry: PI2, h, w: h * ra, mes: 'panneau', etiq: { x: Q.x + .012, y: y - .036, z, ry: PI2 } }); }); }
  // la table des nouveautés : les grandes boîtes derrière, le reste devant
  { const T = TABLE, t = (...k) => S.table.filter(i => k.includes(P[i].t)), petits = [...t('bundle'), ...t('bb'), ...t('blister')], y = T.y;
    const fond = theme.boites.map(String), hf = p => p.t === 'display' ? .315 : .262, M = MARCHE;
    rangee(fond, P, 1.3, hf, .03).forEach(a => poser({ pid: a.pid, coin: 'table', x: a.u, y: M.y, z: M.z1 - .03, h: a.h, w: a.w, mes: 'table', etiq: { x: a.u, y: M.y - .012, z: M.z1 + .004, ry: 0, monte: 1 } })); // monte : la table cache ce qui est plus bas
    const hp = p => p.t === 'blister' ? .2 : .195;
    rangee(petits, P, 1.5, hp, .02, 4).forEach(a => { const mince = P[a.pid].m === 'p'; poser({ pid: a.pid, coin: 'table', x: a.u, y, z: T.z1 - .15, rx: mince ? -.2 : 0, h: a.h, w: a.w, mes: 'table', etiq: { x: a.u, y: y + .002, z: T.z1 - .07, ry: 0, plat: 1 } }); });
    // sous la table : les autres sorties de l'année
    rangee(S.ilot, P, 2 * ILOT.x - .06, p => HAUTEURS[p.t] || .22, .018, 3).forEach(a => poser({ pid: a.pid, coin: 'table', x: a.u, y: ILOT.y[0] + EP / 2, z: ILOT.z1 - .034, h: a.h, w: a.w, mes: 'ilot0', etiq: { x: a.u, y: ILOT.y[0] - .0085, z: ILOT.z1 + .007, ry: 0 } })); }
  // la vitrine : les displays d'époque ; au mur, les decks d'époque. Du plus ancien (à gauche) au plus récent
  { const V = VERRE, E = ETAGERES_MUR, ry = -PI2;
    rangee(S.vitrine, P, V.z1 - V.z0 - .08, H('vieux'), .03).forEach(a => { const z = (V.z0 + V.z1) / 2 + a.u; poser({ pid: a.pid, coin: 'vintage', x: V.x0 + .2, y: V.y0, z, ry, rx: P[a.pid].pli ? 0 : -.18, h: a.h, w: a.w, mes: 'verre', etiq: { x: V.x0 + .07, y: V.y0 + .002, z, ry, plat: 1 } }); });
    [S.decks, S.decks2].forEach((f, j) => rangee(f, P, E.z1 - E.z0 - .06, H('deck'), .05).forEach(a => { const z = (E.z0 + E.z1) / 2 + a.u, y = E.y[j] + .014; poser({ pid: a.pid, coin: 'vintage', x: E.x0 + .045, y, z, ry, h: a.h, w: a.w, mes: 'mur' + j, etiq: { x: E.x0 - .006, y: E.y[j] - .004, z, ry } }); })); }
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
