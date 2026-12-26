// Boutique 3D de CallIt! : les meubles et les lumières, en mètres. Lu par la boutique (boutique.js) ET par le calcul de la
// lumière (cuire/) : si une mesure change ici, relancer « sh cuire/cuire.sh » puis « sh construire.sh ».
// Repère : x vers la droite, y vers le haut, z vers l'entrée ; le mur du fond (les trois meubles) est à z = -3.
export const W = 8.2, D = 6, H = 3, ZE = D / 2;
export const UNITES = [-1.55, 0, 1.55], LU = 1.25, PU = .42, HU = 2.24, FRONTON = .19;
export const NIVEAUX = [.1, .53, .96, 1.39, 1.82], EP = .028; // dessus des planches = niveau + EP / 2
export const HAUT_CASE = .38; // place libre au-dessus d'une planche
export const Z_AVANT = -D / 2 + PU; // bord avant des planches
export const PANNEAU = { x: -W / 2 + .02, y0: .62, y1: 2.3, z0: -.95, z1: 2.3 };
export const TABLE = { x: .8, z0: .6, z1: 1.36, y: .64 }, MARCHE = { x: .7, z0: .66, z1: .96, y: .77 }; // la marche surélève les boîtes du fond
export const ILOT = { x: .77, z0: .99, z1: 1.335, y: [.135] }; // les deux planches sous la table, ouvertes vers l'entrée
export const LAMPE = { x: .62, y: 2.42, z: 1 };
export const COMPTOIR = { x0: 2.6, x1: 3.34, z0: -1.25, z1: 1.35, y: .95 };
export const VERRE = { x0: 2.68, x1: 3.26, z0: -1.05, z1: .95, y0: .955, y1: 1.27 };
export const ETAGERES_MUR = { x0: W / 2 - .24, x1: W / 2, z0: -1.25, z1: 1.15, y: [1.44, 1.85] };

// Couleurs des matières (part de lumière rendue), en linéaire : elles servent au calcul de la lumière
export const MATIERES = {
  mur: [.044, .094, .070], sol: [.34, .228, .140], plafond: [.045, .050, .050], plinthe: [.020, .042, .032], laque: [.74, .72, .67], fond: [.060, .125, .093],
  planche: [.56, .40, .25], chant: [.56, .40, .25], perfore: [.52, .40, .26], noyer: [.085, .045, .026], pierre: [.035, .036, .040], velours: [.012, .026, .021], cadre: [.74, .72, .67], rail: [.01, .01, .01],
};

