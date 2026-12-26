// Le produit que l'on prend en main : il quitte son rayon, vient devant (le reste s'assombrit) et y retourne quand on ferme
import * as THREE from 'three';
import { TEINTE, facesDe } from './produits.js';

const VIDE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); VIDE.needsUpdate = true;
const allure = x => 1 - Math.pow(1 - x, 3.2) * (1 + 3.2 * x);
export function vedette(rendu, pile, photo, demander) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, .04, 20), nuit = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: '#080a09', transparent: true, opacity: 0, depthTest: false, depthWrite: false })); nuit.position.z = -12; nuit.renderOrder = -1; scene.add(nuit);
  const photos = new Map(), m = new THREE.Matrix4(), v = new THREE.Vector3(), un = new THREE.Vector3(), eu = new THREE.Euler();
  function charger(o) { // la photo en grand ; en attendant, celle du rayon
    let r = photos.get(o.pid); if (r) return r; r = { t: null }; photos.set(o.pid, r); const im = new Image(); im.decoding = 'async'; im.src = photo(o.p.f);
    im.decode().then(() => { const t = new THREE.Texture(im); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true; t.flipY = false; t.anisotropy = Math.min(8, rendu.capabilities.getMaxAnisotropy()); t.needsUpdate = true; rendu.initTexture(t); r.t = t; for (const x of tous) if (x.o.pid === o.pid) habiller(x); demander(); }).catch(() => {});
    if (photos.size > 14) { const [k, a] = photos.entries().next().value; if (!tous.some(x => x.o.pid === k)) { if (a.t) a.t.dispose(); photos.delete(k); } } return r;
  }
  const habiller = x => { const r = photos.get(x.o.pid); if (r && r.t) { x.mat.uniforms.photo.value = r.t; x.mat.uniforms.nette.value = 1; } };
  let tous = [];
  function creer(o) {
    const pos = [], uvl = [], lum = [], etu = [], face = [], idx = [];
    for (const f of facesDe(o.p, o.h, o.prof)) { const n = pos.length / 3; f.s.forEach((s, k) => { pos.push(s[0], s[1] - o.h / 2, s[2] + o.prof / 2); uvl.push(f.uv[k][0], 1 - f.uv[k][1], o.couche); const L = o.lum[s[1] > o.h * .5 ? 1 : 0]; lum.push(L[0] * f.k, L[1] * f.k, L[2] * f.k); etu.push(f.k > .95 ? 1 : Math.min(1, f.k * 1.12)); face.push(f.k > .84 && f.k < 1.04 ? 1 : 0); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const F = (a, n) => new THREE.Float32BufferAttribute(a, n), g = new THREE.BufferGeometry(); g.setAttribute('position', F(pos, 3)); g.setAttribute('uvl', F(uvl, 3)); g.setAttribute('lum', F(lum, 3)); g.setAttribute('etu', F(etu, 1)); g.setAttribute('face', F(face, 1)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ uniforms: { cartes: { value: pile }, photo: { value: VIDE }, nette: { value: 0 }, clair: { value: 0 } }, transparent: true, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 uvl, lum; attribute float etu, face; varying vec3 vUv, vLum; varying float vE, vF; void main() { vUv = uvl; vLum = lum; vE = etu; vF = face; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray cartes; uniform sampler2D photo; uniform float nette, clair; varying vec3 vUv, vLum; varying float vE, vF; ${TEINTE}
        void main() { vec4 t = texture(cartes, vUv); float a = clamp((t.a - .5) / max(fwidth(t.a), .001) + .5, 0., 1.); if (a < .02) discard; vec3 c = t.rgb / max(t.a, .01);
          vec4 p = texture2D(photo, vUv.xy); c = mix(c, p.rgb / max(p.a, .01), nette * vF * smoothstep(.86, 1., min(p.a, t.a))); c = lineaire(c) * mix(vLum, vec3(vE), clair); gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const x = { o, mat, mesh: new THREE.Mesh(g, mat), dec: 0 }; x.mesh.frustumCulled = false; scene.add(x.mesh); tous.push(x); charger(o); habiller(x); return x;
  }
  const retirer = x => { scene.remove(x.mesh); x.mesh.geometry.dispose(); x.mat.dispose(); tous = tous.filter(y => y !== x); };
  const H = { ouvert: false, x: null, glisse: 0 };
  let phase = 0, t0 = 0, sens = 0, depuis = 0, ecran = { l: 1, h: 1, bas: 0, haut: 0 }, cadre = { bas: 0, droite: 0 }, cible = cadre, penche = 0, pencheC = 0;
  const DUREE = () => sens > 0 ? .6 : .5;
  // où se tient le produit : au milieu de la place laissée libre par la fiche
  function place(x, q, pos) {
    const { l, h, haut } = ecran, L = l - cadre.droite, HT = h - cadre.bas - haut, o = x.o, w = o.w + (o.p.rc ? o.prof * .3 : 0), px = Math.min(HT * (HT < 260 ? .8 : .74), L * .74 * o.h / w, 620), T = Math.tan(cam.fov * Math.PI / 360), d = h * o.h / (2 * T * px) + o.prof / 2;
    const sx = (L / 2 + x.dec + H.glisse) / l * 2 - 1, sy = 1 - (haut + HT * .5) / h * 2; pos.set(sx * T * cam.aspect * d, (sy - (ecran.bas - haut) / h) * T * d, -d); const lacet = (o.p.m === 'd' ? 0 : o.p.m === 'p' ? -.1 : -.34) + penche * .16 - (x.dec + H.glisse) / L * .5; q.setFromEuler(eu.set(.05, lacet, 0)); return pos;
  }
  const P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), P1 = new THREE.Vector3(), Q1 = new THREE.Quaternion();
  function rayon(x, vue) { m.multiplyMatrices(vue.matrixWorldInverse, x.o.matrice); m.decompose(P0, Q0, un); P0.copy(v.set(0, x.o.h / 2, -x.o.prof / 2).applyMatrix4(m)); }
  H.ouvrir = (o, t) => { for (const y of [...tous]) retirer(y); H.x = creer(o); H.glisse = 0; H.ouvert = true; depuis = 0; phase = 0; sens = 1; t0 = t; };
  H.fermer = t => { depuis = phase; sens = -1; t0 = t; H.ouvert = false; for (const y of [...tous]) if (y !== H.x) retirer(y); };
  H.voisins = l => { const ici = new Set([H.x.o, ...l.filter(Boolean)]); for (const y of [...tous]) if (!ici.has(y.o)) retirer(y); l.forEach((o, i) => { if (!o) return; const y = tous.find(z => z.o === o) || creer(o); y.dec = (i ? 1 : -1) * (ecran.l - cadre.droite); }); H.x.dec = 0; };
  H.passer = (o, s) => { const pas = ecran.l - cadre.droite; H.x = tous.find(y => y.o === o) || creer(o); H.x.dec = 0; H.glisse += s * pas; };
  H.pencher = x => { pencheC = x; };
  H.cadrer = (e, c) => { ecran = e; cible = { bas: c.bas || 0, droite: c.droite || 0 }; if (!H.x || sens > 0 && phase < .1) cadre = { ...cible }; }; // produit déjà en main : il glisse vers sa nouvelle place
  H.pas = () => ecran.l - cadre.droite;
  H.actif = () => !!H.x; H.pleine = () => phase >= 1; H.photo = charger;
  H.avancer = (t, dt, vue, calme) => { // rend « fini » quand le produit est revenu à sa place
    if (!H.x) return ''; let bouge = false; cam.fov = vue.fov; cam.aspect = vue.aspect; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] = vue.projectionMatrix.elements[9]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); // même image que la pièce, mais rien n'est coupé tout près : dans l'allée, la pièce ne commence qu'à un mètre
    if (sens) { const k = calme ? 1 : Math.min(1, (t - t0) / DUREE()), s = allure(Math.max(0, k)); phase = sens > 0 ? depuis + (1 - depuis) * s : depuis * (1 - s); bouge = true; if (k >= 1) { const fin = sens < 0; sens = 0; phase = fin ? 0 : 1; if (fin) { for (const y of [...tous]) retirer(y); H.x = null; nuit.material.opacity = 0; return 'fini'; } } }
    const d = pencheC - penche; if (Math.abs(d) > .002) { penche += d * (1 - Math.exp(-dt * 7)); bouge = true; } else penche = pencheC;
    for (const k of ['bas', 'droite']) { const d = cible[k] - cadre[k]; if (Math.abs(d) > .3 && !calme) { cadre[k] += d * (1 - Math.exp(-dt * 11)); bouge = true; } else cadre[k] = cible[k]; }
    nuit.material.opacity = .74 * phase;
    for (const y of tous) { place(y, Q1, P1); y.mat.uniforms.clair.value = phase; if (y === H.x && phase < 1) { rayon(y, vue); y.mesh.position.lerpVectors(P0, P1, phase); y.mesh.quaternion.slerpQuaternions(Q0, Q1, phase); } else { y.mesh.position.copy(P1); y.mesh.quaternion.copy(Q1); } y.mesh.visible = y === H.x || Math.abs(y.dec + H.glisse) < H.pas() * .98; }
    return bouge ? 'bouge' : '';
  };
  H.dessiner = () => { if (!H.x) return; rendu.clearDepth(); rendu.render(scene, cam); };
  // le doigt est-il sur le produit ?
  H.touche = (x, y) => { if (!H.x) return false; const o = H.x.o; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(i * o.w / 2, j * o.h / 2, o.prof / 2).applyMatrix4(H.x.mesh.matrixWorld).applyMatrix4(cam.projectionMatrix); const X = (v.x + 1) / 2 * ecran.l, Y = (1 - v.y) / 2 * ecran.h; a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); } return x > a - 14 && x < b + 14 && y > c - 14 && y < d + 14; };
  return H;
}
