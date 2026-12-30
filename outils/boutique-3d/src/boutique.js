// Boutique 3D de CallIt!, ouverte par l'appli (#/boutique-3d, boutique-3d.js) dans un cadre. L'appli lui envoie les noms et les
// prix (rien d'autre), elle répond en disant quel produit est touché : la fiche et « Où l'acheter » restent dans l'appli.
import * as THREE from 'three';
import { decor } from './decor.js';
import { placer } from './rayons.js';
import { produits } from './produits.js';
import { enseignes, etiquettes, neon } from './etiquettes.js';
import { drapeaux } from './drapeaux.js';
import { TOUR, ZONES, ZONE_DE, vues } from './vues.js';
import { vedette } from './vedette.js';

const V = VERSION; // « ?v=… », posé par construire.sh dans toutes les adresses
const $ = i => document.getElementById(i), toile = $('scene'), ESSAI = location.hash === '#essai', CALME = matchMedia('(prefers-reduced-motion: reduce)');
const AMIS = new Set([location.origin, 'https://localhost', 'http://localhost', 'capacitor://localhost', 'ionic://localhost']);
let origine = '*'; const dire = (type, x) => { if (parent !== window) try { parent.postMessage({ type: 'callit-boutique-' + type, ...x }, origine); } catch (e) { /* page fermée */ } };
dire('la'); // la page est bien arrivée : sans ce signe, l'appli propose de réessayer sans attendre
let heure = () => performance.now() / 1000;
const TEXTES = { entree: 'Entrée', table: 'Nouveautés', japon: 'Japon', chine: 'Chine', blisters: 'Blisters', displays: 'Displays', etb: 'Coffrets Dresseur d’élite', coffrets: 'Coffrets et Tins', vintage: 'Vintage', avant: 'Rayon précédent', apres: 'Rayon suivant', scene: 'Boutique en 3D' };

let rendu; try { rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: ESSAI }); } catch (e) { rendu = null; }
if (!rendu) dire('erreur', { cause: '3d' }); else ouvrir().catch(e => { console.error(e); dire('erreur', { cause: 'reseau' }); });