// Meubles : boîtes droites [matière, x0, y0, z0, x1, y1, z1, faces visibles, finesse de la lumière en mètres]
export const BOITES = [];
const B = (m, x0, y0, z0, x1, y1, z1, faces, pas) => BOITES.push({ m, a: [x0, y0, z0], b: [x1, y1, z1], faces, pas });
const F = Z_AVANT;
// Le coin d'angle, au fond à gauche : le Japon contre le mur de gauche, la Chine contre le mur du fond, côte à côte. Un peu plus étroits, fond en noyer.
// Chaque meuble est décrit de face (u vers la droite, p vers le visiteur) puis posé contre son mur
export const LC = 1.1, COIN = { chine: { c: -3.05, l: LC, mur: 'fond' }, japon: { c: -1.93, l: LC, mur: 'gauche' } };
export const poseMur = (M, u, y, q) => M.mur === 'gauche' ? [-W / 2 + q, y, M.c - u] : [M.c + u, y, -D / 2 + q]; // q : distance au mur
export const versMur = (M, v) => M.mur === 'gauche' ? [v[2], v[1], -v[0]] : v; // une direction
const MEUBLES = [...UNITES.map(c => ({ c, l: LU, mur: 'fond' })), ...Object.values(COIN)];
for (const M of MEUBLES) {
  const g = -M.l / 2, d = M.l / 2, i = .03, coin = M.l === LC, F = { '+x': '-z', '-x': '+z', '+z': '+x', '-z': '-x', '+y': '+y', '-y': '-y' };
  const P = (m, u0, y0, q0, u1, y1, q1, f, pas) => { const a = poseMur(M, u0, y0, q0), b = poseMur(M, u1, y1, q1), lo = a.map((v, k) => Math.min(v, b[k])), hi = a.map((v, k) => Math.max(v, b[k])); B(m, ...lo, ...hi, M.mur === 'gauche' ? f.replace(/[+-][xyz]/g, s => F[s]) : f, pas); };
  P('laque', g, 0, 0, g + i, HU, PU, '+x-x+z', .014);
  P('laque', d - i, 0, 0, d, HU, PU, '+x-x+z', .014);
  P(coin ? 'noyer' : 'fond', g + i, 0, 0, d - i, HU, .012, '+z', .012);
  for (const y of NIVEAUX) P('planche', g + i, y - EP / 2, .012, d - i, y + EP / 2, PU, '+y-y+z', .014);
  P('laque', g + i, HU - .03, .012, d - i, HU, PU, '-y', .02);
  P('plinthe', g + i, 0, PU - .04, d - i, NIVEAUX[0] - EP / 2, PU - .03, '+z', .03);
  P('laque', g, HU, 0, d, HU + FRONTON, PU + .01, '+z-x+x+y-y', .014);
}
// Panneau perforé des blisters
{ const P = PANNEAU, e = .035;
  B('perfore', -W / 2, P.y0, P.z0, P.x, P.y1, P.z1, '+x', .02);
  B('cadre', -W / 2, P.y1, P.z0 - e, P.x + .02, P.y1 + e, P.z1 + e, '+x+y-y', .03); B('cadre', -W / 2, P.y0 - e, P.z0 - e, P.x + .02, P.y0, P.z1 + e, '+x+y-y', .03);
  B('cadre', -W / 2, P.y0, P.z0 - e, P.x + .02, P.y1, P.z0, '+x+z-z', .03); B('cadre', -W / 2, P.y0, P.z1, P.x + .02, P.y1, P.z1 + e, '+x+z-z', .03); }
// Table des nouveautés : le plateau, la marche, et deux planches ouvertes vers l'entrée
{ const T = TABLE, I = ILOT, h = T.y - .045, X = T.x - .001;
  B('planche', -T.x, h, T.z0, T.x, T.y, T.z1, '+y-y+z-z+x-x', .014); B('planche', -MARCHE.x, T.y, MARCHE.z0, MARCHE.x, MARCHE.y, MARCHE.z1, '+y+z+x-x', .014);
  B('planche', -X, 0, T.z0 + .06, -I.x, h, I.z1 + .008, '-x+x+z-z', .02); B('planche', I.x, 0, T.z0 + .06, X, h, I.z1 + .008, '-x+x+z-z', .02);
  B('noyer', -I.x, 0, T.z0 + .08, I.x, h, I.z0 - .012, '-z', .03); B('fond', -I.x, I.y[0], I.z0 - .012, I.x, h, I.z0, '+z', .012);
  for (const y of I.y) B('planche', -I.x, y - EP / 2, I.z0, I.x, y + EP / 2, I.z1, '+y-y+z', .014);
  B('plinthe', -I.x, 0, I.z1 - .05, I.x, I.y[0] - EP / 2, I.z1 - .04, '+z', .03); }
// Comptoir, vitrine et étagères du mur de droite
{ const C = COMPTOIR, V = VERRE, E = ETAGERES_MUR;
  B('noyer', C.x0 + .04, 0, C.z0 + .04, C.x1 - .04, C.y - .03, C.z1 - .04, '-x+z-z+x', .025); B('pierre', C.x0, C.y - .03, C.z0, C.x1, C.y, C.z1, '+y-x+z-z', .014);
  B('velours', V.x0, C.y, V.z0, V.x1, V.y0, V.z1, '+y', .014);
  for (const y of E.y) B('planche', E.x0, y - .014, E.z0, E.x1, y + .014, E.z1, '+y-y-x+z-z', .014); }
