// Boutique 3D de CallIt! : les meubles et les lumières, en mètres. Lu par la boutique (boutique.js) ET par le calcul de la
// lumière (cuire/) : si une mesure change ici, relancer « sh cuire/cuire.sh » puis « sh construire.sh ».
// Repère : x vers la droite, y vers le haut, z vers l'entrée ; le mur du fond (les trois meubles) est à z = -3.
export const W = 7, D = 6, H = 3;
export const UNITES = [-1.3, 0, 1.3], LU = 1.25, PU = .42, HU = 2.24, FRONTON = .19;
export const NIVEAUX = [.1, .452, .804, 1.156, 1.508, 1.86], EP = .028; // dessus des planches = niveau + EP / 2
export const HAUT_CASE = .322; // place libre au-dessus d'une planche
export const Z_AVANT = -D / 2 + PU; // bord avant des planches
export const PANNEAU = { x: -W / 2 + .02, y0: .56, y1: 2.36, z0: -2, z1: 1.6 };
export const TABLE = { x: .8, z0: .6, z1: 1.36, y: .88 }, MARCHE = { x: .7, z0: .66, z1: .96, y: 1.05 }; // la marche surélève les boîtes du fond
export const ILOT = { x: .77, z0: .99, z1: 1.335, y: [.5, .135] }; // les deux planches sous la table, ouvertes vers l'entrée
export const LAMPE = { x: .62, y: 2.42, z: 1 };
export const COMPTOIR = { x0: 2.38, x1: 3.12, z0: -1.25, z1: 1.35, y: .95 };
export const VERRE = { x0: 2.46, x1: 3.04, z0: -1.05, z1: .95, y0: .955, y1: 1.27 };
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
for (const c of UNITES) {
  const g = c - LU / 2, d = c + LU / 2, i = .03;
  B('laque', g, 0, -D / 2, g + i, HU, F, '+x-x+z', .014);
  B('laque', d - i, 0, -D / 2, d, HU, F, '+x-x+z', .014);
  B('fond', g + i, 0, -D / 2, d - i, HU, -D / 2 + .012, '+z', .012);
  for (const y of NIVEAUX) B('planche', g + i, y - EP / 2, -D / 2 + .012, d - i, y + EP / 2, F, '+y-y+z', .014);
  B('laque', g + i, HU - .03, -D / 2 + .012, d - i, HU, F, '-y', .02);
  B('plinthe', g + i, 0, F - .04, d - i, NIVEAUX[0] - EP / 2, F - .03, '+z', .03);
  B('laque', g, HU, -D / 2, d, HU + FRONTON, F + .01, '+z-x+x+y-y', .014);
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
  B('noyer', -I.x, 0, T.z0 + .08, I.x, h, I.z0 - .012, '-z', .03); B('fond', -I.x, I.y[1], I.z0 - .012, I.x, h, I.z0, '+z', .012);
  for (const y of I.y) B('planche', -I.x, y - EP / 2, I.z0, I.x, y + EP / 2, I.z1, '+y-y+z', .014);
  B('plinthe', -I.x, 0, I.z1 - .05, I.x, I.y[1] - EP / 2, I.z1 - .04, '+z', .03); }
// Comptoir, vitrine et étagères du mur de droite
{ const C = COMPTOIR, V = VERRE, E = ETAGERES_MUR;
  B('noyer', C.x0 + .04, 0, C.z0 + .04, C.x1 - .04, C.y - .03, C.z1 - .04, '-x+z-z+x', .025); B('pierre', C.x0, C.y - .03, C.z0, C.x1, C.y, C.z1, '+y-x+z-z', .014);
  B('velours', V.x0, C.y, V.z0, V.x1, V.y0, V.z1, '+y', .014);
  for (const y of E.y) B('planche', E.x0, y - .014, E.z0, E.x1, y + .014, E.z1, '+y-y-x+z-z', .014); }
