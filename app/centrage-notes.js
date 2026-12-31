/* CallIt! · Du centrage à la note : les barèmes des sociétés de gradation et le verdict. */
'use strict';

/* Leurs grilles en bref, d'après les pages officielles (relevé du 27/11/2026, à revoir tous les 3 mois avec les tarifs).
   Les notes au-dessus du Gem Mint 10 (Pristine, Black Label, 10+, Perfect) ne sont jamais promises par CallIt!. */
const CTR_GRIDS = [
  ['PSA', 'De 1 à 10, avec des demi-points sauf 9,5. Le 10 Gem Mint est le maximum.', 'https://www.psacard.com/gradingstandards'],
  ['BGS', 'De 1 à 10 avec demi-points et 4 sous-notes. Au-dessus du 9,5 Gem Mint : 10 Pristine, puis 10 Black Label (10 partout).', 'https://beckett.com/grading#scale'],
  ['CGC', 'De 1 à 10. Après le 9,5 Mint+ : 10 Gem Mint, puis 10 Pristine.', 'https://www.cgccards.com/card-grading/grading-scale/'],
  ['TAG', 'Un score sur 1 000 ramené de 1 à 10, sans 9,5. Au-dessus du 9 : 10 Gem Mint, puis 10 Pristine.', 'https://taggrading.com/pages/scale'],
  ['PCA', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : 10+.', 'https://pcagrade.com/en/ressources'],
  ['CCC', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : 10 Pristine (étiquette or), puis 10 Black Label.', 'https://cccgrading.com/en/grading-scale'],
  ['Collect Aura', 'De 1 à 10 avec 9,5. Après le 10 Gem Mint : Perfect 10 (10 dans les 4 sous-notes).', 'https://collectaura.com/en/pages/grading-scale'],
  ['GRAAD', 'De 1 à 10 avec demi-points. Le 10 Gem Mint est le maximum.', 'https://graad.eu/en/information/scale-votes-standard/']];

/* Verdict PSA, Beckett (BGS) et CGC. Seuils officiels relevés le 27/11/2026 :
   - PSA : PSA_CTR plus haut.
   - Beckett (beckett.com/grading, « Grading Scale », relu le 24/12/2026 sur leur nouveau site), sous-note centrage : 10 = 50/50 au recto,
     55/45 au verso ; 9,5 = 55/45, 60/40 ; 9 = 55/45, 70/30 ; 8 = 60/40, 80/20 ; 7 = 65/35, 90/10 ; 6 = 70/30, 95/5…
     Black Label = 10 dans les 4 sous-notes.
   - CGC (cgccards.uk) : Pristine 10 = 50/50 ; Gem Mint 10 = 55/45 au recto, 75/25 au verso ; 9 = 60/40, 90/10.
   Une photo se mesure à 1 point près : « 50/50 » accepte 51/49. À 52/48, on dit « limite », jamais « oui ». */
/* TAG (taggrading.com/pages/scale, lu le 17/12/2026) : le verso n'a pas le même seuil pour les cartes à jouer (TCG) et le sport.
   Gem Mint 10 = 55/45 au recto, 65/35 au verso TCG (70/30 sport) ; 9 = 60/40, 75/25 (90/10) ; 8,5 = 62,5/37,5, 85/15 (95/5).
   Pristine 10 (51/49 au recto, 52/48 au verso TCG) demande aussi des coins, bords et surface parfaits : pas affiché. */
const TAG_CTR = [[10, 55, 65, 70], [9, 60, 75, 90], [8.5, 62.5, 85, 95]]; // [note, recto, verso TCG, verso sport]
// [note, recto, verso] : les deux sens du recto doivent tenir dans le même chiffre. Un demi-point est à mi-chemin de ses deux voisins
const BGS_CTR = [[10, 50, 55], [9.5, 55, 60], [9, 55, 70], [8.5, 57.5, 75], [8, 60, 80], [7.5, 62.5, 85], [7, 65, 90], [6.5, 67.5, 92.5], [6, 70, 95], [5.5, 72.5, 95], [5, 75, 95],
  [4.5, 77.5, 100], [4, 80, 100], [3.5, 82.5, 100], [3, 85, 100], [2.5, 87.5, 100], [2, 90, 100], [1, 100, 100]];
// Sous-note centrage Beckett : f = pire sens du recto, v = pire sens du verso (null : pas mesuré)
const bgsCentrage = (f, v) => (BGS_CTR.find(([, a, b]) => (f == null || f <= a + (a === 50 ? 1 : 0)) && (v == null || v <= b)) || [1])[0];
/* PCA (29/12/2026) : seul le 10 a un centrage chiffré, 60/40 au recto et 75/25 au verso. En dessous, PCA ne donne pas de chiffre :
   on écrit « < 10 », jamais une note inventée. */
const PCA_CTR = [60, 75];
const CTR_TOL = 1;
function ctrGrades(rr, rv) {
  const dims = r => { const a = Math.max(r.lr, 100 - r.lr), b = Math.max(r.tb, 100 - r.tb); return [Math.min(a, b), Math.max(a, b)]; };
  const f = rr && dims(rr), bw = rv ? dims(rv)[1] : null;
  const G = { psa: Math.min(rr ? rr.psa : 10, rv ? rv.psa : 10), bgs: null, bl: null, cgc: null, tag: null, pca: null, pr: null, fw: f ? `${f[1]}/${100 - f[1]}` : '', bw: bw ? `${bw}/${100 - bw}` : '' };
  if (!f) return G;
  const bg = bgsCentrage(f[1], bw); G.bgs = bg >= 8 ? bg : 0;
  G.bl = f[1] > 50 + CTR_TOL + 1 ? 'front' : bw != null && bw > 55 + 2 ? 'back' : f[1] <= 50 + CTR_TOL && (bw == null || bw <= 55) ? 'oui' : 'limite';
  G.cgc = f[1] <= 55 && (bw == null || bw <= 75) ? 10 : f[1] <= 60 && (bw == null || bw <= 90) ? 9 : 0;
  const sport = typeof CTR.key === 'string' && CTR.key.startsWith('sport:'), tg = TAG_CTR.find(([, a, t, sp]) => f[1] <= a && (bw == null || bw <= (sport ? sp : t)));
  G.tag = tg ? tg[0] : 0;
  G.pca = f[1] <= PCA_CTR[0] && (bw == null || bw <= PCA_CTR[1]) ? 10 : 0;
  G.pr = G.cgc === 10 ? (f[1] <= 50 + CTR_TOL ? 'oui' : f[1] <= 50 + CTR_TOL + 1 ? 'limite' : null) : null;
  return G;
}
const ctrMotLimite = () => `<b class="ctr-mid">${F('limite')}</b>`;
const ctrBlackLabel = G => G.bl === 'oui' ? F('Black Label possible côté centrage : 50/50 à l’avant.') : G.bl === 'limite' ? F('Black Label : {0}. Il faut 50/50 à l’avant dans les deux sens, ici {1}.', ctrMotLimite(), G.fw) : G.bl === 'front' ? F('Pas de Black Label : il faut 50/50 à l’avant.') : G.bl === 'back' ? F('Pas de Black Label : il faut 55/45 à l’arrière.') : '';
const ctrPristine = G => G.pr === 'oui' ? F('Pristine 10 possible : 50/50 à l’avant.') : G.pr === 'limite' ? F('Pristine 10 : {0}, il faut 50/50.', ctrMotLimite()) : '';
const ctrSansBord = () => F('Carte sans bordure : simple indication, les gradeurs jugent à l’œil.');
// « Mesurer le centrage » : les notes sont sur l'image, dessous ne vient que ce qu'elle ne dit pas
function ctrReserves() {
  const rr = agFace('recto'), rv = agFace('verso'), G = ctrGrades(rr, rv);
  const notes = [ctrBlackLabel(G), ctrPristine(G), rr ? '' : F('Mesure l’avant pour la note.'), rr && window.CallItOr && CallItOr.deduit() ? F(CallItOr.deduit()) : '', CTR.type === 'full' && rr ? ctrSansBord() : ''].filter(Boolean);
  return `<div class="ctr-notes">${notes.map(x => `<div class="small">${x}</div>`).join('')}</div>`;
}
