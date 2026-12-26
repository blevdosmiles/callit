// Les deux drapeaux en néon du hall : de vrais tubes de verre sur une plaque transparente, tenue au mur par quatre entretoises en laiton
import * as THREE from 'three';
import { COIN, DRAPEAU, poseMur } from './scene.js';

const COUL = { blanc: [1, .90, .82], rouge: [1, .035, .05], or: [1, .60, .10] };
const css = (c, a = 1) => `rgba(${c.map(v => Math.round(255 * Math.pow(v, 1 / 2.2))).join(',')},${a})`;
const F = (a, n) => new THREE.Float32BufferAttribute(a, n);

// Un tracé fermé aux angles arrondis
function arrondir(P, r, n = 7) { const out = []; P.forEach((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), k = Math.min(r, lu * .45, lv * .45), A = [p[0] + u[0] / lu * k, p[1] + u[1] / lu * k], B = [p[0] + v[0] / lv * k, p[1] + v[1] / lv * k]; for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t; out.push([s * s * A[0] + 2 * s * t * p[0] + t * t * B[0], s * s * A[1] + 2 * s * t * p[1] + t * t * B[1]]); } }); return out; }
const rect = (l, h, r) => arrondir([[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2, h / 2], [-l / 2, h / 2]], r, 10);
const cercle = (r, n = 72) => Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI), r * Math.sin(i / n * 2 * Math.PI)]);
const etoile = (x, y, R, tour, r) => arrondir(Array.from({ length: 10 }, (_, i) => { const a = tour + i * Math.PI / 5, k = i % 2 ? R * .382 : R; return [x + k * Math.cos(a), y + k * Math.sin(a)]; }), r, 4);

// Un tube qui suit le tracé ; coupe : on laisse un petit vide entre ses deux bouts, comme sur une vraie enseigne
function tube(L, P, r, c, z = 0) {
  const n = P.length, N = 10, base = L.pos.length / 3; let long = 0;
  for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], p = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d; long += d;
    for (let j = 0; j < N; j++) { const t = j / N * 2 * Math.PI, k = Math.cos(t), s = Math.sin(t); L.pos.push(p[0] + nx * k * r, p[1] + ny * k * r, z + s * r); L.nor.push(nx * k, ny * k, s); L.coul.push(...c); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < N; j++) { const a = base + i * N + j, b = base + i * N + (j + 1) % N, c1 = base + (i + 1) % n * N + j, d = base + (i + 1) % n * N + (j + 1) % N; L.idx.push(a, b, c1, b, d, c1); }
}

