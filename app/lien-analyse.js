/* CallIt! · Lien court d'une analyse : le créer, le suivre, et les avis des visiteurs. */
'use strict';

/* Partager ma mesure : UNE image (recto + verso + mesures + verdict PSA/BGS/CGC) signée « Scanné avec CallIt! », car un
   commentaire Facebook n'accepte qu'une photo. La langue de l'image se choisit à part (groupes étrangers). */
const SHARE_LANGS = ['fr', 'en', 'it', 'es', 'de'], SHARE_DICT = {};
async function shareDict(l) {
  if (l === 'fr') return {};
  if (!SHARE_DICT[l]) { try { const r = await fetch('i18n/' + l + '.json'); SHARE_DICT[l] = r.ok ? await r.json() : {}; } catch (e) { return {}; } }
  return SHARE_DICT[l];
}
/* Lien court de l'analyse (callitcards.com/zu42g), valable 7 jours : une page avec l'image, le résumé et l'invitation à analyser
   sa carte (cloudflare/analyse.js). Un lien par mesure, gardé tant que les traits ne bougent pas. Sans réseau : pas de lien.
   Depuis le 29/11/2026 : le propriétaire peut demander l'avis des visiteurs (sans compte) ; il les suit avec un compte gratuit (onglet « Analyse publique », lien-avis.js, écran ctrAvisVisiteurs). */
const SHARE_API = /^https:\/\/(www\.)?callitcards\.com$|^http:\/\/localhost(:\d+)?$|\.workers\.dev$/.test(location.origin) ? '' : 'https://callitcards.com';
function ctrLinkDefs() {
  const fx = ctrIaFaces(), AE = window.CallItAnnonceEtat; if (!fx.length || !AE) return [];
  const Lde = f => f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L, FZ = ctrFacesZ(fx), r1 = v => Math.round(Math.max(-4, Math.min(104, v)) * 10) / 10, out = [];
  ['coins', 'bords', 'surface'].forEach(k => { const par = SHARE_LANGS.map(l => AE.zones(FZ, k, l)); (par[0] || []).forEach((z, i) => { const L = Lde(z.face); if (!Array.isArray(L) || L.length !== 8) return; const w = L[3] - L[0], h = L[7] - L[4]; if (!(w > 5 && h > 5)) return;
    const q = {}; SHARE_LANGS.forEach((l, n) => { const y = par[n].find(o => o.img === z.img && o.x === z.x && o.y === z.y); if (y && y.dit) q[l] = String(y.brut || '').slice(0, 90); });
    out.push({ k, ty: ctrTypeDef(z), f: z.face, x: r1((z.x - L[0]) / w * 100), y: r1((z.y - L[4]) / h * 100), t: Math.round(z.t / w * 1000) / 10, g: z.large, c: z.cas, n: z.n || 0, q }); }); });
  return out.slice(0, 48);
}
/* La lecture entière part avec le lien (31/12/2026) : la personne qui le reçoit peut sauvegarder l'analyse dans son compte et la rouvrir
   comme ici (lienPrendre). Tout est ramené à la photo du lien, qui montre 4 % autour de la carte. */
