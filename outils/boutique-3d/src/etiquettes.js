// Les étiquettes de prix (une seule image pour toutes), les enseignes des rayons et le néon « CallIt! »
import * as THREE from 'three';
import { COIN, ETAGERES_MUR, HU, FRONTON, LU, NEON, PANNEAU, PU, UNITES, poseMur, W, Z_AVANT } from './scene.js';

const F = (a, n) => new THREE.Float32BufferAttribute(a, n);
function toile(l, h) { const c = document.createElement('canvas'); c.width = l; c.height = h; return [c, c.getContext('2d')]; }
function carte(c, rendu) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, rendu.capabilities.getMaxAnisotropy()); return t; }

export const LE = .128, HE = .043; // taille d'une étiquette, en mètres
// Deux boîtes presque pareilles n'ont pas le même prix (Règne Delta et sa version Pokémon Center) : une étiquette plus grande dit
// laquelle est laquelle. mention(pid) : ce qu'il faut écrire au-dessus du prix, ou rien.
const LM = .232, HM = .086;
export function etiquettes(rendu, liste, prix, mention) {
  const CL = 256, CH = 86, COL = 8, avec = liste.filter(o => prix(o.pid)), dites = avec.filter(o => mention(o.pid)), autres = avec.filter(o => !mention(o.pid));
  const haut = Math.ceil(dites.length / 4) * 2, lignes = Math.max(1, haut + Math.ceil(autres.length / COL)), [c, x] = toile(COL * CL, lignes * CH), pos = [], uv = [], idx = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(); x.textAlign = 'center'; x.textBaseline = 'middle';
  const ecrire = (t, k, gras, l, X, Y) => { do { x.font = `${gras} ${k}px Geist, system-ui, sans-serif`; k -= 2; } while (x.measureText(t).width > l && k > 20); x.fillText(t, X, Y); };
  const poser = (o, a, b, cl, ch, l, h) => {
    const e = o.etiq, t = mention(o.pid), bas = e.monte ? -HE / 2 : HE / 2 - h; x.fillStyle = '#fbfaf6'; x.fillRect(a, b, cl, ch); x.fillStyle = '#0b7a49'; x.fillRect(a, b, 9, ch); x.fillStyle = '#17201c';
    if (t) { ecrire(t, 54, 500, cl - 34, a + cl / 2 + 4, b + ch * .3); ecrire(prix(o.pid), 62, 600, cl - 34, a + cl / 2 + 4, b + ch * .71); } else ecrire(prix(o.pid), 50, 600, cl - 34, a + cl / 2 + 4, b + ch / 2 + 3);
    if (e.plat) m.makeRotationFromEuler(new THREE.Euler(-.7, e.ry, 0, 'YXZ')).setPosition(e.x, e.y, e.z); else m.makeRotationY(e.ry).setPosition(e.x, e.y + bas, e.z + (t && e.monte ? .028 : 0)); // devant l'ombre de la boîte
    const n = pos.length / 3; [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([p, q]) => { v.set(p * l / 2, q * h, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push((a + (p + 1) / 2 * cl + (p < 0 ? 1 : -1)) / c.width, 1 - (b + (1 - q) * ch + (q ? 1 : -1)) / c.height); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  dites.forEach((o, i) => poser(o, i % 4 * 2 * CL, (i / 4 | 0) * 2 * CH, Math.round(2 * CH * LM / HM), 2 * CH, LM, HM));
  autres.forEach((o, i) => poser(o, i % COL * CL, (haut + (i / COL | 0)) * CH, CL, CH, LE, HE));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', F(pos, 3)); g.setAttribute('uv', F(uv, 2)); g.setIndex(idx);
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: carte(c, rendu), color: new THREE.Color(.84, .82, .78), side: THREE.DoubleSide })); o.frustumCulled = false; o.name = 'etiquettes'; return o;
}

// Enseignes : le nom du rayon, en Fraunces, sur le fronton des meubles et sur les murs
export function enseignes(rendu, textes) {
  const G = new THREE.Group(), poser = (texte, l, h, taille, couleur, p, ry, gauche) => {
    if (!texte) return; const [c, x] = toile(1024, Math.round(1024 * h / l)); let k = taille * 1024 / l; x.fillStyle = couleur; x.textAlign = gauche ? 'left' : 'center'; x.textBaseline = 'middle'; do { x.font = `600 ${k}px Fraunces, Georgia, serif`; k *= .96; } while (x.measureText(texte).width > 960);
    x.fillText(texte, gauche ? 8 : 512, c.height / 2 + k * .04); const o = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ map: carte(c, rendu), transparent: true, depthWrite: false })); o.position.set(...p); o.rotation.y = ry; o.renderOrder = 2; o.name = 'enseigne'; G.add(o);
  };
  ['displays', 'etb', 'coffrets'].forEach((k, i) => poser(textes[k], LU - .1, FRONTON * .9, .088, '#12382a', [UNITES[i], HU + FRONTON / 2, Z_AVANT + .0125], 0));
  for (const n in COIN) poser(textes[n], COIN[n].l - .1, FRONTON * .9, .088, '#12382a', poseMur(COIN[n], 0, HU + FRONTON / 2, PU + .0125), COIN[n].mur === 'gauche' ? Math.PI / 2 : 0);
  poser(textes.blisters, 1.6, .2, .125, '#f3efe4', [-W / 2 + .012, PANNEAU.y1 + .16, PANNEAU.z1 - .8], Math.PI / 2, 1);
  poser(textes.vintage, 1.6, .2, .125, '#f3efe4', [W / 2 - .012, ETAGERES_MUR.y[1] + .36, ETAGERES_MUR.z0 + .8], -Math.PI / 2, 1);
  return G;
}

// Néon : « Call » blanc rosé, « It! » vert. Le halo sur le mur vient du calcul de la lumière ; ici, le tube et sa lueur proche
export function neon() {
  const [c, x] = toile(1536, 384); x.textBaseline = 'middle'; x.lineJoin = x.lineCap = 'round'; const T = 300; x.font = `${T}px Sacramento, cursive`; const a = 'Call', b = 'It!', wa = x.measureText(a).width, wb = x.measureText(b).width, d = (1536 - wa - wb) / 2, y = 205;
  const tube = (t, X, lueur, corps) => { for (const [f, l, o] of [[60, 16, .30], [26, 12, .55], [9, 8, .9]]) { x.save(); x.shadowColor = lueur; x.shadowBlur = f; x.globalAlpha = o; x.strokeStyle = lueur; x.lineWidth = l * .5; x.strokeText(t, X, y); x.restore(); } x.strokeStyle = corps; x.lineWidth = 3.4; x.strokeText(t, X, y); x.fillStyle = corps; x.fillText(t, X, y); };
  tube(a, d, '#ff9a7a', '#fff4ec'); tube(b, d + wa, '#1fe07d', '#d9ffe8');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const o = new THREE.Mesh(new THREE.PlaneGeometry(NEON.l, NEON.h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1.35, 1.35, 1.35) })); o.position.set(0, NEON.y, NEON.z + .01); o.renderOrder = 3; o.name = 'neon'; return o;
}