// Rails des spots
for (const z of [-1.35, .75, 2.35]) B('rail', -3.4, H - .055, z - .02, 3.4, H - .025, z + .02, '-y+z-z', .06);
// Suspension au-dessus de la table
{ const P = LAMPE; B('rail', -P.x, P.y, P.z - .02, P.x, P.y + .035, P.z + .02, '+z-z+x-x-y', .06); for (const x of [-.5, .5]) B('rail', x - .002, P.y + .035, P.z - .002, x + .002, H, P.z + .002, '+z-z+x-x', .2); }
// Plinthes
B('plinthe', -W / 2, 0, -D / 2, -W / 2 + .015, .1, D / 2, '+x', .04); B('plinthe', W / 2 - .015, 0, -D / 2, W / 2, .1, D / 2, '-x', .04);
B('plinthe', -W / 2, 0, -D / 2, W / 2, .1, -D / 2 + .015, '+z', .04); 

// Les murs, le sol et le plafond : [matière, face, repère (axe fixe = valeur), étendue], normale vers l'intérieur
export const PLANS = [
  { m: 'sol', n: '+y', v: 0, u: [-W / 2, W / 2], w: [-D / 2, D / 2], pas: .028 },
  { m: 'plafond', n: '-y', v: H, u: [-W / 2, W / 2], w: [-D / 2, D / 2], pas: .06 },
  { m: 'mur', n: '+z', v: -D / 2, u: [-W / 2, W / 2], w: [0, H], pas: .022 },
  { m: 'mur', n: '-z', v: D / 2, u: [-W / 2, W / 2], w: [0, H], pas: .07 },
  { m: 'mur', n: '+x', v: -W / 2, u: [-D / 2, D / 2], w: [0, H], pas: .028 },
  { m: 'mur', n: '-x', v: W / 2, u: [-D / 2, D / 2], w: [0, H], pas: .028 },
];

// Lumières. bande : rectangle qui éclaire dans la direction n ; spot : petit disque dirigé
const CHAUD = [1, .86, .69], DOUX = [1, .90, .77], JOUR = [1, .95, .88], VERT = [.10, 1, .42], ROSE = [1, .84, .70];
// Japon et Chine : les deux meubles autour du milieu, avec leur drapeau en néon et une lueur de couleur au fond des étagères
export const DRAPEAU = { y: 2.72, l: .64, h: .427, q: .055 };
const LUEUR = { japon: [.62, .30, 1], chine: [1, .45, .12] }, ROUGE = [1, .035, .045], OR = [1, .62, .10], BLANC = [1, .93, .86];
export const LUMIERES = [];
const bande = (c, u, v, n, couleur, puissance, deux) => LUMIERES.push({ t: 'bande', c, u, v, n, l: couleur.map(x => x * puissance), deux: deux ? 1 : 0 });
const spot = (p, cible, puissance, dedans, dehors, couleur = CHAUD) => LUMIERES.push({ t: 'spot', p, cible, l: couleur.map(x => x * puissance), dedans, dehors, r: .035 });
const NOMS = new Map(Object.entries(COIN).map(([n, M]) => [M, n]));
for (const M of MEUBLES) for (const y of [...NIVEAUX.slice(1).map(v => v - EP / 2), HU - .03]) {
  const c = LUEUR[NOMS.get(M)], li = M.l / 2 - .05;
  bande(poseMur(M, 0, y - .003, PU - .022), versMur(M, [li, 0, 0]), versMur(M, [0, 0, .006]), [0, -1, 0], DOUX, c ? 30 : 24);
  bande(poseMur(M, 0, y - .003, .035), versMur(M, [li, 0, 0]), versMur(M, [0, 0, .005]), [0, -1, 0], c || DOUX, c ? 30 : 17); // au fond de chaque case : détache les boîtes du fond
}
// les drapeaux en néon, au-dessus du meuble de chaque pays
for (const [n, cadre, k] of [['japon', BLANC, 5], ['chine', ROUGE, 14]]) { const D = DRAPEAU, M = COIN[n], a = D.l / 2, b = D.h / 2, Q = (u, y) => poseMur(M, u, y, D.q), N = versMur(M, [0, 0, 1]);
  bande(Q(0, D.y + b), versMur(M, [a, 0, 0]), [0, .006, 0], N, cadre, k * 1.6, true); for (const s of [-1, 1]) bande(Q(s * a, D.y), versMur(M, [.006, 0, 0]), [0, b, 0], N, cadre, k, true);
  if (n === 'japon') bande(Q(0, D.y), versMur(M, [.11, 0, 0]), [0, .11, 0], N, ROUGE, 2.6, true); else bande(Q(-a + a / 3, D.y + b / 2), versMur(M, [.04, 0, 0]), [0, .04, 0], N, OR, 13, true); }