function lectureLien() {
  const rec = sauveRec(); if (!rec) return null; const M = 4, r = v => Math.round(v * 1000) / 1000, o = { lang: rec.lang, first: rec.first, ...(rec.rev ? { rev: true } : {}), type: rec.type };
  for (const k of ['recto', 'verso']) { const f = rec[k]; if (!f) continue; const L = f.L, w = L[3] - L[0], h = L[7] - L[4]; if (!(w > 5 && h > 5)) return null;
    const X = v => r(((v - L[0]) / w * 100 + M) / (100 + 2 * M) * 100), Y = v => r(((v - L[4]) / h * 100 + M) / (100 + 2 * M) * 100), LL = l => l.map((v, i) => i < 4 ? X(v) : Y(v));
    const pos = z => z && isFinite(+z.x) && isFinite(+z.y) ? { ...z, x: X(+z.x), y: Y(+z.y), ...(isFinite(+z.taille) && +z.taille ? { taille: r(+z.taille / w * 1e4 / (100 + 2 * M)) } : {}) } : z;
    const boite = ([x, y, l, h]) => [X(x), Y(y), r(X(x + l) - X(x)), r(Y(y + h) - Y(y))]; // la carte découpée pour la lecture (CallItIA.deuxFaces)
    const ia = rec.ia[k], c = rec.corr[k];
    o[k] = { L: LL(L), ia: ia ? { ...ia, ...(Array.isArray(ia.L) && ia.L.length === 8 ? { L: LL(ia.L) } : {}), j: { ...ia.j, ...(Array.isArray(ia.j.zones) ? { zones: ia.j.zones.map(pos) } : {}), ...(ia.j.zones_lues && ia.j.zones_lues.box ? { zones_lues: { ...ia.j.zones_lues, box: boite(ia.j.zones_lues.box) } } : {}), ...(ia.j.bords_lus ? { bords_lus: { ...ia.j.bords_lus, L: LL(ia.j.bords_lus.L) } } : {}) } } : null,
      corr: c ? { z: Object.fromEntries(Object.entries(c.z).map(([i, e]) => [i, e && e.mv ? { ...e, mv: pos(e.mv) } : e])), add: c.add.map(pos) } : null }; }
  return JSON.stringify(o).length < 90000 ? o : null;
}
async function ctrLink(rr, rv, lang) {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, G = ctrGrades(rr, rv), nl = CTR.lang || lang;
  const d = { lang, carte: c ? c.key : '', nom: c ? cardName(c, nl) : sc ? sc.name || '' : '', info: c ? [c.set.name[nl] || setName(c.set), numLabel(c)].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '',
    recto: rr ? { lr: rr.lr, tb: rr.tb } : null, verso: rv ? { lr: rv.lr, tb: rv.tb } : null, psa: G.psa, bgs: G.bgs, cgc: G.cgc, tag: G.tag };
  // Coins, bords et surface lus : la note « au mieux » du lien est celle de l'analyse complète, pas celle du seul centrage
  const N = ctrNote(), cseul = !ctrIaFaces().length; if (!cseul && N.by !== 'seul' && N.hi < G.psa) { d.psa = N.hi; d.bgs = 0; d.cgc = 0; d.tag = 0; }
  // Corrigée par le propriétaire : la page du lien le dit, avec la note de l'appli (defauts.js)
  if (N.corr && N.corr.reel) d.appli = Math.min(G.psa, N.corr.hi);
  if (N.corr && window.CallItDefauts && CallItDefauts.liste) d.corr = CallItDefauts.liste(ctrIaFaces(true));
  // La page du lien s'ouvre dans la langue du visiteur : le nom et le set de la carte dans chacune (sans effet sur la clé du lien, k)
  if (c) { d.noms = {}; d.infos = {}; SHARE_LANGS.forEach(l => { d.noms[l] = nomPartage(c, l); d.infos[l] = [setPartage(c.set, l), numLabel(c)].filter(Boolean).join(' · '); }); }
  d.pub = S.avisPub !== false; d.cseul = cseul; d.langue = CTR.lang || ''; const us = d.cseul && window.CallItUsure ? CallItUsure.attend().catch(() => []) : null;
  // Centrage seul (29/12/2026) : le lien montre les traits et demande aux autres si le centrage leur paraît juste (lien-avis.js). Les traits
  // partent même sans demander d'avis (02/01/2027) : la demande se coupe et se remet sur le même lien (ctrLinkPub)
  if (cseul) { d.seul = true; d.marge = true;
    ['recto', 'verso'].forEach(f => { const L = d[f] && (f === CTR.side ? CTR.L : (CTR.faces[f] || {}).L); if (!L) return;
      const x = v => Math.round((v - L[0]) / (L[3] - L[0]) * 1e4) / 100, y = v => Math.round((v - L[4]) / (L[7] - L[4]) * 1e4) / 100; d[f].l = [0, x(L[1]), x(L[2]), 100, 0, y(L[5]), y(L[6]), 100]; }); }
  /* Défauts de l'analyse (31/12/2026) : la page du lien les montre en gros plan et les visiteurs les contestent. Places en % de la carte,
     mêmes numéros que sur l'image. Les photos partent alors plus fines, avec un peu de marge pour juger les bords. */
  const defs = ctrLinkDefs(); if (defs.length) { d.defs = defs; d.marge = true; }
  // Photo d'un vendeur eBay : elle n'est à personne ici, le lien ne propose pas de la sauvegarder
  const lect = window.CallItAnnonce && CallItAnnonce.actif() ? null : lectureLien(); if (lect) { d.lecture = lect; d.marge = true; }
  // Sans photo du verso, la carte 3D du lien montre le dos qui va avec la carte et sa langue (attente-analyse.js, dosDe)
  const dos = window.CallItAttente && CallItAttente.dos ? CallItAttente.dos(d.carte, CTR.lang) : ''; d.dos = dos;
  // Parrainage (30/11/2026) : le code du membre est gardé avec l'analyse sur le serveur, plus dans le lien (?p=…),
  // pour que le lien partagé soit exactement celui écrit sur l'image
  const pc = window.CallItCredits && CallItCredits.code ? CallItCredits.code() : ''; if (pc) d.p = pc;
  const k = JSON.stringify([d.carte || d.nom, d.langue, d.recto, d.verso, d.psa, d.appli, d.corr, pc, ...(dos === 'jp' ? [dos] : []), ...(defs.length ? [defs.map(z => [z.k, z.f, z.x, z.y])] : [])]);
  // Un lien par mesure, retrouvé quand on y revient. Ni la demande d'avis ni la langue du partage n'en font un autre (02/01/2027 : le même
  // centrage avait deux lignes dans « Mes analyses », « Aquali » et « Vaporeon ») ; deux demandes en même temps attendent le même
  const L = CTR.liens = CTR.liens || new Map(), vif = l => l && (l.garde || l.exp > Date.now() + 3600e3), V = CTR.liensVol = CTR.liensVol || new Map();
  const rendre = async l => l && await ctrLinkPub(l, d.pub) ? CTR.link = l : null;
  if (V.has(k)) return rendre(await V.get(k));
  if (vif(L.get(k))) return rendre(L.get(k));
  const o = ctrOrigGardes().find(x => x.k === k && vif(x) && x.code && x.cle && x.url);
  if (o) { const l = { k, code: o.code, cle: o.cle, url: o.url, exp: o.exp, garde: !!o.garde, sent: '', pub: o.pub, seul: !!d.seul, marge: d.marge, orig: true }; L.set(k, l); return rendre(l); }
  const vol = ctrLinkNeuf(k, d, us, L, rr, rv); V.set(k, vol); vol.finally(() => V.delete(k));
  return rendre(await vol);
}
async function ctrLinkNeuf(k, d, us, L, rr, rv) {
  const sv = CTR.sauveVol; if (sv) await Promise.race([sv, new Promise(ok => setTimeout(ok, 6000))]); // sauvegarde en cours : le lien rejoint sa ligne
  const jeton = await jetonCompte(); if (jeton) d.jeton = jeton; if (us) d.usure = CallItUsure.lettres(await us); if (CTR.sauve) d.sid = CTR.sauve.sid; // déjà sauvegardée : une seule ligne dans « Mes analyses »
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetch(SHARE_API + '/api/analyse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d), signal: ac.signal });
    const j = r.ok ? await r.json() : null;
    if (!j || !j.code) return null;
    const link = { k, ...j, sent: '', pub: d.pub, seul: !!d.seul, marge: d.marge }; L.set(k, link);
    link.fiche = { code: j.code, cle: j.cle, url: j.url, exp: j.exp, garde: !!j.garde, pub: d.pub, nom: d.nom, carte: d.carte, img: ctrCleImg(CTR.img), faces: ctrLienFaces(), psa: d.psa, seul: d.cseul, def: nbDefauts(), cen: d.cseul ? [(rr || rv).lr, (rr || rv).tb] : null, mesure: mesaCotes(rr, rv), langue: d.langue, usure: d.usure, bord: !!d.marge, ...(d.seul ? { marge: true, mes: { recto: d.recto, verso: d.verso } } : {}) };
    if (d.pub || j.garde) lienGarder(link.fiche);
    if (j.garde) MESA = null; // « Mes analyses » se relira
    return link;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
// « Demander l'avis des visiteurs » coupé ou remis sur un lien déjà fait : il garde son adresse, ses photos et ses avis. false : pas envoyé
async function ctrLinkPub(l, pub) {
  if (l.pub === pub) return true;
  const ok = await fetch(`${SHARE_API}/api/analyse/${l.code}/pub?cle=${encodeURIComponent(l.cle)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pub, seul: l.seul }), signal: AbortSignal.timeout(6000) }).then(r => r.ok, () => false);
  if (!ok) return false;
  l.pub = pub; const G = load('liensAvis', []), x = G.find(y => y.code === l.code);
  if (x) { x.pub = pub; save('liensAvis', G); } else if (pub && l.fiche) lienGarder({ ...l.fiche, pub });
  if (l.garde) MESA = null;
  return true;
}
// Photos recto et verso recadrées sur les bords de la carte, pour la carte 3D de la page du lien (une fois par lien)
function ctrLinkFaces(link) {
  if (!link || link.faces) return; link.faces = true;
  const rate = () => { link.faces = false; }; // un envoi manqué : la prochaine ouverture de « Partager » renvoie les faces
  ['recto', 'verso'].forEach(k => {
    const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (!f.img || !f.L || !CTR.okd.has(f.img)) return;
    const i = new Image(); i.onload = () => {
      const L = f.L, nw = i.naturalWidth, nh = i.naturalHeight, x = L[0] / 100 * nw, y = L[4] / 100 * nh, w = (L[3] - L[0]) / 100 * nw, h = (L[7] - L[4]) / 100 * nh;
      const cv = document.createElement('canvas'); const k2 = link.marge ? 2 : 1, cw = 630 * k2, ch = 880 * k2; cv.width = cw; cv.height = ch; const g = cv.getContext('2d'), m = link.marge ? 4 : 0, e = 100 / (100 + 2 * m); // centrage seul : un peu de marge, pour voir le bord de la carte
      g.fillStyle = '#8a8a84'; g.fillRect(0, 0, cw, ch); g.drawImage(i, x - w * m / 100, y - h * m / 100, w / e, h / e, 0, 0, cw, ch); // deux fois plus fine : on corrige au dixième de millimètre
      cv.toBlob(async b => { if (!b || !(await ctrPhotoSure(b))) return;
        if (!(await ctrEnvoi(`${SHARE_API}/api/analyse/${link.code}/${k}?cle=${encodeURIComponent(link.cle)}`, b))) { rate(); return; }
        if (link.marge) ctrFineFile = ctrFineFile.then(() => ctrFine(link, k, i, f.img, [x - w * m / 100, y - h * m / 100, w / e, h / e])).catch(() => {});
      }, 'image/jpeg', link.marge ? .8 : .85);
    }; i.src = f.img;
  });
}
/* La même face en plus fin (01/01/2027 : « c'est nous qui avons redimensionné la photo ? »), prise dans la photo d'origine quand on
   l'a encore. Elle part après les autres, une face à la fois, et n'est lue que si quelqu'un zoome sur un défaut (defauts.js) : la
   page du lien s'ouvre aussi vite. Une face renvoyée efface sa photo fine sur le serveur : elle repart donc avec chaque envoi (02/01/2027,
   un lien repris après avoir fermé l'appli perdait la sienne). Rien si elle n'apporte pas au moins 20 % de finesse,
   ou si le téléphone économise ses données. c : le cadre déjà envoyé, en pixels de l'image à plat « i ». */
let ctrFineFile = Promise.resolve();
async function ctrFine(link, k, i, url, [x, y, w, h]) {
  if (navigator.connection && navigator.connection.saveData) return;
  const F = window.CallItGrosPlans ? await CallItGrosPlans.entiere(i, url).catch(() => i) : i, r = (F.naturalWidth || F.width) / i.naturalWidth, r2 = (F.naturalHeight || F.height) / i.naturalHeight;
  if (w * r < 1260 * 1.2) return;
  const b = await ctrFineJpeg(F, x * r, y * r2, w * r, h * r2); if (F.close) F.close();
  if (b) await ctrEnvoi(`${SHARE_API}/api/analyse/${link.code}/fine-${k}?cle=${encodeURIComponent(link.cle)}`, b);
}
// Le cadre x, y, w, h d'une image, en JPEG de 2 520 px de large et 2,5 Mo au plus ; null si ça ne tient pas
async function ctrFineJpeg(F, x, y, w, h) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = Math.min(2520, Math.round(w)); cv.height = Math.round(cv.width * 88 / 63); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#8a8a84'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(F, x, y, w, h, 0, 0, cv.width, cv.height);
  let b = null; for (const q of [.82, .72, .6]) { b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', q)); if (!b || b.size <= 2.5e6) break; } cv.width = cv.height = 1;
  return b && b.size <= 2.5e6 ? b : null;
}
/* « Montrer la photo originale » (demande du 23/12/2026) : la photo entière, avant recadrage, sur la page du lien.
   On y voit aussi ce qu'il y a autour de la carte : jamais envoyée sans que la personne coche la case, et effacée du serveur
   dès qu'elle la décoche (sur tous les liens où elle a été envoyée). Photo d'un vendeur eBay : jamais proposée. */
function ctrOriginales() {
  if (!window.CallItRedresse || !CallItRedresse.origine || (window.CallItAnnonce && CallItAnnonce.actif())) return {};
  const o = {}; ['recto', 'verso'].forEach(k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}, s = f.img && f.L && CTR.okd.has(f.img) && CallItRedresse.origine(f.img); if (s) o[k] = s; }); return o;
}
/* Les liens qui ont reçu les photos sont gardés sur l'appareil (revue du 23/12/2026) : avant, la liste vivait le temps de la
   page, et une fois l'appli fermée plus rien ne permettait de retirer la photo d'un lien. Même mesure repartagée plus tard :
   on reprend le lien qui montre déjà la photo (ctrLink), la case s'ouvre cochée. */
const ctrOrigSur = new Map(); let ctrOrigFile = Promise.resolve(), ctrOrigLu = false; // envois et effacements l'un après l'autre
const ctrOrigGardes = () => load('origLiens', []).filter(lienVivant);
function ctrOrigListe() { if (!ctrOrigLu) { ctrOrigLu = true; ctrOrigGardes().forEach(l => { if (!ctrOrigSur.has(l.code)) ctrOrigSur.set(l.code, l); }); } return ctrOrigSur; }
const ctrOrigNoter = () => save('origLiens', [...ctrOrigListe().values()].filter(lienVivant).slice(-50).map(l => ({ code: l.code, cle: l.cle, url: l.url, exp: l.exp, garde: !!l.garde, k: l.k || '', pub: l.pub })));
const ctrOrigUrl = (l, q) => `${SHARE_API}/api/analyse/${l.code}/${q}?cle=${encodeURIComponent(l.cle)}`;
function ctrOrigEnvoyer(link, photos) {
  link.orig = true;
  return ctrOrigFile = ctrOrigFile.then(async () => {
    if (!link.orig || ctrOrigListe().has(link.code)) return true;
    ctrOrigSur.set(link.code, link); ctrOrigNoter(); let ok = true;
    for (const [k, src] of Object.entries(photos)) {
      const b = await new Promise(fin => { const i = new Image(); i.onerror = () => fin(null); i.onload = () => {
        const r = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), cv = document.createElement('canvas'); cv.width = Math.round(i.naturalWidth * r); cv.height = Math.round(i.naturalHeight * r);
        cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); cv.toBlob(fin, 'image/jpeg', .82); }; i.src = src; }); // redessinée : ni lieu ni date de la photo
      if (!link.orig) break;
      ok = !!b && await ctrPhotoSure(b) && await ctrEnvoi(ctrOrigUrl(link, 'origine-' + k), b) && ok;
    }
    return ok;
  });
}
// seul : un code de lien, pour ne retirer la photo que de celui-là (« Mes analyses ») ; sans rien, de tous les liens
function ctrOrigRetirer(seul) {
  const vise = l => !seul || l.code === seul;
  ctrOrigListe().forEach(l => { if (vise(l)) l.orig = false; });
  (CTR.liens || new Map()).forEach(l => { if (vise(l)) l.orig = false; });
  return ctrOrigFile = ctrOrigFile.then(async () => {
    let ok = true;
    for (const l of [...ctrOrigSur.values()].filter(vise)) { if (await fetch(ctrOrigUrl(l, 'origine'), { method: 'DELETE' }).then(r => r.ok || r.status === 404).catch(() => false)) ctrOrigSur.delete(l.code); else { ok = false; l.orig = true; } }
    ctrOrigNoter();
    return ok;
  });
}
/* Compte et liens du propriétaire (29/11/2026). Jeton du compte connecté, pour que le serveur sache à qui est le lien. */
async function jetonCompte() {
  const c = await supa().catch(() => null); if (!c || !me) return '';
  try { const { data } = await c.auth.getSession(); return data.session ? data.session.access_token : ''; } catch (e) { return ''; }
}
// Empreinte courte d'une photo (pour retrouver le lien d'une analyse sans garder la photo)
const ctrCleImg = img => { if (typeof img !== 'string' || !img) return ''; let h = 2166136261 >>> 0; const n = img.length, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return n.toString(36) + '-' + h.toString(36); };
function ctrLienFaces() {
  const o = {}; ['recto', 'verso'].forEach(k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img && f.L) o[k] = { k: ctrCleImg(f.img), L: f.L.slice() }; }); return o;
}
const lienVivant = x => x && (x.garde || x.exp > Date.now()); // gardé dans le compte : pas de date de fin
/* Compte créé après coup (29/12/2026) : les liens partagés sans compte depuis cet appareil le rejoignent (gardés, et prévenu des
   avis), et les avis laissés sans compte sur les pages des autres aussi (10 points la première fois, cloudflare/points.js). */
let rattacheEnCours = false;
async function avisRattacher() {
  if (rattacheEnCours || !me) return; rattacheEnCours = true;
  try {
    const liens = load('liensAvis', []).filter(x => lienVivant(x) && !x.garde && x.cle), faits = load('avisSansCompte', []), app = localStorage.getItem('callit.appareil') || '';
    if (!liens.length && !faits.length) return;
    const jeton = await jetonCompte(); if (!jeton) return;
    const env = (code, q, corps) => fetch(`${SHARE_API}/api/analyse/${code}/compte${q}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify(corps) });
    let gain = 0, joint = false;
    for (const code of faits) { const r = await env(code, '', { app }); if (r.status === 429 || r.status >= 500) break; if (r.ok) gain += (await r.json()).gain || 0; save('avisSansCompte', load('avisSansCompte', []).filter(x => x !== code)); }
    for (const l of liens) { const r = await env(l.code, '?cle=' + encodeURIComponent(l.cle), {}); if (r.status === 429 || r.status >= 500) break; if (!r.ok) continue; const L = load('liensAvis', []), o = L.find(x => x.code === l.code); if (o) { o.garde = true; save('liensAvis', L); joint = true; } }
    if (joint) { MESA = null; if (ADR.hash.startsWith('#/analyses')) render(); }
    if (gain) toast(F('Première participation : +{0} points de grader', gain));
  } catch (e) { /* sans réseau : au prochain démarrage */ } finally { rattacheEnCours = false; }
}
// Photo d'un lien partagé, et ses traits : elle montre M % autour de la carte
const lienSur = (t, M) => t.map(v => (v + M) / (100 + 2 * M) * 100);
async function lienPhoto(code, k) {
  // ?f=1 : pas la copie qu'une vignette a pu garder avant que le serveur ouvre ces photos à l'appli du téléphone
  const b = await fetch(`${SHARE_API}/a/${code}-${k}.jpg?f=1`).then(r => r.ok ? r.blob() : null).catch(() => null); if (!b) return null;
  return new Promise(ok => { const f = new FileReader(); f.onerror = () => ok(null); f.onload = () => ok(f.result); f.readAsDataURL(b); });
}
/* La page d'un lien, et le retour vers elle depuis les écrans Centrage et Défauts. Dans l'appli du téléphone elle a son écran
   (lien-appli.js) : on y revient en reculant, sinon « Retour » rouvrirait l'écran que l'on vient de finir. */
