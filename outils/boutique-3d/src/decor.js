// Le décor : tous les meubles et les murs, réunis par matière, avec la lumière calculée d'avance (lumiere.webp)
import * as THREE from 'three';
import { BOITES, COMPTOIR, D, H, LU, LUMIERES, MATIERES, NEON, PLANS, UNITES, VERRE, W, Z_AVANT, face, faces } from './scene.js';
import { PLACE, PLAGE, TAILLE } from './lumiere.js';
import * as T from './textures.js';

const TEXTURE = { sol: 'sol', mur: 'mur', planche: 'chene', chant: 'chene', perfore: 'perfore', noyer: 'lames', pierre: 'pierre' }; // les autres matières sont unies
export function decor(rendu, lumiere) {
  const groupe = new THREE.Group(), lots = {}, materiaux = [];
  faces().forEach((f, i) => {
    const genre = TEXTURE[f.m] || 'uni', L = lots[genre] ||= { pos: [], uv: [], uv1: [], coul: [], idx: [] }, n = L.pos.length / 3, [x, y, w, h, t] = PLACE[i], c = MATIERES[f.m];
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = [0, 1, 2].map(k => f.o[k] + f.u[k] * a + f.v[k] * b); L.pos.push(...p); L.coul.push(...c);
      const cote = Math.abs(f.n[0]) ? 0 : Math.abs(f.n[1]) ? 1 : 2; // les images sont posées en mètres, dans le repère de la pièce
      let U = cote === 0 ? p[2] : p[0], V = cote === 1 ? p[2] : p[1]; if (genre === 'chene' && cote === 0) V += p[0];
      L.uv.push(U, V); const iu = t ? b : a, iv = t ? a : b; L.uv1.push((x + .5 + iu * (w - 1)) / TAILLE[0], 1 - (y + .5 + iv * (h - 1)) / TAILLE[1]);
    }
    L.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const cartes = { sol: T.parquet(rendu), mur: T.enduit(rendu), chene: T.chene(rendu), perfore: T.perfore(rendu), lames: T.lames(rendu), pierre: T.pierre(rendu) };
  for (const [genre, L] of Object.entries(lots)) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(L.uv1, 2)); g.setIndex(L.idx);
    if (genre === 'uni') g.setAttribute('color', new THREE.Float32BufferAttribute(L.coul, 3));
    const m = new THREE.MeshBasicMaterial({ map: cartes[genre] || null, vertexColors: genre === 'uni', lightMap: lumiere, lightMapIntensity: PLAGE }); materiaux.push(m);
    const o = new THREE.Mesh(g, m); o.name = genre; o.matrixAutoUpdate = false; groupe.add(o);
  }
  // les bandes de lumière elles-mêmes (petites barres claires sous les planches) et les spots
  const pos = [], idx = [], quad = (a, b, c, d) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (const l of LUMIERES) if (l.t === 'bande' && !l.deux && l.l[0] > 5) { const { c, u, v } = l, P = (a, b) => c.map((x, k) => x + u[k] * a + v[k] * b); quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const bandes = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 3.6), side: THREE.DoubleSide })); bandes.name = 'bandes'; groupe.add(bandes);
  const verre = vitrine(); groupe.add(verre);
  return { groupe, materiaux, bandes, verre };
}

// Les vitres du comptoir : des chants vert d'eau, et un reflet en biais sur la face avant et le dessus
function vitrine() {
  const V = VERRE, e = .0035, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 128;
  for (const [a, l, o] of [[.1, .05, .5], [.17, .13, .9], [.52, .03, .35], [.57, .1, .6], [.86, .06, .4]]) { const g = x.createLinearGradient(a * 512, 0, (a + l) * 512 + 40, 60); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, `rgba(255,255,255,${o})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 128); }
  const pos = [], uv = [], coul = [], idx = [], quad = (p, t, k) => { const n = pos.length / 3; p.forEach((q, i) => { pos.push(...q); uv.push(...t[i]); coul.push(...k); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const U = [[0, 0], [1, 0], [1, 1], [0, 1]], VIDE = [[.001, .5], [.002, .5], [.002, .51], [.001, .51]], R = [.085, .1, .095], x0 = V.x0, x1 = V.x1, y0 = V.y0 - .004, y1 = V.y1, z0 = V.z0, z1 = V.z1;
  quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], U, R); quad([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [[.3, .1], [1.3, .1], [1.3, .7], [.3, .7]], R.map(k => k * .8));
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.splice(0), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(coul.splice(0), 3)); g.setIndex(idx.splice(0)); return g; };
  const G = new THREE.Group(), vitres = new THREE.Mesh(geo(), new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); vitres.renderOrder = 4; vitres.name = 'vitres';
  const barre = (a, b) => { for (const f of ['+z', '-z', '+x', '-x', '+y']) { const q = face(a, b, f), P = (i, j) => q.o.map((o, k) => o + q.u[k] * i + q.v[k] * j), k = f === '+y' ? 1.15 : f === '-x' ? 1 : .6; quad([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], VIDE, [.26 * k, .42 * k, .35 * k]); } };
  for (const z of [z0, z1]) { barre([x0 - e, y0, z - e], [x0 + e, y1, z + e]); barre([x1 - e, y0, z - e], [x1 + e, y1, z + e]); barre([x0, y1 - e, z - e], [x1, y1 + e, z + e]); }
  for (const X of [x0, x1]) barre([X - e, y1 - e, z0], [X + e, y1 + e, z1]); barre([x0 - e, y0, z0], [x0 + e, y0 + e, z1]);
  const chants = new THREE.Mesh(geo(), new THREE.MeshBasicMaterial({ vertexColors: true })); chants.name = 'chants'; G.add(chants, vitres); return G;
}
