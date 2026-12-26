// Les endroits de la boutique : où se place la caméra, jusqu'où on peut glisser, et le passage d'un endroit à l'autre
import * as THREE from 'three';
import { COIN, ETAGERES_MUR, H as HP, HU, FRONTON, PANNEAU, PU, TABLE, UNITES, VERRE, W, Z_AVANT } from './scene.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FOV = 48, TAN = Math.tan(FOV * Math.PI / 360);
// p : point regardé ; d : la droite de l'image ; n : vers la caméra ; h : hauteur visible (mètres) ; l : largeur à voir au moins ;
// lim : [gauche, droite, bas, haut] de ce que l'on peut faire défiler autour de p ; arrets : positions où le glissement s'arrête
export const ZONES = {
  table: { p: V(0, .7, 1.25), d: V(1, 0, 0), n: V(0, .42, 1), h: 1.66, l: 1.3, lim: [-.8, .8, -.69, 1.44], max: 2.9, milieu: 1 },
  blisters: { p: V(PANNEAU.x, 1.56, .675), d: V(0, 0, -1), n: V(1, 0, 0), h: 2.2, l: 1, lim: [-1.66, 1.66, -1.1, 1.1] },
  mur: { p: V(0, 1.44, Z_AVANT), d: V(1, 0, 0), n: V(0, 0, 1), h: 2.92, l: 1.34, lim: [-2.22, 2.22, -1.47, 1.5], arrets: UNITES, max: 3.95, pres: 1 },
  // le coin d'angle : chaque meuble un peu de biais, pour garder l'autre à côté dans l'image
  japon: { p: V(-W / 2 + PU, 1.46, COIN.japon.c), d: V(.2, 0, -.98), n: V(.98, 0, .2), h: 2.92, l: 1.2, lim: [-1.2, .75, -1.47, 1.5], max: 4.2, milieu: 1 },
  chine: { p: V(COIN.chine.c, 1.46, Z_AVANT), d: V(.98, 0, -.2), n: V(.2, 0, .98), h: 2.92, l: 1.2, lim: [-.75, 1.2, -1.47, 1.5], max: 4.2, milieu: 1 },
  vintage: { p: V(3.24, 1.45, (ETAGERES_MUR.z0 + ETAGERES_MUR.z1) / 2), d: V(0, 0, 1), n: V(-1, .2, 0), h: 1.56, l: .9, lim: [-1.22, 1.22, -.78, .8] },
};
for (const z of Object.values(ZONES)) { z.n.normalize(); z.h1 = new THREE.Vector3().crossVectors(z.n, z.d).normalize(); z.q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(z.d, z.h1, z.n)); }
// L'ordre du bouton › : on entre, les nouveautés, puis le tour de la pièce de gauche à droite
export const TOUR = [['entree'], ['table'], ['blisters'], ['japon'], ['chine'], ['mur', 0, 'displays'], ['mur', 1, 'etb'], ['mur', 2, 'coffrets'], ['vintage']];
export const ZONE_DE = { table: ['table'], blisters: ['blisters'], displays: ['mur', 0], japon: ['japon'], chine: ['chine'], etb: ['mur', 1], coffrets: ['mur', 2], vintage: ['vintage'] };

