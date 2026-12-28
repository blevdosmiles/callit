/* Vitrine « Ma collection » en rendu réaliste (18/12/2026, Jérémie : « un vrai rendu réaliste », « en vraie matière »).
   Le mur, les cadres et les cartes sont calculés en 3D une seule fois (three.js), puis l'image est gardée sur l'appareil.
   Le néon reste écrit par l'appli par-dessus (ses effets bougent) ; ici il n'apporte que sa lumière colorée sur le mur.
   Matières : textures et cadres scannés de Poly Haven (CC0, polyhaven.com). Construit par outils/vitrine3d/construire.sh. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const MODELES = {};
let rendu = null, pmrem = null, envTex = null;
const chargeTex = (url, srgb) => new Promise(ok => new THREE.TextureLoader().load(url, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; ok(t); }, undefined, () => ok(null)));
const chargeImg = url => new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
const chargeModele = (base, id) => MODELES[id] || (MODELES[id] = new Promise((ok, ko) => new GLTFLoader().load(`${base}${id}/${id}.gltf`, g => ok(g.scene), undefined, ko)));
// Argent : le modèle scanné est doré ; on garde son relief et ses ombres, on enlève la couleur de sa photo (28/12/2026)
const enArgent = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float g = dot( diffuseColor.rgb, vec3( .3, .59, .11 ) ); diffuseColor.rgb = min( vec3( .96, .98, 1. ) * g * 3.2, vec3( .92 ) ); }'); }; m.metalness = .35; return m; };
const lum = hex => { const c = new THREE.Color(hex); return .2126 * c.r + .7152 * c.g + .0722 * c.b; };

// Papier peint à rayures, dessiné (deux teintes du même ton) avec un léger grain de papier
function papierPeint(a, b) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = a; x.fillRect(0, 0, 512, 512); x.fillStyle = b;
  for (let i = 0; i < 4; i++) { x.fillRect(i * 128 + 8, 0, 56, 512); x.fillRect(i * 128 + 74, 0, 4, 512); x.fillRect(i * 128 + 82, 0, 4, 512); }
  const d = x.getImageData(0, 0, 512, 512); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < d.data.length; i += 4) { const n = (R() - .5) * 10; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// Grain de peinture au rouleau pour les murs unis : taches douces + grain fin, sans raccord visible (bruit répété en mosaïque)
function grainPeinture() {
  const p = document.createElement('canvas'); p.width = p.height = 64; const px = p.getContext('2d'), d = px.createImageData(64, 64); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (R() - .5) * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } px.putImageData(d, 0, 0);
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  const p3 = document.createElement('canvas'); p3.width = p3.height = 192; const x3 = p3.getContext('2d'); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) x3.drawImage(p, i * 64, j * 64);
  x.drawImage(p3, -512, -512, 1536, 1536); // agrandi d'un seul tenant : pas de couture entre les carreaux
  const f = x.getImageData(0, 0, 512, 512);
  for (let i = 0; i < f.data.length; i += 4) { const n = (R() - .5) * 26; f.data[i] += n; f.data[i + 1] += n; f.data[i + 2] += n; }
  x.putImageData(f, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// Étiquette du boîtier CallIt! des gradées : la même que dans la salle 3D (année + set, nom, numéro ; CallIt! et la note ; filet vert)
// Slab doré ou noir choisi dans « Cadre » : le fond du boîtier prend la couleur, autour de la carte
const COQUES = { or: { color: '#d3a43c', roughness: .38, metalness: .25 }, noir: { color: '#0d0d0f', roughness: .45 } };
const TEINTES_ETIQUETTE = { blanc: ['#f7f7f4', '#1d1d22', '#2f9e6a', '#1d1d22', '#55555c'], noir: ['#121214', '#f2f0ea', '#4cc98a', '#3a3a40', '#a9a69e'], or: ['#c9a24a', '#1d1a12', '#1d6b47', '#6e5522', '#4a3d22'] };
function etiquette({ etq, note }, teinte) {
  const E = etq || {}, c = document.createElement('canvas'); c.width = 640; c.height = 160; const g = c.getContext('2d');
  const [fond, encre, vert, bord, gris] = TEINTES_ETIQUETTE[teinte] || TEINTES_ETIQUETTE.blanc;
  g.fillStyle = fond; g.fillRect(0, 0, 640, 160);
  if (teinte === 'or') { const lg = g.createLinearGradient(0, 0, 640, 160); lg.addColorStop(0, 'rgba(255,240,190,.45)'); lg.addColorStop(.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(90,60,10,.3)'); g.fillStyle = lg; g.fillRect(0, 0, 640, 160); }
  g.strokeStyle = bord; g.lineWidth = 6; g.strokeRect(8, 8, 624, 144); g.fillStyle = vert; g.fillRect(14, 140, 612, 6);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const ligne = (t, poids, px, min, y, couleur) => { if (!t) return; g.fillStyle = couleur; let f = px; g.font = `${poids} ${f}px Geist, sans-serif`; while (g.measureText(t).width > 410 && f > min) { f -= 1; g.font = `${poids} ${f}px Geist, sans-serif`; } g.fillText(t, 34, y); };
  const haut = [E.annee, E.set].filter(Boolean).join(' ').toUpperCase(), bas = E.num ? '#' + E.num : '';
  ligne(haut, 600, 22, 13, 44, gris); ligne(String(E.nom || '').toUpperCase(), 700, 36, 18, 88, encre); ligne(bas, 600, 22, 13, 124, gris);
  g.fillStyle = encre; g.globalAlpha = .35; g.fillRect(470, 30, 3, 98); g.globalAlpha = 1;
  const yc = note ? 48 : 92; g.font = `700 ${note ? 24 : 38}px Fraunces, Georgia, serif`; const wc = g.measureText('Call').width, wi = g.measureText('It!').width, x0 = 548 - (wc + wi) / 2;
  g.fillStyle = encre; g.fillText('Call', x0, yc); g.fillStyle = vert; g.fillText('It!', x0 + wc, yc);
  g.textAlign = 'center'; g.fillStyle = encre; g.font = '700 70px Fraunces, Georgia, serif'; g.fillText(String(note || ''), 548, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* o = { w, h, dpr, base, mur: {...}, cadre: {...}, cartes: [{ x, y, w, h, img, gradee }], neon: { x, y, w, h, couleurs } }
   x, y, w, h : place de la carte (ou du néon) dans le bloc, en pixels depuis le coin haut-gauche. Rend une image (Blob webp). */