export function drapeaux(rendu) {
  const G = new THREE.Group(), D = DRAPEAU, u = D.l / 30, x0 = -D.l / 2, y0 = D.h / 2, forces = {}, etoiles = [[5, 5, 3.4, Math.PI / 2]];
  for (const [a, b] of [[10, 2], [12, 4], [12, 7], [10, 9]]) etoiles.push([a, b, 1.28, Math.atan2(b - 5, 5 - a)]);
  for (const n of ['japon', 'chine']) {
    const s = n === 'japon' ? -1 : 1, g = new THREE.Group(), L = { pos: [], nor: [], coul: [], idx: [] }, force = forces[n] = { value: 1 }, traits = []; g.position.set(...poseMur(COIN[n], 0, D.y, D.q)); g.rotation.y = COIN[n].mur === 'gauche' ? Math.PI / 2 : 0; g.name = 'drapeau-' + n;
    const cadre = rect(D.l, D.h, .05); tube(L, cadre, .0078, n === 'japon' ? COUL.blanc : COUL.rouge); traits.push([cadre, n === 'japon' ? COUL.blanc : COUL.rouge, .0156, n === 'japon' ? .62 : 1]);
    const pleins = [];
    if (n === 'japon') { const R = D.h * .3, o = cercle(R); tube(L, o, .0085, COUL.rouge); traits.push([o, COUL.rouge, .017, 1]); pleins.push([o, COUL.rouge, .46]); }
    else etoiles.forEach(([a, b, r, t], i) => { const e = etoile(x0 + a * u, y0 - b * u, r * u, t, i ? .003 : .008); tube(L, e, i ? .0036 : .0062, COUL.or, i ? 0 : .002); traits.push([e, COUL.or, i ? .008 : .0125, i ? .75 : .9]); pleins.push([e, COUL.or, i ? .8 : .34]); });
    // les tubes : cœur presque blanc, bords de la couleur du gaz
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', F(L.pos, 3)); geo.setAttribute('normal', F(L.nor, 3)); geo.setAttribute('coul', F(L.coul, 3)); geo.setIndex(L.idx);
    const tubes = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { force }, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 coul; varying vec3 vN, vV, vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; vC = coul; gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float force; varying vec3 vN, vV, vC; void main() { float f = abs(dot(normalize(vN), normalize(vV))), k = smoothstep(.35, .98, f); vec3 c = mix(vC * 1.6, mix(vC, vec3(1.), .62) * 2.6, k) * force + vec3(.035) * (1. - force) * (.4 + .6 * k); gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); tubes.renderOrder = 4; tubes.name = 'tubes'; g.add(tubes);
    // la lueur proche : sur la plaque et autour des tubes
    const lm = D.l + .5, hm = D.h + .5, k = 900, c = document.createElement('canvas'); c.width = Math.round(lm * k); c.height = Math.round(hm * k); const x = c.getContext('2d'), loin = c.width * 2;
    const trace = P => { const q = new Path2D(); P.forEach(([a, b], i) => q[i ? 'lineTo' : 'moveTo']((a + lm / 2) * k, (hm / 2 - b) * k)); q.closePath(); return q; };
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter';
    if (n === 'chine') { const q = trace(cadre), gr = x.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(.3, css(COUL.rouge, .30)); gr.addColorStop(.7, css(COUL.rouge, .24)); x.fillStyle = gr; x.fill(q); }
    for (const [P, coul, o] of pleins) { const q = trace(P); x.fillStyle = css(coul, o); x.fill(q); }
    for (const [P, coul, ep, o] of traits) { const q = trace(P); for (const [flou, a, e] of [[.012, .85, 1.25], [.034, .5, 1.6], [.085, .34, 2.2], [.19, .20, 3]]) { x.save(); x.translate(-loin, 0); x.shadowColor = css(coul); x.shadowOffsetX = loin; x.shadowBlur = flou * k; x.globalAlpha = a * o; x.strokeStyle = '#000'; x.lineWidth = ep * k * e; x.lineJoin = 'round'; x.stroke(q); x.restore(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, rendu.capabilities.getMaxAnisotropy()); const lueur = new THREE.Mesh(new THREE.PlaneGeometry(lm, hm), new THREE.ShaderMaterial({ uniforms: { force, image: { value: t } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float force; uniform sampler2D image; varying vec2 vU; void main() { vec3 c = texture2D(image, vU).rgb; gl_FragColor = vec4(c * force * .9, 1.);\n#include <colorspace_fragment>\n}' })); lueur.position.z = -.012; lueur.renderOrder = 3; lueur.name = 'lueur'; g.add(lueur);
    // la plaque : à peine visible, ses chants prennent la couleur du néon ; quatre entretoises en laiton
    const pl = D.l + .10, ph = D.h + .10, e = .0022, zp = -.018, teinteBord = n === 'japon' ? [.42, .30, .28] : [.5, .10, .07], B = { pos: [], coul: [], idx: [] };
    const barre = (a, b, c1, d, coul) => { const m = B.pos.length / 3; B.pos.push(a, b, zp, c1, b, zp, c1, d, zp, a, d, zp); for (let i = 0; i < 4; i++) B.coul.push(...coul); B.idx.push(m, m + 1, m + 2, m, m + 2, m + 3); };
    barre(-pl / 2, ph / 2 - e, pl / 2, ph / 2, teinteBord); barre(-pl / 2, -ph / 2, pl / 2, -ph / 2 + e, teinteBord.map(v => v * .7)); barre(-pl / 2, -ph / 2, -pl / 2 + e, ph / 2, teinteBord.map(v => v * .8)); barre(pl / 2 - e, -ph / 2, pl / 2, ph / 2, teinteBord.map(v => v * .8)); barre(-pl / 2, -ph / 2, pl / 2, ph / 2, [.006, .006, .0065]);
    const gb = new THREE.BufferGeometry(); gb.setAttribute('position', F(B.pos, 3)); gb.setAttribute('color', F(B.coul, 3)); gb.setIndex(B.idx); const plaque = new THREE.Mesh(gb, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); plaque.renderOrder = 2; plaque.name = 'plaque'; g.add(plaque);
    const lt = document.createElement('canvas'); lt.width = lt.height = 64; { const y = lt.getContext('2d'), gr = y.createLinearGradient(8, 4, 56, 60); gr.addColorStop(0, '#f2d49a'); gr.addColorStop(.45, '#b98a4a'); gr.addColorStop(1, '#5a3c1a'); y.fillStyle = gr; y.fillRect(0, 0, 64, 64); y.strokeStyle = 'rgba(255,236,196,.8)'; y.lineWidth = 3; y.beginPath(); y.arc(32, 32, 26, 3.4, 5.2); y.stroke(); }
    const tl = new THREE.CanvasTexture(lt); tl.colorSpace = THREE.SRGBColorSpace; const laiton = new THREE.MeshBasicMaterial({ map: tl, color: new THREE.Color(.62, .56, .5) }), cote = new THREE.MeshBasicMaterial({ color: new THREE.Color(.16, .10, .05) }), long = D.q + zp + .006;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, long, 20), [cote, laiton, laiton]); m.rotation.x = Math.PI / 2; m.position.set(a * (pl / 2 - .02), b * (ph / 2 - .02), -D.q + long / 2); m.name = 'entretoise'; g.add(m); }
    G.add(g);
  }
  return { groupe: G, forces };
}