// lumière générale, très douce, qui vient du plafond
bande([0, H - .004, .2], [3.2, 0, 0], [0, 0, 2.2], [0, -1, 0], JOUR, .95);
export const SPOTS = [
  [[-2.1, -1.35], [-1.6, 1.05, -2.6], 21], [[-.75, -1.35], [-.5, 1.05, -2.6], 21], [[.75, -1.35], [.5, 1.05, -2.6], 21], [[2.1, -1.35], [1.6, 1.05, -2.6], 21], [[-2.85, -1.35], [-3.05, 1.2, -2.6], 24], [[-1.5, -1.35], [-3.7, 1.2, -1.93], 26],
  [[-2.1, 2.35], [-4.05, 1.35, 1.75], 25], [[-2.1, .75], [-4.05, 1.35, -.4], 25], [[-1.9, .75], [-4.05, 1.35, .7], 27],
  [[-.7, 2.35], [-.4, .98, .95], 21], [[.75, 2.35], [.42, .98, .95], 21], [[2, .75], [3.12, 1.1, .45], 17], [[1.6, .75], [3.12, 1.1, -.6], 19],
];
for (const [[x, z], cible, p] of SPOTS) { spot([x, H - .17, z], cible, p, .30, .66); B('rail', x - .027, H - .16, z - .027, x + .027, H - .055, z + .027, '+z-z+x-x-y', .05); }
bande([0, LAMPE.y - .003, LAMPE.z], [LAMPE.x - .02, 0, 0], [0, 0, .012], [0, -1, 0], DOUX, 60);
for (const y of [TABLE.y - .045]) { bande([0, y - .003, ILOT.z1 - .022], [ILOT.x - .02, 0, 0], [0, 0, .006], [0, -1, 0], DOUX, 24); bande([0, y - .003, ILOT.z0 + .025], [ILOT.x - .02, 0, 0], [0, 0, .005], [0, -1, 0], DOUX, 15); }
// Néon « CallIt! » : deux rectangles un peu devant le mur, éclairent des deux côtés (halo sur le mur)
export const NEON = { y: 2.69, z: -D / 2 + .045, l: 2.3, h: .575 };
bande([-.36, NEON.y - .01, NEON.z], [.44, 0, 0], [0, .05, 0], [0, 0, 1], ROSE, 5.5, true);
bande([.46, NEON.y, NEON.z], [.27, 0, 0], [0, .05, 0], [0, 0, 1], VERT, 6.5, true);
// Lumières de la vitrine et sous les étagères du mur
bande([VERRE.x0 + .02, VERRE.y1 - .008, (VERRE.z0 + VERRE.z1) / 2], [.006, 0, 0], [0, 0, (VERRE.z1 - VERRE.z0) / 2 - .03], [0, -1, 0], DOUX, 26);
for (const y of ETAGERES_MUR.y) bande([ETAGERES_MUR.x0 + .03, y - .018, (ETAGERES_MUR.z0 + ETAGERES_MUR.z1) / 2], [.006, 0, 0], [0, 0, (ETAGERES_MUR.z1 - ETAGERES_MUR.z0) / 2 - .03], [0, -1, 0], DOUX, 26);