async function ouvrir() {
  rendu.toneMapping = THREE.NeutralToneMapping; rendu.toneMappingExposure = 1.02; rendu.autoClear = false; rendu.setClearColor('#0b0d0c');
  toile.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  const ordre = Promise.all([new THREE.TextureLoader().loadAsync('lumiere.webp' + V), fetch('rayons.json' + V).then(r => r.json()), ...['600 40px Geist', '600 40px Fraunces', '80px Sacramento'].map(f => document.fonts.load(f, 'CallIt! é 0€').catch(() => 0))]);
  let D = { textes: TEXTES, prix: {}, noms: {}, mentions: {} }, recu; const donnees = new Promise(r => { recu = r; });
  addEventListener('message', e => { if (e.source !== parent || !AMIS.has(e.origin) || !e.data || typeof e.data.type !== 'string') return; const f = ENTREES[e.data.type.replace('callit-boutique-', '')]; if (f) { origine = e.origin; f(e.data); } });
  let demande = 0, cadre = { haut: 0, sous: 0, bas: 0, droite: 0 }, pret = null;
  const ENTREES = {
    donnees: d => { D = { textes: { ...TEXTES, ...d.textes }, prix: d.prix || {}, noms: d.noms || {}, mentions: d.mentions || {} }; if (d.langue) document.documentElement.lang = d.langue; if (pret) pret.etiqueter(); recu(); },
    cadre: d => { const a = cadre; cadre = { haut: +d.haut || 0, sous: +d.sous || 0, bas: +d.bas || 0, droite: +d.droite || 0 }; if (pret) { if (a.haut !== cadre.haut || a.sous !== cadre.sous) pret.taille(); else pret.cadrer(); } },
    choisir: d => { if (pret) pret.choisir(String(d.pid)); else demande = String(d.pid); },
    fermer: () => { demande = 0; if (pret) pret.fermer(); },
  };
  const [lumiere, R] = await ordre, theme = R.r.themes[Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset()) / 1440) % R.r.themes.length]; // un thème par jour, à minuit chez le visiteur
  if (parent === window) recu(); else { dire('pret', { pids: Object.keys(R.p), theme: theme.nom, dessins: Object.keys(R.p).filter(i => R.p[i].des) }); await donnees; }

  /* ---- la pièce ---- */
  lumiere.channel = 1; lumiere.colorSpace = THREE.SRGBColorSpace; lumiere.generateMipmaps = false; lumiere.minFilter = THREE.LinearFilter;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, .06, 14), piece = decor(rendu, lumiere), liste = placer(R.r, R.p, theme), P = produits(rendu, liste), enseigne = neon(), drapeau = drapeaux(rendu), allume = []; scene.add(piece.groupe, P.boites, P.ombres, enseigne, drapeau.groupe); P.initialiser();
  const lampe = (o, c = o.material.color) => allume.push([c, c.clone()]); lampe(piece.bandes); lampe(enseigne); piece.verre.children.forEach(o => lampe(o));
  let tags = null, noms = null;
  function etiqueter() {
    for (const g of [tags, noms]) if (g) { scene.remove(g); g.traverse(o => { if (o.isMesh) { const i = allume.findIndex(a => a[0] === o.material.color); if (i >= 0) allume.splice(i, 1); o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); } }); }
    tags = etiquettes(rendu, liste, pid => D.prix[pid], pid => D.mentions[pid]); noms = enseignes(rendu, D.textes); scene.add(tags, noms); lampe(tags); noms.children.forEach(o => lampe(o)); eclairer(); nommer(); dessin();
  }
  let jour = 0; function eclairer() { for (const m of piece.materiaux) m.lightMapIntensity = m.userData.force * jour; P.jour.value = jour; drapeau.forces.japon.value = drapeau.forces.chine.value = jour; for (const [c, plein] of allume) c.copy(plein).multiplyScalar(plein === allume[1][1] ? Math.min(1, jour * 2.2) : jour); }

  /* ---- vue, dessin à la demande ---- */
  const vue = vues(cam), E = vue.E, main = vedette(rendu, P.pile, f => '../salle3d/boites/' + f + '.webp', () => dessin());
  let BARRE = 60, HAUT = 0; const survol = P.boites.material.uniforms.survol; let L = 1, H = 1, dpr = 1, plafond = 0, boucle = 0, avant = 0, naissances = 0, debut = -1, dernier = null, sousSouris = null, lents = 0, comptes = 0, tient = false;
  const ecran = () => ({ l: L, h: H, bas: BARRE, haut: HAUT }), milieu = () => (H - BARRE + HAUT) / 2;
  function taille() {
    const l = innerWidth, h = innerHeight; if (!l || !h) return; L = l; H = h; plafond = plafond || (Math.min(L, H) < 620 ? 2 : 2); dpr = Math.min(devicePixelRatio || 1, plafond, Math.sqrt(4.2e6 / (L * H)));
    BARRE = 60 + cadre.sous; HAUT = cadre.haut; document.documentElement.style.setProperty('--sous', cadre.sous + 'px'); rendu.setPixelRatio(dpr); rendu.setSize(L, H, false); vue.taille(L, H, BARRE, HAUT); main.cadrer(ecran(), cadre); peindre();
  }
  function peindre(t = heure()) {
    const dt = Math.min(.05, avant ? Math.max(0, t - avant) : .016); avant = t; let bouge = vue.avancer(t, dt, tient);
    P.temps.value = t; if (t < naissances) bouge = true;
    if (debut >= 0 && jour < 1) { const x = CALME.matches ? 1 : Math.min(1, (t - debut) / 1.1); jour = x * x * (3 - 2 * x); if (x >= 1) jour = 1; eclairer(); bouge = true; }
    const s = survol.value, c = sousSouris && !main.actif() ? 1 : 0; if (Math.abs(s.w - c) > .003) { s.w += (c - s.w) * (1 - Math.exp(-dt * 16)); bouge = true; } else s.w = c;
    const r = main.avancer(t, dt, cam, CALME.matches); if (r === 'fini') { P.naitre(liste.indexOf(dernier), -9); P.boites.material.uniformsNeedUpdate = true; barre(); bouge = true; } else if (r) bouge = true;
    rendu.clear(); rendu.render(scene, cam); main.dessiner(); suivre(); return bouge;
  }
  const image = () => { boucle = 0; const t = heure(), d = t - avant; if (d > .024 && d < .2) lents++; comptes++; if (peindre(t)) dessin(); else { if (comptes > 20 && lents > comptes * .45 && plafond > 1.25) { plafond = Math.max(1.25, dpr * .82); taille(); } lents = comptes = 0; } };
  const dessin = () => { if (!boucle && !ESSAI) { if (!vue.enVol() && !tient) avant = heure() - .008; boucle = requestAnimationFrame(image); } };

  /* ---- le nom du rayon, en bas ---- */
  const ou = () => { if (E.zone !== 'mur') return TOUR.findIndex(x => x[0] === E.zone); const u = E.cible.u, a = ZONES.mur.arrets; let k = 0; a.forEach((x, i) => { if (Math.abs(x - u) < Math.abs(a[k] - u)) k = i; }); return TOUR.findIndex(x => x[0] === 'mur' && x[1] === k); };
  const cle = () => { const x = TOUR[ou()]; return x[2] || x[0]; };
  function nommer() { const t = D.textes[cle()]; if ($('rayon').textContent !== t) $('rayon').textContent = t; $('avant').setAttribute('aria-label', D.textes.avant); $('apres').setAttribute('aria-label', D.textes.apres); toile.setAttribute('aria-label', D.textes.scene); }
  const barre = () => { $('barre').classList.toggle('cachee', main.actif() && main.ouvert); };
  function aller(z, c) { sousSouris = null; vue.aller(z, c, heure(), CALME.matches); nommer(); dessin(); }
  function tourner(s) { const n = TOUR.length, x = TOUR[(ou() + s + n) % n]; aller(x[0], x[0] === 'mur' ? { u: ZONES.mur.arrets[x[1]] } : bord(x[0], s)); }
  // en arrivant de la droite, on commence par la droite du mur (et inversement) : le tour de la pièce continue sans saut
  function bord(z, s) { const Z = ZONES[z]; if (!Z || Z.milieu) return {}; const [[a, b]] = vue.limites(Z, 1); return { u: s > 0 ? a : b }; }
  $('avant').onclick = () => tourner(-1); $('apres').onclick = () => tourner(1);

  /* ---- toucher ---- */
  const rayon = new THREE.Raycaster(), pt = new THREE.Vector2(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const viser = (x, y) => { pt.set(x / L * 2 - 1, 1 - y / H * 2); rayon.setFromCamera(pt, cam); return rayon.ray; };
  const present = o => o.ne < 1e8;
  const hautPx = o => { v.set(o.x, o.y, o.z).project(cam); w.set(o.x, o.y + o.h, o.z).project(cam); return Math.abs(w.y - v.y) / 2 * H; };
  function produitSous(x, y, marge) {
    const r = viser(x, y); let m = null, d = 1e9; for (const o of liste) if (present(o) && r.intersectBox(o.boite, v)) { const k = v.distanceTo(r.origin); if (k < d) { d = k; m = o; } }
    if (!m && marge) { let e = marge; for (const o of liste) if (present(o)) { const h = hautPx(o), l = h * o.w / o.h; o.boite.getCenter(v).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1) continue; const k = Math.hypot(Math.max(0, Math.abs((v.x + 1) / 2 * L - x) - l / 2), Math.max(0, Math.abs((1 - v.y) / 2 * H - y) - h / 2)); if (k < e) { e = k; m = o; } } } return m; // à côté : le plus proche du doigt
  }
  function versProduit(o, zoom) { const [z, k] = ZONE_DE[o.coin], Z = ZONES[z]; v.set(o.x, o.y + o.h / 2, o.z).sub(Z.p); aller(z, { u: z === 'mur' && !zoom ? Z.arrets[k] : v.dot(Z.d), v: zoom ? v.dot(Z.h1) : 0, zoom: zoom || 1 }); }
  const COINS = [...ZONES.mur.arrets.map((x, k) => ['mur', k, [x - .63, 0, -3], [x + .63, 3, -2.5]]), ['blisters', 0, [-4.2, .4, -1], [-3.9, 2.7, 2.4]], ['japon', 0, [-4.1, 0, -2.5], [-3.65, 3, -1.36]], ['chine', 0, [-3.62, 0, -3], [-2.48, 3, -2.55]], ['vintage', 0, [2.55, 0, -1.4], [4.2, 2.7, 1.5]], ['table', 0, [-.85, 0, .55], [.85, 1.3, 1.45]]].map(([z, k, a, b]) => ({ z, k, b: new THREE.Box3(new THREE.Vector3(...a), new THREE.Vector3(...b)) }));
  function versCoin(x, y) { const r = viser(x, y); let m = null, d = 1e9; for (const c of COINS) if (r.intersectBox(c.b, v)) { const k = v.distanceTo(r.origin); if (k < d) { d = k; m = c; } } if (m) aller(m.z, m.z === 'mur' ? { u: ZONES.mur.arrets[m.k] } : bord(m.z, 1)); return !!m; }
  function toucher(x, y, doigt) {
    if (main.actif()) { if (main.ouvert && !main.touche(x, y)) { fermer(); dire('ferme'); } return; }
    const o = produitSous(x, y, doigt ? 16 : 0); if (E.zone === 'entree') { if (o && hautPx(o) > (doigt ? 46 : 60)) return prendre(o); if (o) return versProduit(o); versCoin(x, y); return; } if (o) prendre(o);
  }

  /* ---- prendre un produit ---- */
  const memeCoin = o => liste.filter(x => x.coin === o.coin && present(x) || x === o), voisin = (o, s) => { const l = memeCoin(o), i = l.indexOf(o) + s; return l[i] || null; };
  function prendre(o) {
    demande = 0; if (dernier && dernier !== o) P.naitre(liste.indexOf(dernier), -9); dernier = o; sousSouris = null; main.cadrer(ecran(), cadre); main.ouvrir(o, heure()); P.naitre(liste.indexOf(o), 1e9); main.voisins([voisin(o, -1), voisin(o, 1)]); barre(); $('annonce').textContent = D.noms[o.pid] || ''; dire('produit', { pid: o.pid }); dessin();
  }
  function fermer() { if (!main.ouvert) return; main.fermer(heure()); barre(); dessin(); }
  function passer(s) { // le voisin de rayon
    if (!main.ouvert) return; const o = voisin(main.x.o, s); if (!o) { glisseC = 0; return; } P.naitre(liste.indexOf(dernier), -9); dernier = o; P.naitre(liste.indexOf(o), 1e9); main.passer(o, s); main.voisins([voisin(o, -1), voisin(o, 1)]); glisseC = 0; montrer(o); $('annonce').textContent = D.noms[o.pid] || ''; dire('produit', { pid: o.pid }); dessin();
  }
  function montrer(o) { const [z, k] = ZONE_DE[o.coin], Z = ZONES[z]; if (E.zone !== z) return; v.set(o.x, o.y + o.h / 2, o.z).sub(Z.p); const c = { ...E.cible }; if (Z.arrets && c.zoom < 1.06) c.u = Z.arrets[k]; else { const m = vue.hauteur(Z, c.zoom) / H, a = L * m / 2 - .2, b = (H - BARRE - HAUT) * m / 2 - .2; c.u = Math.max(v.dot(Z.d) - a, Math.min(v.dot(Z.d) + a, c.u)); c.v = Math.max(v.dot(Z.h1) - b, Math.min(v.dot(Z.h1) + b, c.v)); } E.raideur = 7; Object.assign(E.cible, vue.borner(Z, c)); }
  const lequel = pid => liste.find(x => x.pid === pid && x.coin !== 'table') || liste.find(x => x.pid === pid);
  function choisir(pid, tantPis) { // demandé par l'adresse : sa photo n'est pas encore arrivée, il sera pris dès qu'elle est là
    const o = lequel(pid); if (!o) return false; if (main.ouvert && main.x.o === o) return true; if (o.ne === undefined && !tantPis) { demande = pid; return true; }
    if (E.zone !== ZONE_DE[o.coin][0]) versProduit(o); else montrer(o); prendre(o); return true;
  }
  let glisseC = 0, glisseV = 0;

  /* ---- gestes : un doigt fait glisser, deux doigts zooment, un toucher prend le produit ---- */
  const doigts = new Map(); let geste = null; const vit = [];
  const noter = (t, x, y) => { vit.push([t, x, y]); while (vit.length > 2 && t - vit[0][0] > .1) vit.shift(); };
  const vitesse = () => { if (vit.length < 2) return [0, 0]; const a = vit[0], b = vit[vit.length - 1], d = b[0] - a[0]; return d > .008 && heure() - b[0] < .08 ? [(b[1] - a[1]) / d, (b[2] - a[2]) / d] : [0, 0]; };
  const saisir = () => { const l = [...doigts.values()]; geste = { n: l.length, x: l.reduce((s, d) => s + d.x, 0) / l.length, y: l.reduce((s, d) => s + d.y, 0) / l.length, e: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0, u: E.u, v: E.v, zoom: E.zoom, lacet: E.lacet, tangage: E.tangage, glisse: main.glisse, bouge: geste ? geste.bouge : false, t: heure() }; vit.length = 0; };
  const elastique = (x, a, b, k = .38) => x < a ? a + (x - a) * k : x > b ? b + (x - b) * k : x;
  toile.addEventListener('pointerdown', e => { if (e.button) return; try { toile.setPointerCapture(e.pointerId); } catch (er) { /* pointeur déjà parti */ } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (doigts.size > 2) return; if (doigts.size === 1) geste = null; saisir(); noter(heure(), geste.x, geste.y); });
  toile.addEventListener('pointermove', e => {
    if (!doigts.has(e.pointerId)) { if (e.pointerType === 'mouse') pointer(e.clientX, e.clientY); return; } doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!geste) return;
    const l = [...doigts.values()].slice(0, 2), x = l.reduce((s, d) => s + d.x, 0) / l.length, y = l.reduce((s, d) => s + d.y, 0) / l.length, dx = x - geste.x, dy = y - geste.y; if (l.length !== geste.n) return; noter(heure(), x, y);
    if (!geste.bouge) { if (Math.hypot(dx, dy) < 7 && l.length === 1) return; geste.bouge = true; if (l.length === 1) { geste.x = x; geste.y = y; geste.axe = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; } tient = true; sousSouris = null; toile.style.cursor = 'grabbing'; return; }
    if (main.actif()) { if (!main.ouvert) return; const bout = voisin(main.x.o, dx > 0 ? -1 : 1) ? 1 : .25; main.glisse = geste.glisse + dx * bout; dessin(); return; }
    if (E.zone === 'entree') { const k = vue.portrait() ? .0034 : .0021; E.lacet = elastique(geste.lacet + dx * k, -.95, .95); E.tangage = elastique(geste.tangage + dy * k * .8, -.24, .2); Object.assign(E.cible, { lacet: E.lacet, tangage: E.tangage }); dessin(); return; }
    const Z = ZONES[E.zone]; if (l.length > 1) { const k = Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) / Math.max(20, geste.e), z = elastique(geste.zoom * k, 1, 2.6, .5), m0 = vue.hauteur(Z, geste.zoom) / H, m1 = vue.hauteur(Z, z) / H, ox = geste.x - L / 2, oy = geste.y - milieu(); E.zoom = z; E.u = geste.u + ox * m0 - (x - L / 2) * m1; E.v = geste.v - oy * m0 + (y - milieu()) * m1; const [[a, b], [c, d]] = vue.limites(Z, z); E.u = elastique(E.u, a, b); E.v = elastique(E.v, c, d); }
    else { const m = vue.parPixel(), [[a, b], [c, d]] = vue.limites(Z, E.zoom), lib = Z.arrets && E.zoom < 1.06 ? [Z.arrets[0], Z.arrets[Z.arrets.length - 1]] : [a, b]; E.u = elastique(geste.u - dx * m, lib[0], lib[1]); E.v = elastique(geste.v + dy * m, c, d); }
    Object.assign(E.cible, { u: E.u, v: E.v, zoom: E.zoom }); nommer(); dessin();
  });
  function lacher(e) {
    if (!doigts.has(e.pointerId)) return; const fin = { x: e.clientX, y: e.clientY }; doigts.delete(e.pointerId); if (!geste) return; if (doigts.size) { if (doigts.size < 3) saisir(); return; }
    const g = geste; geste = null; tient = false; toile.style.cursor = ''; if (!g.bouge) { if (e.type === 'pointerup' && heure() - g.t < .6) toucher(fin.x, fin.y, e.pointerType !== 'mouse'); return; }
    const [vx, vy] = e.type === 'pointerup' ? vitesse() : [0, 0], dx = fin.x - g.x;
    if (main.actif()) { if (!main.ouvert) return; const pas = main.pas(), s = main.glisse + vx * .16 < -pas * .28 ? 1 : main.glisse + vx * .16 > pas * .28 ? -1 : 0; glisseV = vx; if (s && voisin(main.x.o, s)) passer(s); else glisseC = 0; dessin(); return; }
    if (E.zone === 'entree') { E.raideur = 6; Object.assign(E.vit, { lacet: vx * .0024, tangage: vy * .0018 }); E.cible.lacet = Math.max(-.95, Math.min(.95, E.lacet + vx * .0005)); E.cible.tangage = Math.max(-.24, Math.min(.2, E.tangage + vy * .0003)); dessin(); return; }
    const Z = ZONES[E.zone], m = vue.parPixel(); if (E.zoom < .84) { aller('entree'); return; }
    const [[a, b]] = vue.limites(Z, E.zoom), mur = Z.arrets && E.zoom < 1.06, lo = mur ? Z.arrets[0] : a, hi = mur ? Z.arrets[Z.arrets.length - 1] : b, saut = Math.min(.34, L * m * .16), but = E.u - vx * m * .12;
    if (g.n === 1 && E.zoom < 1.3 && g.axe !== 'y') { if (dx > 0 && (E.u < lo - saut * .38 || E.u <= lo + .02 && but < lo - saut)) { tourner(-1); return; } if (dx < 0 && (E.u > hi + saut * .38 || E.u >= hi - .02 && but > hi + saut)) { tourner(1); return; } }
    const c = { zoom: Math.max(1, E.zoom), u: E.u - vx * m / 6, v: E.v + vy * m / 6 }; E.vit.u = -vx * m; E.vit.v = vy * m; E.raideur = 6.5;
    if (mur) { const i = Z.arrets.reduce((k, x, j) => Math.abs(x - g.u) < Math.abs(Z.arrets[k] - g.u) ? j : k, 0), s = Math.abs(but - g.u) > .3 ? Math.sign(but - g.u) : 0; c.u = Z.arrets[Math.max(0, Math.min(Z.arrets.length - 1, i + s))]; E.raideur = 9; }
    Object.assign(E.cible, vue.borner(Z, c)); nommer(); dessin();
  }
  toile.addEventListener('pointerup', lacher); toile.addEventListener('pointercancel', lacher);
  let repos = 0; toile.addEventListener('wheel', e => { // molette : approcher de ce que l'on montre ; en arrière, retour à l'entrée
    e.preventDefault(); if (main.actif() || vue.enVol()) return; const t = heure(), pas = e.deltaMode ? e.deltaY * 24 : e.deltaY; if (t < repos) return;
    if (E.zone === 'entree') { if (pas < -2 && versCoin(e.clientX, e.clientY)) repos = t + .9; return; }
    const Z = ZONES[E.zone]; E.raideur = 11; if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { Object.assign(E.cible, vue.borner(Z, { ...E.cible, u: E.cible.u + e.deltaX * vue.parPixel() })); nommer(); dessin(); return; }
    if (pas > 2 && E.cible.zoom <= 1.001) { repos = t + .9; aller('entree'); return; } const z0 = E.cible.zoom, z = Math.max(1, Math.min(2.6, z0 * Math.exp(-pas * (e.ctrlKey ? .012 : .0016)))), m0 = vue.hauteur(Z, z0) / H, m1 = vue.hauteur(Z, z) / H;
    Object.assign(E.cible, vue.borner(Z, { zoom: z, u: E.cible.u + (e.clientX - L / 2) * (m0 - m1), v: E.cible.v - (e.clientY - milieu()) * (m0 - m1) })); nommer(); dessin();
  }, { passive: false });
  // à la souris : le produit sous la flèche se soulève, son nom et son prix s'affichent
  const bulle = $('bulle');
  function pointer(x, y) { if (main.actif()) { main.pencher(x / L * 2 - 1); toile.style.cursor = main.touche(x, y) ? 'default' : 'pointer'; dessin(); return; } const o = vue.enVol() ? null : produitSous(x, y, 0); if (o !== sousSouris) { sousSouris = o; if (o) survol.value.set(o.x, o.y, o.z, survol.value.w * .3); toile.style.cursor = o ? 'pointer' : E.zone === 'entree' ? '' : 'grab'; if (o) { bulle.replaceChildren(Object.assign(document.createElement('span'), { textContent: D.noms[o.pid] || '' })); if (D.prix[o.pid]) bulle.append(Object.assign(document.createElement('b'), { textContent: D.prix[o.pid] })); } dessin(); } }
  function suivre() { const o = main.actif() ? null : sousSouris; if (!o || !D.noms[o.pid]) { if (!bulle.hidden) bulle.hidden = true; return; } v.set(o.x, o.y + o.h * 1.07, o.z).project(cam); bulle.hidden = false; const l = bulle.offsetWidth / 2 + 8; bulle.style.transform = `translate(${Math.round(Math.max(l, Math.min(L - l, (v.x + 1) / 2 * L)))}px, ${Math.round(Math.max(44 + HAUT, (1 - v.y) / 2 * H - 8))}px) translate(-50%, -100%)`; }
  toile.addEventListener('pointerleave', () => { if (sousSouris) { sousSouris = null; dessin(); } });
  addEventListener('keydown', e => { const k = e.key; if (k === 'ArrowLeft' || k === 'ArrowRight') { const s = k === 'ArrowLeft' ? -1 : 1; if (main.ouvert) { main.glisse += 0; passer(s); } else tourner(s); } else if (k === 'Escape') { if (main.ouvert) { fermer(); dire('ferme'); } else if (E.zone !== 'entree') aller('entree'); else dire('sortir'); } else return; e.preventDefault(); });
  addEventListener('resize', taille);

  // le carrousel des produits pris en main : le voisin glisse à sa place
  const base = main.avancer; main.avancer = (t, dt, c, calme) => { let g = false; if (main.x && !tient && main.glisse !== glisseC) { const w0 = 12, d = main.glisse - glisseC, q = (glisseV + w0 * d) * dt, x = Math.exp(-w0 * dt); glisseV = (glisseV - w0 * q) * x; main.glisse = glisseC + (d + q) * x; if (Math.abs(main.glisse - glisseC) < .4 && Math.abs(glisseV) < 6 || calme) { main.glisse = glisseC; glisseV = 0; } g = true; } return base(t, dt, c, calme) || (g ? 'bouge' : ''); };

  pret = { etiqueter, choisir, fermer, taille, cadrer: () => { main.cadrer(ecran(), cadre); if (main.ouvert) main.voisins([voisin(main.x.o, -1), voisin(main.x.o, 1)]); dessin(); } };
  for (const m of piece.materiaux) m.userData.force = m.lightMapIntensity;
  etiqueter(); taille(); $('barre').hidden = false;
  const t = heure(); debut = t; avant = t; if (!CALME.matches && !demande) vue.depart(.55, t, 1.5); if (demande) { const o = lequel(demande); if (o) { const [z, k] = ZONE_DE[o.coin]; vue.aller(z, z === 'mur' ? { u: ZONES.mur.arrets[k] } : {}, t, true); nommer(); } }
  dire('ouverte'); dessin();

  /* ---- les photos arrivent : un produit demandé par l'adresse passe devant, les autres attendent la sienne ---- */
  const lots = [...new Set(liste.map(o => o.p.c[0]))].sort((a, b) => a - b), vite = demande && R.p[demande] ? R.p[demande].c[0] : -1; let passez; const devant = new Promise(r => { passez = r; }); if (vite < 0) passez();
  const attendre = () => ESSAI ? new Promise(r => setTimeout(r, 0)) : new Promise(r => requestAnimationFrame(r));
  let suite = Promise.resolve(); await Promise.all(lots.map(async k => {
    if (k !== vite) await devant; let b; for (let essai = 0; !b; essai++) try { const r = await fetch('planche-' + k + '.webp' + V); if (!r.ok) throw new Error(r.status); b = await createImageBitmap(await r.blob()); } catch (e) { if (essai > 2) { passez(); return; } await new Promise(z => setTimeout(z, 700 * (essai + 1))); }
    passez(); suite = suite.then(async () => { // une planche à la fois, quelques photos par image : le mouvement reste fluide
      let t1 = performance.now(); for (const [pid, n] of P.couches) { if (R.p[pid].c[0] !== k) continue; P.copier(b, R.p[pid].c, n); if (performance.now() - t1 > 5) { await attendre(); t1 = performance.now(); } }
      b.close(); P.reduire(); const t2 = heure() + .03; let r = 0; liste.forEach((o, i) => { if (o.p.c[0] === k && o.ne === undefined) P.naitre(i, o === dernier ? 1e9 : t2 + (CALME.matches ? -9 : r++ * .009)); }); naissances = Math.max(naissances, t2 + r * .009 + .45); dessin(); if (demande && k === R.p[demande]?.c[0]) choisir(demande);
    }); await suite;
  }));
  if (demande) choisir(demande, true);
  if (ESSAI) window.boutique = { THREE, liste, vue, main, cam, rendu, P, peindre, aller, tourner, prendre, fermer, passer, toucher, choisir, D, horloge: f => { heure = f; }, taille, cadre: c => { cadre = c; pret.cadrer(); }, jour: x => { jour = x; debut = -1; eclairer(); } };
  dire('complete');
}
