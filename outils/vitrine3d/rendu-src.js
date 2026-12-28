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

// Étiquette du slab CallIt! (28/12/2026, dessin choisi par Jérémie) : faux QR code à gauche (décor, il ne mène nulle part), nom et set,
// les 4 notes si elles sont remplies, la note en grand à droite. CallIt! est gravé en bas du boîtier.
// Écriture toute blanche sur le noir et le vert sombre, toute noire sur le doré (encore choisi par étiquette dans la salle 3D).
const TEINTES_ETIQUETTE = { blanc: ['#f7f7f4', '#16161a'], noir: ['#121214', '#ffffff'], or: ['#c9a24a', '#000000'], vert: ['#0d4431', '#ffffff'] };
const texteEtq = t => { const x = new THREE.CanvasTexture(t); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 16; return x; };
// 19 carreaux de côté : un vrai QR code en a au moins 21, celui-ci ne peut donc pas être lu ; dessin propre à chaque carte
function fauxQr(g, graine, x, y, cote, encre) {
  const N = 19, u = cote / N; let s = 7; for (const l of graine) s = (s * 31 + l.charCodeAt(0)) % 2147483646 + 1; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) R();
  g.fillStyle = encre; const carre = (i, j, n = 1) => g.fillRect(x + i * u, y + j * u, n * u + .2, n * u + .2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = R() < .5; if ((i < 8 && j < 8) || (i > 10 && j < 8) || (i < 8 && j > 10)) continue; if (p) carre(i, j); }
  for (const [a, b] of [[0, 0], [12, 0], [0, 12]]) { for (let k = 0; k < 6; k++) { carre(a + k, b); carre(a + 6, b + k); carre(a + 1 + k, b + 6); carre(a, b + 1 + k); } carre(a + 2, b + 2, 3); }
}
function etiquette({ etq, note, sous, est }, teinte) {
  const E = etq || {}, c = document.createElement('canvas'); c.width = 1280; c.height = 320; const g = c.getContext('2d'); g.scale(2, 2);
  const [fond, encre] = TEINTES_ETIQUETTE[teinte] || TEINTES_ETIQUETTE.blanc, X = 162;
  g.fillStyle = fond; g.fillRect(0, 0, 640, 160);
  if (teinte === 'or') { const lg = g.createLinearGradient(0, 0, 640, 160); lg.addColorStop(0, 'rgba(255,240,190,.5)'); lg.addColorStop(.45, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(90,60,10,.28)'); g.fillStyle = lg; g.fillRect(0, 0, 640, 160); }
  fauxQr(g, [E.nom, E.set, E.num].join('|'), 18, 18, 124, encre);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = encre; let fin = 616;
  if (note) { // calée sur la hauteur réelle des chiffres
    const pol = px => { g.font = `700 ${px}px Fraunces, Georgia, serif`; const m = g.measureText(note); return { m, l: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent }; };
    const r = pol(100), q = pol(100 * Math.min(124 / r.h, 180 / r.l)); g.fillText(note, 616 - q.l + q.m.actualBoundingBoxLeft, 80 + (q.m.actualBoundingBoxAscent - q.m.actualBoundingBoxDescent) / 2); fin = 616 - q.l - 24;
  }
  const L = fin - X, ligne = (t, poids, px, min, y) => { if (!t) return; let f = px; do g.font = `${poids} ${f}px Geist, sans-serif`; while (g.measureText(t).width > L && --f >= min); g.fillText(t, X, y, L); };
  if (sous && sous.length) {
    ligne(E.nom, 700, 42, 20, 54); ligne(est ? [E.num, est].filter(Boolean).join(', ') : [E.set, E.num].filter(Boolean).join(' '), 500, 21, 15, 84);
    let f = 16; const larg = () => { g.font = `500 ${f}px Geist, sans-serif`; return sous.map(x => g.measureText(x[0]).width); }; let l = larg(); const tot = () => l.reduce((a, v) => a + v, 0);
    while (tot() + 10 * (sous.length - 1) > L && f > 11) { f -= .5; l = larg(); }
    const esp = sous.length > 1 ? Math.max(6, Math.min(26, (L - tot()) / (sous.length - 1))) : 0; let x = X;
    sous.forEach(([nom, n], i) => { g.font = '700 25px Geist, sans-serif'; g.fillText(n, x, 121); g.font = `500 ${f}px Geist, sans-serif`; g.fillText(nom, x, 141); x += l[i] + esp; });
  } else if (!note) { // aucune note : le nom prend toute la place, le numéro va au bout de la ligne
    ligne(E.nom, 700, 64, 24, 86); g.font = '500 26px Geist, sans-serif'; const n = E.num ? g.measureText(E.num).width : 0; g.textAlign = 'right'; g.fillText(E.num || '', fin, 128); g.textAlign = 'left';
    const t = [E.set, E.annee].filter(Boolean).join(' '), l = L - n - 16; let f = 26; while (g.measureText(t).width > l && f > 15) g.font = `500 ${--f}px Geist, sans-serif`; g.fillText(t, X, 128, l);
  } else { ligne(E.nom, 700, 42, 20, 68); ligne([E.set, E.annee].filter(Boolean).join(' '), 500, 22, 15, 101); ligne([E.num, est].filter(Boolean).join(', '), 500, 22, 15, 130); }
  return texteEtq(c);
}
// CallIt! gravé en bas du boîtier
function gravure() {
  const c = document.createElement('canvas'); c.width = 760; c.height = 190; const g = c.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
  g.font = '700 150px Fraunces, Georgia, serif'; const a = g.measureText('Call').width, m = g.measureText('CallIt!'), x = 380 - (a + g.measureText('It!').width) / 2, y = 95 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; // centré sur la hauteur réelle des lettres
  g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('Call', x, y); g.fillStyle = '#5fe3a1'; g.fillText('It!', x + a, y); return texteEtq(c);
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
      const eH = cw * .27, bw = cw + cm(.9) * s, bh = ch + eH + cm(1.9) * s, ep = cm(.7) * s;
      const boite = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, ep, 4, cm(.35) * s), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .06, transparent: true, opacity: .13, depthWrite: false, envMapIntensity: 1.4 }));
      boite.position.set(0, 0, ep / 2); boite.castShadow = true; g.add(boite);
      const fond = new THREE.Mesh(new THREE.PlaneGeometry(bw - cm(.3) * s, bh - cm(.3) * s), new THREE.MeshStandardMaterial({ color: '#202024', roughness: .6, transparent: true, opacity: .25 })); fond.position.z = cm(.05); g.add(fond);
      const et = new THREE.Mesh(new THREE.PlaneGeometry(cw + cm(.2) * s, eH), new THREE.MeshStandardMaterial({ map: etiquette(c.gradee, c.gradee.teinte), roughness: .5 }));
      et.position.set(0, bh / 2 - cm(.55) * s - eH / 2, ep * .55); g.add(et);
      carte.position.set(0, -bh / 2 + cm(.8) * s + ch / 2, ep * .55); g.add(carte);
      const gr = new THREE.Mesh(new THREE.PlaneGeometry(cm(2.2) * s, cm(.55) * s), new THREE.MeshBasicMaterial({ map: gravure(), transparent: true, toneMapped: false })); gr.position.set(0, -bh / 2 + cm(.475) * s, ep + 1); g.add(gr); // au milieu de la bande visible sous la carte (0,8 cm moins le bord de 0,15)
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
