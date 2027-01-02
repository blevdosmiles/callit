/* CallIt! · le foil de la grande carte, dessiné comme une matière (01/01/2027 : « la meilleure texture et reflet »).
   fiche-reflets.js choisit quoi montrer (motif de l'époque, où la carte brille, gravure) ; ici, la carte est repeinte dans un
   canvas WebGL posé sur son image, et la lumière réagit à l'angle de la carte.
   La règle qui évite le voile blanc : sur une vraie carte, la lumière se reflète sur le foil PUIS traverse l'encre. Le reflet est donc la
   couleur imprimée, en plus clair ; le noir reste noir, et seul un éclat très fort tire vers le blanc.
   Motifs (facettes qui s'allument chacune à leur angle) : étoiles du Set de Base, ronds « cosmos » de Set de Base 2 à 2011, traits
   couchés de Noir et Blanc, bandes en biais de XY, toile d'eau de Soleil et Lune, lignes verticales d'Épée et Bouclier, balayage
   d'Écarlate et Violet. Sans WebGL 2, ou si une image manque, la fiche garde les reflets en CSS. */
(() => {
  const VS = `#version 300 es
in vec2 a; out vec2 uv; void main() { uv = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }`;
  const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 sortie;
uniform sampler2D uCarte, uMasque, uGrave;
uniform vec2 uH;        // où la carte regarde par rapport à la lumière
uniform int uMotif, uRev;
uniform vec4 uFen;      // fenêtre de l'illustration (x, y, l, h en part de la carte)
uniform vec4 uOu;       // x : 1 = masque, y : 1 = fenêtre seule, z : 1 = tout sauf la fenêtre, w : 1 = vraie gravure, 2 = gravure dessinée
uniform float uForce, uTeinte;
uniform vec2 uTexel;    // un point de la gravure

float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float bruit(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float nappe(vec2 p) { return bruit(p) * .6 + bruit(p * 2.1 + 7.3) * .28 + bruit(p * 4.3 + 1.7) * .12; }
float bosse(float x, float l) { x /= l; return exp(-x * x); }

// Les lumières de la pièce : une grande, deux plus loin. Une facette penchée de n brille quand elle en renvoie une vers l'œil.
float piece(float x, float l) { l *= .74; return bosse(x + .22, l) + .75 * bosse(x - .34, l * 1.1) + .6 * bosse(x + .82, l * 1.2); }
float facette(vec2 n, vec2 h, float l) { vec2 d = n - h; d.x = mod(d.x + .55, 1.1) - .55; d.y = mod(d.y + .7, 1.4) - .7; return exp(-dot(d, d) / (l * l)); }

// Une étoile à quatre branches, floue, dans sa case
float etoile(vec2 p, float r) { p = abs(p) / r; float c = exp(-dot(p, p) * 9.); float b = exp(-p.x * 2.6 - p.y * 26.) + exp(-p.y * 2.6 - p.x * 26.); return c + b * .8 * smoothstep(1.5, .4, max(p.x, p.y)); }

// Une couche d'éléments : un par case, à une place, une taille et une inclinaison tirées au sort
vec4 semis(vec2 mm, float cote, float graine, float garde, float rmin, float rmax) {
  vec2 g = mm / cote, i = floor(g); vec2 a = h2(i + graine), b = h2(i * 1.7 + graine + 31.);
  if (b.x > garde) return vec4(9., 9., 1., 0.);
  float r = mix(rmin, rmax, b.y * b.y); return vec4((fract(g) - mix(vec2(r), vec2(1. - r), a)) * cote, r * cote, h1(i + graine * 3.)); }

float etoiles(vec2 mm, vec2 h) {
  // fond : petits pavés étirés en largeur, comme sur les vraies, puis les étoiles de toutes tailles
  vec2 c = floor(vec2(mm.x * .55 + h1(vec2(floor(mm.y * 2.6), 3.)) * 9., mm.y * 2.6)); vec2 n = (h2(c) - .5) * vec2(1.1, 1.4);
  float g = .26 * facette(n, h, .3) + .42 * piece(h.x + (bruit(mm * .12) - .5) * .5, .26);
  for (int k = 0; k < 5; k++) { float f = float(k); vec4 e = semis(mm + f * 11.3, 3.1 + f * 1.55, f * 17. + 2., .62, .24, .5);
    if (e.w > 0.) { vec2 t = (h2(vec2(e.w * 91., f)) - .5) * vec2(1.1, 1.4); g += etoile(e.xy, e.z) * (.12 + 2.3 * facette(t, h, .24)); } }
  return g; }

float cosmos(vec2 mm, vec2 h) {
  float g = .5 * piece(h.x + (nappe(mm * .07) - .5) * .9, .24);
  for (int k = 0; k < 6; k++) { float f = float(k); bool gros = k > 3; float cote = k < 2 ? 1.15 + f * .5 : k < 4 ? 2.1 + f * .55 : 5.2 + f * .8;
    vec4 e = semis(mm + f * 7.7 + h * (gros ? 2.2 : .7), cote, f * 13. + 5., gros ? .5 : .55, .16, gros ? .46 : .4);
    if (e.w > 0.) { vec2 t = (h2(vec2(e.w * 77., f + 2.)) - .5) * vec2(1.1, 1.4); float d = length(e.xy), bord = .09;
      float rond = smoothstep(e.z + bord, e.z - bord, d); if (gros) rond *= .35 + .65 * smoothstep(.1, 1., d / e.z);
      g += rond * (gros ? .05 + .8 * facette(t, h, .3) : .07 + 1.7 * facette(t, h, .24)); } }
  return g; }

float traitsCouches(vec2 mm, vec2 h) { float g = .3 * piece(h.x + h.y * .4, .3);
  for (int k = 0; k < 2; k++) { float f = float(k), y = mm.y * (1.9 + f * 1.3) + f * 4.; float l = floor(y), x = mm.x * (.16 + .2 * h1(vec2(l, f))) + h1(vec2(l, 8. + f)) * 30.; vec2 c = vec2(floor(x), l);
    vec2 n = (h2(c + f * 40.) - .5) * vec2(1.1, 1.4); float b = smoothstep(0., .25, fract(y)) * smoothstep(1., .7, fract(y)) * smoothstep(0., .12, fract(x)) * smoothstep(1., .88, fract(x)); g += b * 1.05 * facette(n, h, .3); }
  return g; }

float toile(vec2 mm, vec2 h) { vec2 p = mm * .13; p += vec2(nappe(p * 1.1), nappe(p * 1.1 + 9.)) * 1.7;
  float a = 1. - abs(2. * bruit(p * 1.5 + h * .5) - 1.), b = 1. - abs(2. * bruit(p * 2.7 + 5. - h * .6) - 1.);
  float web = pow(a, 7.) + .7 * pow(b, 8.); vec2 n = (vec2(bruit(p * .9 + 3.), bruit(p * .9 + 17.)) - .5) * vec2(1.5, 1.6);
  return web * (.18 + 1.25 * facette(n, h, .34)) + .42 * piece(h.x + (bruit(p) - .5) * .6, .26); }

float lignes(vec2 mm, vec2 h) { float x = mm.x * 1.55, l = floor(x), f = fract(x); float n = (h1(vec2(l, 2.)) - .5) * 1.3, n2 = (h1(vec2(floor(x * .37), 7.)) - .5);
  float b = .55 + .45 * smoothstep(0., .2, f) * smoothstep(1., .8, f); float haut = mm.y / 88. - .5;
  return b * (1.05 * bosse(mod(haut * .9 + h.y * 1.1 + n * .55 + h.x * .8 + .6, 1.2) - .6, .24) + .75 * piece(h.x + n * .32 + n2 * .3, .2)); }

float piliers(vec2 mm, vec2 h) { float x = mm.x; float n = (bruit(vec2(x * .16, 1.)) - .5) * .7 + (bruit(vec2(x * .6, 5.)) - .5) * .16; float grain = h1(floor(mm * 5.)) * .07;
  return .95 * piece(h.x + n + (mm.y / 88. - .5) * .28, .2) * (.84 + grain * 2.) + .25 * bosse(h.y - .1, .5); }

float eclats(vec2 mm, vec2 h, float t) { vec2 p = mm / t, i = floor(p), f = fract(p); float d = 9., e = 9.; vec2 q = vec2(0.);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = vec2(x, y), r = c + h2(i + c) - f; float k = dot(r, r); if (k < d) { e = d; d = k; q = i + c; } else if (k < e) e = k; }
  vec2 n = (h2(q + 50.) - .5) * vec2(1.1, 1.4); return facette(n, h, .3) * 1.15 + .22 * smoothstep(.07, .0, sqrt(e) - sqrt(d)) + .2 * piece(h.x, .3); }

float paillettes(vec2 mm, vec2 h, float t) { float g = 0.; for (int k = 0; k < 2; k++) { float f = float(k); vec2 p = mm / (t * (1. + f * .7)) + f * 9.; vec2 i = floor(p), a = h2(i + f * 21.); float r = length(fract(p) - .25 - a * .5);
    g += smoothstep(.42, .18, r) * pow(facette((h2(i + 70. + f) - .5) * vec2(1.1, 1.4), h, .2), 1.3) * 1.7; } return g; }

// Feux d'artifice de Legendary Collection : des gerbes de petits points
float gerbes(vec2 mm, vec2 h) { float g = 0.; for (int k = 0; k < 2; k++) { float f = float(k); vec2 p = mm / (17. + f * 6.) + f * .5, i = floor(p), c = fract(p) - .35 - .3 * h2(i + f * 5.);
    float r = length(c) * 2.3, a = atan(c.y, c.x) * 2.546 * 2.; float ray = bosse(fract(a + h1(i) ) - .5, .2); float pts = bosse(fract(r * 7.) - .5, .26); g += ray * pts * smoothstep(1., .15, r) * (.3 + 1.5 * facette((h2(i + floor(a) + floor(r * 7.) * 3.) - .5) * vec2(1.1, 1.4), h, .35)); } return g; }

vec3 arc(float x) { return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .67))); }