const lienPage = code => NATIF ? '#/partage/' + code : `/${code}?l=${UI}`;
let lienPart = ''; // l'écran Défauts prévient deux fois qu'il se ferme (fenêtre, puis adresse) : on ne recule qu'une fois
addEventListener('hashchange', () => { lienPart = ''; });
function lienRetour(page, remplace) {
  if (!NATIF) { if (remplace) location.replace(page); else location.href = page; return; }
  if (lienPart === ADR.hash || !/^#\/(defauts|centrage)/.test(ADR.hash)) return;
  lienPart = ADR.hash;
  if (navDepth > 0) { goingBack = true; history.back(); }
  else location.replace(page);
}
/* « Reprendre ces traits » : la photo partagée se rouvre sur l'écran du centrage avec les traits proposés par les autres.
   Rien n'est changé tant que la personne ne valide pas elle-même. */
async function avisReprendre(l, face, traits) {
  if (!l || !/^[a-z2-9]{5}$/.test(l.code) || !Array.isArray(traits) || traits.length !== 8 || !traits.every(v => v >= -4 && v <= 104)) return;
  const sur = t => lienSur(t, l.marge ? 4 : 0), lire = k => lienPhoto(l.code, k);
  const img = await lire(face); if (!img) { toast(F('Lecture impossible. Vérifie ta connexion.')); return; }
  const autre = face === 'recto' ? 'verso' : 'recto', app2 = l.mes && l.mes[autre] && l.mes[autre].l, img2 = app2 ? await lire(autre) : null;
  if (l.carte && BYKEY.get(l.carte)) CTR.key = l.carte;
  ctrRepart(); CTR.scan = true; CTR.mode = 'scanner'; CTR.side = face; CTR.img = img; CTR.L = sur(traits); CTR.asp = 63 / 88; CTR.repris = true; // repris : venu d'un lien, pas du Scanner
  if (img2) { CTR.faces[autre] = { img: img2, L: sur(app2) }; CTR.okd.add(img2); }
  // Lien d'un centrage seul dont on a la clé : l'écran ne sert qu'à le mettre à jour (centrage-verifier.js, lienMaj)
  if (l.cle && l.marge && l.mes) { CTR.lien = { code: l.code, M: 4, page: lienPage(l.code), mien: l }; ADR.hash = '#/centrage?lien=' + l.code; return; }
  ADR.hash = '#/centrage' + (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '');
}
function avisReprendreLien() { // depuis la page du lien : #/analyses?reprendre=<code>&face=recto&l=0_4.2_…
  const q = new URLSearchParams(ADR.hash.split('?')[1] || ''), c = q.get('reprendre'), f = q.get('face') === 'verso' ? 'verso' : 'recto', t = (q.get('l') || '').split('_').map(Number);
  history.replaceState(null, '', location.pathname + location.search + '#/analyses');
  const l = load('liensAvis', []).find(x => x.code === c); if (l) setTimeout(() => avisReprendre(l, f, t), 0);
}
function lienGarder(o) { const l = load('liensAvis', []).filter(x => x.code !== o.code && lienVivant(x)); l.unshift(o); save('liensAvis', l.slice(0, 50)); }
// Le lien avec avis des visiteurs de l'analyse affichée (une des deux faces correspond)
const lienDe = (ks, tous) => load('liensAvis', []).find(x => lienVivant(x) && (tous || x.pub !== false) && Object.values(x.faces || {}).some(f => f.k && ks.includes(f.k))) || null; // tous : même sans avis demandé
const lienPour = () => lienDe(['recto', 'verso'].map(k => ctrCleImg(k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img)).filter(Boolean));
const AV_TYPES = { rayure: 'Rayure', pli: 'Pli', tache: 'Tache', coin_blanchi: 'Coin blanchi', coin_arrondi: 'Coin émoussé', bord_blanchi: 'Bord blanchi', eclat: 'Éclat au bord', points_blancs: 'Points blancs', coin_abime: 'Coin abîmé', autre: 'Autre' };
const AV_PART = { rayure: 'Surface', pli: 'Surface', tache: 'Surface', coin_blanchi: 'Coins', coin_arrondi: 'Coins', bord_blanchi: 'Bords', eclat: 'Bords', points_blancs: '', coin_abime: 'Coins', autre: '' };
// Propriétaire : la clé du lien (cet appareil) ou, depuis « Mes analyses » sur un autre appareil, le jeton du compte
async function avisFetch(l, quoi, o = {}) {
  const h = { ...(o.headers || {}) }; if (!l.cle) { const j = await jetonCompte(); if (j) h.authorization = 'Bearer ' + j; }
  return fetch(`${SHARE_API}/api/analyse/${l.code}/${quoi}${l.cle ? '?cle=' + encodeURIComponent(l.cle) : ''}`, { cache: 'no-store', ...o, headers: h });
}
async function avisLire(l) {
  const r = await avisFetch(l, 'avis');
  if (!r.ok) throw new Error(r.status); return r.json();
}
// Bouton « Avis des visiteurs (n nouveaux) » sous l'Analyse : le nombre se lit une fois par minute au plus
function ctrAvisBtn() {
  const l = lienPour(); if (!l) return '';
  const c = CTR.avisN && CTR.avisN.code === l.code ? CTR.avisN : null;
  if (!c || Date.now() - c.t > 60e3) { CTR.avisN = { code: l.code, t: Date.now(), n: c ? c.n : null }; avisLire(l).then(r => { CTR.avisN = { code: l.code, t: Date.now(), n: r.personnes || 0 }; if ((c ? c.n : null) !== CTR.avisN.n) render(); }).catch(() => {}); }
  const n = CTR.avisN.n, nv = n != null ? Math.max(0, n - (l.vu || 0)) : 0;
  return `<button class="btn" data-act="ctravisv">${F('Avis des visiteurs')}${n != null ? ` <span class="ctr-avn${nv ? ' on' : ''}">${nv ? F(nv > 1 ? '{0} nouveaux' : '{0} nouveau', nv) : n}</span>` : ''}</button>`;
}
/* Écran « Avis des visiteurs » du propriétaire : sa note de l'appli et celle des visiteurs côte à côte (jamais mélangées),
   chaque défaut avec le nombre de personnes, « Ajouter » vers son analyse (comme une correction à lui), « Masquer un avis »,
   le doute sur l'authenticité (lui seul le voit) et l'onglet public masqué après 3 signalements. */
// Une ligne de « Mes analyses », avec ce que cet appareil sait de son lien
function avisLigne(c) {
  const x = ((MESA && MESA.analyses) || []).find(y => y.code === c), o = load('liensAvis', []).find(y => y.code === c);
  return { ...(x || {}), ...(o || {}), code: c, url: (o || x || {}).url || 'https://callitcards.com/' + c, garde: !!x || !!(o && o.garde), carte: (x && x.carte) || (o && o.carte) || '' };
}
/* Notification « Nouvel avis » touchée (01/01/2027 : « la notif ne m'a pas envoyé direct dessus ») : #/analyses?avis=<code>&d=<défaut>
   ouvre les avis de cette analyse, et par-dessus le défaut pointé en gros plan. */
async function avisDirect(c, id) {
  if (!/^[a-z2-9]{5}$/.test(c)) return;
  if (!me && hadSession()) await supa().catch(() => null);
  for (let i = 0; i < 40 && me && !MESA && !mesaErr; i++) { if (!mesaBusy) mesaCharger(); await new Promise(r => setTimeout(r, 100)); } // la note et la carte viennent de la liste
  if (ADR.hash.startsWith('#/analyses')) ctrAvisVisiteurs(avisLigne(c), id);
}
function ctrAvisVisiteurs(l = lienPour(), direct = null) { // direct : le défaut à ouvrir tout de suite, '' le dernier pointé
  if (!l) return;
  const d = document.createElement('dialog'); d.className = 'sheet'; document.body.appendChild(d);
  let R = null, err = false, opt = false; // opt : « Options » ouvert (01/01/2027 : « trop de boutons encore »)
  // Ouvert depuis « Mes analyses » : la note gardée avec le lien, pas celle de l'analyse affichée en ce moment
  const N = l.psa != null ? { hi: l.appli != null ? l.appli : l.psa, lo: l.appli != null ? l.appli : l.psa } : ctrNote();
  // Même cadrage que les gros plans de la page du lien (lien-avis.js)
  const gros = x => { const m = R.marge ? 4 : 0, W = (100 + 2 * m) / 16, H = W * 88 / 63, q = (v, k) => (((v + m) / (100 + 2 * m) * k - .5) / (k - 1) * 100).toFixed(2); return `background-image:url('${SHARE_API}/a/${l.code}-${x.f}.jpg');background-size:${(W * 100).toFixed(1)}% ${(H * 100).toFixed(1)}%;background-position:${q(x.x, W)}% ${q(x.y, H)}%`; };
  const zoom = (id, pret) => window.CallItDefauts ? CallItDefauts.avis({ code: l.code, marge: R.marge, defauts: R.defauts, id, carte: l.carte, pret }) : Promise.resolve(false);
  const draw = () => {
    const D = R ? R.defauts || [] : [], ajoutes = new Set(l.ajoutes || []);
    // Les lignes de « Options », les mêmes que dans la fenêtre « Partager » (app/partage-analyse.js)
    const ligne = (a, t, s) => `<button class="ctr-sh-l ctr-sh-gr" type="button" data-av="${a}"><span class="ctr-sh-t"><b>${t}</b>${s ? `<span class="small">${s}</span>` : ''}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
    const masquer = par => `<button type="button" class="linkbtn small" data-av="masquer" data-par="${par}">${F('Masquer')}</button>`;
    const row = x => `<div class="ctr-avr"><button type="button" class="ctr-avz" data-av="zoom" data-id="${x.id}" aria-label="${esc(F('Agrandir le défaut {0}', D.indexOf(x) + 1))}" style="${gros(x)}"></button><div style="flex:1;min-width:0"><b>${esc(x.t === 'autre' && x.a ? x.a : F(AV_TYPES[x.t] || x.t))}</b><div class="small">${[F(x.f === 'verso' ? 'Arrière' : 'Avant'), x.oui > 1 ? F('{0} personnes', x.oui) : F('1 personne')].join(' · ')}${x.non ? ` · ✕ ${x.non}` : ''}</div></div>
      ${ajoutes.has(x.id) ? `<span class="small">${F('Ajouté')}</span>` : x.retenu ? `<button type="button" class="linkbtn small" data-av="ajouter" data-id="${x.id}">${F('Ajouter')}</button>` : ''}</div>`;
    // Qui a donné son avis (son pseudo et son rang, ou « sans compte »), et dessous ce que cette personne a pointé ;
    // « Remercier » envoie un merci tout prêt (cloudflare/avis.js)
    const gens = ((R && R.gens) || []).slice(0, 20), seuls = D.filter(x => !gens.some(g => g.par === x.par));
    const quel = g => `<div class="ctr-avg"><div class="ctr-avr"><div style="flex:1;min-width:0"><b${g.p ? ' data-noi18n' : ''}>${g.moi ? F('Toi') : g.p ? esc(g.p) : F(g.compte ? 'Membre sans pseudo' : 'Visiteur sans compte')}</b><div class="small">${[g.compte ? F(RANGS_NOMS[g.r]) : '', mesaDate(g.t)].filter(Boolean).join(' · ')}</div></div>${opt ? masquer(g.par) : g.moi ? '' : g.merci ? `<span class="small">${F('Remercié')}</span>` : `<button type="button" class="linkbtn small" data-av="merci" data-par="${g.par}">${F('Remercier')}</button>`}</div>${D.filter(x => x.par === g.par).map(row).join('')}</div>`;
    // Corrections du centrage réunies par ressemblance (cloudflare/avis.js) : la plus fréquente d'abord
    const cf = R && R.centrage ? ['recto', 'verso'].filter(k => R.centrage[k]).map(k => (R.centrage[k].g || []).map((g, i) => `<div class="ctr-avg"><div class="ctr-avr"><div style="flex:1;min-width:0"><b>${g.lr}/${100 - g.lr} · ${g.tb}/${100 - g.tb}</b><div class="small">${[F(k === 'recto' ? 'Avant' : 'Arrière'), g.n > 1 ? F('{0} personnes', g.n) : F('1 personne')].join(' · ')}</div></div>${g.l ? `<button type="button" class="btn small" data-av="reprendre" data-f="${k}" data-i="${i}">${F('Reprendre ces traits')}</button>` : ''}</div></div>`).join('')).join('') : '', J = R && R.juste, jn = J ? J.oui + J.non : 0;
    d.innerHTML = `<form class="sheet-in ctr-avs" method="dialog"><b style="font-size:var(--t-l)">${F('Avis des visiteurs')}</b>
      ${!R ? `<div class="small">${err ? F('Lecture impossible. Vérifie ta connexion.') : F('Chargement…')}</div>` : `
      ${l.mes ? '' : `<div class="ctr-av2"><span><span class="small">${F('Note de l’appli')}</span> <b>${N.hi}</b></span>${R.note != null || !R.personnes ? `<span><span class="small">${R.personnes ? (R.personnes > 1 ? F('Avis de {0} personnes', R.personnes) : F('Avis d’une personne')) : F('Pas encore d’avis')}</span>${R.note != null ? ` <b class="v">${R.note}</b> <span class="small">${F('au mieux')}</span>` : ''}</span>` : ''}</div>`}
      ${!me ? `<div class="small">${R.defauts && R.defauts.length ? F('{0} défauts signalés', R.defauts.length) : ''}</div><div class="banner ctr-pubc"><div style="flex:1"><b>${F('Crée ton compte gratuit pour suivre les avis')}</b><div class="small">${F('Le détail des défauts, les doutes sur l’authenticité et « Ajouter » à ton analyse.')}</div></div></div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary small" type="button" data-av="compte" data-cm="creer">${F('Créer mon compte gratuit')}</button><button class="linkbtn small" type="button" data-av="compte" data-cm="connecter">${F('Me connecter')}</button></div>` : `
      ${gens.length || seuls.length ? `<div class="ctr-avl">${gens.map(quel).join('')}${seuls.map(x => `<div class="ctr-avg">${row(x)}</div>`).join('')}</div>` : ''}
      ${jn ? `<b${cf ? ' style="margin:8px 0 -8px"' : ''}>${F('Centrage : {0} sur {1} disent oui', J.oui, jn)}</b>` : ''}${cf ? `<div class="ctr-avl">${cf}</div>` : ''}
      ${R.doute ? `<div class="banner ctr-avd"><div style="flex:1"><b>${R.doute > 1 ? F('{0} personnes doutent de l’authenticité', R.doute) : F('Une personne doute de l’authenticité')}</b><div class="small">${F('Visible seulement par toi.')}</div></div>${(l.carte || CTR.key) && BYKEY.get(l.carte || CTR.key) ? `<a class="btn small" href="#/carte/${encodeURIComponent(l.carte || CTR.key)}">${F('Vérifier l’authenticité')}</a>` : ''}</div>` : ''}
      ${R.signalements >= 3 ? `<div class="banner"><div style="flex:1"><b>${F('Avis masqués au public')}</b><div class="small">${F('Plusieurs visiteurs ont signalé un abus. Masque les avis méchants puis remets l’onglet en ligne.')}</div></div><button type="button" class="btn small" data-av="remettre">${F('Remettre en ligne')}</button></div>` : ''}`}`}
      ${R && (opt || !me) ? `<div class="ctr-sh-bloc">${ligne('partager', F('Partager'))}${me && D.length ? ligne('nette', F('Remplacer la photo'), F('Par ta photo d’origine, plus nette de près.')) : ''}</div>` : ''}
      <div class="btns">${R && me ? `<button class="linkbtn" type="button" data-av="options" aria-expanded="${opt}">${F(opt ? 'Retour' : 'Options')}</button>` : ''}<button class="btn" value="cancel">${tr('Fermer')}</button></div></form>`;
  };
  const charger = () => avisLire(l).then(r => { R = r; err = false; const L = load('liensAvis', []); const o = L.find(x => x.code === l.code); if (o) { o.vu = r.personnes || 0; save('liensAvis', L); } CTR.avisN = { code: l.code, t: Date.now(), n: r.personnes || 0 }; const V = avisVus(); V[l.code] = r.personnes || 0; save('avisVus', V); draw(); if (ADR.hash.startsWith('#/analyses')) render(); }).catch(() => { err = true; draw(); });
  d.addEventListener('click', async e => {
    const b = e.target.closest('[data-av]'); if (!b) return; const a = b.dataset.av;
    if (a === 'zoom') { b.disabled = true; const ok = await zoom(b.dataset.id, () => d.open); b.disabled = false; if (!ok && d.open) toast(F('Lecture impossible. Vérifie ta connexion.')); return; }
    if (a === 'options') { opt = !opt; draw(); d.querySelector('[data-av=options]').focus(); return; }
    if (a === 'compte') { demandeCompte({ cm: b.dataset.cm, pour: F('Pour suivre les avis sur tes analyses.'), apres: draw }); return; }
    if (a === 'reprendre') { const g = (R.centrage[b.dataset.f].g || [])[+b.dataset.i]; b.disabled = true; await avisReprendre(l, b.dataset.f, g.l); d.close(); return; }
    if (a === 'partager') { ctrShare(l); return; }
    if (a === 'ajouter') {
      const x = (R.defauts || []).find(y => y.id === b.dataset.id), f = x && (l.faces || {})[x.f]; if (!x || !f) return;
      const img = ['recto', 'verso'].map(k => k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img).find(i => ctrCleImg(i) === f.k);
      if (!img || !window.CallItDefauts) { toast(F('Ouvre d’abord cette analyse pour ajouter le défaut.')); return; }
      const L = f.L, px = L[0] + x.x / 100 * (L[3] - L[0]), py = L[4] + x.y / 100 * (L[7] - L[4]);
      if (CallItDefauts.ajouterVisiteur(img, { tag: x.t, x: px, y: py, autre: x.a })) {
        const LL = load('liensAvis', []), o = LL.find(y => y.code === l.code); if (o) { o.ajoutes = [...new Set([...(o.ajoutes || []), x.id])]; save('liensAvis', LL); l.ajoutes = o.ajoutes; }
        toast(F('Ajouté à ton analyse')); draw(); render();
      }
      return;
    }
    if (a === 'nette') { const v = [...(R.defauts || [])].sort((p, q) => (q.quand || 0) - (p.quand || 0)); photoNette(l, R.marge, v, () => { if (v.length && d.open) zoom(v[0].id, () => d.open); }); return; }
    if (a === 'merci') {
      const g = R.gens.find(y => y.par === b.dataset.par); b.disabled = true; // répond tout de suite ; remis comme avant si l'envoi rate
      try { const r = await avisFetch(l, 'merci', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ par: g.par }) }); if (!r.ok) throw 0; g.merci = 1; draw(); toast(F(g.compte ? 'Merci envoyé' : 'Merci noté. Cette personne le verra en rouvrant le lien.')); } catch (er) { b.disabled = false; toast(F('Envoi impossible, réessaie.')); }
      return;
    }
    if (a === 'masquer' || a === 'remettre') {
      const body = a === 'masquer' ? { par: b.dataset.par } : { signalements: 0 };
      try { const r = await avisFetch(l, 'masquer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw 0; toast(F(a === 'masquer' ? 'Avis masqué' : 'Onglet remis en ligne')); charger(); } catch (er) { toast(F('Envoi impossible, réessaie.')); }
    }
  });
  d.addEventListener('close', () => d.remove());
  const ouvre = () => { if (d.open) return true; if (!ADR.hash.startsWith('#/analyses')) { d.remove(); return false; } d.showModal(); return true; };
  if (direct == null) { draw(); d.showModal(); charger(); return; }
  const vise = () => R && me && ((R.defauts || []).find(y => y.id === direct) || (R.defauts || []).reduce((p, y) => !p || (y.quand || 0) > (p.quand || 0) ? y : p, null));
  if (!direct) { draw(); d.showModal(); charger().then(() => { const x = vise(); if (x && d.open) zoom(x.id, () => d.open); }); return; } // touché dans la liste : l'écran répond tout de suite
  // Le gros plan arrive d'un coup, avec la liste des avis prête derrière
  charger().then(async () => { const x = vise(); if (!x || !await zoom(x.id, ouvre)) ouvre(); });
}
