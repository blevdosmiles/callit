/* Valider ou retirer les défauts de l'Analyse complète (idée du 29/11/2026, maquette apercus/defauts-valider).
   La grande image de la carte montre chaque défaut repéré avec un numéro. On le touche : le gros plan s'ouvre, et on dit
   « c'est un défaut » (rayure, pli…) ou « ce n'en est pas un » (cheveu, poussière, reflet…), avec « Autre » à préciser.
   On peut aussi ajouter un défaut que l'analyse n'a pas vu, en touchant la carte. La note se recalcule avec la grille PSA.

   Règle absolue : une correction n'est jamais présentée comme le résultat de l'appli. La note de l'appli reste écrite à
   côté (écran, image partagée, lien court), avec « Corrigée par toi » / « Corrigée par le propriétaire ».
   Seul le propriétaire corrige, sur son appareil : les corrections sont gardées dans localStorage (callit.corr), par photo.

   Gros plan et étiquette envoyés à CallIt! seulement si la case est cochée (table « exemples_defauts ») : ils servent d'exemples pour mieux reconnaître les défauts, quand plusieurs personnes disent la même chose. */
(function () {
  'use strict';
  const S2 = x => typeof x === 'string' ? x.trim() : '';
  const LANGS = ['fr', 'en', 'de', 'es', 'it'];
  // Étiquettes : [code, texte, critère, niveaux mis (comme l'analyse les écrit), note sur 5 du critère]
  const DEF = [
    ['rayure', 'Rayure', 'surface', { surface_niveau: 'une_rayure' }, 3],
    ['pli', 'Pli', 'surface', { plis: 'leger' }, 2],
    ['tache', 'Tache', 'surface', { taches: 'legere' }, 3],
    ['coin_blanchi', 'Coin blanchi', 'coins', { coins_niveau: 'tres_leger' }, 4],
    ['coin_arrondi', 'Coin émoussé', 'coins', { coins_niveau: 'debut_arrondi' }, 3],
    ['bord_blanchi', 'Bord blanchi', 'bords', { bords_niveau: 'points' }, 4],
    ['eclat', 'Éclat au bord', 'bords', { bords_niveau: 'eclats' }, 3],
    // 30/11/2026 : « points blancs » compte comme le plus léger défaut de sa partie (comme « Autre »), « coin abîmé » = coin arrondi net
    ['points_blancs', 'Points blancs', null, null, 4],
    ['coin_abime', 'Coin abîmé', 'coins', { coins_niveau: 'arrondis' }, 2],
    ['autre', 'Autre', null, null, 4]];
  const PAS = [['rien', 'Rien'], ['cheveu', 'Cheveu'], ['poussiere', 'Poussière'], ['reflet', 'Reflet'], ['dessin', 'Dessin de la carte'], ['pochette', 'Pochette'], ['doigt', 'Trace de doigt'], ['autre', 'Autre']];
  const DEFK = Object.fromEntries(DEF.map(d => [d[0], d])), PASK = Object.fromEntries(PAS);
  // « Autre » défaut : compté comme le plus léger défaut de sa partie de la carte
  const AUTRE = { coins: { coins_niveau: 'tres_leger' }, bords: { bords_niveau: 'points' }, surface: { surface_niveau: 'usure_legere' } };
  const CRIT = { coins: 'Coins', bords: 'Bords', surface: 'Surface' };
  // Intensité choisie par la personne (30/11/2026 : « grosse rayure, coin vraiment endommagé doit balancer dans la note ») :
  // l = léger, n = net, g = grave ; remplace le niveau du type (grille PSA, PLAF plus bas)
  // 13/12/2026 (« pq tu n'appliques pas la grille PSA ? ») : chaque sorte de défaut a sa propre échelle, lue sur la grille PSA
  // (psacard.com/gradingstandards). Avant, un point blanc « net » prenait l'échelle des coins arrondis (PSA 5).
  //  - blanc (points blancs, coin ou bord blanchi) : 8 « slightest fraying at one or two corners », 7 « slight fraying on some corners »,
  //    6 « graduated fraying » / « slight notching »
  //  - coin émoussé : 5 « very minor rounding », 4 « slightly rounded », 3 « rounded » ; coin abîmé : 4, 3, 2 « accelerated rounding »
  //  - éclat au bord : 6 « slight notching », 5 « minor chipping », 3 usure nette
  const NIV = {
    blanc_coins: { l: { coins_niveau: 'tres_leger' }, n: { coins_niveau: 'leger' }, g: { coins_niveau: 'effiloches' } },
    blanc_bords: { l: { bords_niveau: 'points' }, n: { bords_niveau: 'points_nets' }, g: { bords_niveau: 'encoches' } },
    coin_arrondi: { l: { coins_niveau: 'debut_arrondi' }, n: { coins_niveau: 'leg_arrondis' }, g: { coins_niveau: 'arrondis' } },
    coin_abime: { l: { coins_niveau: 'leg_arrondis' }, n: { coins_niveau: 'arrondis' }, g: { coins_niveau: 'tres_abimes' } },
    eclat: { l: { bords_niveau: 'encoches' }, n: { bords_niveau: 'eclats' }, g: { bords_niveau: 'usure_nette' } },
    rayure: { l: { surface_niveau: 'une_rayure' }, n: { surface_niveau: 'rayures' }, g: { surface_niveau: 'eraflures' } },
    pli: { l: { plis: 'leger' }, n: { plis: 'net' }, g: { plis: 'plusieurs' } }
  };
  const nivDe = (tag, k) => NIV[tag] || (tag === 'coin_blanchi' ? NIV.blanc_coins : tag === 'bord_blanchi' ? NIV.blanc_bords : tag === 'points_blancs' && (k === 'coins' || k === 'bords') ? NIV['blanc_' + k] : null);
  // Plusieurs étiquettes possibles sur un même défaut confirmé (30/11/2026 : points blancs + coin abîmé) ; « ia » = « C'est bien ça »
  const tagsDe = e => !e ? [] : Array.isArray(e.tags) && e.tags.length ? e.tags.filter(t => t !== 'ia') : e.tag && e.tag !== 'ia' ? [e.tag] : [];

  // Même grille PSA que live.js (psaCap) : la note ne dépasse jamais celle du pire défaut
  const PLAF = {
    plis: { leger: 4, net: 3, plusieurs: 2 },
    coins_niveau: { tres_leger: 8, leger: 7, effiloches: 6, debut_arrondi: 5, leg_arrondis: 4, arrondis: 3, tres_abimes: 2 },
    bords_niveau: { points: 8, points_nets: 7, encoches: 6, eclats: 5, usure_nette: 3 },
    surface_niveau: { usure_legere: 7, une_rayure: 6, rayures: 5, eraflures: 4 },
    degats: { bosse: 6, bosses: 5, dechirure: 2, trou: 2, eau: 2, dechirure_grande: 1, manque: 1 }
  };
  const capDe = (k, v, side) => k === 'taches' ? (v === 'legere' || v === 'nette' ? (side === 'verso' ? (v === 'nette' ? 4 : 7) : 3) : 10) : (PLAF[k] || {})[v] || 10;
  function capOf(j, side) {
    let cap = 10, k = '';
    ['degats', 'plis', 'coins_niveau', 'bords_niveau', 'surface_niveau', 'taches'].forEach(kk => { const c = capDe(kk, S2(j[kk]), side); if (c < cap) { cap = c; k = kk; } });
    // Coins ET bords abîmés sur la même face : un cran de moins (même règle que psaCap de live.js, 06/12/2026)
    const cc = capDe('coins_niveau', S2(j.coins_niveau), side), cb = capDe('bords_niveau', S2(j.bords_niveau), side);
    if (cc <= 5 && cb <= 5) { const c = Math.max(1, Math.min(cc, cb) - 1); if (c < cap) { cap = c; k = cc <= cb ? 'coins_niveau' : 'bords_niveau'; } }
    return { cap, k };
  }

  // Textes des lignes corrigées, dans les 5 langues de l'image partagée
  const TXT = {
    retire: { fr: 'Défaut retiré par toi', en: 'Defect removed by you', de: 'Mangel von dir entfernt', es: 'Defecto quitado por ti', it: 'Difetto tolto da te' },
    ajoute: { fr: 'Corrigé par toi : {0}', en: 'Corrected by you: {0}', de: 'Von dir korrigiert: {0}', es: 'Corregido por ti: {0}', it: 'Corretto da te: {0}' },
    // Image partagée : lue par d'autres, donc « le propriétaire » et pas « toi »
    retireP: { fr: 'Défaut retiré par le propriétaire', en: 'Defect removed by the owner', de: 'Mangel vom Besitzer entfernt', es: 'Defecto quitado por el propietario', it: 'Difetto tolto dal proprietario' },
    ajouteP: { fr: 'Corrigé par le propriétaire : {0}', en: 'Corrected by the owner: {0}', de: 'Vom Besitzer korrigiert: {0}', es: 'Corregido por el propietario: {0}', it: 'Corretto dal proprietario: {0}' }
  };
  const ligne = (m, l, proprio) => { l = TXT.retire[l] ? l : 'en'; return m.t === 'retire' ? TXT[proprio ? 'retireP' : 'retire'][l] : TXT[proprio ? 'ajouteP' : 'ajoute'][l].replace('{0}', nomL(m.tag, m.autre, l)); };
  const NOMS = {
    rayure: { en: 'scratch', de: 'Kratzer', es: 'rayón', it: 'graffio' }, pli: { en: 'crease', de: 'Knick', es: 'pliegue', it: 'piega' },
    tache: { en: 'stain', de: 'Fleck', es: 'mancha', it: 'macchia' }, coin_blanchi: { en: 'whitened corner', de: 'weiße Ecke', es: 'esquina blanqueada', it: 'angolo sbiancato' },
    coin_arrondi: { en: 'corner rounding', de: 'abgenutzte Ecke', es: 'esquina desgastada', it: 'angolo smussato' }, bord_blanchi: { en: 'whitened edge', de: 'weiße Kante', es: 'borde blanqueado', it: 'bordo sbiancato' },
    eclat: { en: 'edge chip', de: 'Kantenausbruch', es: 'astilla en el borde', it: 'scheggiatura sul bordo' },
    points_blancs: { en: 'white spots', de: 'weiße Punkte', es: 'puntos blancos', it: 'punti bianchi' }, coin_abime: { en: 'damaged corner', de: 'beschädigte Ecke', es: 'esquina dañada', it: 'angolo rovinato' }
  };
  const nomL = (tag, autre, l) => tag === 'autre' ? S2(autre) || ({ fr: 'autre', en: 'other', de: 'anderes', es: 'otro', it: 'altro' })[l] : l === 'fr' ? DEFK[tag][1].toLowerCase() : (NOMS[tag] || {})[l] || DEFK[tag][1].toLowerCase();

  /* Corrections gardées sur l'appareil, par photo : { z: { n° de zone: { v: 'ok' | 'no', tag, autre } }, add: [{ k, x, y, tag, autre }] }.
     La clé est une empreinte rapide de la photo (longueur + quelques milliers de signes) : la même photo retrouve ses corrections. */
  const CLE = 'callit.corr', MAX = 40;
  const cleDe = img => { let h = 2166136261 >>> 0; const n = img.length, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return n.toString(36) + '-' + h.toString(36); };
  let store = null;
  const charge = () => { if (store) return store; try { store = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { store = {}; } return store; };
  const vide = c => !c || (!Object.keys(c.z || {}).length && !(c.add || []).length);
  /* Défauts d'un lien partagé (31/12/2026 : « il faut que les gens puissent contester aussi les défauts […] ou en pointer des
     nouveaux ») : ce même écran, pour un visiteur. VIS garde ses réponses le temps de l'écran : rien n'entre dans ses propres corrections. */
  let VIS = null;
  function lire(img) { if (typeof img !== 'string' || !img) return { z: {}, add: [] }; if (VIS && (!VIS.avis || VIS.rep.has(img))) { const v = VIS.rep.get(img); return v ? { z: Object.assign({}, v.z), add: v.add.slice() } : { z: {}, add: [] }; } const c = charge()[cleDe(img)]; return c ? { z: Object.assign({}, c.z), add: (c.add || []).slice() } : { z: {}, add: [] }; }
  function garder(img, c) {
    if (VIS) { VIS.rep.set(img, c); return; }
    const s = charge(), k = cleDe(img);
    if (vide(c)) delete s[k]; else s[k] = { t: Date.now(), z: c.z, add: c.add };
    store = Object.fromEntries(Object.entries(s).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, MAX));
    try { localStorage.setItem(CLE, JSON.stringify(store)); } catch (e) { /* appareil plein : la correction reste jusqu'à la fermeture */ }
    if (typeof ctrNoteGarde === 'function') ctrNoteGarde(); // la note gardée avec l'exemplaire suit la correction
  }

  /* Même photo relue, ou photo de détail en plus (1/1/2027) : la liste des défauts change d'ordre. Chaque correction suit son défaut,
     même sorte au même endroit de la carte. Un coin ou un bord vu plus abîmé qu'avant est à revoir : sa correction s'efface. */
  function suivre(img, avant, apres) {
    const c = lire(img), A = (avant || {}).zones || [], B = (apres || {}).zones || []; if (!Object.keys(c.z).length) return;
    const [ba, bb] = [avant, apres].map(j => ((j || {}).zones_lues || {}).box), place = (q, b) => ba && bb ? [(q.x - b[0]) / b[2] * 100, (q.y - b[1]) / b[3] * 100] : [q.x, q.y], z = {};
    Object.entries(c.z).forEach(([i, e]) => {
      const a = A[i]; if (!a) return; const [x, y] = place(a, ba);
      const k = B.findIndex((b, n) => { if (!b || z[n] || b.critere !== a.critere || b.type !== a.type || (a.critere !== 'surface' && JSON.stringify(b.quoi) !== JSON.stringify(a.quoi))) return false; const [u, v] = place(b, bb); return Math.hypot(u - x, v - y) < 3; });
      if (k >= 0) z[k] = e;
    });
    garder(img, { z, add: c.add });
  }

  /* La réponse de l'analyse d'une face, avec les corrections du propriétaire (copie : la réponse d'origine ne change jamais).
     - Un défaut retiré : la face est relue sans lui, avec les comptes de l'analyse.
     - Tous les défauts d'une partie (coins, bords ou surface) retirés : cette partie redevient parfaite (5/5).
     - Un défaut confirmé ou ajouté avec son nom : son niveau compte s'il est pire que celui de l'analyse.
     - Note PSA : plafond de la grille. Si elle remonte, jamais au-delà de 9 (on ne promet pas un 10 corrigé à la main).
     o.corr : { coins: { t: 'retire' | 'ajoute', tag, autre }, … } pour écrire « corrigé par toi » sur la ligne. */
  function corrige(j, img, face) {
    if (!j || typeof j !== 'object') return j;
    const c = lire(img), lu = j;
    const imgsCarte = (() => { try { const l = ['recto', 'verso'].map(k => k === CTR.side ? CTR.img : (CTR.faces[k] || {}).img).filter(Boolean); return l.includes(img) ? l : [img]; } catch (er) { return [img]; } })();
    // Un même coin ou morceau de bord précisé au recto et au verso ne compte qu'une fois (22/12/2026, jumeaux)
    const nDef = (() => { const compte = it => it.e && ((it.e.v === 'ok' && tagsDe(it.e).length) || it.e.v === 'add');
      try { const fx = typeof ctrIaFaces === 'function' ? ctrIaFaces(true).filter(x => imgsCarte.includes(x.img)) : []; if (fx.length) { const its = tous(fx), d = jumeaux(its.filter(compte)); return its.filter(it => compte(it) && !d.has(it.n)).length; } } catch (er) { }
      return imgsCarte.reduce((a, im) => { const cc = lire(im); return a + Object.values(cc.z).filter(e => e && e.v === 'ok' && tagsDe(e).length).length + cc.add.length; }, 0); })(); // un simple « Oui » (ou « Tout confirmer ») ne compte pas : l'analyse en tenait déjà compte
    if (vide(c) && nDef < 4) return j;
    /* Un défaut retiré parmi d'autres (31/12/2026) : la face est relue sans lui (CallItIA.sansDefauts), donc notes, phrases et état
       suivent ; sinon ne comptent que les parties entièrement retirées, plus bas. La note qui remonte s'arrête à 9. */
    const Z = Array.isArray(j.zones) ? j.zones : [], ote = Z.filter((z, i) => z && (c.z[i] || {}).v === 'no');
    const refait = ote.length && window.CallItIA && CallItIA.sansDefauts ? CallItIA.sansDefauts(j, face, ote) : null;
    if (refait) {
      const hi = Math.max(...refait.psa), max = Math.max(9, ...(Array.isArray(lu.psa) ? lu.psa.map(Number) : [])); if (hi > max) refait.psa = [max - 1, max];
      // Les défauts gardent leur rang (les corrections y sont attachées) ; ceux qui restent prennent leur phrase à jour (« plusieurs plis » → « pli léger »)
      const zones = Z.map((z, i) => { const n = z && (c.z[i] || {}).v !== 'no' && refait.zones.find(q => q.critere === z.critere && q.type === z.type && Math.hypot(q.x - z.x, q.y - z.y) < 0.1); return n ? Object.assign({}, z, { quoi: n.quoi }, n.un ? { un: true } : {}) : z; });
      j = Object.assign({}, lu, refait, { zones }); if (!refait.mk) delete j.mk;
    }
    const o = JSON.parse(JSON.stringify(j)), marks = {};
    o.notes = Object.assign({}, o.notes);
    ['coins', 'bords', 'surface'].forEach(k => {
      const idx = Z.map((z, i) => z && z.critere === k ? i : -1).filter(i => i >= 0);
      if (!idx.length || !idx.every(i => (c.z[i] || {}).v === 'no') || c.add.some(a => a.k === k)) return;
      if (k === 'surface') { o.surface_niveau = 'parfaite'; o.plis = 'aucun'; o.taches = 'aucune'; o.degats = 'aucun'; delete o.mk; } else o[k + '_niveau'] = 'parfaits';
      o.notes[k] = 5; marks[k] = { t: 'retire' };
    });
    const applique = (tag, k, autre, it) => {
      const d = DEFK[tag]; if (!d || !k) return;
      const nv = it && nivDe(tag, k), lv = nv && nv[it] ? nv[it] : !d[3] ? AUTRE[k] : d[3]; let pire = false;
      Object.entries(lv || {}).forEach(([kk, v]) => { if (capDe(kk, v, face) < capDe(kk, S2(o[kk]), face)) { o[kk] = v; pire = true; } });
      // Note sur 5 cohérente avec le plafond PSA du défaut (30/11/2026 : une tache au recto donnait PSA 3 mais « Surface 3/5 »)
      const cap = Math.min(10, ...Object.entries(lv || {}).map(([kk, v]) => capDe(kk, v, face))), sur5 = cap >= 9 ? 5 : cap >= 7 ? 4 : cap >= 5 ? 3 : cap >= 3 ? 2 : 1;
      if (pire || tag === 'autre') { o.notes[k] = Math.min(+o.notes[k] || 5, nv && nv[it] ? sur5 : Math.min(d[4], sur5)); marks[k] = { t: 'ajoute', tag, autre }; }
    };
    Z.forEach((z, i) => { const e = c.z[i]; if (z && e && e.v === 'ok') tagsDe(e).forEach(t => applique(t, CRIT[e.k] ? e.k : z.critere, e.autre, e.int)); });
    c.add.forEach(a => applique(a.tag, a.k, a.autre, a.int));
    // Repère déplacé par le propriétaire (30/11/2026) : le défaut garde sa phrase, à sa nouvelle place (« deplace » : signalé)
    o.zones = (j.zones || []).map((z, i) => { const mv = (c.z[i] || {}).mv; const kk = (c.z[i] || {}).k; return z ? Object.assign({}, z, mv ? { x: mv.x, y: mv.y, deplace: true } : {}, CRIT[kk] && kk !== z.critere ? { critere: kk, autrePartie: true } : {}) : z; }).filter((z, i) => (c.z[i] || {}).v !== 'no').concat(c.add.map(a => ({ critere: a.k, x: a.x, y: a.y, taille: 6 })));
    const c0 = capOf(j, face), c1 = capOf(o, face);
    if (c1.cap !== c0.cap && Array.isArray(j.psa) && j.psa.length === 2) {
      const b = Math.max(+j.psa[0], +j.psa[1]), hi = c1.cap < c0.cap ? Math.min(b, c1.cap) : Math.max(b, Math.min(c1.cap, 9));
      o.psa = [Math.max(1, hi - 1), hi];
    }
    o.plafond = c1;
    // Il ne reste qu'un petit point blanc sur un bord du dos : « 8 à 9 » (CallItPSA.unPointDos). Nommé autrement par la personne (bord blanchi…) : non
    if (window.CallItPSA && CallItPSA.unPointDos) CallItPSA.unPointDos(o, face, { ok: !Z.some((z, i) => { const e = c.z[i]; return z && z.critere === 'bords' && e && e.v === 'ok' && tagsDe(e).some(t => t !== 'points_blancs'); }) });
    // Beaucoup de défauts confirmés ou ajoutés sur la carte, recto et verso ensemble (choix du 30/11/2026 : « elle devrait avoir encore moins ») :
    // -1 dès 4, -2 dès 8, comme PSA qui baisse la note quand les petits défauts s'accumulent. Jamais sous 1.
    const moins = nDef >= 8 ? 2 : nDef >= 4 ? 1 : 0;
    if (moins && Array.isArray(o.psa) && o.psa.length === 2) { const hi = Math.max(1, Math.max(+o.psa[0], +o.psa[1]) - moins); o.psa = [Math.max(1, hi - 1), hi]; o.nombre = { n: nDef, moins }; if (hi < c1.cap) o.plafond = { k: 'nombre', cap: hi }; }
    // Un pli ajouté : au mieux PL, comme l'analyse.
    if (S2(o.plis) && !['aucun', 'doute'].includes(S2(o.plis)) && S2(j.plis) !== S2(o.plis) && ['MT', 'NM', 'EX', 'GD', 'LP'].includes(S2(o.etat))) o.etat = 'PL';
    // Une partie retirée sans relecture : l'état lu par l'analyse ne tient plus, il se déduit des notes corrigées (ctrEtat d'app/analyse.js)
    if (!refait && Object.values(marks).some(m => m.t === 'retire')) delete o.etat;
    // Textes des lignes corrigées (écran et image partagée)
    o.courts = Object.assign({}, o.courts);
    Object.entries(marks).forEach(([k, m]) => {
      LANGS.forEach(l => { const t = ligne(m, l); o.courts[l] = Object.assign({}, o.courts[l], { [k]: t }); if (l === 'fr') o[k] = t; });
    });
    o.corr = marks;
    return o;
  }
  // Ce que le propriétaire a fait sur les photos de l'analyse : { retires, confirmes, ajoutes } (0 partout : rien)
  function resume(imgs) {
    const r = { retires: 0, confirmes: 0, ajoutes: 0, deplaces: 0 };
    imgs.forEach(img => { const c = lire(img); Object.values(c.z).forEach(e => { if (e.v === 'no') r.retires++; else if (e.v === 'ok') r.confirmes++; if (e.mv && e.v !== 'no') r.deplaces++; }); r.ajoutes += c.add.length; });
    r.n = r.retires + r.confirmes + r.ajoutes; return r;
  }

  // Tous les défauts, recto puis verso : zones de l'analyse puis ajouts, numérotés à la suite (mêmes numéros dans
  // « Vérifier les défauts » et sur la carte de l'analyse)
  function tous(fx) {
    const out = []; let n = 0;
    fx.forEach(({ j, face: f, img }) => {
      const c = lire(img);
      (Array.isArray(j.zones) ? j.zones : []).forEach((z, i) => { if (z && CRIT[z.critere] && isFinite(+z.x) && isFinite(+z.y)) { const e = c.z[i] || null, mv = e && e.mv; out.push({ n: ++n, f, img, j, i, ty: z.type || '', k: z.critere, x: mv ? mv.x : +z.x, y: mv ? mv.y : +z.y, t: Math.max(5, Math.min(20, +z.taille || 6)), e }); } });
      c.add.forEach((a, ai) => out.push({ n: ++n, f, img, j, ai, k: a.k, x: a.x, y: a.y, t: 6, e: { v: 'add', tag: a.tag, autre: a.autre } }));
    });
    // Rangés comme dans le compte rendu et sur une annonce (29/12/2026) : Coins, Bords, Surface ; recto d'abord, puis de haut en bas
    const CR = ['coins', 'bords', 'surface'];
    const o0 = it => { const z = it.ai == null ? it.j.zones[it.i] : it; return [+z.x, +z.y]; }; // place d'origine : déplacer un repère ne change pas l'ordre ; n ne bouge jamais
    out.sort((a, b) => CR.indexOf(a.k) - CR.indexOf(b.k) || (a.f === b.f ? 0 : a.f === 'recto' ? -1 : 1) || o0(a)[1] - o0(b)[1] || o0(a)[0] - o0(b)[0]);
    /* Numéro affiché (nn), 22/12/2026 : « ça devrait pas reprendre le même numéro pour le 8 et le 13 ? » : le défaut du
       verso qui est le même endroit qu'un défaut du recto porte son numéro ; les autres se suivent. n reste le repère interne.
       31/12/2026 (« les numéros, il en manque plein ») : les défauts retirés passent après, ceux qui restent se suivent sans trou. */
    try { const d = jumeaux(out), par = {}; let m = 0; const non = it => !VIS && it.e && it.e.v === 'no', G = [...out.filter(it => !non(it)), ...out.filter(non)]; G.forEach(it => { if (!d.has(it.n)) par[it.n] = it.nn = ++m; }); out.forEach(it => { if (d.has(it.n)) it.nn = par[d.get(it.n)] || ++m; }); if (VIS) { let h = 0; out.forEach(it => { if (it.ai == null) h = Math.max(h, it.nn = +it.j.zones[it.i].num || it.nn); }); out.forEach(it => { if (it.ai != null) it.nn = ++h; }); } } catch (er) { out.forEach(it => { it.nn = it.n; }); }
    return out;
  }

  // Le numéro d'un défaut de l'analyse, le même que sur la carte et dans « Vérifier les défauts »
  const numero = (img, k, x, y) => { const it = tous(ctrIaFaces(true)).find(t => t.img === img && t.k === k && Math.abs(t.x - x) < .06 && Math.abs(t.y - y) < .06); return it ? it.nn : null; };

  // ---------- Écran « Défauts repérés » ----------
  const Fx = (k, ...a) => typeof F === 'function' ? F(k, ...a) : k;
  const ou = (x, y, b, F = Fx) => { // position lisible dans la carte : « en haut à gauche »…
    const px = b ? (x - b[0]) / b[2] : x / 100, py = b ? (y - b[1]) / b[3] : y / 100;
    const v = py < 0.33 ? 'haut' : py > 0.67 ? 'bas' : 'milieu', h = px < 0.33 ? 'gauche' : px > 0.67 ? 'droite' : 'centre';
    return F({ 'haut-gauche': 'en haut à gauche', 'haut-centre': 'en haut', 'haut-droite': 'en haut à droite', 'milieu-gauche': 'à gauche', 'milieu-centre': 'au centre', 'milieu-droite': 'à droite', 'bas-gauche': 'en bas à gauche', 'bas-centre': 'en bas', 'bas-droite': 'en bas à droite' }[v + '-' + h]);
  };
  const facesL = () => { const o = {}; for (const k of ['recto', 'verso']) { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img) o[f.img] = f.L; } return o; };
  // Cadre de la carte dans la photo (contours validés, avec une petite marge), en % : [x, y, largeur, hauteur]
  const boite = L => Array.isArray(L) && L.length === 8 && L[3] - L[0] > 10 && L[7] - L[4] > 10
    ? (() => { const m = 1.5, x0 = Math.max(0, L[0] - m), y0 = Math.max(0, L[4] - m), x1 = Math.min(100, L[3] + m), y1 = Math.min(100, L[7] + m); return [x0, y0, x1 - x0, y1 - y0]; })() : [0, 0, 100, 100];
  /* Le même endroit vu des deux côtés (22/12/2026, Raichu : « le 2 et le 4, le 8 et le 13 sont les mêmes défauts »,
     puis « oui fais-le ») : un coin ou un morceau de bord abîmé se voit au recto ET au verso, en miroir (le haut gauche du recto
     est le haut droit du verso). Renvoie les numéros des défauts du verso qui ont leur jumeau au recto : même partie (coins ou
     bords), même place dans la carte une fois le verso retourné, à 15 % près. En surface, seul un pli est apparié avec un pli
     (« une pliure se verra des deux côtés », « une rayure d'un côté et un point blanc de l'autre, ce sont pas les
     mêmes ») : rayures, taches et usure n'existent que sur leur face. Chaque défaut du recto ne sert qu'une fois.
     Retiré des deux côtés : toujours un seul défaut ; retiré d'un seul côté : plus de jumeau. */
  function jumeaux(its) {
    const LL = facesL(), rel = it => { const b = boite(LL[it.img]); return [(it.x - b[0]) / b[2], (it.y - b[1]) / b[3]]; };
    const lie = it => (it.k === 'coins' || it.k === 'bords' || (it.k === 'surface' && it.ty === 'pli')) , non = it => !!(it.e && it.e.v === 'no'), R = its.filter(it => it.f === 'recto' && lie(it)), pris = new Set(), out = new Map();
    its.filter(it => it.f === 'verso' && lie(it)).forEach(v => { const [vx, vy] = rel(v);
      const m = R.filter(r => r.k === v.k && non(r) === non(v) && !pris.has(r.n)).map(r => { const [rx, ry] = rel(r); return { r, d: Math.max(Math.abs(1 - vx - rx), Math.abs(vy - ry)) }; }).filter(o => o.d <= 0.15).sort((a, b) => a.d - b.d)[0];
      if (m) { pris.add(m.r.n); out.set(v.n, m.r.n); } });
    return out;
  }
  // Combien d'endroits abîmés, et combien se voient des deux côtés (écran de fin d'analyse) ; k : seulement les coins, les bords ou la surface
  const comptes = (fx, k) => { const its = tous(fx).filter(it => (!k || it.k === k) && !(it.e && it.e.v === 'no')), d = jumeaux(its); return { n: its.length - d.size, doubles: d.size }; };
  // La marge de boite(), côté par côté, en % du cadre affiché : haut, droite, bas, gauche. Sert à couper pile au bord de la carte
  const marges = (L, b) => !Array.isArray(L) || (b[2] >= 100 && b[3] >= 100) ? [0, 0, 0, 0] : [(L[4] - b[1]) / b[3], (b[0] + b[2] - L[3]) / b[2], (b[1] + b[3] - L[7]) / b[3], (L[0] - b[0]) / b[2]].map(v => Math.max(0, v * 100 + .2));
  const SEND = 'callit.corrEnvoi';
  const envoiOk = () => { try { return localStorage.getItem(SEND) === '1'; } catch (e) { return false; } };

  /* Écran « Vérifier les défauts » (v2, 29/11/2026, maquette apercus/defauts-verifier-v2, validée) :
     la grande carte sur sa nébuleuse (comme l'Analyse), un défaut à la fois avec son gros plan, une seule question
     « Sur ta carte, c'est un vrai défaut ? » (Oui / Non / passer), puis ce que c'était (facultatif), et un bilan à la fin
     avec « J'ai vu un défaut oublié ». Sur son propre écran, plus de « Corrigée par toi » : ses corrections se voient dans le
     bilan (et l'image partagée / le lien court les disent toujours aux autres). */
  function ouvrir(faceVoulue, nVoulu, opt) {
    const fx = opt && opt.fx || (typeof ctrIaFaces === 'function' ? ctrIaFaces(true) : []); if (!fx.length) return false; // opt.fx, opt.Ls, opt.carte : les photos d'un lien, sans toucher à l'analyse en cours
    const Ls = opt && opt.Ls || facesL(), tailles = {};
    let mode = 'q', cur = null, face = fx.some(x => x.face === faceVoulue) ? faceVoulue : fx[0].face, s = null, point = null, avant = null;
    const d = document.createElement('dialog'); d.className = 'ctr-dv dv2';
    // Tant que l'écran est ouvert, chaque défaut garde son numéro : en retirer un ne renumérote pas les autres sous le doigt
    const FIG = new Map(), fige = l => { if (VIS) return; const neuf = !FIG.size; let h = Math.max(0, ...FIG.values()); l.forEach(it => { const c = it.img + '|' + (it.ai != null ? '+' + it.ai : it.i); if (!FIG.has(c)) FIG.set(c, neuf ? it.nn : ++h); it.nn = FIG.get(c); }); };
    const K = opt && CRIT[opt.k] ? opt.k : '', items = () => { const l = tous(fx); fige(l); return K ? l.filter(it => it.k === K) : l; }; // opt.k : seulement les coins, les bords ou la surface
    /* L'image officielle à côté du gros plan (23/12/2026 : « avoir l'image officielle aussi quand on compare les défauts
       à côté ») : on voit tout de suite si le blanc signalé est imprimé sur toutes les cartes. Recto seulement, et rien quand la
       carte n'est pas reconnue ou n'a pas d'image. Sa langue est écrite quand ce n'est pas celle de la carte. */
    const kOff = opt && opt.fx ? opt.carte : typeof CTR !== 'undefined' ? CTR.key : '', cOff = kOff && typeof BYKEY !== 'undefined' ? BYKEY.get(kOff) : null;
    let offU = typeof refIA === 'function' ? refIA(cOff, 'recto') : null, offIm = null;
    /* Les fichiers officiels aux coins carrés (Pokémon jusqu'en 2019 environ) sont coupés dans la bordure : 1,3 mm de jaune au lieu
       de 2,5 (29 sets mesurés le 23/12/2026, cartes PSA 10 en photo pour la vraie largeur). On remet ces 1,2 mm en prolongeant la
       couleur du bord, sinon l'arrondi tombe trop à l'intérieur et l'endroit montré est décalé. Les fichiers déjà arrondis sont entiers. */
    const offEntiere = im => {
      const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas');
      try { c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(im, 2, 2, 1, 1, 0, 0, 1, 1); if (g.getImageData(0, 0, 1, 1).data[3] < 128) return im; } catch (e) { return im; } // pas lisible : laissée telle quelle
      // Prolongée depuis une copie 4 fois plus petite (pixels moyennés), sans les 4 derniers pixels : ni rayures ni point clair ajoutés
      const p = document.createElement('canvas'), w = p.width = W >> 2, h = p.height = H >> 2, q = p.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(im, 0, 0, w, h);
      const mx = Math.round(W * 1.2 / 60.6), my = Math.round(H * 1.2 / 85.6); c.width = W + 2 * mx; c.height = H + 2 * my; const g = c.getContext('2d');
      const X = [[1, 1, 0, mx + 4], [1, w - 2, mx + 4, W - 8], [w - 2, 1, W + mx - 4, mx + 4]], Y = [[1, 1, 0, my + 4], [1, h - 2, my + 4, H - 8], [h - 2, 1, H + my - 4, my + 4]];
      for (const [sx, sw, dx, dw] of X) for (const [sy, sh, dy, dh] of Y) g.drawImage(p, sx, sy, sw, sh, dx, dy, dw, dh);
      g.drawImage(im, 4, 4, W - 8, H - 8, mx + 4, my + 4, W - 8, H - 8);
      return c;
    };
    if (offU) {
      const charge = cors => { const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.onload = () => { offIm = offEntiere(im); if (d.isConnected && mode === 'q') zoomDraw(); };
        im.onerror = () => { if (cors) { charge(false); return; } offU = null; if (d.isConnected && mode === 'q') dessine(); }; im.src = offU; };
      charge(true);
    }
    const avecOff = it => !!offU && it.f === 'recto' && Array.isArray(Ls[it.img]) && Ls[it.img].length === 8;
    const vuesHtml = it => { const v = (cl, t) => `<button type="button" class="dv2-vue" data-dv="ici" aria-label="${esc(Fx('Zoomer'))}"><canvas class="dv2-zoom${cl}" width="10" height="10"></canvas>${t ? `<span>${esc(t)}</span>` : ''}</button>`;
      return avecOff(it) ? `<div class="dv2-vues">${v('', Fx('Ta carte'))}${v(' off', Fx('Original'))}</div>` : v('', ''); };
    // Un défaut vu des deux côtés (01/01/2027 : « c'est écrit 2, 2, 3, 3 ») : un seul numéro, ses deux photos ensemble, l'avant d'abord
    const parNum = l => { const M = new Map(); l.forEach(it => { const c = VIS && VIS.avis ? 'n' + it.n : it.nn; M.has(c) ? M.get(c).push(it) : M.set(c, [it]); }); return [...M.values()]; };
    const aVoir = () => parNum(items().filter(it => it.ai == null)).flat();
    const nomUn = (e, t) => t === 'autre' ? S2(e.autre) || Fx('Autre') : Fx(e.v === 'no' ? PASK[t] : (DEFK[t] || [])[1] || '');
    const nomTag = e => !e || !e.tag ? '' : e.v === 'no' ? nomUn(e, e.tag) : e.tag === 'ia' && !tagsDe(e).length ? Fx('comme l’analyse') : tagsDe(e).map(t => nomUn(e, t)).filter(Boolean).join(', ');
    // Chaque repère a sa phrase (« quoi », depuis le 30/11/2026) : avant, il reprenait celle de la ligne entière
    // (Tyranocif 8n4zd : le n° 4, coin haut gauche du verso, affichait « bas droit écrasé »). Anciennes analyses : la ligne.
    // Le type du défaut vu par l'analyse, deviné sur son texte en français : il n'est pas reproposé sous « Sinon, c'est : »
    // (01/12/2026 : « C'est bien ça » et le même défaut dans les choix, ça porte à confusion)
    const iaTag = it => { const z = (Array.isArray(it.j.zones) ? it.j.zones : [])[it.i], q = z && z.quoi, t = (q && typeof q === 'object' ? S2(q.fr || '') : typeof q === 'string' ? S2(q) : '').toLowerCase(); if (!t) return '';
      if (/points? blancs?/.test(t)) return 'points_blancs';
      if (it.k === 'coins') return /abîm|abim|écras|ecras|corn|pli/.test(t) ? 'coin_abime' : /arrondi|émouss|emouss|usé|use\b|effiloch/.test(t) ? 'coin_arrondi' : /blanc|blanchi/.test(t) ? 'coin_blanchi' : '';
      if (it.k === 'bords') return /éclat|eclat|encoche|ébréch/.test(t) ? 'eclat' : /blanc|blanchi|usure/.test(t) ? 'bord_blanchi' : '';
      return /rayure|rayé|raye|trait/.test(t) ? 'rayure' : /pli/.test(t) ? 'pli' : /tache/.test(t) ? 'tache' : ''; };
    const quoi = it => { const z = (Array.isArray(it.j.zones) ? it.j.zones : [])[it.i], q = z && z.quoi; const t = q && typeof q === 'object' ? S2(q[UI] || q.fr || q.en) : typeof q === 'string' ? S2(q) : ''; return t ? t[0].toUpperCase() + t.slice(1) : ''; };
    const titre = it => it.ai != null ? nomTag(it.e) : quoi(it) || S2(((it.j.courts || {})[UI] || {})[it.k] || it.j[it.k]) || Fx(CRIT[it.k]);
    const note = () => { if (VIS) return { hi: null }; const N = ctrNote(); return { hi: N.hi, lo: N.lo }; };
    const noteHtml = () => { if (VIS) return ''; const N = note(); return `<div class="dv2-note">${Fx('Note maximale espérée')} <b>${N.hi}</b></div>`; };
    const carteHtml = () => {
      const f0 = fx.find(x => x.face === face), b = boite(Ls[f0.img]), sz = tailles[f0.img], ar = sz ? (b[2] * sz[0]) / (b[3] * sz[1]) : 63 / 88;
      const here = items().filter(it => it.f === face);
      const mk = it => { const on = cur && it.n === cur.n && mode !== 'bilan', v = it.e ? it.e.v : '';
        return `<button type="button" class="ctr-dv-mk dv2-mk${v ? ' ' + v : ''}${on ? ' cur' : ''}" data-dv="voir" data-n="${it.n}" style="left:${((it.x - b[0]) / b[2] * 100).toFixed(2)}%;top:${((it.y - b[1]) / b[3] * 100).toFixed(2)}%" aria-label="${esc(Fx('Défaut n° {0}', it.nn))}">${it.nn}</button>`; };
      if (!sz) { const im = new Image(); im.onload = () => { tailles[f0.img] = [im.naturalWidth, im.naturalHeight]; if (d.isConnected) dessine(); }; im.src = f0.img; }
      return `<div class="ctr-dv-card dv2-card${mode === 'ajout' || mode === 'deplace' ? ' ajout' : ''}" style="--ar:${ar.toFixed(4)};aspect-ratio:${ar.toFixed(4)};--mg:${marges(Ls[f0.img], b).map(v => v.toFixed(2) + '%').join(' ')}"><span class="ctr-dv-clip"><img src="${esc(fines[face] || ctrSrc(f0.img))}" alt="" style="width:${(10000 / b[2]).toFixed(2)}%;height:${(10000 / b[3]).toFixed(2)}%;left:${(-b[0] / b[2] * 100).toFixed(2)}%;top:${(-b[1] / b[3] * 100).toFixed(2)}%"></span>${here.map(mk).join('')}${point && point.f === face ? `<span class="ctr-dv-mk dv2-mk add cur" style="left:${((point.x - b[0]) / b[2] * 100).toFixed(2)}%;top:${((point.y - b[1]) / b[3] * 100).toFixed(2)}%">+</span>` : ''}</div>`;
    };
    // D'abord la partie (Coins, Bords, Surface), puis les défauts de cette partie (demande du 30/11/2026)
    const PAR = { coins: ['coin_blanchi', 'coin_arrondi', 'coin_abime', 'points_blancs', 'autre'], bords: ['bord_blanchi', 'eclat', 'points_blancs', 'autre'], surface: ['rayure', 'pli', 'tache', 'points_blancs', 'autre'] };
    const partieHtml = () => `<div class="row chips ctr-dv-chips" style="flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center"><span class="small">${Fx('Partie :')}</span>${['coins', 'bords', 'surface'].map(k => `<button type="button" class="chip${s.k === k ? ' on' : ''}" data-dv="crit" data-v="${k}">${Fx(CRIT[k])}</button>`).join('')}</div>`;
    const defPartie = () => DEF.filter(x => (PAR[s.k] || []).includes(x[0])).map(x => [x[0], x[1]]);
    const intHtml = () => { const t = Array.isArray(s.tags) ? s.tags : s.tag ? [s.tag] : []; if (!t.some(x => nivDe(x, s.k))) return '';
      return `<div class="row chips ctr-dv-chips" style="flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center"><span class="small">${Fx('Intensité :')}</span>${[['l', 'Léger'], ['n', 'Net'], ['g', 'Grave']].map(([v, l]) => `<button type="button" class="chip${s.int === v ? ' on' : ''}" data-dv="int" data-v="${v}">${Fx(l)}</button>`).join('')}</div>`; };
    // « Tout confirmer » (accord du 30/11/2026) : avec beaucoup de défauts, tous ceux pas encore vérifiés deviennent
    // « confirmés » d'un coup (sans type ni intensité : la note de l'analyse ne change pas, seul le nombre peut la baisser)
    const restants = () => aVoir().filter(it => !it.e);
    const chipOn = (side, code) => s && s.side === side && (Array.isArray(s.tags) ? s.tags.includes(code) : s.tag === code);
    const chips = (lst, side) => lst.map(([code, lab]) => `<button type="button" class="chip${chipOn(side, code) ? ' on' : ''}" data-dv="tag" data-side="${side}" data-v="${code}">${Fx(lab)}</button>`).join('');
    const envoiHtml = () => VIS ? '' : `<label class="row small ctr-dv-envoi"><input type="checkbox" data-dv="envoi"${s.envoi ? ' checked' : ''}> <span>${Fx('Envoyer ce gros plan à CallIt! pour apprendre à mieux reconnaître les défauts')}</span></label>`;
    const autreHtml = () => s.tag === 'autre' || (s.tags || []).includes('autre') ? `<input class="fld" data-dv="autre" maxlength="60" placeholder="${esc(Fx('Précise (ex. : trace de colle)'))}" value="${esc(s.autre || '')}">` : '';
    const suivantTxt = () => { const rest = aVoir().filter(it => !it.e && (!cur || it.n !== cur.n)); return Fx(rest.length ? 'Défaut suivant' : 'Voir le bilan'); };
    // Défaut pointé par les visiteurs d'un lien (01/01/2027) : combien le voient, puis le suivant ou la sortie
    const vuPar = it => { const z = it.j.zones[it.i]; return (z.oui > 1 ? Fx('{0} personnes le voient', z.oui) : Fx('1 personne le voit')) + (z.non ? ` · ✕ ${z.non}` : ''); };
    const montres = new Set(), apres = () => { const L = aVoir(), i = L.findIndex(it => it.n === cur.n); return [...L.slice(i + 1), ...L.slice(0, i)].find(it => !montres.has(it.n)); }; // ouvert au milieu de la liste : ceux d'avant viennent à la fin
    const feuille = () => {
      if (mode === 'q' && VIS && VIS.avis) montres.add(cur.n);
      if (mode === 'q') return `<div class="dv2-row">${vuesHtml(cur)}<p class="dv2-ia">${VIS && VIS.avis ? vuPar(cur) : Fx('L’analyse a vu :')}<b>${esc(titre(cur))}</b>${esc(Fx(CRIT[cur.k]))} · ${esc(ou(cur.x, cur.y, boite(Ls[cur.img])))} · ${Fx(cur.f === 'recto' ? 'avant' : 'arrière')}</p></div>
        ${VIS && VIS.avis ? `<button type="button" class="btn primary dv2-next" data-dv="${apres() ? 'passer' : 'fermer'}">${Fx(apres() ? 'Défaut suivant' : 'Fermer')}</button>` : VIS && VIS.lecture ? `<button type="button" class="btn primary dv2-next" data-dv="passer">${suivantTxt()}</button>` : `<p class="dv2-q">${Fx(VIS ? 'C’est un vrai défaut ?' : 'Sur ta carte, c’est un vrai défaut ?')}</p>
        <div class="dv2-two"><button type="button" class="btn dv2-oui" data-dv="oui">${Fx('Oui')}<small>${Fx('c’est abîmé')}</small></button><button type="button" class="btn primary dv2-non" data-dv="non">${Fx('Non')}<small>${Fx('la carte est propre ici')}</small></button></div>
        <div class="dv2-liens"><button type="button" class="linkbtn dv2-skip" data-dv="preciser">${Fx('Préciser')}</button>${VIS ? '' : `<button type="button" class="linkbtn dv2-skip" data-dv="deplacer">${Fx('Déplacer le repère')}</button>`}<button type="button" class="linkbtn dv2-skip" data-dv="passer">${Fx('Passer')}</button></div>`}`;
      if (mode === 'deplace') return `<p class="dv2-q">${Fx('Touche la carte là où est vraiment ce défaut')}</p><p class="small">${Fx('Il sera marqué « déplacé par toi », la place donnée par l’analyse reste dans ses données.')}</p><button type="button" class="btn dv2-next" data-dv="annuledep">${Fx('Annuler')}</button>`;
      if (mode === 'type') { const N = note(), non = s.side === 'no';
        return `<span class="dv2-ok${non ? '' : ' ko'}">${non ? `${avant != null && N.hi > avant ? Fx('Retiré · la note passe à {0}', N.hi) : Fx('Retiré')}` : Fx('Confirmé')}</span>
        <p class="dv2-q">${Fx(non ? 'C’était quoi ?' : 'C’est quoi ?')} <span class="small">${Fx(non ? '(facultatif)' : '(facultatif, plusieurs choix possibles)')}</span></p>
        ${non ? '' : partieHtml()}
        ${non ? `<div class="chips ctr-dv-chips">${chips(PAS, 'no')}</div>` : s.k === cur.k ? `<button type="button" class="btn dv2-iaok${chipOn('ok', 'ia') ? ' on' : ''}" data-dv="tag" data-side="ok" data-v="ia" aria-pressed="${chipOn('ok', 'ia')}">✓ ${esc(Fx('C’est bien ça : {0}', titre(cur)))}</button><p class="small dv2-sinon">${Fx('Sinon, c’est :')}</p><div class="chips ctr-dv-chips">${chips(defPartie().filter(x => x[0] !== iaTag(cur)), 'ok')}</div>` : `<div class="chips ctr-dv-chips">${chips(defPartie(), 'ok')}</div>`}${non ? '' : intHtml()}${autreHtml()}${s.tag ? envoiHtml() : ''}
        ${non ? `<button type="button" class="linkbtn dv2-skip" data-dv="envrai">${Fx('En fait, c’est un vrai défaut')}</button>` : ''}
        <button type="button" class="btn primary dv2-next" data-dv="suivant">${suivantTxt()}</button>`; }
      if (mode === 'ajout') return `<p class="dv2-q">${Fx('Touche la carte là où est le défaut')}</p>${fx.length > 1 ? faceHtml() : ''}<button type="button" class="btn dv2-next" data-dv="bilan">${Fx('Annuler')}</button>`;
      if (mode === 'ajtype') return `<p class="dv2-q">${Fx('C’est quoi ?')}</p>${partieHtml()}<div class="chips ctr-dv-chips">${chips(defPartie(), 'ok')}</div>${intHtml()}${autreHtml()}${s.tag ? envoiHtml() : ''}
        <div class="dv2-two"><button type="button" class="btn" data-dv="bilan">${Fx('Annuler')}</button><button type="button" class="btn primary" data-dv="ajouter"${s.tag && s.k ? '' : ' disabled'}>${Fx('Ajouter')}</button></div>`;
      // Planche (29/12/2026) : les boutons ; les gros plans sont dans grilleHtml()
      if (VIS && VIS.lecture) return `<div class="dv2-fin">${finHtml().replace('class="btn primary"', 'class="btn primary dv2-next"')}</div>${aVoir().length ? `<button type="button" class="linkbtn dv2-skip" data-dv="unpar">${Fx('Les voir un par un')}</button>` : ''}`;
      return `${aVoir().length ? `<p class="dv2-q">${Fx('Retire ce qui n’est pas un défaut')}</p>` : items().length ? '' : `<p class="dv2-q">${Fx('Aucun défaut repéré par l’analyse')}</p>`}
        <div class="dv2-two dv2-fin"><button type="button" class="btn" data-dv="ajout">${Fx('+ Défaut oublié')}</button>${finHtml()}</div>
        ${aVoir().length ? `<button type="button" class="linkbtn dv2-skip" data-dv="unpar">${Fx('Les voir un par un')}</button>` : ''}`;
    };
    /* Planche des gros plans (29/12/2026 : « c'est super long de cliquer, valider, sélectionner ») : tous les défauts
       d'un coup d'œil, on touche seulement ceux qui n'en sont pas, puis « Valider » confirme les autres. 16 défauts : quelques
       touchers au lieu de 32. Toucher un gros plan (ou « Les voir un par un ») ouvre le défaut sur la carte, avec zoom, original,
       « Préciser » et « Déplacer le repère ». Elle remplace aussi l'ancienne liste de fin. */
    /* 29/12/2026 au soir : « le vert, c'est la couleur des trucs bien, validés », « appuie sur moins, sur le défaut, et ça
       l'enlève », puis « le griser une fois qu'on appuie sur moins, ça évite d'avoir à bouger les trucs » : chaque gros plan a son
       « − » ; le défaut retiré reste à sa place, en gris, avec un « + » pour le remettre. Toucher le gros plan l'ouvre sur la carte. */
    const estNon = it => !!(it.e && it.e.v === 'no');
    const tSous = it => it.e && it.e.mv && it.e.v !== 'no' ? Fx('déplacé par toi') : estNon(it) ? Fx('Retiré') : it.ai != null ? Fx('Ajouté par toi') : fx.length > 1 ? Fx(it.f === 'verso' ? 'Arrière' : 'Avant') : '';
    /* Une étape par partie (29/12/2026 : « pas forcément intuitif qu'il faut faire défiler […] section par section, qu'on
       guide un peu plus ») : Coins, puis Bords, puis Surface. Chaque écran ne montre que les gros plans de sa partie ; le bouton vert
       mène à la partie suivante, puis valide. Les onglets du haut disent où on en est. Une partie sans défaut est sautée. */
    const parts = () => K ? [K] : ['coins', 'bords', 'surface'].filter(k => items().some(it => it.k === k));
    let part = '';
    const partOk = () => { const P = parts(); if (!P.includes(part)) part = P[0] || ''; return P; };
    const finHtml = () => { const P = partOk(), nx = P[P.indexOf(part) + 1]; return nx ? `<button type="button" class="btn primary" data-dv="psuiv">${Fx('Suivant : {0}', Fx(CRIT[nx]))}</button>` : `<button type="button" class="btn primary" data-dv="fermer">${validerTxt()}</button>`; };
    const ongHtml = () => { const P = partOk(), L = items(); return P.length > 1 ? `<div class="dv2-ong" role="tablist">${P.map(k => `<button type="button" role="tab" data-dv="part" data-v="${k}" aria-selected="${k === part}">${Fx(CRIT[k])}<span>${parNum(L.filter(it => it.k === k && !estNon(it))).length}</span></button>`).join('')}</div>` : ''; };
    const validerTxt = () => { if (VIS) return Fx(VIS.lecture ? 'Fermer' : 'Envoyer mon avis'); const n = parNum(items().filter(it => !estNon(it))).length; return n > 1 ? Fx('Valider {0} défauts', n) : n ? Fx('Valider 1 défaut') : Fx('Valider'); };
    const tmHtml = g => { if (VIS && VIS.lecture) return '<span class="dv2-tm" hidden></span>'; const non = g.every(estNon); return `<button type="button" class="dv2-tm" data-dv="${g.every(it => it.ai != null) ? 'annule' : 'bascule'}" data-n="${g[0].n}" aria-label="${esc(Fx(non ? 'Remettre ce défaut' : 'Retirer ce défaut'))}">${non ? '+' : '−'}</button>`; };
    // Vu des deux côtés : l'endroit en titre, puis ce que montre chaque face ; une face retirée à part reste en gris, sans sa ligne
    const coupe = it => { const t = titre(it), i = t.search(/ ?: /); return i > 0 ? [t.slice(0, i), t.slice(i).replace(/^ ?: /, '')] : [t, '']; };
    const nomT = g => esc(g.length > 1 ? coupe(g[0])[0] : titre(g[0]));
    const sousT = g => g.length < 2 || g.every(estNon) ? esc(tSous(g[0])) : g.filter(it => !estNon(it)).map(it => { const s = it.ai != null || it.e && it.e.mv ? tSous(it) : ''; return `<span>${esc([Fx(it.f === 'verso' ? 'Arrière' : 'Avant'), it.ai != null ? '' : coupe(it)[1]].filter(Boolean).join(UI === 'fr' ? ' : ' : ': ') + (s ? ' · ' + s : ''))}</span>`; }).join('');
    const clT = g => 'dv2-t' + (g.length > 1 ? ' deux' : '') + (g.every(estNon) ? ' no' : g.length < 2 && g[0].e ? ' ' + g[0].e.v : '');
    const photoT = (it, n) => `<button type="button" class="dv2-tb${it.e ? ' ' + it.e.v : ''}" data-dv="${it.ai != null ? 'rien' : 'voir'}" data-n="${it.n}" aria-label="${esc(Fx('Défaut n° {0}', it.nn))}${n ? ' · ' + esc(Fx(it.f === 'verso' ? 'Arrière' : 'Avant')) : ''}"><canvas width="10" height="10"></canvas>${n ? '' : `<i>${it.nn}</i>`}</button>`;
    const tuile = g => `<div class="${clT(g)}" data-g="${g[0].n}"><div class="dv2-tw">${g.map(photoT).join('')}${tmHtml(g)}</div><b>${nomT(g)}</b><small>${sousT(g)}</small></div>`;
    const grilleHtml = () => { partOk(); const l = items().filter(it => it.k === part), G = parNum(l), d2 = G.some(g => g.length > 1); return `${ongHtml()}<div class="dv2-grille${d2 ? G.length <= 2 ? ' d2 d1' : ' d2' : l.length <= 4 ? ' g2' : ''}">${G.map(tuile).join('')}</div>`; }; // 4 gros plans ou moins : 2 par ligne, plus grands, l'écran est rempli
    const ims = {}; // une image chargée par photo, pour tous ses gros plans
    const grilleDraw = () => items().forEach(it => { const cv = d.querySelector(`.dv2-tb[data-n="${it.n}"] canvas`); if (!cv) return;
      const im = ims[it.img] || (ims[it.img] = Object.assign(new Image(), { src: it.img }));
      const go = () => { if (!cv.isConnected) return; const W = im.naturalWidth, H = im.naturalHeight, r = Math.max(0.05, it.t / 100 * 1.3) * W, S = 240, k = cv.closest('.d2 .dv2-t:not(.deux)') ? 2 : 1, x = it.x / 100 * W - k * r; cv.width = k * S; cv.height = S; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, k * S, S); g.drawImage(im, k > 1 ? Math.max(0, Math.min(W - 2 * k * r, x)) : x, it.y / 100 * H - r, 2 * k * r, 2 * r, 0, 0, k * S, S); }; // seul à côté de défauts à deux photos : une vue deux fois plus large, qui reste dans la photo
      if (im.complete && im.naturalWidth) go(); else im.addEventListener('load', go, { once: true }); });
    // Un « − » ou un « + » ne refait que ce qui change : le gros plan, la note et le bouton (pas d'image redessinée)
    const grilleMaj = () => { parNum(items()).forEach(g => { const t = d.querySelector(`.dv2-t[data-g="${g[0].n}"]`); if (!t) return; t.className = clT(g); g.forEach(it => { const b = t.querySelector(`.dv2-tb[data-n="${it.n}"]`); if (b) b.className = 'dv2-tb' + (it.e ? ' ' + it.e.v : ''); }); t.querySelector('.dv2-tm').outerHTML = tmHtml(g); t.querySelector('small').innerHTML = sousT(g); });
      const nt = d.querySelector('.dv2-note'); if (nt) nt.outerHTML = noteHtml(); const h = d.querySelector('.dv2-top .title'); if (h) h.textContent = titreEcran(); const bv = d.querySelector('[data-dv="fermer"]'); if (bv) bv.textContent = validerTxt(); const og = d.querySelector('.dv2-ong'); if (og) og.outerHTML = ongHtml(); };
    const faceHtml = () => `<div class="face dv2-face" role="group">${fx.map(x => `<button type="button" data-dv="face" data-v="${x.face}" aria-pressed="${x.face === face}">${Fx(x.face === 'recto' ? 'Avant' : 'Arrière')}</button>`).join('')}</div>`;
    const titreEcran = () => { const L = aVoir(); if (mode === 'q' || mode === 'type' || mode === 'deplace') { const G = parNum(L); return Fx('Défaut {0} sur {1}', G.findIndex(g => g.some(it => it.n === cur.n)) + 1, G.length); }
      return Fx(mode === 'bilan' ? (L.length && L.every(it => it.e) ? 'C’est vérifié' : 'Défauts') : 'Défaut oublié'); };
    const prog = () => { if (mode !== 'q' && mode !== 'type') return ''; return `<div class="dv2-prog">${parNum(aVoir()).map(g => `<i class="${g.every(it => it.e) ? (g.every(estNon) ? 'ok' : 'ko') : cur && g.some(it => it.n === cur.n) ? 'on' : ''}"></i>`).join('')}</div>`; };
    /* D'une étape à l'autre, la feuille du bas change de hauteur, donc la carte change de taille : elle glisse de son ancienne place
       à la nouvelle au lieu de sauter (22/12/2026) */
    const place = () => { const c = d.querySelector('.dv2-card'), r = c && c.getBoundingClientRect(); return r && r.width ? { f: face, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, clip: getComputedStyle(c.querySelector('.ctr-dv-clip')).clipPath } : null; };
    const glisseDe = p0 => {
      const sc = d.querySelector('.dv2-scene'), c = sc && sc.querySelector('.dv2-card'), p1 = place();
      if (!p0 || !p1 || p0.f !== face || !c.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (p0.clip !== p1.clip) c.querySelector('.ctr-dv-clip').animate([{ clipPath: p0.clip }, { clipPath: p1.clip }], { duration: 280, easing: 'cubic-bezier(.3,.7,.2,1)' });
      if (Math.abs(p0.x - p1.x) + Math.abs(p0.y - p1.y) + Math.abs(p0.w - p1.w) < 2) return;
      const r = sc.getBoundingClientRect(), k = p0.w / c.offsetWidth, o = { duration: 280, easing: 'cubic-bezier(.3,.7,.2,1)' };
      c.animate([{ transform: `translate(${(p0.x - r.left - r.width / 2).toFixed(1)}px,${(p0.y - r.top - r.height / 2).toFixed(1)}px) scale(${k.toFixed(4)})` }, { transform: c.style.transform || 'none' }], o);
      c.querySelectorAll('.dv2-mk').forEach(m => m.animate([{ transform: `scale(${(1 / k).toFixed(4)})` }, { transform: `scale(${(1 / Z.z).toFixed(4)})` }], o));
    };
    const dessine = () => { const p0 = place(); // la coquille (nébuleuse) est posée une fois, seul le contenu est refait
      let st = d.querySelector('.dv2-in');
      if (!st) {
        d.innerHTML = `<div class="dv2-in aa-stage"><div class="aa-bg" aria-hidden="true"></div><div class="dv2-body"></div></div>`; st = d.querySelector('.dv2-in');
        if (window.CallItAttente && CallItAttente.nebuleuse) CallItAttente.nebuleuse(st, st.querySelector('.aa-bg'), ctrSrc(fx[0].img), () => d.isConnected);
      }
      st.querySelector('.dv2-body').innerHTML = `<div class="dv2-top"><button type="button" class="dv2-back" data-dv="retour" aria-label="${esc(Fx('Retour'))}">←</button><h1 class="title">${titreEcran()}</h1>${mode === 'bilan' ? '' : `<div class="dv2-zz"><button type="button" data-dv="zm" aria-label="${esc(Fx('Dézoomer'))}">−</button><button type="button" data-dv="zp" aria-label="${esc(Fx('Zoomer'))}">+</button></div>`}</div>${prog()}
        ${mode === 'bilan' ? grilleHtml() : `<div class="dv2-scene">${carteHtml()}</div>`}${noteHtml()}
        <div class="dv2-sheet">${feuille()}</div>`;
      if (mode === 'bilan') { grilleDraw(); return; } zPose(); glisseDe(p0); if (mode === 'q') zoomDraw();
    };
    /* Zoom sur la carte (22/12/2026 : « faudrait pouvoir zoomer ici aussi, sinon je peux pas pointer des défauts ») :
       pincer, molette, double toucher ou boutons + / −, puis glisser pour se déplacer. La loupe de l'appui long ne suffisait pas :
       elle se ferme en lâchant, on ne pouvait donc rien désigner dessus. Z = grossissement et point de la carte (0 à 1) au centre
       de l'écran ; il survit aux changements de la feuille du bas, dont la hauteur varie. */
    const ZMAX = 12, Z = { z: 1, x: .5, y: .5 };
    // Photo d'un lien : sa version fine (app/lien-analyse.js, ctrFine) n'est demandée qu'au premier zoom sur cette face, et prend la place
    // de l'autre une fois le mouvement fini. Même cadrage : rien ne bouge. Lien d'avant le 01/01/2027 : il n'y en a pas, rien ne change.
    const fines = {}, finesVues = new Set();
    const fine = async () => {
      const f = face, code = VIS && VIS.code; if (!code || finesVues.has(f)) return; finesVues.add(f);
      const b = await fetch(`${SHARE_API}/a/${code}-fine-${f}.jpg`).then(r => r.ok ? r.blob() : null).catch(() => null); if (!b || !d.isConnected) return;
      const u = URL.createObjectURL(b), im = new Image(); im.src = u; const ok = await im.decode().then(() => true, () => false);
      while (ok && zA && d.isConnected) await new Promise(r => setTimeout(r, 60));
      if (!ok || !d.isConnected) { URL.revokeObjectURL(u); return; }
      fines[f] = u; const i = face === f && d.querySelector('.dv2-card .ctr-dv-clip img'); if (i) i.src = u;
    };
    d.addEventListener('close', () => Object.values(fines).forEach(u => URL.revokeObjectURL(u)));
    const zPose = doux => {
      const sc = d.querySelector('.dv2-scene'), c = sc && sc.querySelector('.dv2-card'); if (!c) return;
      const W = c.offsetWidth * Z.z, H = c.offsetHeight * Z.z, m = 40; // la marge laisse amener un coin de la carte loin du bord de l'écran
      const borne = (v, T, S) => { const l = Z.z > 1 && T ? Math.max(0, (T + 2 * m - S) / 2 / T) : 0; return Math.max(.5 - l, Math.min(.5 + l, v)); };
      if (W && H) { Z.x = borne(Z.x, W, sc.clientWidth); Z.y = borne(Z.y, H, sc.clientHeight); }
      sc.classList.toggle('doux', !!doux); sc.classList.toggle('zo', Z.z > 1); c.classList.toggle('zo', Z.z > 1);
      // Au repos, la carte seule, sans le fond de la photo (22/12/2026 : « c'est pas très beau ») ; la petite marge autour
      // revient pour zoomer ou désigner, car c'est là qu'on juge les bords et les coins
      c.classList.toggle('net', Z.z <= 1 && mode !== 'ajout' && mode !== 'deplace' && mode !== 'ajtype');
      c.style.setProperty('--z', Z.z.toFixed(4)); c.style.transform = Z.z > 1 ? `translate(${((.5 - Z.x) * W).toFixed(1)}px,${((.5 - Z.y) * H).toFixed(1)}px) scale(${Z.z.toFixed(4)})` : '';
      if (Z.z > 1.2) fine();
      d.querySelector('[data-dv="zp"]').disabled = Z.z >= ZMAX; d.querySelector('[data-dv="zm"]').disabled = Z.z <= 1;
    };
    // Grossit autour d'un point de l'écran : ce qui est sous le doigt ou la souris y reste
    const zVers = (z, px, py, doux) => {
      if (!doux) { zStop(); zCible(z, px, py); zPose(); return; }
      const a = { ...Z }; zCible(z, px, py); const b = { ...Z }; Object.assign(Z, a); zGlisse(b.z, b.z > 1 ? b.x : .5, b.z > 1 ? b.y : .5, 300);
    };
    const zCible = (z, px, py) => {
      const sc = d.querySelector('.dv2-scene'), c = sc && sc.querySelector('.dv2-card'); if (!c || !c.offsetWidth) return;
      const r = sc.getBoundingClientRect(), dx = px == null ? 0 : px - r.left - r.width / 2, dy = py == null ? 0 : py - r.top - r.height / 2;
      const cx = Z.x + dx / (c.offsetWidth * Z.z), cy = Z.y + dy / (c.offsetHeight * Z.z);
      Z.z = Math.max(1, Math.min(ZMAX, z)); if (Z.z < 1.03) Z.z = 1;
      Z.x = cx - dx / (c.offsetWidth * Z.z); Z.y = cy - dy / (c.offsetHeight * Z.z);
    };
    /* Le mouvement du zoom (01/01/2027 : « fais attention à l'animation pour la sensation ») : calculé image par image, la carte, le
       cercle et les numéros ensemble. Avec une transition CSS, chacun suivait sa propre courbe et les repères gonflaient en route.
       Le grossissement avance par multiplication (vitesse égale à l'œil) et la visée reste fixe pendant qu'on s'approche. */
    let zA = 0;
    const zStop = () => { cancelAnimationFrame(zA); zA = 0; };
    const zGlisse = (z, x, y, ms = 480) => {
      zStop(); const de = { ...Z }, t0 = performance.now(); z = Math.max(1, Math.min(ZMAX, z));
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(Z, { z, x, y }); zPose(); return; }
      const pas = t => {
        if (!d.isConnected) return;
        const p = Math.min(1, Math.max(0, (t - t0) / ms)), k = p < .5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2, zz = de.z * Math.pow(z / de.z, k);
        const u = Math.abs(z - de.z) < .01 ? k : (1 / de.z - 1 / zz) / (1 / de.z - 1 / z);
        Z.z = p === 1 ? z : zz; Z.x = de.x + (x - de.x) * u; Z.y = de.y + (y - de.y) * u; zPose(true);
        zA = p < 1 ? requestAnimationFrame(pas) : 0;
      };
      zA = requestAnimationFrame(pas);
    };
    // Toucher un défaut (sur la carte, son gros plan ou la liste) y amène la carte agrandie ; le toucher encore revient à la carte
    // entière (23/12/2026 : « si je clique sur le défaut […] ça devrait me faire zoomer sur cet endroit dans la carte »)
    // 01/01/2027 (« ne zoome pas assez dessus ») : assez près pour que le cercle remplisse l'écran ; un long défaut reste vu en entier
    const zSur = it => { const b = boite(Ls[it.img]), sc = d.querySelector('.dv2-scene'), c = sc && sc.querySelector('.dv2-card'); if (!c || !c.offsetWidth) return;
      const S = Math.min(sc.clientWidth, sc.clientHeight), large = it.t / 100 * 2.6 / b[2] * 100 * c.offsetWidth;
      zGlisse(Math.max(3, Math.min(8, .8 * S / 52, .9 * S / large)), (it.x - b[0]) / b[2], (it.y - b[1]) / b[3]); };
    const zBascule = it => { if (Z.z > 1.5) zGlisse(1, .5, .5); else zSur(it); };
    const zRaz = () => { zStop(); Z.z = 1; Z.x = Z.y = .5; };
    const doigts = new Map(); let bouge = 0, glisse = false, tape = null;
    const surScene = e => e.target.closest && e.target.closest('.dv2-scene');
    d.addEventListener('pointerdown', e => {
      if (e.isPrimary) { doigts.clear(); glisse = false; bouge = 0; }
      if (!surScene(e) || (e.pointerType === 'mouse' && e.button)) return;
      zStop(); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); if (doigts.size > 1) glisse = true;
    });
    d.addEventListener('pointermove', e => {
      const p = doigts.get(e.pointerId); if (!p) return;
      if (e.pointerType === 'mouse' && !e.buttons) { doigts.clear(); return; } // bouton lâché hors de la fenêtre
      const L = [...doigts.values()], milieu = () => [(L[0].x + L[1].x) / 2, (L[0].y + L[1].y) / 2], ecart = () => Math.hypot(L[0].x - L[1].x, L[0].y - L[1].y);
      const deux = L.length > 1, m0 = deux && milieu(), e0 = deux && ecart(), ax = p.x, ay = p.y;
      if (!deux && !glisse) { if (Z.z <= 1 || Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6) return; glisse = true; }
      p.x = e.clientX; p.y = e.clientY; bouge = performance.now();
      const c = d.querySelector('.dv2-card'); if (!c || !c.offsetWidth) return;
      const m1 = deux && milieu(), mx = deux ? m1[0] - m0[0] : p.x - ax, my = deux ? m1[1] - m0[1] : p.y - ay;
      Z.x -= mx / (c.offsetWidth * Z.z); Z.y -= my / (c.offsetHeight * Z.z);
      if (deux && e0 > 10) zVers(Z.z * ecart() / e0, m1[0], m1[1]); else zPose();
    });
    const leve = e => { if (doigts.delete(e.pointerId) && glisse) bouge = performance.now(); };
    d.addEventListener('pointerup', leve); d.addEventListener('pointercancel', leve);
    d.addEventListener('wheel', e => { if (!surScene(e)) return; e.preventDefault(); zVers(Z.z * Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY); }, { passive: false });
    /* Retour d'une étape (22/12/2026 : « t'as prévu des retours en arrière possible ? ») : la flèche quittait l'écran d'un
       coup. « C'est quoi ? » → toucher la carte (zoom gardé) → liste → sortie ; le Oui ou le Non déjà donné est gardé.
       Même chemin avec le retour d'Android et Échap. */
    const retour = () => {
      if (mode === 'ajtype') { point = null; s = null; mode = 'ajout'; dessine(); }
      else if (mode === 'deplace') { mode = 'q'; dessine(); }
      // La réponse donnée reste (revue du 23/12/2026 : l'écran disait « ✓ Retiré » et la flèche remettait le défaut sans le dire).
      // Revenu à la question, un autre toucher sur Oui ou Non la change.
      else if (mode === 'type') { const it = cur; cur = reprend(it.n); s = null; mode = 'q'; dessine(); }
      else if (VIS && VIS.avis) d.close();
      else if (mode === 'ajout' || mode === 'q') va(null);
      else { const P = partOk(), i = P.indexOf(part); if (i > 0) { part = P[i - 1]; dessine(); } else d.close(); } // planche : la partie d'avant, puis la sortie
    };
    d.addEventListener('cancel', e => { if (e.target === d && mode !== 'bilan') { e.preventDefault(); retour(); } });
    d.addEventListener('click', e => { // en premier : le clic qui suit un glissement ou un pincement ne désigne rien
      if (!surScene(e)) return;
      if (glisse && performance.now() - bouge < 400) { glisse = false; e.stopImmediatePropagation(); return; }
      if (mode === 'ajout' || mode === 'deplace' || mode === 'ajtype' || e.target.closest('[data-dv]') || !e.target.closest('.dv2-card')) return; // là, un toucher désigne le défaut
      const t = performance.now();
      if (tape && t - tape.t < 350 && Math.hypot(e.clientX - tape.x, e.clientY - tape.y) < 30) { tape = null; zVers(Z.z > 1 ? 1 : 3, e.clientX, e.clientY, true); } else tape = { t, x: e.clientX, y: e.clientY };
    });
    const zTaille = () => zPose(); window.addEventListener('resize', zTaille);
    const zoomDraw = () => {
      const cv = d.querySelector('.dv2-zoom'); if (!cv || !cur) return; const it = cur, im = new Image();
      im.onload = () => { const W = im.naturalWidth, H = im.naturalHeight, r = Math.max(0.05, it.t / 100 * 1.3) * W;
        const S = 184; cv.width = cv.height = S; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip(); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
        g.drawImage(im, it.x / 100 * W - r, it.y / 100 * H - r, 2 * r, 2 * r, 0, 0, S, S); g.restore(); };
      im.src = it.img;
      // Le même endroit sur l'officielle : même place et même grossissement, mesurés dans la carte (contours validés)
      const co = d.querySelector('.dv2-zoom.off'), L = Ls[it.img]; if (!co || !offIm) return;
      const S = 184, lw = L[3] - L[0], W = offIm.naturalWidth || offIm.width, H = offIm.naturalHeight || offIm.height, r = Math.max(5, it.t * 1.3) / lw * W, x = (it.x - L[0]) / lw * W, y = (it.y - L[4]) / (L[7] - L[4]) * H;
      co.width = co.height = S; const g = co.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(offIm, x - r, y - r, 2 * r, 2 * r, 0, 0, S, S);
      // Coins arrondis comme une vraie carte : 3,2 mm sur 63, mesuré sur 6 cartes gradées en photo et un vrai Dracaufeu. Le pochoir est dessiné 4 fois plus petit puis agrandi : bord doux, comme en photo.
      if (g.roundRect) { const p = document.createElement('canvas'), k = S / 4 / (2 * r); p.width = p.height = S / 4; const h = p.getContext('2d'); h.beginPath(); h.roundRect((r - x) * k, (r - y) * k, W * k, H * k, 3.2 / 63 * W * k); h.fill(); g.globalCompositeOperation = 'destination-in'; g.drawImage(p, 0, 0, S, S); }
      g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, S, S);
    };
    // Tout ce qui n'a pas été retiré est confirmé d'un coup (sans type ni intensité : la note de l'analyse ne change pas)
    const toutOk = () => { const parImg = {}; restants().forEach(it => (parImg[it.img] = parImg[it.img] || []).push(it.i));
      Object.entries(parImg).forEach(([img, is]) => change(img, c => { is.forEach(i => { if (!c.z[i]) c.z[i] = { v: 'ok' }; }); })); };
    const remis = new Map(); // planche : la réponse d'avant un retrait, remise par « + »
    const premier = () => aVoir().find(it => !it.e) || null;
    const va = (it, pres) => { if (!pres || !it || mode === 'bilan' || it.f !== face) zRaz(); if (it) part = it.k; else if (cur && mode !== 'bilan') part = cur.k; cur = it; if (it) { face = it.f; mode = 'q'; } else { mode = 'bilan'; } s = null; point = null; dessine(); if (pres && it) zSur(it); };
    const majAppli = () => { try { if (typeof render === 'function') render(); } catch (e) { /* l'écran se refera au prochain passage */ } };
    const change = (img, fn) => { const c = lire(img); fn(c); garder(img, c); majAppli(); };
    const reprend = n => items().find(x => x.n === n);
    const fini = () => { // garde l'étiquette choisie, envoie le gros plan si la case est cochée
      if (s && s.tag && cur && cur.i != null) { const autre = s.tag === 'autre' ? S2(s.autre).slice(0, 60) : '';
        const tags = s.side === 'ok' && Array.isArray(s.tags) && s.tags.length > 1 ? s.tags.slice(0, 4) : null;
        change(cur.img, c => { const mv = (c.z[cur.i] || {}).mv; c.z[cur.i] = { v: s.side, tag: s.tag, ...(tags ? { tags } : {}), ...(s.side === 'ok' && s.int ? { int: s.int } : {}), ...(s.side === 'ok' && s.k && s.k !== cur.k ? { k: s.k } : {}), ...(autre ? { autre } : {}), ...(mv && s.side === 'ok' ? { mv } : {}) }; });
        if (s.envoi) envoyer(s, cur, autre); }
    };
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-dv]');
      if (!b) { // carte touchée pour ajouter un défaut oublié
        const card = e.target.closest('.dv2-card'); if (!card || (mode !== 'ajout' && mode !== 'deplace' && mode !== 'ajtype')) return;
        if (mode === 'deplace' && cur) { // le repère va là où la personne touche ; c'est donc un vrai défaut (confirmé)
          const r0 = card.getBoundingClientRect(), b0 = boite(Ls[cur.img]), it = cur, mv = { x: Math.round((b0[0] + (e.clientX - r0.left) / r0.width * b0[2]) * 10) / 10, y: Math.round((b0[1] + (e.clientY - r0.top) / r0.height * b0[3]) * 10) / 10 };
          avant = note().hi; change(it.img, c => { const e0 = c.z[it.i] || {}; c.z[it.i] = Object.assign({}, e0, { v: 'ok', mv }); }); cur = reprend(it.n);
          s = { side: 'ok', tag: (cur.e || {}).tag || '', autre: (cur.e || {}).autre || '', k: it.k, envoi: envoiOk() }; mode = 'type'; dessine(); return;
        }
        const r = card.getBoundingClientRect(), f0 = fx.find(x => x.face === face), bx = boite(Ls[f0.img]);
        point = { f: face, img: f0.img, j: f0.j, x: bx[0] + (e.clientX - r.left) / r.width * bx[2], y: bx[1] + (e.clientY - r.top) / r.height * bx[3], t: 6, k: '' };
        // Partie devinée d'après l'endroit touché (30/11/2026 : avec « Autre », Ajouter restait gris sans rien dire) : près d'un coin,
        // coins ; près d'un bord, bords ; sinon surface. On peut toujours la changer avec « Sur : ».
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height, prx = Math.min(px, 1 - px) < 0.1, pry = Math.min(py, 1 - py) < 0.08;
        const kk = prx && pry ? 'coins' : prx || pry ? 'bords' : 'surface';
        if (mode === 'ajtype') { if (!s.tag) s.k = kk; dessine(); return; } // toucher ailleurs replace le repère, le choix déjà fait reste
        Z.x = px; Z.y = py; // la feuille grandit : l'endroit désigné reste visible
        mode = 'ajtype'; s = { side: 'ok', tag: '', autre: '', k: kk, envoi: envoiOk() }; dessine(); return;
      }
      const a = b.dataset.dv;
      if (a === 'zp' || a === 'zm') { zVers(a === 'zp' ? Z.z * 1.8 : Z.z / 1.8, null, null, true); return; }
      if (a === 'autre') return; // champ « Précise » : pas de nouveau dessin, il perdrait le clavier
      if (a === 'envoi') { s.envoi = b.checked; try { localStorage.setItem(SEND, b.checked ? '1' : '0'); } catch (er) { /* rien */ } return; }
      if (a === 'retour') { retour(); return; }
      if (a === 'rien') return;
      if (a === 'fermer') { if (mode === 'type') fini(); if (mode === 'bilan' && !(VIS && VIS.lecture)) toutOk(); if (VIS) VIS.fin = true; d.close(); return; }
      // Planche : « − » retire le défaut, « + » le remet comme il était
      if (a === 'bascule') { const g0 = parNum(items()).find(g => g.some(it => it.n === +b.dataset.n)); if (!g0) return; const g = g0.filter(it => it.ai == null), remet = g0.every(estNon), plus = g0.filter(it => it.ai != null);
        g.forEach(it => { const k = it.img + '|' + it.i; if (!remet && estNon(it)) return; // l'autre face déjà retirée à part : rien à refaire
          change(it.img, c => { const e0 = c.z[it.i]; if (remet) { if (remis.has(k)) c.z[it.i] = remis.get(k); else delete c.z[it.i]; remis.delete(k); } else { if (e0) remis.set(k, e0); c.z[it.i] = { v: 'no' }; } }); });
        if (plus.length) { plus.forEach(it => change(it.img, c => { c.add.splice(it.ai, 1); })); dessine(); } else grilleMaj(); return; }
      if (a === 'unpar') { const L = aVoir(); va(L.find(it => it.k === part && !it.e) || L.find(it => it.k === part) || premier() || L[0] || null); return; }
      if (a === 'part' || a === 'psuiv') { const P = partOk(); part = a === 'part' ? b.dataset.v : P[P.indexOf(part) + 1] || part; dessine(); return; }
      // Oui ou Non : un seul toucher, le défaut suivant arrive tout de suite (avant le 29/12/2026 : un 2e écran « C'est quoi ? » puis « Défaut suivant »)
      if (a === 'oui' || a === 'non') { const it = cur; change(it.img, c => { const e0 = c.z[it.i] || {}, mv = e0.mv; c.z[it.i] = a === 'oui' ? (e0.v === 'ok' ? e0 : { v: 'ok', ...(mv ? { mv } : {}) }) : { v: 'no' }; });
        const L = aVoir(), i = L.findIndex(x => x.n === it.n); va(L.slice(i + 1).find(x => !x.e) || L.find(x => !x.e) || null); return; }
      if (a === 'preciser' && cur) { avant = note().hi; const it = cur, non = !!(it.e && it.e.v === 'no'); if (!it.e) change(it.img, c => { c.z[it.i] = { v: 'ok' }; }); cur = reprend(it.n);
        s = { side: non ? 'no' : 'ok', tag: (cur.e || {}).tag || '', ...(tagsDe(cur.e).length ? { tags: (cur.e.tags || [cur.e.tag]).slice() } : {}), int: (cur.e || {}).int || '', autre: (cur.e || {}).autre || '', k: CRIT[(cur.e || {}).k] ? cur.e.k : it.k, envoi: envoiOk() }; mode = 'type'; dessine(); return; }
      if (a === 'deplacer' && cur) { mode = 'deplace'; dessine(); return; }
      if (a === 'annuledep') { mode = 'q'; dessine(); return; }
      if (a === 'passer' && VIS && VIS.avis) { va(apres() || null, true); return; }
      if (a === 'passer') { const L = aVoir().filter(it => !it.e), i = L.findIndex(it => it.n === cur.n); va(L[i + 1] || null); return; }
      if (a === 'tag' && mode === 'type' && b.dataset.side === 'ok') { const v = b.dataset.v; let t = Array.isArray(s.tags) ? s.tags.slice() : s.tag ? [s.tag] : [];
        t = t.includes(v) ? t.filter(x => x !== v) : v === 'ia' ? ['ia'] : t.filter(x => x !== 'ia').concat(v); s.tags = t; s.tag = t[0] || ''; s.side = 'ok'; dessine(); const inp = d.querySelector('[data-dv="autre"]'); if (inp && v === 'autre' && t.includes('autre')) inp.focus(); return; }
      if (a === 'envrai' && cur) { const it = cur; change(it.img, c => { const mv = (c.z[it.i] || {}).mv; c.z[it.i] = { v: 'ok', ...(mv ? { mv } : {}) }; }); cur = reprend(it.n); s = { side: 'ok', tag: '', tags: [], autre: '', k: it.k, envoi: s.envoi }; dessine(); return; }
      if (a === 'tag') { s.side = b.dataset.side; s.tag = s.tag === b.dataset.v ? '' : b.dataset.v;  dessine(); const inp = d.querySelector('[data-dv="autre"]'); if (inp && s.tag === 'autre') inp.focus(); return; }
      if (a === 'tout') { if (mode === 'type') fini(); toutOk(); va(null); return; }
      if (a === 'int') { s.int = s.int === b.dataset.v ? '' : b.dataset.v; dessine(); return; }
      if (a === 'crit') { s.k = b.dataset.v; const ok = t => t === 'ia' ? s.k === (cur || {}).k : (PAR[s.k] || []).includes(t); if (Array.isArray(s.tags)) s.tags = s.tags.filter(ok); if (s.tag && !ok(s.tag) && s.side === 'ok') s.tag = (s.tags || [])[0] || ''; dessine(); return; }
      if (a === 'suivant') { fini(); const nx = aVoir().find(it => !it.e && it.n !== cur.n); va(nx || null); return; }
      if (a === 'bilan') { va(null); return; }
      if (a === 'ajout') { mode = 'ajout'; point = null; cur = null; dessine(); return; }
      if (a === 'face') { zRaz(); face = b.dataset.v; dessine(); return; }
      if (a === 'ajouter' && VIS && [...VIS.rep.values()].reduce((n, c) => n + c.add.length, 0) >= 8) { toast(Fx('8 défauts au plus par personne.')); return; }
      if (a === 'ajouter' && point && s.tag && s.k) { const autre = s.tag === 'autre' ? S2(s.autre).slice(0, 60) : '', p = point;
        change(p.img, c => { c.add.push({ k: s.k, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, tag: s.tag, ...(autre ? { autre } : {}), ...(s.int ? { int: s.int } : {}) }); });
        if (s.envoi) envoyer(s, { ...p, k: s.k }, autre); part = s.k; cur = null; va(null); return; }
      if (a === 'ici' && cur) { zBascule(cur); return; }
      const it = reprend(+b.dataset.n);
      if (a === 'voir' && it && cur && it.n === cur.n && (mode === 'q' || mode === 'type')) { zBascule(cur); return; }
      if (a === 'annule' && it) { (it.ai != null ? parNum(items()).find(g => g.some(x => x.n === it.n)) : [it]).forEach(x => change(x.img, c => { if (x.ai != null) c.add.splice(x.ai, 1); else delete c.z[x.i]; })); dessine(); return; }
      if (a === 'voir' && it && it.ai == null && (mode === 'bilan' || mode === 'q')) { va(it, true); return; }
    });
    d.addEventListener('input', e => { if (e.target.dataset.dv === 'autre' && s) s.autre = e.target.value; });
    document.body.appendChild(d); d.addEventListener('close', () => { window.removeEventListener('resize', zTaille); d.remove(); if (VIS) VIS.sortie(VIS.fin); });
    va((nVoulu && items().find(it => it.n === +nVoulu)) || null); if (opt && opt.ajout) { mode = 'ajout'; cur = null; dessine(); } d.showModal(); // sans défaut désigné : la planche
    if (opt && opt.pres && cur) setTimeout(() => { if (d.open && cur && mode === 'q' && Z.z === 1) zSur(cur); }, 260); // la carte entière d'abord, puis on s'approche : on voit où est le défaut
    return true;
  }

  // Gros plan + étiquette envoyés à CallIt! (case cochée seulement), dans la table exemples_defauts (outils/supabase/
  // exemples_defauts.sql) : la zone de la carte, le mot choisi et ce que l'analyse avait lu. Rien de personnel : un numéro
  // d'appareil tiré au hasard (pour compter une voix par appareil), jamais le nom ni le navigateur. Envoi seul, pas de relecture.
  const CONSENT = '2026-11-29'; // version du texte de la case « Envoyer ce gros plan… » ; à changer si ce texte change
  const appareil = () => { try { let v = localStorage.getItem('callit.appareil'); if (!v || v.length < 8 || v.length > 64) { const a = new Uint8Array(12); crypto.getRandomValues(a); v = Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('callit.appareil', v); } return v; } catch (e) { return 'sans-stockage-' + Math.random().toString(36).slice(2, 12); } };
  const surCarte = (v, a, b) => b - a > 1 ? Math.max(0, Math.min(100, Math.round((v - a) / (b - a) * 1000) / 10)) : Math.max(0, Math.min(100, Math.round(v * 10) / 10));
  // Étiquettes ajoutées le 30/11/2026, pas encore dans la liste de la table (exemples_defauts.sql) : envoyées en « autre » + le mot
  const ETIQ_NOUV = { points_blancs: 'points blancs', coin_abime: 'coin abîmé', rien: 'rien' };
  async function envoyer(s, it, autre) {
    if (s.tag === 'ia') return; // « C'est bien ça » : rien de nouveau à apprendre
    try {
      const im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = it.img; });
      const W = im.naturalWidth, H = im.naturalHeight, half = Math.max(0.06, it.t / 100 * 1.4) * W, cx = it.x / 100 * W, cy = it.y / 100 * H;
      const cv = document.createElement('canvas'), k = Math.min(1, 320 / (2 * half)); cv.width = cv.height = Math.max(32, Math.round(2 * half * k));
      const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(im, cx - half, cy - half, 2 * half, 2 * half, 0, 0, cv.width, cv.height);
      let image = ''; for (const q of [0.85, 0.7, 0.5]) { image = cv.toDataURL('image/jpeg', q); if (image.length < 160000) break; }
      if (!image.startsWith('data:image/jpeg;base64,') || image.length >= 160000) return;
      const L = facesL()[it.img], j = it.j || {}, partie = it.k || s.k;
      const lu = { coins: S2(j.coins_niveau) || null, bords: S2(j.bords_niveau) || null, surface: S2(j.surface_niveau) || null, plis: S2(j.plis) || null };
      const r = (CTR.iaAll || {})[it.img] || {};
      const ligne = {
        appareil: appareil(), verdict: s.side === 'no' ? 'pas_defaut' : 'defaut', etiquette: ETIQ_NOUV[s.tag] ? 'autre' : s.tag, autre: ETIQ_NOUV[s.tag] || autre || null,
        source: it.i == null ? 'ajout' : 'analyse', partie: ['coins', 'bords', 'surface'].includes(partie) ? partie : null,
        face: it.f === 'verso' ? 'verso' : it.f === 'recto' ? 'recto' : null,
        x: Array.isArray(L) && L.length === 8 ? surCarte(it.x, L[0], L[3]) : surCarte(it.x, 0, 0),
        y: Array.isArray(L) && L.length === 8 ? surCarte(it.y, L[4], L[7]) : surCarte(it.y, 0, 0),
        lecture_ia: lu, carte: CTR.key ? String(CTR.key).slice(0, 80) : null, photo: cleDe(it.img).slice(0, 80), image,
        lumiere: r.lampe ? 'lampe' : 'normal', consentement: CONSENT, langue: String(UI || '').slice(0, 10) || null
      };
      const c = typeof supa === 'function' ? await supa() : null; if (!c) return;
      await c.from('exemples_defauts').insert(ligne); // pas de .select() : la table n'est pas lisible depuis l'appli
    } catch (e) { /* pas de réseau : la correction reste sur l'appareil */ }
  }

  // Un défaut vu par les visiteurs du lien, que le propriétaire choisit d'ajouter à son analyse (lien-avis, 29/11/2026).
  // x, y : en % de la photo d'origine. Il compte comme un ajout du propriétaire (« Corrigée par toi »).
  function ajouterVisiteur(img, v) {
    const d = DEFK[v.tag]; if (!d || typeof img !== 'string' || !img) return false;
    const c = lire(img), k = d[2] || 'surface', x = Math.round(v.x * 10) / 10, y = Math.round(v.y * 10) / 10;
    if (c.add.some(a => Math.abs(a.x - x) < 2 && Math.abs(a.y - y) < 2 && a.tag === v.tag)) return true;
    c.add.push({ k, x, y, tag: v.tag, ...(v.tag === 'autre' ? { autre: S2(v.autre).slice(0, 40) } : {}) }); garder(img, c); return true;
  }
  // Les corrections, une par ligne, pour le lien court (29/11/2026 : « faut qu'on puisse voir les corrections ») :
  // partie de la carte, verdict (no = retiré, ok = confirmé, add = ajouté) et ce que c'était si le propriétaire l'a dit.
  function liste(fx) {
    const out = [];
    (fx || []).forEach(({ j, img }) => { const c = lire(img), zs = Array.isArray(j && j.zones) ? j.zones : [];
      Object.entries(c.z).forEach(([i, e]) => { const z = zs[+i]; if (z && CRIT[z.critere] && e.v === 'no') out.push({ k: z.critere, v: 'no', tag: e.tag || '' }); if (z && CRIT[z.critere] && e.v === 'ok') { const ts = tagsDe(e); (ts.length ? ts : ['']).forEach(t => out.push({ k: z.critere, v: 'ok', tag: t })); } if (z && CRIT[z.critere] && e.mv && e.v !== 'no') out.push({ k: z.critere, v: 'mv', tag: '' }); });
      c.add.forEach(a => { if (CRIT[a.k]) out.push({ k: a.k, v: 'add', tag: a.tag || '' }); }); });
    return out.slice(0, 12);
  }

  // ---------- Défauts sur la carte de l'analyse (18/12/2026, maquette v4 validée : « faudrait pouvoir
  // activer / désactiver la vision des défauts pour zoomer directement dessus ») ----------
  // Le bouton « Défauts » pose sur la carte les cercles numérotés (mêmes numéros que « Vérifier les défauts »), un 2e appui
  // les enlève. Ordinateur : un cercle ouvre la loupe ronde (même loupe que l'appui long, loupe-carte.js) sur ce défaut,
  // nourrie de la photo de l'analyse. Téléphone : un cercle ouvre « Vérifier les défauts » sur ce défaut.
  // Rien n'est ajouté autour de la carte ; les défauts retirés par le propriétaire ne sont pas montrés.
  let vus = false, lz = null;
  const OEIL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const reperes = () => tous(typeof ctrIaFaces === 'function' ? ctrIaFaces(true) : []).filter(it => !(it.e && it.e.v === 'no'));
  const bouton = () => `<button type="button" class="dcar-t" data-dc="vus" aria-pressed="${vus}" aria-label="${esc(Fx('Défauts'))}" title="${esc(Fx('Défauts'))}">${OEIL}</button>`; // 21/12/2026 : « on pourrait juste mettre l'œil »
  const pin = (it, st) => `<button type="button" class="dcar-p" data-dc="n" data-k="${it.k}" data-n="${it.n}" data-f="${it.f}" style="${st}" aria-label="${esc(Fx('Défaut n° {0}', it.nn))}">${it.nn}</button>`;
  // deux repères presque l'un sur l'autre sont écartés juste assez pour lire leurs numéros (positions en px)
  const ecarte = (pts, d0) => { pts.forEach((p, i) => { for (const q of pts.slice(0, i)) { const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (d < d0) { if (d) { p.x += dx / d * (d0 - d); p.y += dy / d * (d0 - d); } else p.y += d0; } } }); return pts; };
  const enCarte = (v, a, b) => b - a > 1 ? (v - a) / (b - a) * 100 : v;
  // Téléphone : la petite carte (photo en « cover » dans un cadre 63/88) ; les cercles se posent une fois l'image chargée
  // Une case de l'analyse touchée (annonce-etat.js) : la carte passe sur la face concernée ; « Recto / Dos » revient à l'autre
  const faceVue = face => { const d = ctrFacesVues()[face], r = d && typeof agFace === 'function' ? agFace(face) : null; return d ? { img: d.img, L: d.L, lr: r && r.lr, tb: r && r.tb, ec: r && r.ecard } : null; };
  const bandes = (face, carte) => { const f = faceVue(face), AE = window.CallItAnnonceEtat; return f && AE && AE.marges ? AE.marges(f, face, carte) : ''; };
  const cible = (k, vue) => { const AE = window.CallItAnnonceEtat, fx = typeof ctrIaFaces === 'function' ? ctrIaFaces() : []; return k && AE && AE.faceDe ? AE.faceDe(ctrFacesZ(fx), k, { recto: faceVue('recto'), verso: faceVue('verso') }, vue) : vue; };
  function hero(c, face) {
    const im = c.querySelector('img'), btn = c.querySelector('.ctr-hero-img'), F0 = ctrFacesVues(); if (!im || !btn) return;
    if (!F0[face]) face = CTR.side === 'verso' ? 'verso' : 'recto'; const img = (F0[face] || {}).img || CTR.img, tousIts = reperes(), its = tousIts.filter(it => it.img === img), mg = bandes(face);
    c.dataset.face = face; c.querySelectorAll('.dcar-t, .dcar-f').forEach(e => e.remove()); if (!tousIts.length && !mg) return;
    const src = typeof ctrSrc === 'function' ? ctrSrc(img) : img; if (im.getAttribute('src') !== src) im.src = src;
    c.classList.toggle('dcar-on', vus); c.insertAdjacentHTML('beforeend', bouton() + (F0.recto && F0.verso ? `<button type="button" class="dcar-f" data-dc="face">${esc(Fx(face === 'recto' ? 'Avant' : 'Arrière'))}</button>` : ''));
    const pose = () => { if (!im.naturalWidth || !c.isConnected || c.dataset.face !== face) return; btn.querySelectorAll('.dcar-p, .ae-mg').forEach(e => e.remove());
      const w = im.clientWidth, h = im.clientHeight, k = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k;
      const pts = ecarte(its.map(it => ({ it, x: (w - dw) / 2 + it.x / 100 * dw, y: (h - dh) / 2 + it.y / 100 * dh })), 19);
      btn.insertAdjacentHTML('beforeend', (mg ? `<span class="ae-mg" style="left:${im.offsetLeft + (w - dw) / 2}px;top:${im.offsetTop + (h - dh) / 2}px;width:${dw}px;height:${dh}px">${mg}</span>` : '') + pts.map(p => pin(p.it, `left:${(im.offsetLeft + p.x).toFixed(1)}px;top:${(im.offsetTop + p.y).toFixed(1)}px`)).join('')); };
    if (im.complete && im.naturalWidth) pose(); else im.addEventListener('load', pose, { once: true });
  }
  // Ordinateur : la carte qui tourne (vitrine de attente-analyse.js). Les cercles sont posés à plat par-dessus la carte (dans
  // la carte en 3D, la face cachée attrapait les clics) : la carte se met à plat, de face, et les cercles de la face visible
  // suivent son rectangle ; ils s'effacent le temps d'un retournement.
  function vitrine(host) {
    host.querySelectorAll('.dcar-ov, .dcar-t').forEach(e => e.remove());
    const faces = typeof ctrFacesVues === 'function' ? ctrFacesVues() : {}, its = reperes(), cw = host.querySelector('.aa-cw'); if (!cw || !its.length && !['recto', 'verso'].some(f => bandes(f, true))) return;
    const W = 172, H = 240, ov = document.createElement('div'); ov.className = 'dcar-ov';
    for (const f of ['recto', 'verso']) { const d = faces[f], L = d && Array.isArray(d.L) && d.L.length === 8 ? d.L : null, here = d ? its.filter(it => it.img === d.img) : [], mg = d ? bandes(f, true) : ''; if (!here.length && !mg) continue;
      const pts = ecarte(here.map(it => ({ it, x: (L ? enCarte(it.x, L[0], L[3]) : it.x) / 100 * W, y: (L ? enCarte(it.y, L[4], L[7]) : it.y) / 100 * H })), 15);
      ov.insertAdjacentHTML('beforeend', `<div class="dcar-l" data-f="${f}">${mg ? `<div class="ae-mg">${mg}</div>` : ''}${pts.map(p => pin(p.it, `left:${(p.x / W * 100).toFixed(2)}%;top:${(p.y / H * 100).toFixed(2)}%`)).join('')}</div>`); }
    host.appendChild(ov); host.insertAdjacentHTML('beforeend', bouton()); montre(host);
    const card = cw.querySelector('.aa-card');
    const suit = () => { if (!ov.isConnected) return; requestAnimationFrame(suit); if (!vus) return;
      const r = cw.getBoundingClientRect(), h = host.getBoundingClientRect(), m = (getComputedStyle(card).transform.match(/matrix3d\(([^)]+)\)/) || [])[1], c = m ? +m.split(',')[0] : 1;
      Object.assign(ov.style, { left: (r.left - h.left) + 'px', top: (r.top - h.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
      ov.dataset.f = Math.abs(c) < .985 ? '' : c > 0 ? 'recto' : 'verso'; };
    suit();
  }
  function montre(host) {
    host.classList.toggle('dcar-on', vus); const cw = host.querySelector('.aa-cw'); if (!cw) return;
    cw.classList.toggle('dcar-plat', vus); if (vus) cw.dispatchEvent(new CustomEvent('callit:loupe', { bubbles: true, detail: { on: true } })); // la carte se met à plat, de face
  }
  // Une case touchée : les défauts s'affichent, et la carte montre la face concernée
  document.addEventListener('callit:case', ev => {
    const k = ev.detail.k, h = document.querySelector('.ctr-hero-c'), v = document.querySelector('.ctr-vit'); if (!k || !h && !v) return; finLoupe(); vus = true;
    document.querySelectorAll('.dcar-t').forEach(t => t.setAttribute('aria-pressed', 'true'));
    if (h) hero(h, cible(k, h.dataset.face || CTR.side));
    if (v) { montre(v); const cw = v.querySelector('.aa-cw'), ov = v.querySelector('.dcar-ov'), la = ov && ov.dataset.f || 'recto', f = cible(k, la); if (cw) cw.dispatchEvent(new CustomEvent('callit:loupe', { bubbles: true, detail: { on: true, face: f } })); }
  });
  // La loupe ronde sur un défaut (ordinateur) : la photo de l'analyse, grossie 3 fois autour du repère, à côté du cercle
  function loupe(b) {
    const n = +b.dataset.n, it = reperes().find(x => x.n === n), face = b.closest('.dcar-ov'), host = b.closest('.ctr-vit');
    if (lz && lz.n === n) { finLoupe(); return; } finLoupe(); if (!it || !face || !host) return;
    const L = ((typeof ctrFacesVues === 'function' ? ctrFacesVues() : {})[it.f] || {}).L, ok = Array.isArray(L) && L.length === 8 && L[3] - L[0] > 1 && L[7] - L[4] > 1;
    const el = document.createElement('div'); el.className = 'lz-lens dcar-lz'; el.setAttribute('aria-hidden', 'true');
    el.style.backgroundImage = `url("${String(typeof ctrSrc === 'function' ? ctrSrc(it.img) : it.img).replace(/"/g, '%22')}")`;
    document.body.appendChild(el); b.classList.add('on'); lz = { n, el, b };
    const Z = 3, suit = () => { if (!lz || lz.el !== el) return; if (!b.isConnected) { finLoupe(); return; }
      const r = face.getBoundingClientRect(), p = b.getBoundingClientRect(), D = el.offsetWidth, x = p.left + p.width / 2, y = p.top + p.height / 2;
      const pw = ok ? r.width / ((L[3] - L[0]) / 100) : r.width, ph = ok ? r.height / ((L[7] - L[4]) / 100) : r.height;
      el.style.backgroundSize = `${pw * Z}px ${ph * Z}px`; el.style.backgroundPosition = `${D / 2 - it.x / 100 * pw * Z}px ${D / 2 - it.y / 100 * ph * Z}px`;
      el.style.left = Math.max(4, Math.min(innerWidth - D - 4, x + 24)) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - D - 8, y - D / 2)) + 'px';
      lz.raf = requestAnimationFrame(suit); };
    suit();
  }
  function finLoupe() { if (!lz) return; cancelAnimationFrame(lz.raf); lz.el.remove(); lz.b.classList.remove('on'); lz = null; }
  document.addEventListener('click', e => {
    let b = e.target.closest && e.target.closest('[data-dc]');
    if (b && !b.closest('.ctr-vit, .ctr-hero-c')) b = null; // « Partager » et « +3 » de Découvrir ont aussi un data-dc : ne pas les avaler (01/01/2027)
    if (!b) { if (lz && !(e.target.closest && e.target.closest('.dcar-lz'))) finLoupe(); return; }
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.dc === 'vus') { vus = !vus; if (!vus) finLoupe(); document.querySelectorAll('.dcar-t').forEach(t => t.setAttribute('aria-pressed', String(vus)));
      document.querySelectorAll('.ctr-hero-c').forEach(c => c.classList.toggle('dcar-on', vus)); document.querySelectorAll('.ctr-vit').forEach(montre); return; }
    if (b.dataset.dc === 'face') { const h = b.closest('.ctr-hero-c'); hero(h, h.dataset.face === 'recto' ? 'verso' : 'recto'); return; }
    if (b.closest('.ctr-vit')) loupe(b); else ouvrir(b.dataset.f, b.dataset.n);
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && lz) finLoupe(); });
  // La vitrine arrive après le rendu (app/analyse.js) : les cercles et le bouton se posent dès que la carte est là
  new MutationObserver(() => {
    document.querySelectorAll('.ctr-hero-c:not([data-dc])').forEach(c => { c.dataset.dc = '1'; hero(c); });
    document.querySelectorAll('.ctr-vit:not([data-dc])').forEach(h => { if (h.querySelector('.aa-cw')) { h.dataset.dc = '1'; vitrine(h); } });
    if (lz && !lz.b.isConnected) finLoupe();
  }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

  /* #/defauts?lien=zu42g : les défauts d'une analyse partagée, avec les photos du lien. « Envoyer mon avis » rapporte les réponses à la
     page du lien (lien-avis.js, retourDefauts), qui les envoie ; la flèche y revient sans rien envoyer. */
  const M = 4; let lienLu = '';
  addEventListener('hashchange', () => { if (!/^#\/defauts/.test(location.hash)) lienLu = ''; }); // quitté : le même défaut se rouvre
  // Places en % de la carte → en % de la photo du lien, qui montre m % autour ; et les traits qui vont avec
  const surPhoto = m => { const pp = v => (v + m) / (100 + 2 * m) * 100; return { pp, L: [pp(0), pp(6), pp(94), pp(100), pp(0), pp(5), pp(95), pp(100)] }; };
  /* Les défauts pointés par les visiteurs (01/01/2027 : « cliquer sur le défaut ne zoome pas assez dessus ») : ce même écran, un
     défaut à la fois, ouvert en gros plan sur « id ». Rien à répondre, et l'analyse en cours n'est pas touchée.
     Sert à « Avis des visiteurs » (app/lien-analyse.js, et la notification qui y mène) et à la page du lien. */
  async function avis({ code, marge, defauts, id, carte, pret, sortie }) {
    const m = marge ? M : 0, { pp, L } = surPhoto(m), ph = {}, l = (defauts || []).filter(x => DEFK[x.t]);
    await Promise.all(['recto', 'verso'].map(async f => { if (l.some(x => x.f === f)) ph[f] = await lienPhoto(code, f); }));
    const fx = ['recto', 'verso'].filter(f => ph[f]).map(f => ({ face: f, img: ph[f], j: { notes: {}, zones: l.map((x, i) => ({ x, i })).filter(o => o.x.f === f).map(({ x, i }) => ({ critere: DEFK[x.t][2] || kDe(x.x, x.y), x: pp(x.x), y: pp(x.y), taille: 6, quoi: x.t === 'autre' && x.a ? x.a : F(DEFK[x.t][1]), num: i + 1, id: x.id, oui: x.oui, non: x.non })) } }));
    if (!fx.length || VIS || (pret && pret() === false)) return false;
    VIS = { avis: true, code, lecture: true, rep: new Map(fx.map(x => [x.img, { z: {}, add: [] }])), sortie: () => { VIS = null; if (sortie) sortie(); } };
    const its = tous(fx), it = its.find(t => t.j.zones[t.i].id === id) || its[0];
    return ouvrir(it.f, it.n, { pres: true, fx, carte, Ls: Object.fromEntries(fx.map(x => [x.img, L])) });
  }
  async function lienOuvre(q) {
    const code = q.get('lien') || ''; if (!/^[a-z2-9]{5}$/.test(code)) { location.replace('#/'); return; }
    const page = lienPage(code), rate = () => { toast(F('Lecture impossible. Vérifie ta connexion.')); setTimeout(() => lienRetour(page, true), 1800); };
    if (q.get('vis')) { // un défaut pointé par un visiteur, touché sur la page du lien ; la sortie y revient au même endroit
      const r = await fetch(`${SHARE_API}/api/analyse/${code}/avis`).then(x => x.ok ? x.json() : null).catch(() => null), vient = document.referrer.startsWith(location.origin + '/' + code) && history.length > 1;
      if (!r || !await avis({ code, marge: r.marge, defauts: r.defauts, id: q.get('vis'), pret: () => location.hash.indexOf('#/defauts') === 0, sortie: () => { if (vient) history.back(); else lienRetour(page); } })) { if (location.hash.indexOf('#/defauts') === 0) rate(); }
      return;
    }
    const r = await fetch(`${SHARE_API}/api/analyse/${code}/defauts`).then(x => x.ok ? x.json() : null).catch(() => null);
    if (!r || !Array.isArray(r.defs)) { rate(); return; }
    const ph = {}; await Promise.all(['recto', 'verso'].map(async f => { if ((r.faces || []).includes(f)) ph[f] = await lienPhoto(code, f); }));
    if (location.hash.indexOf('#/defauts') !== 0) return; // parti ailleurs entre-temps
    const vues = ['recto', 'verso'].filter(f => ph[f]); if (!vues.length) { rate(); return; }
    const m = r.marge ? M : 0, { pp, L } = surPhoto(m), pc = v => v * (100 + 2 * m) / 100 - m;
    ctrRepart(); CTR.key = ''; CTR.side = vues[0]; CTR.img = ph[vues[0]]; CTR.L = L; CTR.faces = vues[1] ? { [vues[1]]: { img: ph[vues[1]], L } } : {}; CTR.iaAll = {};
    const parFace = {}, rep = new Map(); let avant = {}; try { avant = JSON.parse(sessionStorage.getItem('callit.defautsMoi') || '{}') || {}; } catch (e) { /* stockage coupé */ } if (avant.code !== code) avant = {};
    vues.forEach(f => { const l = parFace[f] = []; r.defs.forEach((d, i) => { if (d.f === f) l.push({ critere: d.k, type: d.ty, x: pp(d.x), y: pp(d.y), taille: d.t * 100 / (100 + 2 * m), large: d.g, cas: d.c, quoi: d.q, num: d.n, id: i }); });
      const c = { z: {}, add: [] }; l.forEach((z, i) => { const v = (avant.e || {})[z.id], t = (avant.et || {})[z.id]; if (v) c.z[i] = { v: v > 0 ? 'ok' : 'no', ...(v > 0 && t ? { tag: t } : {}) }; });
      (avant.d || []).forEach(x => { if (x && x.f === f) c.add.push({ k: x.k || kDe(x.x, x.y), x: pp(x.x), y: pp(x.y), tag: x.t, ...(x.a ? { autre: x.a } : {}) }); });
      rep.set(ph[f], c); CTR.iaAll[ph[f]] = { img: ph[f], j: { zones: l, notes: {} } }; });
    const lecture = r.pub !== true || q.get('voir') === '1', n0 = +q.get('n'), d0 = q.has('n') && r.defs[n0];
    VIS = { rep, code, lecture, fin: false, sortie: ok => {
      const o = { code, e: {}, et: {}, d: [] };
      vues.forEach(f => { const c = rep.get(ph[f]); parFace[f].forEach((z, i) => { const e = c.z[i]; if (!e) return; o.e[z.id] = e.v === 'no' ? -1 : 1; const t = e.v === 'ok' && tagsDe(e)[0]; if (t && t !== 'autre') o.et[z.id] = t; });
        c.add.forEach(a => o.d.push({ f, x: Math.max(0, Math.min(100, Math.round(pc(a.x) * 10) / 10)), y: Math.max(0, Math.min(100, Math.round(pc(a.y) * 10) / 10)), t: a.tag, a: a.tag === 'autre' ? a.autre || '' : '' })); });
      VIS = null; if (ok && !lecture) try { sessionStorage.setItem('callit.defautsLien', JSON.stringify(o)); } catch (e) { toast(F('Lecture impossible. Vérifie ta connexion.')); }
      lienRetour(page); } };
    const it = d0 && tous(ctrIaFaces(true)).find(t => t.ai == null && t.j.zones[t.i].id === n0);
    if (!ouvrir(it ? it.f : vues[0], it ? it.n : null, { pres: !!it, ajout: !lecture && q.get('ajout') === '1' })) { VIS = null; lienRetour(page, true); }
  }
  const kDe = (x, y) => { const a = Math.min(x, 100 - x) < 10, b = Math.min(y, 100 - y) < 8; return a && b ? 'coins' : a || b ? 'bords' : 'surface'; };
  const vueLien = q => { if (lienLu !== location.hash) { lienLu = location.hash; lienOuvre(q); } return `<div class="top top-start"><h1 class="title">${F('Défauts')}</h1></div><div class="pad small">${F('Chargement…')}</div>`; };

  window.CallItDefauts = { vueLien, avis, surPhoto, corrige, suivre, resume, liste, ouvrir, ligne, ajouterVisiteur, comptes, ou, numero, _garder: garder, _lire: lire };
})();
