/* CallIt! · Analyses gardées sur l'appareil et sauvegardées avec le compte. */
'use strict';

/* Centrage gardé avec la carte de ma collection : à chaque « Valider les contours », la mesure va sur l'exemplaire
   (celui qu'on a rouvert, sinon le plus récent de cette carte). Les photos redressées et leurs traits sont gardés sur
   l'appareil (base locale « callit-centrages », clé = identifiant de l'exemplaire) pour revoir ou modifier le centrage.
   La photo du recto devient aussi la photo de l'exemplaire s'il n'en a pas. */
const CTRDB = { db: null };
const ctrDb = () => CTRDB.db || (CTRDB.db = new Promise((ok, ko) => {
  if (typeof indexedDB === 'undefined') return ko(new Error('idb'));
  const r = indexedDB.open('callit-centrages', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('c');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('blocked'));
}));
const ctrDbDo = (mode, fn) => ctrDb().then(db => new Promise((ok, ko) => { const t = db.transaction('c', mode), st = t.objectStore('c'), r = fn(st); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ko(t.error); }));
const ctrDbGet = id => ctrDbDo('readonly', st => st.get(id));
const ctrDbPut = (id, v) => ctrDbDo('readwrite', st => st.put(v, id));
const ctrDbDel = id => ctrDbDo('readwrite', st => st.delete(id));
/* L'exemplaire qui reçoit la mesure : celui qu'on a ajouté ou rouvert pendant ce scan, sinon le plus récent de cette carte
   qui n'a PAS encore de centrage. Un exemplaire déjà mesuré n'est jamais remplacé sans le demander (revue du 23/12/2026 :
   mesurer le double d'un ami remplaçait le centrage, les photos et l'analyse de sa propre carte). force : « Remplacer ». */
