/* CallIt! · Ce qui suit le compte d'un appareil à l'autre (02/01/2027).
   Deux tables Supabase :
   - collection_items : cartes, scellés, envies, dossiers, decks. Les applis d'avant la lisent et l'écrivent encore ;
   - compte_donnees : classeurs, couvertures, ventes, enchères suivies, et ce qu'on a choisi (préférés, illustrateurs suivis…).
     Une table à part : une appli d'avant ne la voit pas et ne peut rien y abîmer.
   L'appareil retient, pour chaque ligne, l'empreinte de ce que le compte avait la dernière fois. On sait ainsi qui a changé :
   - changé d'un seul côté : ce côté gagne ; des deux côtés : le plus récent, sauf les classeurs, où les deux versions restent ;
   - première rencontre, deux versions, rien pour dire laquelle est la bonne : on complète ce qui manque, sinon chaque appareil
     garde la sienne jusqu'à la prochaine modification ;
   - une ligne absente n'est JAMAIS prise pour une suppression : il faut une marque (markDeleted). Une marque reste gardée, sinon
     une appli d'avant, qui renvoie toute sa copie, ferait revenir la carte. Une modification plus récente passe devant. */
'use strict';

const SY_EN = ['id', 'p', 'nb', 'end', 'done', 'ph']; // enchère : ce que chaque appareil relit ou range à sa façon
const SY_T = 'compte_donnees', SY_PAGE = 1000, CL_MAX = 21; // 21 : les places de la salle 3D
let SY = load('synchro', null);
const syVide = u => ({ u, b: {}, t: {} }); // b : ligne → [empreinte du compte, sa date, empreinte d'ici si autre, date d'ici (0 : différence connue)] ; t : supprimées → [date, sorte, à envoyer]
if (!SY || typeof SY !== 'object' || !SY.b || !SY.t) SY = null;
const syGarder = () => { if (SY) save('synchro', SY); };