// Rails des spots
for (const z of [-1.35, .75, 2.35]) B('rail', -2.9, H - .055, z - .02, 2.9, H - .025, z + .02, '-y+z-z', .06);
// Suspension au-dessus de la table
{ const P = LAMPE; B('rail', -P.x, P.y, P.z - .02, P.x, P.y + .035, P.z + .02, '+z-z+x-x-y', .06); for (const x of [-.5, .5]) B('rail', x - .002, P.y + .035, P.z - .002, x + .002, H, P.z + .002, '+z-z+x-x', .2); }
// Plinthes
B('plinthe', -W / 2, 0, -D / 2, -W / 2 + .015, .1, D / 2, '+x', .04); B('plinthe', W / 2 - .015, 0, -D / 2, W / 2, .1, D / 2, '-x', .04);
B('plinthe', -W / 2, 0, -D / 2, UNITES[0] - LU / 2, .1, -D / 2 + .015, '+z', .04); B('plinthe', UNITES[2] + LU / 2, 0, -D / 2, W / 2, .1, -D / 2 + .015, '+z', .04);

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
export const LUMIERES = [];
const bande = (c, u, v, n, couleur, puissance, deux) => LUMIERES.push({ t: 'bande', c, u, v, n, l: couleur.map(x => x * puissance), deux: deux ? 1 : 0 });
const spot = (p, cible, puissance, dedans, dehors, couleur = CHAUD) => LUMIERES.push({ t: 'spot', p, cible, l: couleur.map(x => x * puissance), dedans, dehors, r: .035 });
for (const c of UNITES) for (const y of [...NIVEAUX.slice(1).map(v => v - EP / 2), HU - .03]) bande([c, y - .003, F - .022], [LU / 2 - .05, 0, 0], [0, 0, .006], [0, -1, 0], DOUX, 24);
// au fond de chaque case : une bande contre le panneau, qui détache les boîtes du fond
for (const c of UNITES) for (const y of [...NIVEAUX.slice(1).map(v => v - EP / 2), HU - .03]) bande([c, y - .003, -D / 2 + .035], [LU / 2 - .05, 0, 0], [0, 0, .005], [0, -1, 0], DOUX, 17);
// lumière générale, très douce, qui vient du plafond
bande([0, H - .004, .2], [2.7, 0, 0], [0, 0, 2.2], [0, -1, 0], JOUR, .95);
export const SPOTS = [
  [[-1.95, -1.35], [-1.35, 1.05, -2.6], 20], [[-.65, -1.35], [-.45, 1.05, -2.6], 20], [[.65, -1.35], [.45, 1.05, -2.6], 20], [[1.95, -1.35], [1.35, 1.05, -2.6], 20],
  [[-1.5, .75], [-3.45, 1.35, 1.0], 25], [[-1.5, -1.35], [-3.45, 1.35, -1.4], 25], [[-1.3, .75], [-3.45, 1.35, -.2], 27],
  [[-.7, 2.35], [-.4, .98, .95], 21], [[.75, 2.35], [.42, .98, .95], 21], [[1.75, .75], [2.9, 1.1, .45], 17], [[1.75, -1.35], [2.9, 1.1, -.6], 17],
];
for (const [[x, z], cible, p] of SPOTS) { spot([x, H - .17, z], cible, p, .30, .66); B('rail', x - .027, H - .16, z - .027, x + .027, H - .055, z + .027, '+z-z+x-x-y', .05); }
bande([0, LAMPE.y - .003, LAMPE.z], [LAMPE.x - .02, 0, 0], [0, 0, .012], [0, -1, 0], DOUX, 60);
for (const y of [TABLE.y - .045, ILOT.y[0] - EP / 2]) { bande([0, y - .003, ILOT.z1 - .022], [ILOT.x - .02, 0, 0], [0, 0, .006], [0, -1, 0], DOUX, 24); bande([0, y - .003, ILOT.z0 + .025], [ILOT.x - .02, 0, 0], [0, 0, .005], [0, -1, 0], DOUX, 15); }
// Néon « CallIt! » : deux rectangles un peu devant le mur, éclairent des deux côtés (halo sur le mur)
export const NEON = { y: 2.69, z: -D / 2 + .045, l: 2.3, h: .575 };
bande([-.36, NEON.y - .01, NEON.z], [.44, 0, 0], [0, .05, 0], [0, 0, 1], ROSE, 5.5, true);
bande([.46, NEON.y, NEON.z], [.27, 0, 0], [0, .05, 0], [0, 0, 1], VERT, 6.5, true);
// Lumières de la vitrine et sous les étagères du mur
bande([VERRE.x0 + .02, VERRE.y1 - .008, (VERRE.z0 + VERRE.z1) / 2], [.006, 0, 0], [0, 0, (VERRE.z1 - VERRE.z0) / 2 - .03], [0, -1, 0], DOUX, 26);
for (const y of ETAGERES_MUR.y) bande([ETAGERES_MUR.x0 + .03, y - .018, (ETAGERES_MUR.z0 + ETAGERES_MUR.z1) / 2], [.006, 0, 0], [0, 0, (ETAGERES_MUR.z1 - ETAGERES_MUR.z0) / 2 - .03], [0, -1, 0], DOUX, 26);

// Où se trouvent les produits : grilles où la lumière reçue est mesurée (elles colorent les boîtes). o : coin, u et v : côtés, n : normale
export const MESURES = [];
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