function ctrExemplaire(c) {
  const moi = CTR.itemId && collection.find(x => x.id === CTR.itemId && x.key === c.key); if (moi) return moi;
  return [...collection].reverse().find(x => x.key === c.key && !x.ctr) || null;
}
// La note de l'analyse complète reste sur l'exemplaire (28/12/2026) : le slab CallIt! de la vitrine l'écrit si la carte n'est pas gradée
function ctrNoteGarde() {
  const it = CTR.itemId && collection.find(x => x.id === CTR.itemId && x.key === CTR.key); if (!it || !it.ctr || !ctrIaFaces().length) return;
  const N = ctrNote(), n = { n: N.hi, sn: ['ctr', 'coins', 'bords', 'surface'].map(k => { const l = N.rows.find(q => q[0] === k); return l && l[2] != null ? l[2] : null; }) };
  if (JSON.stringify(it.ana || null) !== JSON.stringify(n)) { it.ana = n; saveCol(); }
}
// Carte courbée : ses traits courbes restent avec ses photos (centrage-courbe.js)
const courbeGarde = img => window.CallItCourbe ? CallItCourbe.garde(img) : {};
function ctrGarde() {
  const c = CTR.key && BYKEY.get(CTR.key); if (!c) return;
  const it = ctrExemplaire(c); if (!it) return;
  CTR.itemId = it.id;
  const rr = agFace('recto'), rv = agFace('verso'); if (!rr && !rv) return;
  const G = ctrGrades(rr, rv);
  it.ctr = { r: rr ? [rr.lr, rr.tb] : null, v: rv ? [rv.lr, rv.tb] : null, e: rr && rr.ecard ? 1 : 0, psa: G.psa, d: new Date().toISOString().slice(0, 10), traits: it.ctr && it.ctr.traits === false ? false : true };
  saveCol();
  ctrNoteGarde();
  const face = k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k]; return f && f.img && f.L && CTR.okd.has(f.img) ? { img: f.img, L: f.L.slice(), ...courbeGarde(f.img) } : null; };
  // L'analyse complète de chaque face part aussi avec l'exemplaire (17/12/2026 : elle se perdait en revenant en arrière),
  // pour la revoir et la partager depuis sa collection (« Voir l'analyse »). Seulement une vraie réponse, telle quelle.
  const lue = k => { const f = face(k), r = f && (CTR.iaAll || {})[f.img]; if (!r || !r.j || r.err || r.j.visible === false) return null; const { img, ...reste } = r; return reste; };
  const ia = { recto: lue('recto'), verso: lue('verso') };
  const rec = { type: CTR.type, recto: face('recto'), verso: face('verso'), ...(ia.recto || ia.verso ? { ia } : {}) };
  ctrDbPut(it.id, rec).then(() => { if (/^#\/carte\//.test(ADR.hash)) render(); }).catch(() => {});
  if (rec.recto) colExtra('photoCarte', it.id, rec.recto.img, [rec.recto.L[0], rec.recto.L[3], rec.recto.L[4], rec.recto.L[7]]);
  if (!CTR.gardeVu) { CTR.gardeVu = true; toast(F('Centrage enregistré avec ta carte')); }
}
// Rouvrir le centrage gardé d'un exemplaire, contours validés : « Ajuster le centrage » permet de le modifier
async function ctrOuvrir(id, voir) {
  const it = collection.find(x => x.id === id); if (!it) return;
  let rec = null; try { rec = await ctrDbGet(id); } catch (e) {}
  if (!rec || !rec.recto && !rec.verso) { toast(F('Photos du centrage introuvables sur cet appareil')); return; }
  ctrRestaure(rec, it.key, id, voir); CTR.rev = it.rev ? it.key : '';
}
// Remet à l'écran des photos, leurs traits et leur analyse (exemplaire de la collection, ou analyse sauvegardée dans le compte)
function ctrRestaure(rec, key, id, voir) {
  ctrRepart(); CTR.scan = false; CTR.mode = ''; CTR.key = key || ''; CTR.itemId = id || null; CTR.gardeVu = true; if (rec.type) CTR.type = rec.type;
  const first = rec.recto ? 'recto' : 'verso', other = first === 'recto' ? 'verso' : 'recto';
  CTR.side = first; CTR.img = rec[first].img; CTR.L = rec[first].L.slice(); CTR.okd.add(CTR.img);
  if (rec[other]) { CTR.faces[other] = { img: rec[other].img, L: rec[other].L.slice() }; CTR.okd.add(rec[other].img); }
  if (window.CallItCourbe) [first, other].forEach(k => CallItCourbe.rend(rec[k]));
  // Analyse gardée avec l'exemplaire : « Voir l'analyse » ouvre son résultat, tel qu'il était
  const ia = voir && rec.ia && (rec.ia.recto || rec.ia.verso) ? rec.ia : null, q = key ? '?carte=' + encodeURIComponent(key) : ''; CTR.iaAll = CTR.iaAll || {};
  if (ia) for (const k of [first, other]) { const r = ia[k], f = rec[k]; if (!r || !f) continue; CTR.iaAll[f.img] = { img: f.img, ...r }; if (k === first) CTR.ia = { img: f.img, ...r }; else CTR.faces[k].ia = { img: f.img, ...r }; }
  if (ia) { ctrNoteGarde(); CTR.mode = 'analyser'; ADR.hash = '#/analyse' + q; return; }
  ADR.hash = '#/centrage' + q;
}
/* Sauvegarder son analyse (31/12/2026 : « donner la possibilité aux gens de la sauvegarder, et que pour ça ils doivent
   créer un compte ») : photos, traits, lecture et corrections partent dans le compte (cloudflare/comptes.js), sans lien public, et
   se rouvrent telles quelles depuis « Mes analyses », sur n'importe quel appareil. Sans compte : l'analyse attend sur l'appareil
   (base « callit-centrages », clés « _sauve: ») et part toute seule dès que la personne est connectée. */
let sauveBusy = false, sauveEnvoi = false;
function sauveRec() {
  const face = k => { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k]; return f && f.img && f.L && CTR.okd.has(f.img) ? { img: f.img, L: f.L.slice(), ...courbeGarde(f.img) } : null; };
  const recto = face('recto'), verso = face('verso'); if (!recto && !verso) return null;
  const lue = f => { const r = f && ((CTR.iaAll || {})[f.img] || (CTR.ia && CTR.ia.img === f.img ? CTR.ia : null)); if (!r || !r.j || r.err || r.j.visible === false) return null; const { img, ...reste } = r; return reste; };
  const cor = f => { const c = f && window.CallItDefauts && CallItDefauts._lire(f.img); return c && (Object.keys(c.z).length || c.add.length) ? c : null; };
  const pasUsure = window.CallItUsure ? CallItUsure.refusees() : '';
  return { key: CTR.key || '', lang: CTR.lang || '', first: !!CTR.first, ...(ctrRev(BYKEY.get(CTR.key)) ? { rev: true } : {}), type: CTR.type, recto, verso, ia: { recto: lue(recto), verso: lue(verso) }, corr: { recto: cor(recto), verso: cor(verso) }, ...(pasUsure ? { pasUsure } : {}) };
}
const sauvePhotos = rec => ['recto', 'verso'].map(k => rec[k] ? ctrCleImg(rec[k].img) : '');
const sauveSig = rec => ctrCleImg(JSON.stringify([rec.key, rec.lang, rec.first, rec.type, sauvePhotos(rec), ['recto', 'verso'].map(k => rec[k] && rec[k].L), rec.ia, rec.corr, rec.pasUsure || '', ...(rec.rev ? ['rev'] : [])]));
// La même analyse complétée (verso, correction) remplace sa sauvegarde ; d'autres photos en font une nouvelle
const sauveSid = rec => { const p = sauvePhotos(rec), s = CTR.sauve; return s && s.p.some((x, i) => x && x === p[i]) ? s.sid : p.filter(Boolean).join('-').slice(0, 80); };
const sauveFaite = () => { const rec = CTR.sauve && sauveRec(); return !!rec && CTR.sauve.sig === sauveSig(rec); };
// Centrage sans analyse de l'état (31/12/2026 : « il faut aussi que les gens puissent garder leur centrage ») : dit et rangé comme tel
const recSeul = rec => !!rec && !(rec.ia && (rec.ia.recto || rec.ia.verso));
// Défauts de l'analyse, chaque endroit abîmé une fois : le nombre dit à la fin de l'analyse. null : état pas lu
const nbDefauts = () => { const fx = ctrIaFaces(true); try { return fx.length ? CallItDefauts.comptes(fx).n : null; } catch (er) { return null; } };
const sauveDit = seul => F(seul ? 'Centrage sauvegardé dans « Mes analyses »' : 'Analyse sauvegardée dans « Mes analyses »');
function sauveBtn(cl = '') { // cl : ' small' à côté de petits boutons
  if (sauveBusy) return `<button type="button" class="btn${cl}" disabled>${F('Sauvegarde…')}</button>`;
  if (me && sauveFaite()) return `<a class="btn${cl}" href="#/analyses">✓ ${F(recSeul(sauveRec()) ? 'Sauvegardé' : 'Sauvegardée')}</a>`;
  return `<button type="button" class="btn${cl}" data-act="ctrsauve">${F('Sauvegarder')}</button>`;
}
// Petite image de la carte pour la liste
const sauveMini = f => new Promise(ok => { const i = new Image(); i.onerror = () => ok(''); i.onload = () => { try {
  const L = f.L, nw = i.naturalWidth, nh = i.naturalHeight, cv = document.createElement('canvas'); cv.width = 92; cv.height = 128;
  cv.getContext('2d').drawImage(i, L[0] / 100 * nw, L[4] / 100 * nh, (L[3] - L[0]) / 100 * nw, (L[7] - L[4]) / 100 * nh, 0, 0, 92, 128); ok(cv.toDataURL('image/jpeg', .7)); } catch (e) { ok(''); } }; i.src = f.img; });
const sauvePut = (sid, corps, jeton) => fetch(`${SHARE_API}/api/compte/sauvegardes/${sid}`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + jeton }, body: JSON.stringify(corps) }).then(r => r.ok, () => false);
async function ctrSauver() {
  const rec = sauveRec(); if (!rec || sauveBusy) return;
  const sid = sauveSid(rec), sig = sauveSig(rec), p = sauvePhotos(rec), c = rec.key && BYKEY.get(rec.key), sc = !c && window.CallItSport ? CallItSport.agInfo(rec.key) : null;
  const seul = recSeul(rec), face = agFace('recto') || agFace('verso'), psa = seul ? ctrGrades(agFace('recto'), agFace('verso')).psa : ctrNote().hi, def = nbDefauts(), vols = [...(CTR.liensVol || new Map()).values()];
  const usure = seul && window.CallItUsure ? CallItUsure.de(rec).then(CallItUsure.lettres).catch(() => null) : null; // usure vue sur les bordures : dite dans la liste
  const corps = Promise.all([sauveMini(rec.recto || rec.verso), usure, ...vols]).then(([mini, us]) => ({ nom: c ? cardName(c) : sc ? sc.name || '' : '', info: c ? [setName(c.set), numLabel(c)].filter(Boolean).join(' · ') : sc ? sc.sub || '' : '', carte: rec.key, psa, def, cen: seul && face ? [face.lr, face.tb] : null, mesure: mesaCotes(agFace('recto'), agFace('verso')), usure: us, code: (lienDe(p.filter(Boolean), true) || {}).code || '', mini, rec }));
  const sansCompte = () => sauveSansCompte(sid, corps, () => { CTR.sauve = { sid, sig, p }; render(); }, seul);
  if (!me && !hadSession()) { sansCompte(); return; }
  sauveBusy = true; render(); let vol; CTR.sauveVol = new Promise(ok => { vol = ok; });
  try {
    if (!me) await supa().catch(() => null);
    const jeton = await jetonCompte();
    if (!jeton && me) { toast(F('Envoi impossible, réessaie.')); return; }
    if (!jeton) { await sansCompte(); return; }
    if (!await sauvePut(sid, await corps, jeton)) { toast(F('Envoi impossible, réessaie.')); return; }
    CTR.sauve = { sid, sig, p }; mesaPerime(); mesaCharger(); toast(sauveDit(seul)); // relue tout de suite : « Mes analyses » s'ouvre avec
  } catch (e) { toast(F('Envoi impossible, réessaie.')); } finally { sauveBusy = false; CTR.sauveVol = null; vol(); render(); }
}
// Sans compte : la feuille du compte s'ouvre tout de suite, l'analyse attend sur l'appareil et part dès que le compte est ouvert.
// faite : la suite une fois sauvegardée, sur la même page
function sauveSansCompte(sid, corps, faite, seul) {
  const garde = Promise.resolve(corps).then(c => ctrDbPut('_sauve:' + sid, { t: Date.now(), corps: c })).then(() => { save('sauveAttente', 1); return true; }).catch(() => { toast(F('Envoi impossible, réessaie.')); });
  demandeCompte({ pour: F(seul ? 'Pour garder ce centrage.' : 'Pour garder cette analyse.'), retour: '#/analyses', apres: async () => { if (!await garde) return; await sauveAttente(); if (faite && !load('sauveAttente', 0)) faite(); } });
  return garde;
}
/* Analyse reçue par lien (31/12/2026) : « Sauvegarder cette analyse » sur sa page ouvre #/analyses?garder=<code>. La personne en garde sa
   propre copie, faite avec les photos et la lecture du lien ; celle de l'auteur ne change pas. */