export function vues(cam) {
  const E = { zone: 'entree', u: 0, v: 0, zoom: 1, lacet: 0, tangage: 0, cible: { u: 0, v: 0, zoom: 1, lacet: 0, tangage: 0 }, vit: { u: 0, v: 0, zoom: 0, lacet: 0, tangage: 0 }, raideur: 9 };
  let L = 1, H = 1, bas = 0, haut = 0, vol = null; const A = { p: V(0, 0, 0), q: new THREE.Quaternion(), fov: FOV }, B = { p: V(0, 0, 0), q: new THREE.Quaternion(), fov: FOV }, Q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
  const utile = () => H - bas - haut, portrait = () => L < utile() * .9;
  // mètres visibles sur la hauteur de l'écran, dans le plan regardé
  const hauteur = (z, zoom) => { const v = Math.max(z.h, z.l * utile() / L) * H / utile(); return Math.min(v, (z.max || 9) * 2 * TAN) / zoom; };
  const parPixel = () => E.zone === 'entree' ? .0026 : hauteur(ZONES[E.zone], E.zoom) / H;
  function limites(z, zoom) { const m = hauteur(z, zoom) / H, a = L * m / 2, b = utile() * m / 2, [g, d, k, h] = z.lim; const f = (lo, hi, r) => hi - lo <= 2 * r ? [(lo + hi) / 2, (lo + hi) / 2] : [lo + r, hi - r]; return [f(g, d, a), f(k, h, b)]; }
  function borner(z, c) { const [[a, b], [k, h]] = limites(z, c.zoom); if (z.arrets && c.zoom < 1.06) c.u = Math.max(z.arrets[0], Math.min(z.arrets[z.arrets.length - 1], c.u)); else c.u = Math.max(a, Math.min(b, c.u)); c.v = Math.max(k, Math.min(h, c.v)); return c; }
  function pose(o) { // où est la caméra pour l'état du moment
    if (E.zone === 'entree') { const P = portrait(); o.p.set(P ? 1 : .45, P ? 1.8 : 1.62, P ? 4.75 : 3.1); eu.set((P ? -.018 : -.09) + E.tangage, (P ? .345 : .215) + E.lacet, 0); o.q.setFromEuler(eu); o.fov = P ? 74 : 53; o.pres = .2; return o; }
    const z = ZONES[E.zone], d = hauteur(z, E.zoom) / 2 / TAN; const p = z.pres ? Math.max(.2, d - 1.32) : .2, m = z.pres ? W / 2 - .02 - p * TAN * L / H : 99; // le comptoir et la table sont entre la caméra et le mur : on dessine à partir de derrière eux, sans jamais voir au-delà des murs
    o.p.copy(z.p).addScaledVector(z.d, Math.max(-m, Math.min(m, E.u))).addScaledVector(z.h1, E.v).addScaledVector(z.n, d); o.q.copy(z.q); o.fov = FOV; o.pres = p; return o;
  }
  function appliquer(o) { cam.position.copy(o.p); cam.quaternion.copy(o.q); cam.fov = o.fov; cam.near = o.pres; cam.aspect = L / H; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] -= (bas - haut) / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld(); }
  function aller(zone, c, t, vite) {
    const change = zone !== E.zone; A.p.copy(cam.position); A.q.copy(cam.quaternion); A.fov = cam.fov; A.pres = cam.near; E.zone = zone; const z = ZONES[zone], C = Object.assign({ u: 0, v: 0, zoom: 1, lacet: 0, tangage: 0 }, c); if (z) borner(z, C);
    if (!change && !vol) { Object.assign(E.cible, C); E.raideur = 7; return; }
    Object.assign(E, { u: C.u, v: C.v, zoom: C.zoom, lacet: C.lacet, tangage: C.tangage }); Object.assign(E.cible, C); for (const k in E.vit) E.vit[k] = 0; pose(B);
    const trajet = A.p.distanceTo(B.p), angle = A.q.angleTo(B.q); vol = vite ? null : { t0: t, d: Math.min(1.25, .5 + trajet * .13 + angle * .22), arc: Math.min(.36, trajet * .11) };
  }
  const allure = x => 1 - Math.pow(1 - x, 3.2) * (1 + 3.2 * x); // part de zéro, accélère vite, se pose en douceur
  function avancer(t, dt, tient) {
    let bouge = false; const w = E.raideur, e = Math.exp(-w * dt);
    if (!tient) for (const k of ['u', 'v', 'zoom', 'lacet', 'tangage']) { const d = E[k] - E.cible[k], q = (E.vit[k] + w * d) * dt; E.vit[k] = (E.vit[k] - w * q) * e; E[k] = E.cible[k] + (d + q) * e; if (Math.abs(E[k] - E.cible[k]) > 2e-4 || Math.abs(E.vit[k]) > 2e-3) bouge = true; else { E[k] = E.cible[k]; E.vit[k] = 0; } }
    pose(B);
    if (vol) { const x = Math.min(1, (t - vol.t0) / vol.d), s = allure(Math.max(0, x)); B.p.lerpVectors(A.p, B.p, s); B.p.y += Math.sin(Math.PI * s) * vol.arc; B.q.copy(Q.copy(A.q).slerp(B.q, s)); B.fov = A.fov + (B.fov - A.fov) * s; B.pres = A.pres + (B.pres - A.pres) * s; bouge = true; if (x >= 1) vol = null; }
    appliquer(B); return bouge;
  }
  return { E, aller, avancer, borner, limites, parPixel, hauteur, portrait, taille: (l, h, b, t) => { L = l; H = h; bas = b; haut = t; const z = ZONES[E.zone]; if (z) { borner(z, E.cible); if (z.arrets && E.cible.zoom < 1.06) { const a = z.arrets.reduce((m, x) => Math.abs(x - E.cible.u) < Math.abs(m - E.cible.u) ? x : m); E.cible.u = a; } Object.assign(E, { u: E.cible.u, v: E.cible.v }); } }, enVol: () => !!vol, depart: (dz, t, d) => { pose(B); A.p.copy(B.p); A.p.z += dz; A.q.copy(B.q); A.fov = B.fov; A.pres = B.pres; appliquer(A); vol = { t0: t, d, arc: 0 }; } };
}