export async function rendre(o) {
  const W = o.w, H = o.h, dpr = Math.min(o.dpr || 2, 2), M = o.mur || {}, C = o.cadre || {};
  if (!rendu) {
    const cv = document.createElement('canvas');
    rendu = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
    rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap; rendu.toneMapping = THREE.NeutralToneMapping; rendu.outputColorSpace = THREE.SRGBColorSpace;
    pmrem = new THREE.PMREMGenerator(rendu); envTex = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  }
  rendu.setPixelRatio(dpr); rendu.setSize(W, H, false); rendu.toneMappingExposure = M.expo || 1.3;
  const sc = new THREE.Scene(); sc.environment = envTex; sc.environmentIntensity = .22;
  // Échelle : la carte du milieu fait 6,3 cm, d'où le nombre de pixels par centimètre (k) ; tout le reste se règle en centimètres
  const larg = Math.max(...o.cartes.map(c => c.w), 40), k = larg / 6.3, cm = v => v * k;
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, cm(400)); cam.position.set(0, 0, cm(150)); cam.lookAt(0, 0, 0);
  const pos = (x, y) => [x - W / 2, H / 2 - y];
  // Mur : vraie photo (relief, rugosité, ombres des joints) ou peinture unie, ou papier peint
  const mW = W * 1.6, mH = H * 1.6, repU = mW / k / 80 * (M.rep || 2.6), rep = t => { if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repU, repU * mH / mW); } return t; };
  const tx = M.tex && !M.uni ? M.tex : null;
  const [mapD, mapN, mapR, mapA] = tx ? await Promise.all(['diff', 'nor', 'rough', 'ao'].map((n, i) => chargeTex(`${o.base}${tx}-${n}.webp`, i === 0))) : [null, null, null, null];
  const papier = M.pap ? papierPeint(M.pap[0], M.pap[1]) : null; if (papier) papier.repeat.set(mW / k / 16, mH / k / 16);
  const grain = M.uni ? grainPeinture() : null; if (grain) grain.repeat.set(mW / k / 30, mH / k / 30);
  const matMur = new THREE.MeshStandardMaterial({ color: M.teinte || '#ffffff', map: papier || rep(mapD), normalMap: rep(mapN), roughnessMap: rep(mapR), aoMap: rep(mapA), roughness: tx ? 1 : .92, normalScale: new THREE.Vector2(M.ns || 1.4, M.ns || 1.4) });
  if (grain) { matMur.bumpMap = grain; matMur.bumpScale = M.grain || .5; }
  const geoMur = new THREE.PlaneGeometry(mW, mH); geoMur.setAttribute('uv1', geoMur.attributes.uv);
  const mur = new THREE.Mesh(geoMur, matMur); mur.receiveShadow = true; sc.add(mur);
  // Lumière : spots du plafond, chauds, un par carte ; un peu de lumière d'ambiance
  sc.add(new THREE.HemisphereLight('#fff3e2', '#2a1d16', .25));
  const dec = 1.6, kk = Math.pow(k, dec);
  for (const c of o.cartes) {
    const [x] = pos(c.x + c.w / 2, 0), [, y] = pos(0, c.y + c.h / 2), fort = c.w >= larg * .9 ? 280 : 200;
    const s = new THREE.SpotLight('#ffe2b8', fort * kk, cm(120), .32, .9, dec); s.position.set(x, y + cm(39), cm(34)); s.target.position.set(x, y - cm(1), 0);
    s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.radius = 6; s.shadow.bias = -.0004; s.shadow.camera.near = cm(5); s.shadow.camera.far = cm(150); sc.add(s, s.target);
  }
  // Lumière du néon sur le mur : même force apparente quelle que soit la couleur (une couleur claire brillait plus qu'une foncée)
  if (o.neon && o.neon.couleurs && o.neon.couleurs.length) {
    const cs = o.neon.couleurs.map(h => new THREE.Color(h)), moy = cs.reduce((a, c) => a.add(c), new THREE.Color(0, 0, 0)).multiplyScalar(1 / cs.length);
    const L = .2126 * moy.r + .7152 * moy.g + .0722 * moy.b, [nx, ny] = pos(o.neon.x + o.neon.w / 2, o.neon.y + o.neon.h / 2);
    const p = new THREE.PointLight(moy, 60 * Math.pow(k, 1.8) * .35 / Math.max(.12, L) * (lum(M.teinte || '#ffffff') > .6 ? .8 : 1), cm(26), 1.8); p.position.set(nx, ny, cm(3.5)); sc.add(p);
  }
  // Cartes : dans leur cadre, ou dans un boîtier CallIt! si elles sont gradées
  const modele = C.modele ? await chargeModele(o.base, C.modele).catch(() => null) : null;
  await Promise.all(o.cartes.map(async c => {
    const img = await chargeImg(c.img), [cx, cy] = pos(c.x + c.w / 2, c.y + c.h / 2), g = new THREE.Group(), s = c.w / larg, cw = c.w, ch = c.h;
    const carte = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshPhysicalMaterial({ color: img ? '#ffffff' : '#d9d2c4', roughness: .45, clearcoat: .35, clearcoatRoughness: .2, alphaTest: .5, transparent: false }));
    if (img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; carte.material.map = t; }
    carte.castShadow = carte.receiveShadow = true;
    if (c.gradee) {
      // boîtier en plexiglas épais, étiquette en haut (simple transparence : la « transmission » de three.js rendait la carte floue)
      const eH = cw * .27, bw = cw + cm(.9) * s, bh = ch + eH + cm(1.6) * s, ep = cm(.7) * s;
      const boite = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, ep, 4, cm(.35) * s), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .06, transparent: true, opacity: .13, depthWrite: false, envMapIntensity: 1.4 }));
      boite.position.set(0, 0, ep / 2); boite.castShadow = true; g.add(boite);
      const fond = new THREE.Mesh(new THREE.PlaneGeometry(bw - cm(.3) * s, bh - cm(.3) * s), new THREE.MeshStandardMaterial(COQUES[c.gradee.coque] || { color: '#202024', roughness: .6, transparent: true, opacity: .25 })); fond.position.z = cm(.05); g.add(fond);
      const et = new THREE.Mesh(new THREE.PlaneGeometry(cw + cm(.2) * s, eH), new THREE.MeshStandardMaterial({ map: etiquette(c.gradee, c.gradee.teinte), roughness: .5 }));
      et.position.set(0, bh / 2 - cm(.55) * s - eH / 2, ep * .55); g.add(et);
      carte.position.set(0, -bh / 2 + cm(.5) * s + ch / 2, ep * .55); g.add(carte);
    } else if (modele) {
      const src = modele.clone(true), inner = new THREE.Group(); inner.add(src); if (C.rot) inner.rotation.z = Math.PI / 2;
      let ouv = null;
      src.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const n = (m.material.name || '').toLowerCase();
        if (n.includes('glass')) m.visible = false;
        else if (n.includes('canvas') || n.includes('artwork')) { ouv = m; m.material = new THREE.MeshStandardMaterial({ color: C.pp || '#e9e2d3', roughness: .95 }); }
        else if (C.fc || C.fm != null) { m.material = m.material.clone(); if (C.fc) m.material.color = new THREE.Color(C.fc); if (C.fm != null) m.material.metalness = C.fm; if (C.fr != null) m.material.roughness = C.fr; if (C.argent) enArgent(m.material); } });
      inner.updateMatrixWorld(true);
      const bo = new THREE.Box3().setFromObject(ouv || inner), so = bo.getSize(new THREE.Vector3()), co = bo.getCenter(new THREE.Vector3()), bf = new THREE.Box3().setFromObject(inner);
      const mb = cm(C.mb || 1.1) * s, sx = (cw + 2 * mb) / so.x, sy = (ch + 2 * mb) / so.y, kz = Math.max(sx, sy);
      inner.scale.set(sx, sy, kz); inner.position.set(-co.x * sx, -co.y * sy, -bf.min.z * kz); g.add(inner);
      carte.position.set(0, 0, (co.z - bf.min.z) * kz + cm(.08)); g.add(carte);
    } else g.add(carte);
    g.position.set(cx - carte.position.x, cy - carte.position.y, 1); sc.add(g); // la carte tombe pile sous celle de l'écran
  }));
  rendu.render(sc, cam);
  const blob = await new Promise(ok => rendu.domElement.toBlob(ok, 'image/webp', .88));
  sc.traverse(m => { if (m.isMesh) { m.geometry.dispose(); const mm = Array.isArray(m.material) ? m.material : [m.material]; for (const x of mm) { for (const v of Object.values(x)) if (v && v.isTexture && v !== envTex) v.dispose(); x.dispose(); } } });
  return blob;
}
window.CALLIT_V3D = { rendre };