// Où se trouvent les produits : grilles où la lumière reçue est mesurée (elles colorent les boîtes). o : coin, u et v : côtés, n : normale
export const MESURES = [];
for (const [n, M] of Object.entries(COIN)) NIVEAUX.forEach((y, j) => MESURES.push({ id: n + j, o: poseMur(M, -M.l / 2 + .065, y + .02, PU - .06), u: versMur(M, [M.l - .13, 0, 0]), v: [0, HAUT_CASE - .015, 0], n: versMur(M, [0, 0, 1]), nu: 9, nv: 8 }));
UNITES.forEach((c, i) => NIVEAUX.forEach((y, j) => MESURES.push({ id: `m${i}${j}`, o: [c - .56, y + .02, F - .06], u: [1.12, 0, 0], v: [0, HAUT_CASE - .015, 0], n: [0, 0, 1], nu: 9, nv: 8 })));
MESURES.push({ id: 'panneau', o: [PANNEAU.x + .1, PANNEAU.y0 + .05, PANNEAU.z1 - .05], u: [0, 0, PANNEAU.z0 - PANNEAU.z1 + .1], v: [0, PANNEAU.y1 - PANNEAU.y0 - .1, 0], n: [1, 0, 0], nu: 24, nv: 9 });
MESURES.push({ id: 'table', o: [-TABLE.x + .05, TABLE.y + .03, 1.1], u: [2 * TABLE.x - .1, 0, 0], v: [0, .3, 0], n: [0, 0, 1], nu: 9, nv: 5 });
ILOT.y.forEach((y, j) => MESURES.push({ id: 'ilot' + j, o: [-ILOT.x + .04, y + .02, ILOT.z1 - .055], u: [2 * ILOT.x - .08, 0, 0], v: [0, .29, 0], n: [0, 0, 1], nu: 11, nv: 7 }));
MESURES.push({ id: 'verre', o: [VERRE.x0 + .1, VERRE.y0 + .02, VERRE.z0 + .05], u: [0, 0, VERRE.z1 - VERRE.z0 - .1], v: [0, .25, 0], n: [-1, 0, 0], nu: 13, nv: 5 });
ETAGERES_MUR.y.forEach((y, j) => MESURES.push({ id: 'mur' + j, o: [ETAGERES_MUR.x0 + .07, y + .03, ETAGERES_MUR.z0 + .05], u: [0, 0, ETAGERES_MUR.z1 - ETAGERES_MUR.z0 - .1], v: [0, .24, 0], n: [-1, 0, 0], nu: 13, nv: 5 }));

// Une face d'une boîte droite : son coin, ses deux côtés et sa normale (u × v = n). Même ordre pour le dessin et pour la lumière.
export function face(a, b, f) {
  const [x0, y0, z0] = a, [x1, y1, z1] = b, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  switch (f) {
    case '+z': return { o: [x0, y0, z1], u: [dx, 0, 0], v: [0, dy, 0], n: [0, 0, 1] };
    case '-z': return { o: [x1, y0, z0], u: [-dx, 0, 0], v: [0, dy, 0], n: [0, 0, -1] };
    case '+x': return { o: [x1, y0, z1], u: [0, 0, -dz], v: [0, dy, 0], n: [1, 0, 0] };
    case '-x': return { o: [x0, y0, z0], u: [0, 0, dz], v: [0, dy, 0], n: [-1, 0, 0] };
    case '+y': return { o: [x0, y1, z1], u: [dx, 0, 0], v: [0, 0, -dz], n: [0, 1, 0] };
    default: return { o: [x0, y0, z0], u: [dx, 0, 0], v: [0, 0, dz], n: [0, -1, 0] };
  }
}
const longueur = v => Math.hypot(...v);
// Toutes les faces visibles, avec le nombre de points de lumière de chacune : [{ m, o, u, v, n, nu, nv }]
export function faces() {
  const out = [], poser = (m, a, b, f, pas) => { const q = face(a, b, f), n = l => Math.max(3, Math.round(l / pas) + 1); out.push({ m, ...q, nu: n(longueur(q.u)), nv: n(longueur(q.v)) }); };
  for (const p of PLANS) {
    const [u0, u1] = p.u, [w0, w1] = p.w, ax = p.n[1];
    const a = ax === 'y' ? [u0, p.v, w0] : ax === 'z' ? [u0, w0, p.v] : [p.v, w0, u0], b = ax === 'y' ? [u1, p.v, w1] : ax === 'z' ? [u1, w1, p.v] : [p.v, w1, u1];
    poser(p.m, a, b, p.n, p.pas);
  }
  for (const b of BOITES) for (const f of b.faces.match(/[+-][xyz]/g)) poser(b.m, b.a, b.b, f, b.pas);
  return out;
}