let lienPris = '';
async function lienPrendre(code) {
  if (lienPris || !/^[a-z2-9]{5}$/.test(code)) return; lienPris = code; render();
  const rate = () => toast(F('Lecture impossible. Vérifie ta connexion.'));
  try {
    if (!me && hadSession()) await supa().catch(() => null);
    const r = await fetch(`${SHARE_API}/api/analyse/${code}/lecture`).catch(() => null);
    if (r && r.status === 404) { toast(F('Ce lien a expiré.')); return true; }
    const o = r && r.ok ? await r.json().catch(() => null) : null; if (!o || !o.lecture) { rate(); return; }
    const l = o.lecture, c = o.carte && BYKEY.get(o.carte), rec = { key: o.carte || '', lang: l.lang || '', first: !!l.first, ...(l.rev ? { rev: true } : {}), type: l.type || 'cls', ia: {}, corr: {} };
    for (const k of o.faces || []) { const img = await lienPhoto(code, k); if (!img) { rate(); return; } rec[k] = { img, L: l[k].L }; rec.ia[k] = l[k].ia; rec.corr[k] = l[k].corr; }
    if (!rec.recto && !rec.verso) { rate(); return; }
    const corps = { nom: c ? cardName(c) : (o.noms || {})[UI] || o.nom || '', info: c ? [setName(c.set), numLabel(c)].filter(Boolean).join(' · ') : (o.infos || {})[UI] || o.info || '', carte: rec.key, psa: o.psa, def: o.def, cen: rec.type === 'ecard' ? null : (ctrShares((rec.recto || rec.verso).L) || []).map(Math.round), recu: code, usure: recSeul(rec) && window.CallItUsure ? CallItUsure.lettres(await CallItUsure.de(rec).catch(() => [])) : null, mini: await sauveMini(rec.recto || rec.verso), rec };
    const sid = 'lien-' + code, jeton = await jetonCompte();
    if (!jeton) { if (me) toast(F('Envoi impossible, réessaie.')); else { save('lienAttente', code); await sauveSansCompte(sid, corps, null, recSeul(rec)); } return; }
    if (!await sauvePut(sid, corps, jeton)) { toast(F('Envoi impossible, réessaie.')); return; }
    mesaPerime(); toast(sauveDit(recSeul(rec))); return true;
  } catch (e) { rate(); } finally { lienPris = ''; if (ADR.hash.startsWith('#/analyses')) render(); }
}
/* Page Facebook ouverte dans Facebook, e-mail ouvert dans un autre navigateur : l'analyse en attente n'y est pas. Le code du lien
   suit donc la création du compte (sendMagicLink), et l'analyse est reprise une fois connecté. */