/* ---------- Empreinte : la même quel que soit l'ordre des champs (Postgres les réordonne) ---------- */
function syTexte(v) {
  if (Array.isArray(v)) return '[' + v.map(x => syTexte(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + syTexte(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function syEmpreinte(v) {
  const s = syTexte(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const sySans = (o, ...ks) => { const r = Object.assign({}, o); ks.forEach(k => delete r[k]); return r; };
const syRien = v => v == null || v === '' || v === false || (typeof v === 'object' && !Object.keys(v).length);
// Deux versions dont l'une a seulement des champs en plus : les deux réunies ; null si elles se contredisent
function syCompleter(a, b) {
  const r = Object.assign({}, b);
  for (const k of Object.keys(a)) { if (syRien(r[k])) r[k] = a[k]; else if (!syRien(a[k]) && syTexte(a[k]) !== syTexte(r[k])) return null; }
  return r;
}
const syRemplir = (neuf, vieux) => { const r = Object.assign({}, neuf); for (const k of Object.keys(vieux)) if (syRien(r[k])) r[k] = vieux[k]; return r; };
const syLire = k => { try { const o = JSON.parse(localStorage.getItem(k) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
const syEcrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/* ---------- Classeurs (même place que la salle 3D, qui n'en garde que 21 : les suivants sont rangés à côté) ---------- */
const clJeu = g => (g && g !== 'pkm' ? '-' + g : ''), clCle = g => 'callit-salle-3d-appli' + clJeu(g), clClePlus = g => 'callit-classeurs-plus' + clJeu(g), clClePages = g => 'callit-classeurs-pages' + clJeu(g);
function clPropre(n) {
  if (!n || typeof n.id !== 'string' || !/^m[0-9a-z]{1,16}$/.test(n.id)) return null;
  return { id: n.id, nom: String(n.nom || '').slice(0, 28), couleur: /^#[0-9a-f]{6}$/i.test(n.couleur) ? n.couleur : '#1b1c20', format: ['2x2', '3x3', '4x3'].includes(n.format) ? n.format : '3x3',
    cartes: (Array.isArray(n.cartes) ? n.cartes : []).filter(s => typeof s === 'string' && s.length < 80).slice(0, 1000), ...(/^q[0-9a-z]{1,16}$/.test(n.pour) ? { pour: n.pour } : {}) }; // pour : le classeur d'un proche (app/proches.js)
}
function clLire(g) { // tous les classeurs d'un jeu, ceux de la salle d'abord
  const vus = new Set(), a = syLire(clCle(g)).mesClasseurs, b = syLire(clClePlus(g)).liste;
  return [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].map(clPropre).filter(n => n && !vus.has(n.id) && vus.add(n.id));
}
function clEcrire(g, liste, brut) {
  const miens = liste.filter(x => !x.pour), salle = miens.slice(0, CL_MAX); // ceux des proches n'entrent pas dans la salle 3D : elle se visite, et n'a que 21 places
  brut = brut || syLire(clCle(g)); brut.mesClasseurs = salle;
  if (brut.classeur && /^m/.test(brut.classeur.nom || '') && !salle.some(x => x.id === brut.classeur.nom)) brut.classeur = null; // supprimé : plus posé sur la table basse de la salle
  const plus = [...miens.slice(CL_MAX), ...liste.filter(x => x.pour)]; // écrits en premier : si la place manque, rien n'a bougé
  if ((plus.length || localStorage.getItem(clClePlus(g))) && !syEcrire(clClePlus(g), { liste: plus })) return false;
  return syEcrire(clCle(g), brut);
}
// La salle 3D garde sa copie en mémoire et la réécrit : on ne touche pas aux classeurs tant qu'elle est ouverte. En la quittant, un classeur
// qui y était à l'ouverture et n'y est plus a été supprimé là-bas.
const syDansSalle = () => !NATIF && (/^#\/salle(\?|$)/.test(ADR.hash) || !!load('salleAvant', null)); // appli du téléphone : la salle vient du site et range les siens ailleurs
const salleOuverte = g => { salleFermee(); save('salleAvant', { g, ids: clLire(g).map(x => x.id) }); };
function salleFermee() {
  const a = load('salleAvant', null); if (!a) return;
  const la = new Set(clLire(a.g).map(x => x.id)); (Array.isArray(a.ids) ? a.ids : []).filter(id => !la.has(id)).forEach(id => markDeleted('c:' + a.g + ':' + id, 'suivi'));
  try { localStorage.removeItem(STORE + 'salleAvant'); } catch (e) { /* rien */ }
  syPasse = true; synchroBientot();
}
let syPasse = false; // classeurs laissés de côté pendant la salle : tout relire à la sortie

/* ---------- Petits documents : ce qu'on a choisi. « un » : comment réunir deux versions ; sans lui, chacun garde la sienne au départ ---------- */
const syListe = (a, b) => { const r = b.slice(), vus = new Set(b.map(syTexte)); a.forEach(x => { if (!vus.has(syTexte(x))) r.push(x); }); return r; };
const syCles = (a, b) => Object.assign({}, b, a), syObjet = v => !!v && typeof v === 'object' && !Array.isArray(v), syTab = v => Array.isArray(v);
// Les listes de cadeaux partagées (clé « listes ») restent sur l'appareil : le texte de confidentialité promet qu'elles ne sont pas rattachées au compte.
const SY_DOCS = {
  follows: { bon: syTab, un: (a, b) => { const vus = new Set(b.map(illKey)); return [...b, ...a.filter(x => !vus.has(illKey(x)))].slice(0, 200); }, pris: v => { follows = v.filter(x => typeof x === 'string').slice(0, 200); } },
  anyLang: { bon: syTab, un: syListe, pris: v => { anyLang = new Set(v); } },
  favs: { bon: syObjet, un: (a, b) => { const r = Object.assign({}, b); for (const g of Object.keys(a)) { const id = f => f && f.t + ':' + f.v, la = syTab(r[g]) ? r[g] : [], vus = new Set(la.map(id)); r[g] = [...la, ...(syTab(a[g]) ? a[g] : []).filter(f => !vus.has(id(f)))]; } return r; } },
  proches: { bon: syTab, un: prochesReunis, pris: v => prochesPoses(v) },
  boutiques: { bon: syObjet, un: syCles },
  style: { bon: syObjet, un: syCles },
  vitrine: { bon: syObjet, lire: () => S.vitrine, ecrire: v => { S.vitrine = v; save('settings', S); } },
  prefs: { bon: syObjet }, monmax: { bon: syObjet }
};
Object.keys(GAMES).forEach(g => { SY_DOCS['facon' + clJeu(g)] = { bon: syObjet }; });
const syDocLit = k => { const d = SY_DOCS[k], v = d.lire ? d.lire() : load(k, null); if (v == null || !d.bon(v)) return null; return v; };
function syDocEcrit(k, v) {
  const d = SY_DOCS[k]; if (!d.bon(v)) return false;
  if (d.ecrire) d.ecrire(v); else save(k, v);
  if (d.pris) d.pris(v); return true;
}

/* ---------- Ventes et enchères ---------- */
const syTexteCourt = (v, n) => String(v == null ? '' : v).slice(0, n), syHttps = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u);
function vendPropre(s) {
  if (!s || !SAFE_ID(s.id) || !s.key || !(NUMV(s.price, -1) >= 0)) return null;
  const r = cleanRow(s, 'sold'); r.price = NUMV(s.price, 0); r.fee = NUMV(s.fee, 0); return r;
}
const enCle = it => { const m = /\/itm\/(?:[^/?#]*\/)?(\d{9,15})/.exec(it.url || ''); return m ? m[1] : SAFE_ID(it.id); };
const EN_GARDE = 48 * 36e5; // comme encheres.js : tout part 48 h après la fin
function enPropre(it) {
  if (!it || !SAFE_ID(it.id) || !/^https:\/\/(www\.)?ebay\./.test(it.url || '') || !syHttps(it.url) || !(NUMV(it.end, 0) + EN_GARDE > Date.now())) return null;
  const r = Object.assign({}, it, { id: SAFE_ID(it.id), title: syTexteCourt(it.title, 400), end: NUMV(it.end, 0), max: it.max == null ? null : NUMV(it.max, null), cur: String(it.cur || 'EUR').replace(/[^\w-]/g, '').slice(0, 12), remind: syTab(it.remind) ? it.remind.map(Number).filter(isFinite) : [] });
  if (r.img != null && !syHttps(r.img)) delete r.img; if (r.ph != null) r.ph = syTab(r.ph) ? r.ph.filter(syHttps) : [];
  return r;
}

/* ---------- Ce qui est sur l'appareil, ligne par ligne ---------- */
const VIEUX = {
  card: { l: () => collection, pose: v => { collection = v; }, garde: () => save('collection', collection) },
  sealed: { l: () => sealedCol, pose: v => { sealedCol = v; }, garde: () => save('sealed', sealedCol) },
  folder: { l: () => wish.folders, pose: v => { wish.folders = v; }, garde: () => save('wish', wish) },
  wish: { l: () => wish.items, pose: v => { wish.items = v; }, garde: () => save('wish', wish) },
  deck: { l: () => myDecks, pose: v => { myDecks = v; }, garde: () => save('decks', myDecks) }
};
const syDessin = () => window.CallItDessin && CallItDessin.suivi;
// Ce qui compte pour dire « c'est la même chose » : ni la date, ni ce que chaque appareil relit tout seul (prix d'une enchère, rappels déjà sonnés)
function syMeme(id, d) {
  if (id[1] !== ':') return syEmpreinte(sySans(d, 'm'));
  if (id[0] === 'c') return syEmpreinte(sySans(d, 'hors'));
  return syEmpreinte(id[0] === 'e' ? sySans(d, ...SY_EN) : d);
}
function syIci(seulNeuf) {
  const M = new Map();
  if (!seulNeuf) for (const k of Object.keys(VIEUX)) for (const it of VIEUX[k].l()) { const d = cleanRow(it, k); if (d) M.set(d.id, { k, d, it }); }
  for (const g of Object.keys(GAMES)) {
    if (!syDansSalle()) {
      const l = clLire(g); if (l.length) {
        const pages = syLire(clClePages(g)), hors = syLire(clCle(g)).hors || {};
        for (const n of l) { const d = sySans(n, 'id'), h = {}; if (pages[n.id]) d.pages = pages[n.id]; n.cartes.forEach(c => { if (hors[c]) h[c] = hors[c]; }); if (Object.keys(h).length) d.hors = h; M.set('c:' + g + ':' + n.id, { k: 'suivi', d }); }
      }
    }
    if (syDessin()) { const o = syDessin().lire(g); for (const id of Object.keys(o)) if (/^m[0-9a-z]{1,16}$/.test(id)) M.set('d:' + g + ':' + id, { k: 'suivi', d: o[id] }); }
  }
  for (const s of load('sold', []) || []) { const d = vendPropre(s); if (d) M.set('v:' + d.id, { k: 'suivi', d }); }
  for (const s of load('encheres', []) || []) { const d = enPropre(s); if (d) M.set('e:' + enCle(d), { k: 'suivi', d }); }
  for (const k of Object.keys(SY_DOCS)) { const d = syDocLit(k); if (d != null) M.set('p:' + k, { k: 'suivi', d }); }
  return M;
}
// Écrire ici une ligne venue du compte (d null : la retirer). Rend false si l'appareil ne peut pas la garder.
function syPoser(id, d) {
  const s = id[0], r = id.slice(2);
  if (s === 'c' || s === 'd') {
    const i = r.indexOf(':'), g = r.slice(0, i), n = r.slice(i + 1); if (!GAMES[g] || !/^m[0-9a-z]{1,16}$/.test(n)) return false;
    if (s === 'd') return !!syDessin() && syDessin().garder(g, n, d);
    const c = d && clPropre(Object.assign({}, d, { id: n })); if (d && !c) return false;
    const l = clLire(g), j = l.findIndex(x => x.id === n), brut = syLire(clCle(g));
    if (!c) { if (j >= 0) l.splice(j, 1); } else if (j >= 0) l[j] = c; else l.push(c);
    if (d && syObjet(d.hors)) brut.hors = Object.assign({}, d.hors, brut.hors);
    if (!clEcrire(g, l, brut)) return false;
    const p = syLire(clClePages(g)); if (c && syObjet(d.pages)) p[n] = Object.fromEntries(Object.entries(d.pages).map(([a, b]) => [String(+a || 0), syTexteCourt(b, 40)])); else delete p[n];
    syEcrire(clClePages(g), p); return true;
  }
  if (s === 'v') { const v = d && vendPropre(d); if (d && !v) return false; const l = (load('sold', []) || []).filter(x => x && x.id !== r); if (v) l.push(v); l.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))); save('sold', l); return true; }
  if (s === 'e') {
    const v = d && enPropre(d); if (d && !v) return false;
    const l = load('encheres', []) || [], j = l.findIndex(x => enCle(x) === r);
    if (!v) { if (j >= 0) l.splice(j, 1); } else if (j >= 0) l[j] = Object.assign(v, { id: l[j].id, done: l[j].done }); else l.unshift(v);
    save('encheres', l); return true;
  }
  return !!SY_DOCS[r] && d != null && syDocEcrit(r, d);
}

/* ---------- Noter ce qui a changé ici ---------- */
function syNoter(ici) {
  const t = Date.now(), reste = [];
  for (const d of deletedIds) { if (ici.has(d.id)) continue; if (syDansSalle() && /^c:/.test(d.id)) { reste.push(d); continue; } delete SY.b[d.id]; SY.t[d.id] = [d.t || t, d.kind, 1]; }
  if (deletedIds.length !== reste.length) { deletedIds = reste; save('deletedIds', deletedIds); }
  for (const [id, x] of ici) {
    x.h = syMeme(id, x.d);
    if (SY.t[id]) { SY.b[id] = ['', SY.t[id][0], x.h, Math.max(t, SY.t[id][0] + 1)]; delete SY.t[id]; continue; } // « Défaire » : elle est de nouveau là
    const e = SY.b[id]; if (!e || x.h === (e[2] || e[0])) continue;
    if (x.h === e[0]) e.length = 2; else { e[2] = x.h; e[3] = Math.max(t, e[1] + 1); }
  }
}

/* ---------- Réunir ---------- */
// L : ici ; r : { id, k, h, m, del, d } dans le compte ; rend 'pousser', 'prendre', 'garder', 'retirer' ou 'effacer' (là-bas), ou { d } (les deux réunies)
function syDecider(id, L, r, e, t) {
  const neuf = id[1] === ':', dateIci = e ? e[3] || 0 : (!neuf && NUMV(L && L.d.m, 0)) || 0;
  if (r.del) return !L ? 'garder' : dateIci > r.m ? 'pousser' : 'retirer';
  if (!L) return t ? (r.m > t[0] ? 'prendre' : 'effacer') : e && e[2] === '-' && e[0] === r.h ? 'garder' : 'prendre';
  if (L.h === r.h) return 'pareil';
  const doc = id[0] === 'p' && neuf ? SY_DOCS[id.slice(2)] : null, un = doc && doc.un;
  if (!e) {
    if (un) return { un };
    if (neuf) return id[0] === 'c' ? 'copier' : doc && syRien(L.d) ? 'prendre' : id[0] === 'e' || id[0] === 'v' ? 'completer' : 'difference';
    return dateIci > r.m ? 'pousser' : r.m > dateIci ? 'remplir' : 'completer';
  }
  const ici = e[3] > 0, loin = r.h !== e[0];
  if (!loin) return ici ? 'pousser' : 'garder';
  if (ici) return r.m <= e[1] ? 'pousser' : un ? { un } : neuf && id[0] === 'c' ? 'copier' : e[3] > r.m ? 'pousser' : 'prendre';
  if (r.m > e[1]) return 'prendre';
  return e[2] ? 'difference' : neuf ? 'pousser' : 'completer'; // même date : une appli d'avant a renvoyé sa copie, peut-être plus vieille que la nôtre
}
const syBesoin = (id, r, ici) => { if (r.del || r.d) return false; const q = syDecider(id, ici.get(id), r, SY.b[id], SY.t[id]); return typeof q === 'object' || ['prendre', 'remplir', 'completer', 'copier'].includes(q); };

/* Rend { envoi : lignes à envoyer, n : ajoutées ici, change } */
function syReunir(loin, ids) {
  const ici = syIci(), envoi = new Set(), vus = new Set(), touche = new Set(); let n = 0, change = false;
  syNoter(ici);
  const note = (id, r, L) => { const e = SY.b[id] = [r.h, r.m]; if (L && L.h !== r.h) { e[2] = L.h; e[3] = 0; } };
  const poser = (id, k, d, r) => { // d : ce que le compte a, ou les deux versions réunies
    const L = ici.get(id);
    if (VIEUX[k]) {
      const V = VIEUX[k], x = L ? L.it : null; touche.add(k);
      if (x) { Object.keys(x).forEach(c => delete x[c]); Object.assign(x, d); } else { V.l().push(d); ici.set(id, { k, d, it: d }); n += k !== 'folder'; }
      if (r.m) (x || d).m = r.m;
      const y = ici.get(id); y.d = cleanRow(y.it, k); y.h = syMeme(id, y.d);
    } else {
      if (id[0] === 'e' && !(NUMV(d.end, 0) + EN_GARDE > Date.now())) { SY.t[id] = [Date.now(), k, 1]; return false; } // finie depuis 48 h : effacée partout
      if (!syPoser(id, d)) { if (!L) SY.b[id] = [r.h, r.m, '-', 0]; else note(id, r, L); return false; } // pas de place ici : on n'y revient qu'à sa prochaine version
      touche.add('suivi'); if (!L && /^[cve]/.test(id)) n++;
      const y = syIci(true).get(id); if (y) { y.h = syMeme(id, y.d); ici.set(id, y); }
    }
    change = true; note(id, r, ici.get(id)); return true;
  };
  const ordre = { del: 0, folder: 1, card: 2 }; // les suppressions d'abord, puis les dossiers, avant leurs envies
  for (const r of loin.slice().sort((a, b) => (a.del ? 0 : ordre[a.k] || 3) - (b.del ? 0 : ordre[b.k] || 3))) {
    const id = r.id; vus.add(id);
    if (syDansSalle() && /^c:/.test(id)) continue;
    let L = ici.get(id); const q = syDecider(id, L, r, SY.b[id], SY.t[id]), e = SY.b[id];
    if (q === 'pareil') { if (r.m < (e ? e[1] : 0)) envoi.add(id); else note(id, r, L); continue; }
    if (q === 'garder') { if (r.del) { delete SY.b[id]; SY.t[id] = [Math.max(r.m, SY.t[id] ? SY.t[id][0] : 0), r.k, 0]; } continue; }
    if (q === 'effacer') { SY.t[id][2] = 1; continue; }
    if (q === 'pousser') { if (!e || e[2]) SY.b[id] = [r.h || '', r.m, L.h, e && e[3] ? Math.max(e[3], r.m + 1) : Math.max(Date.now(), r.m + 1)]; envoi.add(id); continue; }
    if (q === 'difference') { note(id, r, L); continue; }
    if (q === 'retirer') {
      if (id === 'f0') continue; // « Sans dossier » est toujours là
      if (VIEUX[L.k]) { VIEUX[L.k].pose(VIEUX[L.k].l().filter(x => x !== L.it)); touche.add(L.k); } else { if (!syPoser(id, null)) continue; touche.add('suivi'); }
      ici.delete(id); delete SY.b[id]; SY.t[id] = [r.m, r.k, 0]; change = true; continue;
    }
    const d = r.d; if (d == null) continue;
    if (r.k === 'card' && !L && !knownKey(d.key)) continue;
    if (r.k === 'sealed' && !d.pid) continue;
    if (q === 'copier') { // modifié des deux côtés : la version du compte garde sa place, la nôtre devient un 2e classeur
      const g = id.split(':')[1], moi = sySans(L.d, 'id'), i2 = 'm' + (Date.now() + envoi.size).toString(36) + Math.random().toString(36).slice(2, 4);
      const a = syTexte(moi.cartes) === syTexte(d.cartes) && moi.nom === d.nom; // seuls la couleur, le format ou les pages changent : le plus récent
      if (a && e && e[3] > r.m) { SY.b[id] = [r.h, r.m, L.h, e[3]]; envoi.add(id); continue; }
      if (!a) { if (!syPoser('c:' + g + ':' + i2, Object.assign(moi, { nom: (moi.nom || F('Mon classeur')).slice(0, 24) + ' (2)' }))) { note(id, r, L); continue; } const c = syIci(true).get('c:' + g + ':' + i2); c.h = syMeme('c:', c.d); ici.set('c:' + g + ':' + i2, c); envoi.add('c:' + g + ':' + i2); }
      poser(id, r.k, d, r); continue;
    }
    if (q === 'prendre') {
      if (r.k === 'wish' && !L) { // la même carte cherchée, ajoutée sur deux appareils : une seule reste, la même partout
        const x = wish.items.find(w => w.key === d.key && (w.pour || '') === (d.pour || ''));
        if (x) { const petit = x.id < id; Object.assign(x, syRemplir(petit ? x : d, petit ? d : x), { id: petit ? x.id : id }); touche.add('wish'); change = true;
          const autre = petit ? id : [...ici].find(y => y[1].it === x)[0]; SY.t[autre] = [Date.now(), 'wish', 1]; delete SY.b[autre];
          if (!petit) { ici.delete(autre); ici.set(id, { k: 'wish', it: x }); }
          const y = ici.get(x.id); y.d = cleanRow(x, 'wish'); y.h = syMeme(x.id, y.d); vus.add(x.id); SY.b[x.id] = petit ? SY.b[x.id] || ['', 0] : [r.h, r.m]; if (y.h !== SY.b[x.id][0]) { SY.b[x.id][2] = y.h; SY.b[x.id][3] = Date.now(); envoi.add(x.id); } continue; }
      }
      poser(id, r.k, d, r); continue;
    }
    const mien = VIEUX[r.k] ? sySans(L.d, 'm') : id[0] === 'e' ? sySans(L.d, ...SY_EN) : L.d, deux = q.un ? q.un(mien, d) : q === 'remplir' ? syRemplir(d, mien) : syCompleter(mien, d);
    if (!deux) { if (e && !e[2]) envoi.add(id); else note(id, r, L); continue; }
    if (poser(id, r.k, deux, r)) { const y = ici.get(id), b = SY.b[id]; if (y.h !== r.h) { b[2] = y.h; b[3] = Math.max(Date.now(), r.m + 1); envoi.add(id); } }
  }
  // Ce que le compte n'a pas encore
  for (const [id, x] of ici) if (!vus.has(id) && (!ids || ids.has(id))) { if (!SY.b[id]) SY.b[id] = ['', 0, x.h, x.it && x.it.m || (x.k === 'suivi' ? Date.now() : 0)]; envoi.add(id); }
  touche.forEach(k => { if (VIEUX[k]) VIEUX[k].garde(); });
  if (touche.has('suivi')) dispatchEvent(new Event('callit:recu')); // les écrans qui gardent leur copie en mémoire la relisent
  syGarder();
  const lignes = [...envoi].filter(id => ici.has(id)).map(id => { const x = ici.get(id), b = SY.b[id] || ['', 0], m = b[3] || b[1] || 0; return { id, k: x.k, h: x.h, m, d: x.d }; });
  for (const id of Object.keys(SY.t)) if (SY.t[id][2]) lignes.push({ id, k: SY.t[id][1], m: SY.t[id][0], del: true });
  return { envoi: lignes, n, change };
}

/* ---------- Le compte ---------- */
const syAbsente = e => !!e && /^(PGRST205|42P01)$/.test(e.code || ''); // table pas encore créée : le reste marche sans elle
// Page par page : le serveur ne rend que 1 000 lignes à la fois (avant, une grande collection revenait incomplète)
async function syTout(table, champs) {
  const l = []; let apres = null, total = null;
  for (;;) {
    let q = sb.from(table).select(champs, total == null ? { count: 'exact' } : undefined).order('id').limit(SY_PAGE); if (apres != null) q = q.gt('id', apres);
    const { data, error, count } = await q; if (error) throw error;
    if (total == null) total = count == null ? Infinity : count;
    l.push(...data); if (!data.length || l.length >= total) return l;
    apres = data[data.length - 1].id;
  }
}
async function syCertains(table, champs, ids) {
  const l = []; for (let i = 0; i < ids.length; i += 100) { const { data, error } = await sb.from(table).select(champs).in('id', ids.slice(i, i + 100)); if (error) throw error; l.push(...data); } return l;
}
const syLigneVieille = r => { const d = r.deleted ? null : cleanRow(r.data, r.kind); return r.deleted || d ? { id: r.id, k: r.kind, m: NUMV(r.data && r.data.m, 0), del: !!r.deleted, d, h: d && syMeme(r.id, d) } : null; };
const syLigneNeuve = r => ({ id: r.id, k: 'suivi', h: r.h || '', m: +r.m || 0, del: !!r.deleted });
async function syEnvoyer(table, lignes, forme) {
  for (let i = 0; i < lignes.length;) {
    const lot = []; let poids = 0;
    while (i < lignes.length && lot.length < 300 && (!lot.length || poids < 9e5)) { const r = lignes[i++]; lot.push(r); poids += r.del ? 50 : JSON.stringify(r.d).length; }
    const { error } = await sb.from(table).upsert(lot.map(forme)); if (error) throw error;
    for (const r of lot) { if (r.del) { if (SY.t[r.id]) SY.t[r.id][2] = 0; } else if (!SY.t[r.id]) SY.b[r.id] = [r.h, r.m]; }
    syGarder();
  }
}

let syEncore = 0, syPlein = 0; // demande arrivée pendant une synchronisation (1 : le changé, 2 : tout) ; dernière lecture entière
async function syncNow(full, discret) {
  if (!me) return; if (syncing) { syEncore = Math.max(syEncore, full ? 2 : 1); return; }
  if (!SY || SY.u !== me.id) { SY = syVide(me.id); full = true; }
  if (syPasse && !syDansSalle()) { syPasse = false; full = true; }
  const moi = me.id; let change = false, ids = null;
  if (!full) { // seulement ce qui a changé ici ; rien : aucune demande au serveur
    const ici = syIci(); syNoter(ici); syGarder();
    ids = new Set([...ici.keys()].filter(id => !SY.b[id] || SY.b[id][3] > 0)); Object.keys(SY.t).forEach(id => { if (SY.t[id][2]) ids.add(id); });
    if (!ids.size) return; if (ids.size > 300) ids = null;
  }
  syncing = true;
  try {
    const lit = (t, c) => (ids ? syCertains(t, c, [...ids].filter(id => (id[1] === ':') === (t === SY_T))) : syTout(t, c));
    const vieilles = (await lit('collection_items', 'id,kind,data,deleted')).map(syLigneVieille).filter(Boolean);
    let neuves = null, ennui = null; try { neuves = (await lit(SY_T, 'id,h,m,deleted')).map(syLigneNeuve); } catch (e) { if (!syAbsente(e)) ennui = e; }
    if (neuves) { // les photos de couverture pèsent lourd : on ne charge que ce qui a changé
      const ici = syIci(); syNoter(ici);
      const veut = neuves.filter(r => syBesoin(r.id, r, ici)).map(r => r.id);
      try { const D = new Map(); for (let i = 0; i < veut.length; i += 20) for (const x of await syCertains(SY_T, 'id,h,m,data', veut.slice(i, i + 20))) D.set(x.id, x); neuves.forEach(r => { const x = D.get(r.id); if (x) { r.d = x.data; r.h = x.h || ''; r.m = +x.m || 0; } }); }
      catch (e) { ennui = e; neuves = null; }
    }
    if (!me || me.id !== moi || !SY || SY.u !== moi) return; // déconnecté entre-temps
    const q = syReunir([...vieilles, ...(neuves || [])], ids); change = q.change;
    if (q.n) toast(pl(q.n, 'élément récupéré', 'éléments récupérés') + ' depuis ton compte');
    const maj = new Date().toISOString();
    await syEnvoyer('collection_items', q.envoi.filter(r => VIEUX[r.k]), r => ({ user_id: moi, id: r.id, kind: r.k, data: r.del ? { m: r.m } : r.m ? Object.assign({}, r.d, { m: r.m }) : r.d, deleted: !!r.del, updated_at: maj }));
    if (neuves) await syEnvoyer(SY_T, q.envoi.filter(r => r.k === 'suivi').sort((a, b) => /^d/.test(a.id) - /^d/.test(b.id)), r => ({ user_id: moi, id: r.id, data: r.del ? {} : r.d, h: r.del ? '' : r.h, m: r.m, deleted: !!r.del, maj }));
    if (ennui) throw ennui;
    if (!ids) syPlein = Date.now(); lastSync = maj; save('lastSync', lastSync);
  } catch (e) { if (!discret) toast('Synchronisation impossible pour le moment'); }
  finally { syncing = false; }
  if (change || /^#\/reglages/.test(ADR.hash)) render();
  if (syEncore) { const f = syEncore > 1; syEncore = 0; syncNow(f, discret); }
}
function synchroBientot() { if (me) { clearTimeout(syncT); syncT = setTimeout(() => syncNow(false), 1500); } }
synchroSuit.cles = new Set(['sold', 'encheres', 'settings', ...Object.keys(SY_DOCS)]); // save() (app/reglages.js) prévient quand une de ces clés change
// CallIt! resté ouvert sur l'ordinateur : en y revenant, on reprend ce que le téléphone a changé
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && Date.now() - syPlein > 10 * 6e4) syncNow(true, true); });
if (load('salleAvant', null) && !/^#\/salle(\?|$)/.test(ADR.hash)) setTimeout(salleFermee, 0); // appli fermée dans la salle

/* ---------- Le fichier de « Sauvegarder » ---------- */
const sauvegardeSuivie = () => [...syIci(true)].map(([id, x]) => [id, x.d]);
// Ce fichier a-t-il quelque chose à rendre ? Les mêmes règles que restaurerSuivie, sans rien écrire (02/01/2027)
function suivieManque(l) {
  const ici = syIci(true), taille = v => Array.isArray(v) ? v.length : Object.values(v).reduce((n, x) => n + 1 + (syTab(x) ? x.length : 0), 0);
  return (Array.isArray(l) ? l : []).some(x => {
    const [id, d] = Array.isArray(x) ? x : []; if (typeof id !== 'string' || !/^[cdvep]:/.test(id) || d == null) return false;
    const L = ici.get(id), s = id[0] === 'p' && SY_DOCS[id.slice(2)];
    if (s === undefined || (s && !s.bon(d))) return false;
    return !L || !!(s && s.un && taille(s.un(L.d, d)) > taille(L.d));
  });
}
function restaurerSuivie(l) { // ajoute ce qui manque, réunit les listes, ne remplace rien ; rend le nombre de classeurs, ventes et enchères ajoutés
  let n = 0, fait = false; const ici = syIci(true);
  for (const x of Array.isArray(l) ? l : []) {
    const [id, d] = Array.isArray(x) ? x : []; if (typeof id !== 'string' || !/^[cdvep]:/.test(id) || d == null) continue;
    const L = ici.get(id), un = id[0] === 'p' && SY_DOCS[id.slice(2)] && SY_DOCS[id.slice(2)].un; if (L && !un) continue;
    if (un && !SY_DOCS[id.slice(2)].bon(d)) continue;
    if (!syPoser(id, L ? un(L.d, d) : d)) continue;
    fait = true; if (!L && /^[cve]/.test(id)) n++;
    if (SY && !L && !SY.t[id] && !SY.b[id]) SY.b[id] = ['', 0, '+', Date.now()]; // restauré exprès : passe devant une suppression faite ailleurs
  }
  if (fait) { syGarder(); dispatchEvent(new Event('callit:recu')); synchroBientot(); }
  return n;
}