// Hauteur de la gravure dessinée : des lignes courbes qui suivent les formes de l'illustration
float champ(vec2 u) { vec2 mm = u * vec2(63., 88.); float l = dot(textureLod(uCarte, u, 4.5).rgb, vec3(.3, .6, .1)); return mm.x * .5 + mm.y * .95 + nappe(mm * .05) * 46. + l * 11.; }

void main() {
  vec4 brut = texture(uCarte, uv); vec3 c = brut.rgb; vec2 mm = uv * vec2(63., 88.);
  float dans = step(uFen.x, uv.x) * step(uv.x, uFen.x + uFen.z) * step(uFen.y, uv.y) * step(uv.y, uFen.y + uFen.w);
  float m = uOu.x > .5 ? texture(uMasque, uv).r * (uOu.y > .5 ? dans : 1.) : uOu.y > .5 ? dans * .7 : uOu.z > .5 ? 1. - dans : 1.;
  // Textes et traits fins imprimés : plus sombres que leur entourage, ils restent sombres et nets sous les reflets
  float encre = smoothstep(.04, .22, dot(textureLod(uCarte, uv, 3.).rgb, vec3(.3, .6, .1)) - dot(c, vec3(.3, .6, .1))); m *= 1. - .85 * encre;
  vec2 h = uH + (uv - .5) * vec2(.62, .5);           // chaque point de la carte voit la lumière sous un angle un peu différent
  float g = 0., tache = piece(h.x + h.y * .35, .24); vec3 teinte = vec3(1.); float eclat = .16;

  if (uMotif == 1) g = etoiles(mm, h); else if (uMotif == 2) g = cosmos(mm, h); else if (uMotif == 3) g = traitsCouches(mm, h);
  else if (uMotif == 4) g = .95 * piece(h.x * 1.25 + (mm.y - 44.) * .0125 + (mm.x - 31.) * .004, .17) + .18 * piece(h.x * 2.6 + (mm.y + mm.x) * .03, .12);
  else if (uMotif == 5) g = toile(mm, h); else if (uMotif == 6) g = lignes(mm, h);
  else if (uMotif == 7) g = .95 * piece(h.x * 1.3, .2) + .2 * bruit(vec2(mm.x * 2.5, mm.y * .15)) * piece(h.x * 2., .3);
  else if (uMotif == 8) g = piliers(mm, h); else if (uMotif == 9) g = .62 * piliers(mm, h) + .25 * tache;
  else if (uMotif == 10) g = 1.0 * tache; else if (uMotif == 11) g = eclats(mm, h, 6.5);
  else if (uMotif == 12) { g = .62 * tache + .35 * piliers(mm, h); teinte = vec3(1., .9, .62); }
  else if (uMotif == 13) g = eclats(mm, h, 4.2) + .25 * paillettes(mm, h, .8); else if (uMotif == 14) g = .45 * tache + paillettes(mm, h, .62);
  else if (uMotif == 15) g = gerbes(mm, h) + .35 * tache;
  else if (uMotif == 17) { g = .9 * piliers(mm, h); teinte = mix(vec3(1.), .25 + .9 * arc(-uTeinte), .55); }
  else if (uMotif == 18) g = .6 * tache + .4 * paillettes(mm, h, .7);

  // Gravure : chaque trait a un côté éclairé et un côté dans l'ombre ; les lignes tournées vers la lumière s'allument ensemble
  float ombre = 0.;
  if (uOu.w > .5) {
    vec2 gr; float lg;
    if (uOu.w < 1.5) { float x1 = texture(uGrave, uv + vec2(uTexel.x, 0.)).r, x0 = texture(uGrave, uv - vec2(uTexel.x, 0.)).r, y1 = texture(uGrave, uv + vec2(0., uTexel.y)).r, y0 = texture(uGrave, uv - vec2(0., uTexel.y)).r;
      gr = vec2(x1 - x0, y1 - y0); lg = length(gr); }
    else { const float e = .0016; float f0 = champ(uv); vec2 d = vec2(champ(uv + vec2(e, 0.)) - f0, champ(uv + vec2(0., e * .716)) - f0) / (e * 63.); float vit = length(d);
      float fin = smoothstep(2.6, 1.2, vit); gr = d / max(vit, .001) * cos(f0 * 6.2832 * .9) * fin; lg = length(gr) * .75; }
    vec2 dir = gr / max(lg, .02), lum = normalize(h + vec2(.22, .12) + .0001);
    float vers = abs(dot(dir, lum)), allume = pow(vers, 5.) * min(lg, 1.) * exp(-dot(h, h) * 1.1);
    float etch = uOu.w < 1.5 ? 1. : m; g += etch * allume * .85; ombre = etch * dot(gr, lum) * (uMotif == 12 ? .5 : .2); if (uMotif == 12) g += etch * allume * .7;
  }

  // Reverse d'avant 2023 : miroir lisse ; la couleur dépend de l'époque (photos d'annonces, 15/12/2026)
  float couleur = uRev == 1 ? .42 : uRev == 2 ? .6 : uRev == 3 ? .48 : uRev == 4 ? .14 : uRev == 5 ? .1 : 0.;
  if (uRev > 0) { vec3 a = arc(h.x * 1.1 + h.y * .5 + (mm.x + mm.y * .6) * .012); teinte = mix(vec3(1.), .35 + a * 1.1, couleur); if (uRev == 6) { float gris = dot(c, vec3(.3, .6, .1)); c = mix(c, mix(c, vec3(gris), .25), m); } }

  g *= uForce; float lu = dot(c, vec3(.3, .6, .1));
  // Le foil brille moins sous une encre épaisse (sombre) ; loin de la lumière il est un peu plus sombre que l'image, comme un miroir
  float place = 1. - .6 * smoothstep(.3, .85, lu);  // une encre claire a moins de marge : sinon tout devient blanc
  bool dore = uMotif == 12; if (dore) place = .8;             // l'or n'a pas de dessin imprimé : tout se lit dans le relief
  vec3 f = c * ((dore ? .58 : .77) + g * .9 * place * teinte) + teinte * g * .07 * smoothstep(.03, .3, lu) + teinte * eclat * max(g - .9, 0.) * smoothstep(.05, .5, lu);
  if (uRev > 0) f = mix(f, f * mix(vec3(1.), teinte, .55), couleur);
  vec3 o = mix(c, f, m); if (uOu.w > .5 && uOu.w < 1.5) o = mix(c * (1. + g * .45 * (1. - m) * (1. - encre)), f, m); // la gravure accroche aussi la lumière hors du foil
  o *= 1. + ombre * (1. - .8 * encre);
  o += .07 * tache * (1. - m) * smoothstep(.0, .5, lu) * vec3(1.) * c;   // vernis, très léger, sur le reste de la carte
  float mx = max(o.r, max(o.g, o.b)); if (mx > 1.) o = mix(o / mx, vec3(1.), min(.55, (mx - 1.) * .5)); // trop clair : la teinte reste, puis blanchit un peu
  sortie = vec4(min(o, 1.) * brut.a, brut.a); // les coins transparents de l'image le restent
}`;

  const MOTIFS = { etoiles: 1, cosmos: 2, tinsel: 3, sheen: 4, toile: 5, lignes: 6, balayage: 7, piliers: 8, grave: 9, miroir: 10, glace: 11, or: 12, cristal: 13, paillettes: 14, gerbes: 15, rgb: 17, secret: 18 };
  const REVS = { ecard: 1, ex: 2, dp: 3, bw: 4, sm: 5, swsh: 6 };

  // Un peu plus fin que l'écran (1,2), pour des textes nets ; un appareil qui ne suit pas (moins de 40 images par seconde) passe à 0,75
  let ALLEGE = 1.2, lents = 0, avantT = 0;
  const rythme = () => { const t = performance.now(), d = t - avantT; avantT = t; if (d > 200) return; lents = Math.max(0, lents + (d > 25 ? 1 : -1)); if (lents > 45 && ALLEGE > .8) { ALLEGE = .75; lents = 0; } };

  // Deux toiles au plus : la carte qui part garde la sienne pendant que la suivante arrive (carte-suivante.js)
  const toiles = []; let non = false;
  function toile() {
    if (non) return null;
    let t = toiles.find(x => !x.cv.isConnected) || (toiles.length > 1 ? toiles.reduce((a, b) => a.n < b.n ? a : b) : null);
    if (!t) { t = monter(); if (!t) { non = true; return null; } toiles.push(t); }
    t.n = performance.now(); t.jeton = {}; t.cv.remove(); t.cv.getAnimations && t.cv.getAnimations().forEach(x => x.cancel()); t.cv.classList.remove('la'); return t;
  }
  function monter() {
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
    cv.className = 'f3d-fx f3d-foil'; cv.setAttribute('aria-hidden', 'true');
    const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].map(([k, c]) => { const o = gl.createShader(k); gl.shaderSource(o, c); gl.compileShader(o); gl.attachShader(p, o); return o; });
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    const t = { cv, gl, u: {}, tex: [0, 1, 2].map(() => gl.createTexture()) };
    // Le téléphone prépare le dessin de son côté : on attend qu'il ait fini au lieu de figer la carte
    const par = gl.getExtension('KHR_parallel_shader_compile');
    t.prete = new Promise((ok, ko) => { const fini = () => {
      if (gl.isContextLost()) return ko(); if (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) return setTimeout(fini, 30);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('carte-foil', sh.map(o => gl.getShaderInfoLog(o)).join(' ')); non = true; return ko(); }
      gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const k of ['uCarte', 'uMasque', 'uGrave', 'uH', 'uMotif', 'uRev', 'uFen', 'uOu', 'uForce', 'uTeinte', 'uTexel']) t.u[k] = gl.getUniformLocation(p, k);
      gl.uniform1i(t.u.uCarte, 0); gl.uniform1i(t.u.uMasque, 1); gl.uniform1i(t.u.uGrave, 2); ok(); }; par ? setTimeout(fini, 0) : fini(); });
    t.prete.catch(() => {});
    // Mémoire graphique reprise par l'appareil : l'image simple, dessous, reste visible
    cv.addEventListener('webglcontextlost', () => { cv.remove(); const i = toiles.indexOf(t); if (i >= 0) toiles.splice(i, 1); t.perdu = true; });
    return t;
  }
  function charger(t, i, im) {
    const { gl } = t; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.tex[i]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  // Une image lisible par le canvas : les adresses sont essayées dans l'ordre (gris : masque en transparence → niveaux de gris)
  const GARDE = new Map();
  function image(l, gris) {
    l = l.filter(Boolean); const k = l.join(' '); if (GARDE.has(k)) return GARDE.get(k);
    const une = u => new Promise((ok, ko) => { const im = new Image(); if (/^https?:/.test(u)) im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = ko; im.src = u; });
    const p = l.reduce((a, u) => a.catch(() => une(u)), Promise.reject()).then(async im => { if (im.decode) await im.decode().catch(() => {});
      if (!gris) return im; const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0); return cv; });
    GARDE.set(k, p); p.catch(() => GARDE.delete(k)); if (GARDE.size > 12) GARDE.delete(GARDE.keys().next().value); return p;
  }

  /* poser(face, { carte: [adresses], masque: [adresses] (avec ou: 'fenetre', les deux s'ajoutent), grave: [adresses], motif, rev, fenetre: [x, y, l, h], ou: 'carte' | 'fenetre' | 'autour',
     relief, force, teinte, pose() : appelé une fois affiché }) → { dessiner(angle, inclinaison), retirer() }, ou null sans WebGL 2. rate() : une image manque. */
  function poser(face, o, rate) {
    const t = toile(); if (!t) return null;
    const { gl, cv, u } = t, jeton = t.jeton, mien = () => t.jeton === jeton && !t.perdu; let pret = false, dern = [0, 0], vu = null;
    const cw = face.closest('.f3d-cw'), scene = face.closest('.f3d');
    const taille = () => { const z = cw && (cw.classList.contains('lz-on') || scene && scene.classList.contains('f3d-zoom')) ? 2 : 1, r = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1)) * ALLEGE, w = Math.min(960, Math.round((face.offsetWidth || 232) * r * z));
      if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * (face.offsetHeight || 324) / (face.offsetWidth || 232)); gl.viewport(0, 0, cv.width, cv.height); return true; } return false; };
    const tirer = () => {
      const [A, T] = dern, a = A * Math.PI / 180; if (Math.cos(a) < .02) return;
      const neuf = taille(); if (!neuf && vu && Math.abs(vu[0] - A) < .05 && Math.abs(vu[1] - T) < .05) return; vu = [A, T]; rythme();
      gl.uniform2f(u.uH, Math.sin(a) * 1.5, Math.sin((T - 5) * Math.PI / 180) * 1.25); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const vole = () => new Promise(ok => { const q = () => document.documentElement.classList.contains('vt-fiche') || scene && scene.classList.contains('f3d-passe') ? setTimeout(q, 50) : ok(); q(); }); // rien de lourd pendant que la carte vole ou glisse
    Promise.all([image(o.carte), o.masque ? image(o.masque, true).catch(() => null) : null, o.grave ? image(o.grave, true).catch(() => null) : null, t.prete]).then(r => vole().then(() => r)).then(([c, m, g]) => {
      if (!mien() || !face.isConnected) return;
      charger(t, 0, c); if (m) charger(t, 1, m); if (g) charger(t, 2, g);
      const f = (o.fenetre || [0, 0, 100, 100]).map(x => x / 100), ou = o.ou;
      gl.uniform1i(u.uMotif, MOTIFS[o.motif] || 10); gl.uniform1i(u.uRev, REVS[o.rev] || 0); gl.uniform4f(u.uFen, ...f);
      gl.uniform4f(u.uOu, m ? 1 : 0, ou === 'fenetre' ? 1 : 0, ou === 'autour' ? 1 : 0, g ? 1 : o.relief ? 2 : 0);
      gl.uniform1f(u.uForce, o.force || 1); gl.uniform1f(u.uTeinte, (o.teinte || 0) / 360); if (g) gl.uniform2f(u.uTexel, 1 / g.width, 1 / g.height);
      pret = true; vu = null; face.insertBefore(cv, face.querySelector('.f3d-spec')); tirer(); requestAnimationFrame(() => { cv.classList.add('la'); if (o.pose) setTimeout(o.pose, 320); });
    }).catch(() => { if (mien() && rate) rate(); });
    return { dessiner: (A, T) => { dern = [A, T]; if (pret && mien()) tirer(); }, retirer: () => { if (!mien()) return; t.jeton = null; pret = false; cv.remove(); } };
  }
  window.CallItFoil = { poser, pret: () => { if (!non && !toiles.length) { const t = monter(); if (t) { t.n = 0; toiles.push(t); } else non = true; } return !non; } };
})();