async function lienSuit() {
  const g = String(((me || {}).user_metadata || {}).garder || ''), ici = load('lienAttente', '');
  if (ici && !load('sauveAttente', 0)) save('lienAttente', '');
  if (!g || (g !== ici && !await lienPrendre(g))) return; // pas reprise (réseau) : à la prochaine connexion
  try { await sb.auth.updateUser({ data: { garder: '' } }); } catch (e) { /* à la prochaine connexion */ }
}
// Analyses gardées en attendant le compte : envoyées une fois connecté, retirées de l'attente seulement quand c'est fait
async function sauveAttente() {
  if (sauveEnvoi || !me || !load('sauveAttente', 0)) return; sauveEnvoi = true;
  const page = () => { if (ADR.hash.startsWith('#/analyses')) render(); };
  page(); let reste = 0, faites = 0, seuls = 0;
  try {
    const jeton = await jetonCompte(), cles = ((await ctrDbDo('readonly', st => st.getAllKeys())) || []).filter(k => /^_sauve:/.test(k));
    for (const k of cles) {
      const a = await ctrDbGet(k); if (!a || Date.now() - a.t > 30 * 864e5) { await ctrDbDel(k); continue; }
      if (jeton && await sauvePut(k.slice(7), a.corps, jeton)) { await ctrDbDel(k); faites++; if (recSeul(a.corps && a.corps.rec)) seuls++; } else reste++;
    }
    save('sauveAttente', reste ? 1 : 0);
  } catch (e) { /* sans réseau : au prochain démarrage, ou avec le bouton de « Mes analyses » */ } finally { sauveEnvoi = false; }
  if (faites) { mesaPerime(); toast(sauveDit(seuls === faites)); }
  page();
}
// Rouvrir une analyse sauvegardée, telle qu'elle était
async function sauveOuvrir(sid) {
  const jeton = await jetonCompte(), r = jeton && await fetch(`${SHARE_API}/api/compte/sauvegardes/${sid}`, { headers: { authorization: 'Bearer ' + jeton }, cache: 'no-store' }).catch(() => null);
  const o = r && r.ok ? await r.json().catch(() => null) : null, rec = o && o.rec;
  if (!rec || !rec.recto && !rec.verso) { toast(F('Lecture impossible. Vérifie ta connexion.')); return; }
  ctrRestaure(rec, rec.key, '', true); CTR.lang = rec.lang || ''; CTR.first = !!rec.first; CTR.rev = rec.rev ? CTR.key : '';
  // Corrections : celles de cet appareil passent devant si la même photo y a déjà été corrigée
  if (window.CallItDefauts && rec.corr) for (const k of ['recto', 'verso']) { const c = rec.corr[k], f = rec[k]; if (!c || !f) continue; const ici = CallItDefauts._lire(f.img); if (!Object.keys(ici.z).length && !ici.add.length) CallItDefauts._garder(f.img, { z: c.z || {}, add: c.add || [] }); }
  if (rec.pasUsure && window.CallItUsure) CallItUsure.retirer(rec.pasUsure);
  CTR.sauve = { sid, sig: sauveSig(rec), p: sauvePhotos(rec) };
}
