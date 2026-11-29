/* Valider ou retirer les défauts de l'Analyse complète (29/11/2026, idée de Jérémie, maquette apercus/defauts-valider).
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
    ['coin_arrondi', 'Coin arrondi', 'coins', { coins_niveau: 'debut_arrondi' }, 3],
    ['bord_blanchi', 'Bord blanchi', 'bords', { bords_niveau: 'points' }, 4],
    ['eclat', 'Éclat au bord', 'bords', { bords_niveau: 'eclats' }, 3],
    ['autre', 'Autre', null, null, 4]];
  const PAS = [['cheveu', 'Cheveu'], ['poussiere', 'Poussière'], ['reflet', 'Reflet'], ['dessin', 'Dessin de la carte'], ['pochette', 'Pochette'], ['doigt', 'Trace de doigt'], ['autre', 'Autre']];
  const DEFK = Object.fromEntries(DEF.map(d => [d[0], d])), PASK = Object.fromEntries(PAS);
  // « Autre » défaut : compté comme le plus léger défaut de sa partie de la carte
  const AUTRE = { coins: { coins_niveau: 'tres_leger' }, bords: { bords_niveau: 'points' }, surface: { surface_niveau: 'usure_legere' } };
  const CRIT = { coins: 'Coins', bords: 'Bords', surface: 'Surface' };

  // Même grille PSA que live.js (psaCap) : la note ne dépasse jamais celle du pire défaut
  const PLAF = {
    plis: { leger: 4, net: 3, plusieurs: 2 },
    coins_niveau: { tres_leger: 8, leger: 7, debut_arrondi: 5, arrondis: 3, tres_abimes: 2 },
    bords_niveau: { points: 8, encoches: 6, eclats: 5, usure_nette: 3 },
    surface_niveau: { usure_legere: 7, une_rayure: 6, rayures: 5, eraflures: 4 }
  };
  const capDe = (k, v, side) => k === 'taches' ? (v === 'legere' || v === 'nette' ? (side === 'verso' ? (v === 'nette' ? 4 : 7) : 3) : 10) : (PLAF[k] || {})[v] || 10;
  function capOf(j, side) {
    let cap = 10, k = '';
    ['plis', 'coins_niveau', 'bords_niveau', 'surface_niveau', 'taches'].forEach(kk => { const c = capDe(kk, S2(j[kk]), side); if (c < cap) { cap = c; k = kk; } });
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
    coin_arrondi: { en: 'rounded corner', de: 'runde Ecke', es: 'esquina redondeada', it: 'angolo arrotondato' }, bord_blanchi: { en: 'whitened edge', de: 'weiße Kante', es: 'borde blanqueado', it: 'bordo sbiancato' },
    eclat: { en: 'edge chip', de: 'Kantenausbruch', es: 'astilla en el borde', it: 'scheggiatura sul bordo' }
  };
  const nomL = (tag, autre, l) => tag === 'autre' ? S2(autre) || ({ fr: 'autre', en: 'other', de: 'anderes', es: 'otro', it: 'altro' })[l] : l === 'fr' ? DEFK[tag][1].toLowerCase() : (NOMS[tag] || {})[l] || DEFK[tag][1].toLowerCase();

  /* Corrections gardées sur l'appareil, par photo : { z: { n° de zone: { v: 'ok' | 'no', tag, autre } }, add: [{ k, x, y, tag, autre }] }.
     La clé est une empreinte rapide de la photo (longueur + quelques milliers de signes) : la même photo retrouve ses corrections. */
  const CLE = 'callit.corr', MAX = 40;
  const cleDe = img => { let h = 2166136261 >>> 0; const n = img.length, st = Math.max(1, Math.floor(n / 4000)); for (let i = 0; i < n; i += st) { h ^= img.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return n.toString(36) + '-' + h.toString(36); };
  let store = null;
  const charge = () => { if (store) return store; try { store = JSON.parse(localStorage.getItem(CLE) || '{}') || {}; } catch (e) { store = {}; } return store; };
  const vide = c => !c || (!Object.keys(c.z || {}).length && !(c.add || []).length);
  function lire(img) { if (typeof img !== 'string' || !img) return { z: {}, add: [] }; const c = charge()[cleDe(img)]; return c ? { z: Object.assign({}, c.z), add: (c.add || []).slice() } : { z: {}, add: [] }; }
  function garder(img, c) {
    const s = charge(), k = cleDe(img);
    if (vide(c)) delete s[k]; else s[k] = { t: Date.now(), z: c.z, add: c.add };
    store = Object.fromEntries(Object.entries(s).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, MAX));
    try { localStorage.setItem(CLE, JSON.stringify(store)); } catch (e) { /* appareil plein : la correction reste jusqu'à la fermeture */ }
  }

  /* La réponse de l'analyse d'une face, avec les corrections du propriétaire (copie : la réponse d'origine ne change jamais).
     - Tous les défauts d'une partie (coins, bords ou surface) retirés : cette partie redevient parfaite (5/5).
     - Un défaut confirmé ou ajouté avec son nom : son niveau compte s'il est pire que celui de l'analyse.
     - Note PSA : plafond de la grille. Si elle remonte, jamais au-delà de 9 (on ne promet pas un 10 corrigé à la main).
     o.corr : { coins: { t: 'retire' | 'ajoute', tag, autre }, … } pour écrire « corrigé par toi » sur la ligne. */
  function corrige(j, img, face) {
    if (!j || typeof j !== 'object') return j;
    const c = lire(img); if (vide(c)) return j;
    const o = JSON.parse(JSON.stringify(j)), Z = Array.isArray(j.zones) ? j.zones : [], marks = {};
    o.notes = Object.assign({}, o.notes);
    ['coins', 'bords', 'surface'].forEach(k => {
      const idx = Z.map((z, i) => z && z.critere === k ? i : -1).filter(i => i >= 0);
      if (!idx.length || !idx.every(i => (c.z[i] || {}).v === 'no') || c.add.some(a => a.k === k)) return;
      if (k === 'surface') { o.surface_niveau = 'parfaite'; o.plis = 'aucun'; o.taches = 'aucune'; } else o[k + '_niveau'] = 'parfaits';
      o.notes[k] = 5; marks[k] = { t: 'retire' };
    });
    const applique = (tag, k, autre) => {
      const d = DEFK[tag]; if (!d || !k) return;
      const lv = tag === 'autre' ? AUTRE[k] : d[3]; let pire = false;
      Object.entries(lv || {}).forEach(([kk, v]) => { if (capDe(kk, v, face) < capDe(kk, S2(o[kk]), face)) { o[kk] = v; pire = true; } });
      if (pire || tag === 'autre') { o.notes[k] = Math.min(+o.notes[k] || 5, d[4]); marks[k] = { t: 'ajoute', tag, autre }; }
    };
    Z.forEach((z, i) => { const e = c.z[i]; if (z && e && e.v === 'ok' && e.tag) applique(e.tag, z.critere, e.autre); });
    c.add.forEach(a => applique(a.tag, a.k, a.autre));
    o.zones = Z.filter((z, i) => (c.z[i] || {}).v !== 'no').concat(c.add.map(a => ({ critere: a.k, x: a.x, y: a.y, taille: 6 })));
    const c0 = capOf(j, face), c1 = capOf(o, face);
    if (c1.cap !== c0.cap && Array.isArray(j.psa) && j.psa.length === 2) {
      const b = Math.max(+j.psa[0], +j.psa[1]), hi = c1.cap < c0.cap ? Math.min(b, c1.cap) : Math.max(b, Math.min(c1.cap, 9));
      o.psa = [Math.max(1, hi - 1), hi];
    }
    o.plafond = c1;
    // Un pli ajouté : au mieux PL, comme l'analyse.
    if (S2(o.plis) && !['aucun', 'doute'].includes(S2(o.plis)) && S2(j.plis) !== S2(o.plis) && ['MT', 'NM', 'EX', 'GD', 'LP'].includes(S2(o.etat))) o.etat = 'PL';
    // Un défaut retiré : l'état lu par l'analyse ne tient plus, il se déduit des notes corrigées (ctrEtat d'app.js)
    if (Object.values(marks).some(m => m.t === 'retire')) delete o.etat;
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
    const r = { retires: 0, confirmes: 0, ajoutes: 0 };
    imgs.forEach(img => { const c = lire(img); Object.values(c.z).forEach(e => { if (e.v === 'no') r.retires++; else if (e.v === 'ok') r.confirmes++; }); r.ajoutes += c.add.length; });
    r.n = r.retires + r.confirmes + r.ajoutes; return r;
  }

  // ---------- Écran « Défauts repérés » ----------
  const Fx = (k, ...a) => typeof F === 'function' ? F(k, ...a) : k;
  const ou = (x, y, b) => { // position lisible dans la carte : « en haut à gauche »…
    const px = b ? (x - b[0]) / b[2] : x / 100, py = b ? (y - b[1]) / b[3] : y / 100;
    const v = py < 0.33 ? 'haut' : py > 0.67 ? 'bas' : 'milieu', h = px < 0.33 ? 'gauche' : px > 0.67 ? 'droite' : 'centre';
    return Fx({ 'haut-gauche': 'en haut à gauche', 'haut-centre': 'en haut', 'haut-droite': 'en haut à droite', 'milieu-gauche': 'à gauche', 'milieu-centre': 'au centre', 'milieu-droite': 'à droite', 'bas-gauche': 'en bas à gauche', 'bas-centre': 'en bas', 'bas-droite': 'en bas à droite' }[v + '-' + h]);
  };
  const facesL = () => { const o = {}; for (const k of ['recto', 'verso']) { const f = k === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[k] || {}; if (f.img) o[f.img] = f.L; } return o; };
  // Cadre de la carte dans la photo (contours validés, avec une petite marge), en % : [x, y, largeur, hauteur]
  const boite = L => Array.isArray(L) && L.length === 8 && L[3] - L[0] > 10 && L[7] - L[4] > 10
    ? (() => { const m = 1.5, x0 = Math.max(0, L[0] - m), y0 = Math.max(0, L[4] - m), x1 = Math.min(100, L[3] + m), y1 = Math.min(100, L[7] + m); return [x0, y0, x1 - x0, y1 - y0]; })() : [0, 0, 100, 100];
  const SEND = 'callit.corrEnvoi';
  const envoiOk = () => { try { return localStorage.getItem(SEND) === '1'; } catch (e) { return false; } };

  function ouvrir(faceVoulue) {
    const fx = typeof ctrIaFaces === 'function' ? ctrIaFaces(true) : []; if (!fx.length) return false;
    const Ls = facesL();
    let face = fx.some(x => x.face === faceVoulue) ? faceVoulue : fx.some(x => x.face === CTR.side) ? CTR.side : fx[0].face, ajout = false, feuille = null;
    const tailles = {};
    const d = document.createElement('dialog'); d.className = 'ctr-dv';
    const items = () => { // tous les défauts, recto puis verso : zones de l'analyse puis ajouts, numérotés à la suite
      const out = []; let n = 0;
      fx.forEach(({ j, face: f, img }) => {
        const c = lire(img);
        (Array.isArray(j.zones) ? j.zones : []).forEach((z, i) => { if (z && CRIT[z.critere] && isFinite(+z.x) && isFinite(+z.y)) out.push({ n: ++n, f, img, j, i, k: z.critere, x: +z.x, y: +z.y, t: Math.max(5, Math.min(20, +z.taille || 6)), e: c.z[i] || null }); });
        c.add.forEach((a, ai) => out.push({ n: ++n, f, img, j, ai, k: a.k, x: a.x, y: a.y, t: 6, e: { v: 'add', tag: a.tag, autre: a.autre } }));
      });
      return out;
    };
    const titre = it => it.ai != null ? Fx(it.e.tag === 'autre' ? (S2(it.e.autre) || 'Autre défaut') : DEFK[it.e.tag][1]) : S2(((it.j.courts || {})[UI] || {})[it.k] || it.j[it.k]) || Fx(CRIT[it.k]);
    const etatTxt = it => { const e = it.e; if (!e) return '';
      const nom = e.tag ? (e.v === 'no' ? (e.tag === 'autre' ? S2(e.autre) || Fx('Autre') : Fx(PASK[e.tag])) : (e.tag === 'autre' ? S2(e.autre) || Fx('Autre') : Fx(DEFK[e.tag][1]))) : '';
      return e.v === 'add' ? Fx('Ajouté par toi') : e.v === 'no' ? (nom ? Fx('Retiré : {0}', nom) : Fx('Retiré')) : (nom ? Fx('Confirmé : {0}', nom) : Fx('Confirmé')); };
    const vignette = (it, cls) => { const hw = it.t / 100, hh = Math.min(0.5, hw * 63 / 88), cx = Math.min(1 - hw, Math.max(hw, it.x / 100)), cy = Math.min(1 - hh, Math.max(hh, it.y / 100));
      return `<span class="${cls}" style="background-image:url('${esc(ctrSrc(it.img))}');background-size:${(100 / (2 * hw)).toFixed(1)}% ${(100 / (2 * hh)).toFixed(1)}%;background-position:${((cx - hw) / (1 - 2 * hw) * 100).toFixed(1)}% ${((cy - hh) / (1 - 2 * hh) * 100).toFixed(1)}%"></span>`; };
    const noteTxt = () => {
      const N = ctrNote(), R = N.corr;
      return `<div class="ctr-dv-note"><span class="small">${Fx('Note maximale espérée')}</span> <b>${N.hi}</b>${N.lo < N.hi ? ` <span class="small">${Fx('plutôt {0} à {1}', N.lo, N.hi)}</span>` : ''}${R ? `<span class="ctr-corr">✎ ${Fx('Corrigée par toi')}</span><span class="small ctr-dv-app">${Fx('Note de l’appli : {0}', R.hi)}</span>` : ''}</div>`;
    };
    const dessine = () => {
      const all = items(), here = all.filter(it => it.f === face), f0 = fx.find(x => x.face === face), b = boite(Ls[f0.img]), sz = tailles[f0.img];
      const ar = sz ? (b[2] * sz[0]) / (b[3] * sz[1]) : 63 / 88;
      const mk = it => `<button type="button" class="ctr-dv-mk${it.e ? ' ' + it.e.v : ''}" data-dv="voir" data-n="${it.n}" style="left:${((it.x - b[0]) / b[2] * 100).toFixed(2)}%;top:${((it.y - b[1]) / b[3] * 100).toFixed(2)}%" aria-label="${esc(Fx('Défaut n° {0}', it.n))}">${it.n}</button>`;
      const ligne = it => `<div class="ctr-dv-it${it.e && it.e.v === 'no' ? ' no' : ''}"><span class="ctr-dv-n ${it.e ? it.e.v : ''}">${it.n}</span><button type="button" class="ctr-dv-txt" data-dv="voir" data-n="${it.n}">${vignette(it, 'ctr-dv-th')}<span><b>${esc(it.ai != null ? titre(it) : `${Fx(CRIT[it.k])} · ${ou(it.x, it.y, b)}`)}</b><small>${esc(it.e ? etatTxt(it) : titre(it))}</small></span></button>${it.e ? `<button type="button" class="linkbtn" data-dv="annule" data-n="${it.n}">${Fx(it.e.v === 'add' ? 'Retirer' : 'Annuler')}</button>` : `<span class="ctr-dv-yn"><button type="button" class="ctr-dv-y" data-dv="ok" data-n="${it.n}" aria-label="${esc(Fx('C’est bien un défaut'))}">✓</button><button type="button" class="ctr-dv-y" data-dv="no" data-n="${it.n}" aria-label="${esc(Fx('Ce n’est pas un défaut'))}">✕</button></span>`}</div>`;
      d.innerHTML = `<div class="ctr-dv-in"><div class="top"><button type="button" class="iconbtn" data-dv="fermer" aria-label="${esc(Fx('Retour'))}">←</button><h1 class="title">${Fx('Défauts repérés')}</h1></div>
      <div class="pad stack" style="gap:12px">
      ${fx.length > 1 ? `<div class="face" role="group">${fx.map(x => `<button type="button" data-dv="face" data-v="${x.face}" aria-pressed="${x.face === face}">${Fx(x.face === 'recto' ? 'Recto' : 'Verso')}</button>`).join('')}</div>` : ''}
      ${noteTxt()}
      <div class="ctr-dv-card${ajout ? ' ajout' : ''}" style="aspect-ratio:${ar.toFixed(4)}"><img src="${esc(ctrSrc(f0.img))}" alt="" style="width:${(10000 / b[2]).toFixed(2)}%;height:${(10000 / b[3]).toFixed(2)}%;left:${(-b[0] / b[2] * 100).toFixed(2)}%;top:${(-b[1] / b[3] * 100).toFixed(2)}%">${here.map(mk).join('')}</div>
      <div class="row ctr-dv-bar"><span class="small">${Fx(ajout ? 'Touche la carte là où est le défaut' : here.length ? 'Touche un défaut pour le voir de près' : 'Aucun défaut repéré sur cette face')}</span><button type="button" class="btn small${ajout ? ' on' : ''}" data-dv="ajout">${Fx(ajout ? 'Annuler' : '+ Ajouter')}</button></div>
      ${here.length ? `<div class="ctr-dv-list">${here.map(ligne).join('')}</div><div class="small">${Fx('✓ c’est bien un défaut · ✕ ce n’en est pas un. La note se recalcule, et la note de l’appli reste affichée.')}</div>` : ''}
      </div></div>${feuille ? feuilleHtml() : ''}`;
      if (!sz) { const im = new Image(); im.onload = () => { tailles[f0.img] = [im.naturalWidth, im.naturalHeight]; if (d.isConnected) dessine(); }; im.src = f0.img; }
    };
    // Feuille du bas : gros plan + « qu'est-ce que c'est ? »
    const feuilleHtml = () => {
      const s = feuille, it = s.it, nouveau = it.ai == null && it.i == null, ajoute = it.i == null;
      const chips = (lst, side) => lst.map(([code, lab]) => `<button type="button" class="chip${s.side === side && s.tag === code ? ' on' : ''}" data-dv="tag" data-side="${side}" data-v="${code}">${Fx(lab)}</button>`).join('');
      const autre = s.tag === 'autre';
      return `<div class="ctr-dv-sh" data-dv="fond"><div class="ctr-dv-sheet" role="dialog" aria-label="${esc(Fx('Défaut'))}">
      <div class="between"><b class="h2">${nouveau ? Fx('Nouveau défaut') : `${it.n} · ${esc(Fx(CRIT[it.k]))}`}</b><span class="small">${Fx(it.f === 'recto' ? 'Recto' : 'Verso')}</span></div>
      <canvas class="ctr-dv-zoom" width="10" height="10"></canvas>
      <div class="small">${Fx('C’est un défaut :')}</div><div class="chips ctr-dv-chips">${chips(DEF.map(x => [x[0], x[1]]), 'ok')}</div>
      ${ajoute ? '' : `<div class="small">${Fx('Ce n’en est pas un :')}</div><div class="chips ctr-dv-chips">${chips(PAS, 'no')}</div>`}
      ${autre ? `<input class="fld" data-dv="autre" maxlength="60" placeholder="${esc(Fx('Précise (ex. : trace de colle)'))}" value="${esc(s.autre || '')}">` : ''}
      ${autre && s.side === 'ok' && ajoute ? `<div class="row" style="flex-wrap:wrap;gap:6px"><span class="small">${Fx('Sur :')}</span>${['coins', 'bords', 'surface'].map(k => `<button type="button" class="chip${s.k === k ? ' on' : ''}" data-dv="crit" data-v="${k}">${Fx(CRIT[k])}</button>`).join('')}</div>` : ''}
      <label class="row small ctr-dv-envoi"><input type="checkbox" data-dv="envoi"${s.envoi ? ' checked' : ''}> ${Fx('Envoyer ce gros plan à CallIt! pour apprendre à mieux reconnaître les défauts')}</label>
      <div class="row" style="justify-content:flex-end;gap:8px"><button type="button" class="btn" data-dv="fermerf">${Fx('Annuler')}</button><button type="button" class="btn primary" data-dv="valider"${s.tag && !(autre && s.side === 'ok' && ajoute && !s.k) ? '' : ' disabled'}>${Fx('Valider')}</button></div>
      </div></div>`;
    };
    const zoomDraw = () => {
      const cv = d.querySelector('.ctr-dv-zoom'); if (!cv || !feuille) return; const it = feuille.it, im = new Image();
      im.onload = () => { const W = im.naturalWidth, H = im.naturalHeight, hw = it.t / 100 * 1.4;
        const sw = Math.min(W, 2 * hw * W), sh = Math.min(H, sw * 0.62), cx = Math.min(W - sw / 2, Math.max(sw / 2, it.x / 100 * W)), cy = Math.min(H - sh / 2, Math.max(sh / 2, it.y / 100 * H));
        const k = Math.min(3, 900 / sw); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, cx - sw / 2, cy - sh / 2, sw, sh, 0, 0, cv.width, cv.height);
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4; g.beginPath();
        g.arc((it.x / 100 * W - (cx - sw / 2)) * k, (it.y / 100 * H - (cy - sh / 2)) * k, Math.max(18, it.t / 100 * W * k * 0.8), 0, 7); g.stroke(); };
      im.src = it.img;
    };
    const ouvreFeuille = (it, side, tag) => { feuille = { it, side: side || '', tag: tag || '', autre: '', k: it.k || '', envoi: envoiOk() }; dessine(); zoomDraw(); };
    const majAppli = () => { try { if (typeof render === 'function') render(); } catch (e) { /* l'écran se refera au prochain passage */ } };
    const change = (img, fn) => { const c = lire(img); fn(c); garder(img, c); majAppli(); };
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-dv]');
      if (!b) { // carte touchée en mode ajout
        const card = e.target.closest('.ctr-dv-card'); if (!card || !ajout) return;
        const r = card.getBoundingClientRect(), f0 = fx.find(x => x.face === face), bx = boite(Ls[f0.img]);
        const x = bx[0] + (e.clientX - r.left) / r.width * bx[2], y = bx[1] + (e.clientY - r.top) / r.height * bx[3];
        ajout = false; ouvreFeuille({ f: face, img: f0.img, j: f0.j, x, y, t: 6, k: '' }, 'ok'); return;
      }
      const a = b.dataset.dv, all = items(), it = all.find(x => x.n === +b.dataset.n);
      if (a === 'fond' && e.target !== b) return;
      if (a === 'autre') return; // champ « Précise » : pas de nouveau dessin, il perdrait le clavier
      if (a === 'envoi') { feuille.envoi = b.checked; try { localStorage.setItem(SEND, b.checked ? '1' : '0'); } catch (er) { /* rien */ } return; }
      if (a === 'fermer') d.close();
      else if (a === 'face') { face = b.dataset.v; ajout = false; dessine(); }
      else if (a === 'ajout') { ajout = !ajout; dessine(); }
      else if (a === 'voir' && it) { ouvreFeuille(it, it.e ? (it.e.v === 'add' ? 'ok' : it.e.v) : '', it.e ? it.e.tag || '' : ''); if (it.e && it.e.autre) feuille.autre = it.e.autre; }
      else if (a === 'ok' && it) change(it.img, c => { c.z[it.i] = { v: 'ok' }; });
      else if (a === 'no' && it) ouvreFeuille(it, 'no', '');
      else if (a === 'annule' && it) change(it.img, c => { if (it.ai != null) c.add.splice(it.ai, 1); else delete c.z[it.i]; });
      else if (a === 'tag') { feuille.side = b.dataset.side; feuille.tag = b.dataset.v; if (feuille.side === 'ok' && DEFK[feuille.tag][2] && feuille.it.i == null) feuille.k = DEFK[feuille.tag][2]; dessine(); zoomDraw(); const inp = d.querySelector('[data-dv="autre"]'); if (inp && feuille.tag === 'autre') inp.focus(); return; }
      else if (a === 'crit') { feuille.k = b.dataset.v; dessine(); zoomDraw(); return; }
      else if (a === 'fermerf' || a === 'fond') feuille = null;
      else if (a === 'valider' && feuille && feuille.tag) {
        const s = feuille, t = s.it, autre = s.tag === 'autre' ? S2(s.autre).slice(0, 60) : '';
        change(t.img, c => {
          if (t.i != null) c.z[t.i] = { v: s.side, tag: s.tag, ...(autre ? { autre } : {}) };
          else { const k = s.k || t.k; const v = { k, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, tag: s.tag, ...(autre ? { autre } : {}) }; if (t.ai != null) c.add[t.ai] = v; else c.add.push(v); }
        });
        if (s.envoi) envoyer(s, t, autre);
        feuille = null;
      }
      if (a !== 'fermer') { dessine(); if (feuille) zoomDraw(); }
    });
    d.addEventListener('input', e => { if (e.target.dataset.dv === 'autre' && feuille) feuille.autre = e.target.value; });
    d.addEventListener('cancel', e => { if (feuille) { e.preventDefault(); feuille = null; dessine(); } });
    document.body.appendChild(d); d.addEventListener('close', () => d.remove());
    dessine(); d.showModal();
    return true;
  }

  // Gros plan + étiquette envoyés à CallIt! (case cochée seulement), dans la table exemples_defauts (outils/supabase/
  // exemples_defauts.sql) : la zone de la carte, le mot choisi et ce que l'analyse avait lu. Rien de personnel : un numéro
  // d'appareil tiré au hasard (pour compter une voix par appareil), jamais le nom ni le navigateur. Envoi seul, pas de relecture.
  const CONSENT = '2026-11-29'; // version du texte de la case « Envoyer ce gros plan… » ; à changer si ce texte change
  const appareil = () => { try { let v = localStorage.getItem('callit.appareil'); if (!v || v.length < 8 || v.length > 64) { const a = new Uint8Array(12); crypto.getRandomValues(a); v = Array.from(a, x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('callit.appareil', v); } return v; } catch (e) { return 'sans-stockage-' + Math.random().toString(36).slice(2, 12); } };
  const surCarte = (v, a, b) => b - a > 1 ? Math.max(0, Math.min(100, Math.round((v - a) / (b - a) * 1000) / 10)) : Math.max(0, Math.min(100, Math.round(v * 10) / 10));
  async function envoyer(s, it, autre) {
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
        appareil: appareil(), verdict: s.side === 'no' ? 'pas_defaut' : 'defaut', etiquette: s.tag, autre: autre || null,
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
  window.CallItDefauts = { corrige, resume, ouvrir, ligne, ajouterVisiteur, _capOf: capOf };
})();
