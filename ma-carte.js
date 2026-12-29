/* CallIt! · « Ma carte » (#/ma-carte) : le résultat unique de « Scanner une carte ».
   Parcours carte unique validé par Jérémie le 29/11/2026 (maquette apercus/parcours-carte-simple) : une seule entrée,
   « Scanner une carte », puis un seul résultat qui répond dans l'ordre à 4 questions :
     la carte et sa cote · 1 le centrage (mesuré sur la photo calée) · 2 coins, bords et surface (Analyse complète, compte gratuit)
     · « À grader ? » (agCalc, app.js : la plus basse des notes ; « À confirmer » tant que l'état n'est pas vu).
   L'Analyse complète garde sa présentation (v25 validée) : « Voir l'analyse complète » l'ouvre (#/analyse). */
(function () {
  'use strict';
  if (typeof render !== 'function' || typeof CTR === 'undefined') return;
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const param = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k) || '';
  const SCN = () => window.CallItScanner || {};
  const imgOf = f => f === CTR.side ? CTR.img : (CTR.faces[f] || {}).img;
  const MC = { autre: false, vu: {} }; // vu : les faces dont la personne a ouvert les traits (photo → image vérifiée)
  const k = () => (CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : '');
  const dansCol = key => typeof collection !== 'undefined' && collection.some(it => it.key === key);
  const fr = r => (r ? `${r.lr}/${100 - r.lr} · ${r.tb}/${100 - r.tb}` : '');

  /* La cote dépend de l'état (demande de Jérémie, 29/11/2026) : une fois l'état lu par l'Analyse complète, son estimation
     (mêmes coefficients que « Selon l'état » de la fiche) et les offres Cardmarket filtrées sur cet état et la langue
     (ctrCmLien, comme sous l'Analyse complète). Sans état : « Voir les offres » (fenêtre langue + état, Cardmarket ou eBay). */
  const etatLu = () => { if (!ctrIaFaces().length) return null; const e = ctrNote().etat; return e && COND_RANK[e.k2] != null ? e.k2 : null; };
  function pourEtat(c, p) {
    const k2 = etatLu(); if (!k2 || p == null || !(p >= 1) || OWN_COND_K[k2] == null || OWN_COND_K[k2] === 1) return '';
    return `<span class="small">${F('Pour son état ({0}) : environ {1}', k2, eurC(p * OWN_COND_K[k2]))}</span>`;
  }
  function offres(c) {
    const k2 = etatLu(), lien = k2 && typeof ctrCmLien === 'function' ? ctrCmLien(k2) : '';
    return `<div class="mc-offres">${lien || (typeof cmQuick === 'function' ? cmQuick(c, CTR.lang || '') : '')}</div>`;
  }

  /* ---------- La carte et sa cote ---------- */
  function tuile(c, ed) {
    const p = price(c);
    return `<button type="button" class="mc-tile" data-mc="pick" data-key="${esc(c.key)}"><span class="mc-art">${cimg(c)}</span><b>${esc(cardName(c))}</b><span class="small">${ed === true ? `<b>${esc(numLabel(c))}</b> · ${esc(setName(c.set))}` : `${esc(setName(c.set))} · ${numScan(c)}`}</span><span class="small num">${p != null ? eurC(p) : '—'}</span></button>`;
  }
  function chercher() {
    return `<input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div>`;
  }
  function blocCarte() {
    const c = CTR.key && BYKEY.get(CTR.key), st = typeof scanState !== 'undefined' && scanState && scanState.reste ? scanState : null;
    const photo = imgOf('recto') ? `<img class="mc-ph" src="${esc(imgOf('recto'))}" alt="">` : '';
    if (c) {
      const p = price(c), dedans = dansCol(c.key);
      const autres = st && st.results ? st.results.filter(x => x.key !== c.key).slice(0, 8) : [];
      return `<div class="panel mc-carte"><div class="mc-row">${photo || `<span class="mc-art">${cimg(c)}</span>`}<div class="stack" style="gap:2px;min-width:0">
        <a class="mc-nom" href="#/carte/${encodeURIComponent(c.key)}">${esc(cardName(c))}</a><span class="small">${esc(setName(c.set))} · ${numScan(c)}</span>
        <b class="mc-prix num">${p != null ? eurC(p) : '—'}</b>${pourEtat(c, p)}
        ${dedans ? `<span class="small mc-ok">✓ ${F('Dans ta collection')}</span>` : `<button type="button" class="btn small" data-act="ctradd" style="align-self:flex-start">${F('Ajouter à ma collection')}</button>`}
        <button type="button" class="linkbtn mc-lien" data-mc="autre">${F('Ce n’est pas elle ?')}</button></div></div>
        ${offres(c)}
        ${MC.autre ? `<div class="stack" style="gap:10px;margin-top:12px">${autres.length ? `<div class="mc-tiles">${autres.map(c => tuile(c)).join('')}</div>` : ''}${chercher()}${envoi(st)}</div>` : ''}</div>`;
    }
    if (st && (st.status === 'lecture' || st.status === 'ia')) {
      return `<div class="panel mc-carte"><div class="mc-row">${photo}<div class="stack" style="gap:8px;min-width:0"><b>${F('Lecture de la carte…')}</b><div class="lect-scan">${window.lectJauge ? lectJauge() : ''}</div></div></div></div>`;
    }
    // Dessin reconnu mais présent dans plusieurs éditions (30/11/2026) : seulement ces éditions, numéro imprimé en premier,
    // pas les cartes devinées sur quelques lettres lues (ex. « Iscan » proposé à côté d'une Noctali-ex)
    const ed = !!(st && st.editions > 1), res = st && st.results ? st.results.slice(0, ed ? Math.min(st.editions, 12) : 8) : [];
    return `<div class="panel mc-carte"><div class="mc-row">${photo}<div class="stack" style="gap:4px;min-width:0"><b class="mc-nom">${F(ed ? 'Quelle édition ?' : res.length ? 'Laquelle est-ce ?' : 'Quelle carte ?')}</b><span class="small">${ed ? (st.tampon ? F('Tampon anniversaire vu sur ta carte. Regarde le chiffre dans les joues du Pikachu, 25 ou 30, puis touche la bonne.') : F('Même illustration dans {0} éditions. Compare le set et le numéro imprimés sur ta carte, puis touche la bonne.', st.editions)) : F(res.length ? 'Les plus probables d’abord. Touche la bonne carte.' : 'Carte pas reconnue : cherche-la par son nom ou son numéro.')}</span></div></div>
      <div class="stack" style="gap:10px;margin-top:12px">${res.length ? `<div class="mc-tiles">${res.map(c => tuile(c, ed)).join('')}</div>` : ''}${chercher()}${envoi(st)}</div></div>`;
  }
  // « Envoyer ce scan à CallIt! » (app.js) : seulement après un scan fini de cette photo
  const envoi = st => st && st.status === 'fini' && typeof scanEnvoiBtn === 'function' ? scanEnvoiBtn() : '';

  /* ---------- 1 · Le centrage ---------- */
  function blocCentrage() {
    const rr = agFace('recto'), rv = agFace('verso'), fait = rr || rv;
    const ligne = (f, r) => `<div class="mc-l"><span>${F(f === 'recto' ? 'Recto' : 'Verso')}</span><b class="num">${r ? fr(r) : '—'}</b>${imgOf(f) ? `<button type="button" class="linkbtn mc-lien" data-mc="traits" data-v="${f}">${F('Vérifier le centrage')}</button>` : ''}</div>`;
    return `<div class="panel mc-bloc"><span class="mc-n${fait ? '' : ' off'}">1</span><div class="stack" style="gap:6px;min-width:0;flex:1">
      <b>${F('Centrage')}</b>
      ${ligne('recto', rr)}${imgOf('verso') ? ligne('verso', rv) : `<span class="small">${F('Recto seulement.')} <a class="mc-lien" href="#/scanner${k()}">${F('Ajouter le verso')}</a></span>`}
      ${!fait ? `<span class="small">${F('Vérifie les traits pour avoir le centrage.')}</span>` : ['recto', 'verso'].some(f => imgOf(f) && MC.vu[f] !== imgOf(f) && !(CTR.vu && CTR.vu.has(imgOf(f)))) ? `<span class="small">${F('Mesuré tout seul sur ta photo : touche « Vérifier le centrage » pour le contrôler.')}</span>` : ''}</div></div>`;
  }

  /* ---------- 2 · Coins, bords et surface ---------- */
  function blocEtat() {
    const ok = SCN().iaOk ? SCN().iaOk() : false, faces = ctrIaFaces();
    const att = ['recto', 'verso'].map(f => { const i = imgOf(f); return i && ((CTR.iaAll || {})[i] || (CTR.ia && CTR.ia.img === i ? CTR.ia : null)); }).filter(Boolean);
    const wait = (CTR.ia && CTR.ia.wait) || (window.CallItAttente && CallItAttente.ouvert()), err = !faces.length && att.find(r => r.err);
    let corps;
    if (faces.length) {
      const N = ctrNote(), ce = N.etat;
      corps = `<div class="mc-l"><span>${F('Note maximale espérée')}</span><b class="num mc-gros">${N.hi}</b>${N.lo < N.hi ? `<span class="small">${F('plutôt {0} à {1}', N.lo, N.hi)}</span>` : ''}</div>
        ${N.cond && ce ? `<span class="small">${F('État')} <b>${esc(N.cond)}</b> ${ctrEtatNom(ce, UI === 'en' ? 'en' : UI === 'fr' ? 'fr' : 'x', F)}</span>` : ''}
        <button type="button" class="btn small" data-mc="analyse" style="align-self:flex-start">${F('Voir l’analyse complète')}</button>`;
    } else if (wait) corps = `<span class="small">${F('Analyse en cours…')}</span>`;
    else if (!ok && !membre()) corps = `<span class="small">${F('Pas encore regardés. C’est ce qui pèse le plus dans la note.')}</span><button type="button" class="btn small primary" data-mc="compte" data-cm="creer" style="align-self:flex-start">${F('Voir l’état · compte gratuit')}</button>`;
    else corps = `${err ? `<span class="small">${esc(err.err)}</span>` : `<span class="small">${F('Pas encore regardés. C’est ce qui pèse le plus dans la note.')}</span>`}<button type="button" class="btn small primary" data-mc="${ok ? 'analyser' : 'compte'}" style="align-self:flex-start">✦ ${F('Analyser l’état')}</button>`;
    return `<div class="panel mc-bloc"><span class="mc-n${faces.length ? '' : ' off'}">2</span><div class="stack" style="gap:6px;min-width:0;flex:1"><b>${F('Coins, bords et surface')}</b>${corps}</div></div>`;
  }

  /* ---------- À grader ? ---------- */
  function blocGrader() {
    const A = agCalc(); if (A.vide) return '';
    return `<div class="ag-verdict ${A.cls} mc-verdict"><div class="small">${F('À grader ?')}</div><b class="ag-big">${F(A.verdict)}</b><div class="ag-why">${A.why}</div>
      <a class="mc-lien mc-lien-v" href="#/a-grader">${F('Prix selon la note et où la faire grader')} ›</a></div>`;
  }

  function view() {
    if (!imgOf('recto')) return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Ma carte')}</h1></div>
      ${videRiche({ demo: 'grader', titre: F('Ta carte vaut-elle le grading ?'), points: [F('Note la plus probable'), F('Ce que ça peut te rapporter, frais compris')], actions: [['#/scanner', F('Scanner ma carte'), true]] })}${tabs('')}`; // même écran vide que « À grader ? » (29/12/2026) : un bouton seul laissait la page vide
    return `<div class="top top-start">${backBtn()}<h1 class="title">${F('Ma carte')}</h1></div>
    <div class="pad stack mc" style="gap:12px">
      ${blocCarte()}${blocCentrage()}${blocEtat()}${blocGrader()}
      <button type="button" class="btn" data-mc="neuf" style="align-self:center">${F('Scanner une autre carte')}</button>
    </div>${tabs('')}`;
  }

  /* ---------- Gestes ---------- */
  document.addEventListener('click', e => {
    if (route() !== 'ma-carte') return;
    // Une carte choisie dans la recherche (#agres, géré par app.js) : elle entre dans la collection si la case était cochée
    const ag = e.target.closest && e.target.closest('[data-act="agcard"]');
    if (ag) { MC.autre = false; if (SCN().SC && SCN().SC.ajout) setTimeout(() => SCN().ajouteCarte(BYKEY.get(ag.dataset.key)), 0); return; }
    const t = e.target.closest && e.target.closest('[data-mc]'); if (!t) return;
    const a = t.dataset.mc;
    if (a === 'pick') { const av = CTR.type; CTR.key = t.dataset.key; if (typeof ctrAdapteType === 'function') ctrAdapteType(av); CTR.ref = null; MC.autre = false; if (SCN().SC && SCN().SC.ajout) SCN().ajouteCarte(BYKEY.get(CTR.key)); history.replaceState(null, '', '#/ma-carte' + k()); render(); window.scrollTo(0, 0); }
    else if (a === 'autre') { MC.autre = !MC.autre; render(); }
    else if (a === 'traits') { MC.vu[t.dataset.v] = imgOf(t.dataset.v); if (SCN().traits) SCN().traits(t.dataset.v); }
    else if (a === 'analyser') { if (SCN().analyser) SCN().analyser(); }
    else if (a === 'analyse') { if (typeof ctrFace === 'function') ctrFace('recto'); CTR.mode = 'analyser'; location.hash = '#/analyse' + k(); }
    else if (a === 'compte') {
      const connexion = () => { save('retourConnexion', '#/ma-carte'); location.hash = '#/reglages?compte=creer'; };
      if (membre() && window.CallItCredits) { t.disabled = true; CallItCredits.debloque(() => { if (SCN().analyser) SCN().analyser(); }).then(ok => { t.disabled = false; if (!ok) connexion(); }); }
      else connexion();
    }
    else if (a === 'neuf') { if (SCN().neuf) SCN().neuf(''); MC.autre = false; location.hash = '#/scanner'; }
  });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    if (route() === 'ma-carte' && typeof DB !== 'undefined' && DB) {
      const key = param('carte'); if (key && !CTR.key) CTR.key = key;
      // Analyse lancée depuis le Scanner et finie : la belle page de l'Analyse complète tout de suite (Jérémie,
      // 30/11/2026 : « ça m'envoie même pas sur la belle page avec analyse direct »). Le retour ramène ici. Pendant l'écran
      // d'attente, la page change en dessous : « Voir le résultat » la montre. En cas d'erreur, on reste ici (message affiché).
      const sc = SCN().SC;
      // Même si la carte n'est pas sûre (« Laquelle est-ce ? ») : l'analyse d'abord, le choix de la carte reste ici au retour (30/11/2026)
      if (sc && sc.versAnalyse) {
        const rep = f => { const i = imgOf(f); return i && (CTR.iaAll || {})[i]; };
        const fini = ['recto', 'verso'].every(f => !imgOf(f) || (rep(f) && !rep(f).wait));
        if (fini && ctrIaFaces().length) { sc.versAnalyse = false; if (typeof ctrFace === 'function') ctrFace('recto'); CTR.mode = 'analyser'; location.hash = '#/analyse' + k(); return; }
        if (fini) sc.versAnalyse = false;
      }
      document.body.dataset.face = typeof G === 'function' && G() ? 'galerie' : 'marche';
      // Les champs de recherche gardent ce qui est tapé quand la page se redessine (fin de l'analyse, lecture de la carte)
      const q = document.getElementById('agq'), val = q && q.value, focus = q && document.activeElement === q;
      app.innerHTML = view(); document.title = F('Ma carte') + ' · CallIt!';
      const q2 = document.getElementById('agq'); if (q2 && val) { q2.value = val; if (typeof agSearch === 'function') agSearch(val); } if (q2 && focus) q2.focus();
      if (typeof scanState !== 'undefined' && scanState && scanState.reste && scanState.status === 'lecture' && !CTR.key) setTimeout(() => { if (route() === 'ma-carte' && scanState && scanState.status === 'lecture') render(); }, 500);
      return;
    }
    baseRender(keepFocus);
  };
  if (route() === 'ma-carte') render();
})();
