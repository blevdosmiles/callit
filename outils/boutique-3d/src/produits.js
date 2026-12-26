// Les produits : une seule forme pour toutes les boîtes, une image par produit dans une pile d'images (une couche chacun)
import * as THREE from 'three';
import { eclairage } from './rayons.js';

const COTE = 256;
export const TEINTE = `vec3 lineaire(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }`;
// Les faces d'un produit dans son repère (x à droite, y en haut, z vers l'avant), avec la part de l'image de chacune
export function facesDe(p, h, prof) {
  const w = p.ra * h, F = [], q = (a, b, c, d, u0, u1, v0, v1, k) => F.push({ s: [a, b, c, d], uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], k });
  if (p.m === 'd') {
    const pli = Math.abs(p.pli || 0), gauche = p.pli > 0, TH = Math.PI / 3;
    if (pli > .05 && pli < .95) { // photo de trois quarts : la partie étroite est le côté, repliée vers l'arrière au coin avant
      const ff = gauche ? pli : 1 - pli, xh = -w / 2 + pli * w, ws = Math.min(w * ff / Math.cos(TH), w * (1 - ff) * .9), dx = ws * Math.cos(TH), dz = -ws * Math.sin(TH);
      if (gauche) { q([xh, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [xh, h, 0], pli, 1, 0, 1, 1); q([xh - dx, 0, dz], [xh, 0, 0], [xh, h, 0], [xh - dx, h, dz], 0, pli, 0, 1, .86); }
      else { q([-w / 2, 0, 0], [xh, 0, 0], [xh, h, 0], [-w / 2, h, 0], 0, pli, 0, 1, 1); q([xh, 0, 0], [xh + dx, 0, dz], [xh + dx, h, dz], [xh, h, 0], pli, 1, 0, 1, .86); }
    } else q([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], 0, 1, 0, 1, 1);
    return F;
  }
  const e = .006, fu = p.rc ? p.ra / (p.ra + p.rc) : 1, D = Math.max(prof, .003);
  q([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], e * fu, fu * (1 - e), e, 1 - e, 1);
  if (p.m === 'p') return F;
  const [a, b] = p.rc ? [fu + (1 - fu) * .05, 1 - (1 - fu) * .06] : [.965, .985]; // sans photo du côté : la couleur du bord de la face
  q([w / 2, 0, 0], [w / 2, 0, -D], [w / 2, h, -D], [w / 2, h, 0], a, b, e, 1 - e, .62);
  q([-w / 2, 0, -D], [-w / 2, 0, 0], [-w / 2, h, 0], [-w / 2, h, -D], a, b, e, 1 - e, .62);
  if (p.des) q([-w / 2, h, 0], [w / 2, h, 0], [w / 2, h, -D], [-w / 2, h, -D], .012 * fu, .024 * fu, .5, .52, 1.12); // emballage dessiné : le dessus est uni
  else q([-w / 2, h, 0], [w / 2, h, 0], [w / 2, h, -D], [-w / 2, h, -D], .12 * fu, .88 * fu, .965, .985, 1.05);
  return F;
}
export function produits(rendu, liste) {
  const couches = new Map(); for (const o of liste) if (!couches.has(o.pid)) couches.set(o.pid, couches.size);
  const pile = new THREE.DataArrayTexture(null, COTE, COTE, couches.size); pile.format = THREE.RGBAFormat; pile.type = THREE.UnsignedByteType; pile.generateMipmaps = true;
  pile.minFilter = THREE.LinearMipmapLinearFilter; pile.magFilter = THREE.LinearFilter; pile.anisotropy = Math.min(4, rendu.capabilities.getMaxAnisotropy()); pile.source.dataReady = false; pile.needsUpdate = true;
  const pos = [], ctr = [], uvl = [], lum = [], idx = [], ombre = { pos: [], uv: [], ctr: [], f: [], idx: [] }, bornes = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  liste.forEach((o, i) => {
    m.makeRotationFromEuler(E.set(o.rx, o.ry, 0)).setPosition(o.x, o.y, o.z); o.matrice = m.clone(); const bas = eclairage(o, o.y + .01), haut = eclairage(o, o.y + o.h * .95), d = pos.length / 3; o.couche = couches.get(o.pid); o.debut = d;
    const b = new THREE.Box3(); o.lum = [bas, haut];
    for (const f of facesDe(o.p, o.h, o.prof)) {
      const n = pos.length / 3; f.s.forEach((s, k) => { v.set(...s).applyMatrix4(m); b.expandByPoint(v); pos.push(v.x, v.y, v.z); ctr.push(o.x, o.y, o.z); uvl.push(f.uv[k][0], 1 - f.uv[k][1], o.couche); const L = s[1] > o.h * .5 ? haut : bas; lum.push(L[0] * f.k, L[1] * f.k, L[2] * f.k); });
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    o.fin = pos.length / 3; o.boite = b.expandByScalar(.006);
    // ombre : au pied de la boîte, ou derrière le blister accroché
    const n = ombre.pos.length / 3, w = o.w, accroche = o.coin === 'blisters', S = accroche ? [[-w * .62, -.026, -.02], [w * .62, -.026, -.02], [w * .62, o.h * 1.0, -.02], [-w * .62, o.h * 1.0, -.02]] : (() => { const D = Math.max(o.prof, .03), g = w * .6, a = D * .42 + .016, r = D * 1.25 + .012; return [[-g, .0018, a], [g, .0018, a], [g, .0018, -r], [-g, .0018, -r]]; })();
    m.makeRotationY(o.ry).setPosition(o.x, o.y, o.z); S.forEach((s, k) => { v.set(...s).applyMatrix4(m); ombre.pos.push(v.x, v.y, v.z); ombre.ctr.push(o.x, o.y, o.z); ombre.uv.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0); ombre.f.push(accroche ? .5 : .8); }); ombre.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const nb = pos.length / 3, nes = new Float32Array(nb).fill(1e9), nesO = new Float32Array(liste.length * 4).fill(1e9);
  const F = (a, n) => new THREE.Float32BufferAttribute(a, n), g = new THREE.BufferGeometry();
  g.setAttribute('position', F(pos, 3)); g.setAttribute('centre', F(ctr, 3)); g.setAttribute('uvl', F(uvl, 3)); g.setAttribute('lum', F(lum, 3)); const aNe = new THREE.BufferAttribute(nes, 1); g.setAttribute('ne', aNe); g.setIndex(idx);
  const temps = { value: 0 }, jour = { value: 1 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { cartes: { value: pile }, temps, jour, survol: { value: new THREE.Vector4(9, 9, 9, 0) } }, alphaToCoverage: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 centre, uvl, lum; attribute float ne; uniform float temps; uniform vec4 survol; varying vec3 vUv, vLum;
      void main() { float k = clamp((temps - ne) / .38, 0., 1.); k = 1. - pow(1. - k, 3.); k *= 1. + .07 * survol.w * step(distance(centre, survol.xyz), .002); vUv = uvl; vLum = lum; gl_Position = projectionMatrix * viewMatrix * vec4(centre + (position - centre) * k, 1.); }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray cartes; uniform float jour; varying vec3 vUv, vLum; ${TEINTE}
      void main() { vec4 t = texture(cartes, vUv); float a = clamp((t.a - .5) / max(fwidth(t.a), .001) + .5, 0., 1.); if (a < .02) discard; vec3 c = lineaire(t.rgb / max(t.a, .01)) * vLum * jour; gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const boites = new THREE.Mesh(g, mat); boites.frustumCulled = false; boites.matrixAutoUpdate = false; boites.name = 'produits';
  const go = new THREE.BufferGeometry(); go.setAttribute('position', F(ombre.pos, 3)); go.setAttribute('centre', F(ombre.ctr, 3)); go.setAttribute('uv', F(ombre.uv, 2)); go.setAttribute('force', F(ombre.f, 1)); const aNo = new THREE.BufferAttribute(nesO, 1); go.setAttribute('ne', aNo); go.setIndex(ombre.idx);
  const ombres = new THREE.Mesh(go, new THREE.ShaderMaterial({ uniforms: { temps }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 centre; attribute float ne, force; uniform float temps; varying vec2 vUv; varying float vF; void main() { float k = clamp((temps - ne) / .38, 0., 1.); k = 1. - pow(1. - k, 3.); vUv = uv * 2. - 1.; vF = force; gl_Position = projectionMatrix * viewMatrix * vec4(centre + (position - centre) * k, 1.); }`,
    fragmentShader: `varying vec2 vUv; varying float vF; void main() { vec2 d = max(abs(vUv) - vec2(.52), 0.) / .48; float a = 1. - smoothstep(0., 1., length(d)); gl_FragColor = vec4(0., 0., 0., a * a * vF); }` }));
  ombres.frustumCulled = false; ombres.matrixAutoUpdate = false; ombres.renderOrder = 1; ombres.name = 'ombres';

  // Une planche de photos arrive : ses produits sont copiés un par un dans la pile (quelques-uns par image), puis se posent
  const toile = document.createElement('canvas'); toile.width = toile.height = COTE; const x = toile.getContext('2d', { willReadFrequently: true });
    function copier(bitmap, c, couche) {
    x.clearRect(0, 0, COTE, COTE); x.drawImage(bitmap, c[1], c[2], c[3], COTE, 0, 0, COTE, COTE); const gl = rendu.getContext(), t = rendu.properties.get(pile).__webglTexture; if (!t) return false;
    rendu.state.activeTexture(gl.TEXTURE0); rendu.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, couche, COTE, COTE, 1, gl.RGBA, gl.UNSIGNED_BYTE, toile); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return true;
  }
  function reduire() { const gl = rendu.getContext(); rendu.state.activeTexture(gl.TEXTURE0); rendu.state.bindTexture(gl.TEXTURE_2D_ARRAY, rendu.properties.get(pile).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
  const naitre = (i, t) => { const o = liste[i]; for (let k = o.debut; k < o.fin; k++) nes[k] = t; nesO.fill(t, i * 4, i * 4 + 4); o.ne = t; aNe.needsUpdate = aNo.needsUpdate = true; };
  return { boites, ombres, pile, couches, temps, jour, copier, reduire, naitre, initialiser: () => rendu.initTexture(pile) };
}
