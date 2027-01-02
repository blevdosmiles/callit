/* CallIt! · Actions : ce que fait chaque bouton (data-act), chaque liste et chaque champ des écrans de app/. */
'use strict';

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'FORM') return;
  const a = el.dataset.act;
  if (a === 'reload') { location.reload(); return; }
  if (a === 'gamechip') { switchGame(el.dataset.v); return; }
  if (a === 'jeumenu') { menuBouton(el, F('Jeu de cartes'), shownGames().map(([k, g]) => [k, g.name, null]), switching || GAME, g => switchGame(g)); return; }
  if (a === 'typemenu' || a === 'origmenu') { const k = a === 'typemenu' ? 'cat' : 'zone', p = parseHash().q; menuBouton(el, a === 'typemenu' ? F('Type') : F('Langue'), SEAL_MENUS[k], p.get(k) || '', v => { const q = parseHash().q; v ? q.set(k, v) : q.delete(k); ADR.hash = '#/recherche?' + q; }); return; }
  if (a === 'wjeu') { toggleWelcomeGame(el.dataset.v); return; }
  if (a === 'inext' || a === 'iback') { introGo(a === 'inext' ? 1 : -1); return; }
  if (a === 'wconnect') { document.documentElement.classList.remove('premiere'); presetLangs(); S.face = 'galerie'; S.langsSet = true; introStep = 0; saveS(); applyTheme(); acctMode = 'connecter'; acctVoir = true; acctInconnu = ''; ADR.hash = '#/reglages'; render(); }
  // « C'est parti » ou « Passer » : arrivé par un lien vers une page précise (compte, recherche, annonce…), on y reste ; sinon l'accueil
  else if (a === 'wdone') { document.documentElement.classList.remove('premiere'); presetLangs(); S.face = 'galerie'; S.langsSet = true; introStep = 0; saveS(); applyTheme(); if (!/^#\/./.test(ADR.hash)) ADR.hash = '#/';
    const j1 = wPremier || (Array.isArray(S.jeux) && S.jeux.length && !S.jeux.includes(GAME) ? S.jeux[0] : ''), autre = j1 && j1 !== GAME && !!GAMES[j1]; wPremier = ''; // jeu affiché décoché sur « Tes jeux »
    // Ses cartes sont déjà là : l'accueil est dessiné une seule fois, avec ce jeu (24/12/2026 : celui de Pokémon l'était d'abord, pour rien)
    if (!autre || !GAME_MEM.has(j1)) { render(); window.scrollTo(0, 0); }
    if (autre) switchGame(j1); }
  else if (a === 'pushon') pushActiver();
  else if (a === 'vue') { S.vue = el.dataset.v === 'liste' ? 'liste' : 'grille'; saveS(); render(); }
  else if (a === 'theme') { const v = el.dataset.v, f = () => { S.theme = v; saveS(); applyTheme(); render(); }; if (v !== S.theme && document.startViewTransition && !calmMotion()) vtFondu(f); else f(); }
  else if (a === 'cptrenvoi') { const em = el.closest('.cpt-code').dataset.em; el.disabled = true; codeDit(''); sendMagicLink(em, acctMode === 'connecter').then(r => { el.disabled = false; codeDit(r ? compteErreur(r, em) : F('Nouveau code envoyé.')); }); }
  else if (a === 'cptadresse') { acctAdresse = el.closest('.cpt-code').dataset.em; codeOublie(); acctOuvert = true; render(); const f = document.querySelector('#compte input[type=email]'); if (f) f.focus(); } // Réglages ; dans une feuille : feuilleCompte (social.js)
  else if (a === 'acctouvrir') { acctOuvert = true; if (load('dejaCompte', false)) acctMode = 'connecter'; render(); setTimeout(() => { const f = document.querySelector('#compte input[type=email]'); if (f) f.focus(); }, 60); }
  else if (a === 'back') { if (navDepth > 0) { goingBack = true; history.back(); } else { versArriere = true; ADR.hash = el.dataset.to || '#/'; } }
  else if (a === 'more') { shown += 60; render(); }
  else if (a === 'showhidden') { showHidden = !showHidden; render(); }
  else if (a === 'cond') openCondSheet();
  else if (a === 'voile') openVoileSheet();
  else if (a === 'ficheajout') ficheAjout(el.dataset.key);
  else if (a === 'ctradd') { // depuis l'analyse : la langue de l'exemplaire et l'état lu par l'IA (le plus abîmé des deux faces)
    const order = CONDS.map(x => x[0]), e = ctrEtat(ctrIaFaces().map(x => x.j)), cond = e && order.includes(e.k2) ? e.k2 : undefined;
    openItemSheet(CTR.key, null, { lang: CTR.lang, cond, rev: ctrRev(BYKEY.get(CTR.key)) });
  }
  else if (a === 'edit') { const it = collection.find(x => x.id === el.dataset.id); if (it) openItemSheet(it.key, it.id); }
  else if (a === 'fcmiens') { const o = document.getElementById('ft-infos'); if (o) { o.click(); setTimeout(() => { const m = app.querySelector('.fc-miens'); if (m) m.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); } } // plusieurs exemplaires : leur liste, dans « Infos »
  else if (a === 'follow') toggleFollow(el.dataset.v);
  else if (a === 'feedback') openFeedback();
  else if (a === 'testos') { testerOs = el.dataset.v; render(); }
  else if (a === 'testinvite') testerInvite();
  else if (a === 'testflight') { const m = load('testeurInscrit', {}) || {}; m.ios = m.ios || 'testflight'; save('testeurInscrit', m); if (window.CallItEtape) CallItEtape('testeur/testflight'); }
  else if (a === 'testautre') { const m = load('testeurInscrit', {}) || {}; delete m[testerOs]; save('testeurInscrit', m); render(); }
  else if (a === 'ctrshare') ctrShare(el.dataset.c ? avisLigne(el.dataset.c) : null); // data-c : une analyse déjà partagée (lien-appli.js)
  else if (a === 'ctrzv') ctrZoomView(+el.dataset.i, el.dataset.k ? CallItAnnonceEtat.zones(ctrFacesZ(ctrIaFaces()), el.dataset.k) : undefined);
  else if (a === 'ctrdefauts') { if (window.CallItDefauts) CallItDefauts.ouvrir(); }
  else if (a === 'ctrcarte' && window.CallItDefauts && CallItDefauts.ouvrir()) { /* grande image avec les défauts numérotés */ }
  else if (a === 'ctrcarte') { const d = document.createElement('dialog'); d.className = 'ph-view ctr-zv'; d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="${F('Fermer')}"><img class="ctr-carte-big" src="${esc(ctrSrc(CTR.img))}" alt=""></button></form>`; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', () => d.close()); d.showModal(); }
  else if (a === 'ctravis') ctrAvis();
  else if (a === 'ctrauth') ctrAuth();
  else if (a === 'ctravisv') ctrAvisVisiteurs();
  else if (a === 'mesclass') mesClassement();
  else if (a === 'mesrangs') mesRangs(MESP ? MESP.rang : -1);
  else if (a === 'mesav') {
    // Un avis reçu : sa liste tout de suite, et par-dessus le dernier défaut pointé, en gros plan (01/01/2027 : « ça m'a pas emmené dessus »)
    const x = avisLigne(el.dataset.c); ctrAvisVisiteurs(x, x.avis ? '' : null);
  }
  else if (a === 'mesorig') { el.disabled = true; ctrOrigRetirer(el.dataset.c).then(ok => { toast(F(ok ? 'Photo originale retirée' : 'Envoi impossible, réessaie.')); render(); }); }
  else if (a === 'ctrsauve') ctrSauver();
  else if (a === 'mesattente') sauveAttente();
  else if (a === 'mesvue') { mesaVue = el.dataset.v; render(); }
  else if (a === 'mesouvrir') { el.disabled = true; sauveOuvrir(el.dataset.s).finally(() => { el.disabled = false; }); }
  else if (a === 'mesdel') {
    const c = el.dataset.c, s = el.dataset.s;
    const seul = !!(((MESA && MESA.analyses) || []).find(y => s ? y.sid === s : y.code === c) || {}).seul;
    ask(c ? F(seul ? 'Effacer ce centrage ? Le lien, les photos et les avis des visiteurs disparaissent pour tout le monde.' : 'Effacer cette analyse ? Le lien, les photos et les avis des visiteurs disparaissent pour tout le monde.') : F(seul ? 'Effacer ce centrage ? Ses photos sont effacées aussi.' : 'Effacer cette analyse ? Ses photos sont effacées aussi.'), F('Effacer'), async () => {
      const j = await jetonCompte(); const r = j ? await fetch(SHARE_API + (s ? '/api/compte/sauvegardes/' + s : '/api/compte/analyses/' + c), { method: 'DELETE', headers: { authorization: 'Bearer ' + j } }).catch(() => null) : null;
      if (!r || !r.ok) { toast(F('Envoi impossible, réessaie.')); return; }
      if (s && CTR.sauve && CTR.sauve.sid === s) CTR.sauve = null;
      save('liensAvis', load('liensAvis', []).filter(y => y.code !== c)); if (MESA) MESA.analyses = MESA.analyses.filter(y => s ? y.sid !== s : y.code !== c);
      if (CTR.link && CTR.link.code === c) CTR.link = null; (CTR.liens || new Map()).forEach((l, k) => { if (l.code === c) CTR.liens.delete(k); });
      if (ctrOrigListe().delete(c)) ctrOrigNoter(); toast(F(seul ? 'Centrage effacé' : 'Analyse effacée')); render();
    });
  }
  else if (a === 'artsort') { artSort = el.dataset.v; render(); }
  else if (a === 'artmissing') { artMissing = !artMissing; artShown = 48; render(); }
  else if (a === 'artmore') { artShown += 48; render(); }
  else if (a === 'asort') { artistSort = el.dataset.v; artistShown = 30; render(); }
  else if (a === 'scania') scanIa();
  else if (a === 'scanagain') { if (window.CallItScanChoice) CallItScanChoice(); else { const i = document.getElementById('scanfile'); if (i) i.click(); } }
  else if (a === 'scanana') { const f = scanFile, c = scanState && scanState.sure && scanState.results[0]; if (f && window.CallItScanner) CallItScanner.depuisScan(f, c ? c.key : ''); else if (f) { ctrRepart(); ADR.hash = '#/analyse' + (c ? '?carte=' + encodeURIComponent(c.key) : ''); setTimeout(() => ctrLoad(f), 60); } }
  else if (a === 'scanctr') { const f = scanFile, c = scanState && scanState.sure && scanState.results[0]; if (f) { ctrRepart(); ADR.hash = '#/centrage' + (c ? '?carte=' + encodeURIComponent(c.key) : ''); setTimeout(() => { ctrLoad(f); if (c && window.CallItScanner) CallItScanner.langueDe(f, scanState); }, 60); } }
  else if (a === 'scanclose') { scanState = null; const { q } = parseHash(); if (q.get('scan')) { q.delete('scan'); ADR.hash = '#/recherche' + (q.toString() ? '?' + q : ''); } else render(); }
  else if (a === 'heart') { e.preventDefault(); e.stopPropagation(); const k = el.dataset.key; toggleWish(k); coeurPop(k); }
  else if (a === 'offres') { e.preventDefault(); allerAuxOffres(); }
  else if (a === 'cmgo') { e.preventDefault(); e.stopPropagation(); openCmSheet(el.dataset.key, el.dataset.lang); }
  else if (a === 'deckwish') { e.preventDefault(); deckWish(el.dataset.id); }
  else if (a === 'ctrside') { if (el.dataset.v !== CTR.side) { CTR.faces[CTR.side] = { img: CTR.img, L: CTR.L, sel: CTR.sel, ia: CTR.ia }; CTR.side = el.dataset.v; const f = CTR.faces[CTR.side] || {}; CTR.img = f.img || null; CTR.L = f.L || null; CTR.sel = f.sel || 0; CTR.ia = f.ia || null; } render(); window.scrollTo(0, 0); }
  else if (a === 'ctrajoute') { const r = ctrLecture(ctrImg(el.dataset.v)); if (r && r.err) toast(r.err); ADR.hash = '#/scanner'; }
  else if (a === 'ctrscanana') { if (window.CallItScanner && CallItScanner.lancer) CallItScanner.lancer(); }
  else if (a === 'ctrcompte') {
    const lance = () => CallItCredits.debloque(() => { if (window.CallItScanner) CallItScanner.lancer(); }); // elle part une fois le compte ouvert
    const connexion = () => demandeCompte({ pour: F('Pour lancer l’analyse complète.'), retour: '#/centrage', apres: lance });
    if (membre() && window.CallItCredits) { el.disabled = true; lance().then(ok => { el.disabled = false; if (!ok) connexion(); }); }
    else connexion();
  }
  else if (a === 'ctrask') ctrAskSend(el.dataset.q);
  else if (a === 'scanenvoi') openEnvoiScan();
  else if (a === 'ctrqui') { const av = CTR.type; CTR.key = el.dataset.key; CTR.ref = null; CTR.recCle = true; if (CTR.rec) CTR.rec.non = false; ctrAdapteType(av); ctrExemplaireLu(); render(); }
  else if (a === 'ctrquinon') { if (CTR.rec) CTR.rec.non = true; if (CTR.recCle) { const av = CTR.type; CTR.key = ''; CTR.ref = null; CTR.recCle = false; CTR.first = false; CTR.lang = ''; CTR.ed1Vu = ''; ctrAdapteType(av); } render(); }
  else if (a === 'ctrquisans') { if (CTR.rec) CTR.rec.sans = true; render(); }
  else if (a === 'agpick') { CTR.pick = true; render(); const i = document.getElementById('agq'); if (i) i.focus(); }
  else if (a === 'agcard') { const av = CTR.type; CTR.key = el.dataset.key; CTR.ref = null; CTR.pick = false; ctrAdapteType(av); render(); window.scrollTo(0, 0); }
  else if (a === 'ctrok') { if (CTR.img) { if (window.CallItDepart) CallItDepart.marque('mesure'); CTR.okd.add(CTR.img); (CTR.vu = CTR.vu || new Set()).add(CTR.img); } /* vu : traits vérifiés par la personne, pas à refaire (01/12/2026) */ ctrGarde(); if (window.CallItScanner && CallItScanner.suiteVient && CallItScanner.suiteVient()) { CallItScanner.suiteAnalyse(); return; } /* 23/12/2026 : l'analyse part d'ici, la carte s'envole de cet écran sans que « Ton centrage » passe entre les deux */ render(); window.scrollTo(0, 0); if (CTR.scan && CTR.side === 'recto' && CTR.faces.verso && CTR.faces.verso.img && !CTR.okd.has(CTR.faces.verso.img)) ctrFace('verso'); else if (CTR.scan && window.CallItScanner && CallItScanner.suiteAnalyse) { /* verso ajouté après l'analyse du recto et validé en premier (20/12/2026) : on finit sur « Ton centrage », comme dans l'autre ordre, pas sur l'ancien résultat du recto seul */ const vi = CTR.side === 'recto' && CTR.faces.verso && CTR.faces.verso.img; if (vi && CTR.okd.has(vi) && (CTR.iaAll || {})[CTR.img] && !(CTR.iaAll || {})[vi]) ctrFace('verso'); CallItScanner.suiteAnalyse(); } }
  else if (a === 'ctredit') { CTR.okd.delete(CTR.img); render(); }
  else if (a === 'install') { if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } else toast(F('Sur iPhone : touche « Partager » puis « Sur l’écran d’accueil »')); }
  else if (a === 'ctrref') {
    const c = BYKEY.get(CTR.key); if (!c) return;
    if (el.dataset.v === '0') { if (CTR.ref) CTR.ref.on = false; ctrSoft(); }
    else if (CTR.ref && CTR.ref.key === CTR.key && CTR.ref.sh) { CTR.ref.on = true; ctrSoft(); }
    else { const key = CTR.key; CTR.ref = { key, wait: true }; ctrSoft(); ctrRefMeasure(c).then(sh => { if (CTR.key !== key) return; CTR.ref = sh ? { key, sh, on: true } : { key, err: true }; ctrSoft(); }); }
  }
  else if (a === 'agsort') { S.agSort = el.dataset.v; saveS(); const y = window.scrollY; render(); window.scrollTo(0, y); }
  else if (a === 'ctrtype') { if (el.closest('.ctr-pli')) CallItVerifier.ajuster(el.dataset.v); else ctrTypeChoisi(el.dataset.v); } // sous une analyse : le type déplace les traits verts, l'écran des traits s'ouvre
  else if (a === 'ctrnudge') { if (ctrHoldClick) ctrHoldClick = false; else if (CTR.L) { ctrNudge(+el.dataset.v); ctrSoft(); } }
  else if (a === 'ctrex') { if (el.dataset.k === 'first') CTR.first = el.dataset.v === '1'; else if (el.dataset.k === 'rev') CTR.rev = el.dataset.v === '1' ? CTR.key : ''; else CTR.lang = CTR.lang === el.dataset.v ? '' : el.dataset.v; render(); }
  else if (a === 'deckcopy') { e.preventDefault(); copyMetaDeck(el.dataset.id); }
  else if (a === 'mydeckedit') { e.preventDefault(); deckEditId = el.dataset.id; render(); }
  else if (a === 'mydeckcopy') { e.preventDefault(); const d = myDecks.find(x => x.id === el.dataset.id); if (d) navigator.clipboard.writeText(deckText(d)).then(() => toast(F('Liste copiée')), () => toast(F('Copie impossible'))); }
  else if (a === 'mydeckdel') { e.preventDefault(); const d = myDecks.find(x => x.id === el.dataset.id); if (d) ask(sansTr(F('Supprimer le deck « {0} » ?', d.name)), F('Supprimer'), () => { myDecks = myDecks.filter(x => x !== d); markDeleted(d.id, 'deck'); saveDecks(); ADR.hash = '#/'; }); }
  else if (a === 'mydeckwish') { e.preventDefault(); myDeckWish(el.dataset.id); }
  else if (a === 'envie') toggleEnvieFiche(el);
  else if (a === 'wishsheet') { e.preventDefault(); openWishSheet(el.dataset.key); }
  else if (a === 'colgame') menuBouton(el, F('Jeu de cartes'), colChoix.map(([g, n]) => [g, GAMES[g].name, n]), switching || GAME, g => switchGame(g, ADR.hash.split('?')[0]));
  else if (a === 'wfmenu') {
    const f = wish.folders.find(x => x.id === wishFolder && x.id !== 'f0');
    menuBouton(el, F('Dossiers'), wishVus.map(([v, n, q]) => [v, n, q, null, true]), wishVus.some(x => x[0] === wishFolder) ? wishFolder : '', v => { const f = () => { wishFolder = v; render(); }; window.CallItOnglets ? CallItOnglets.choix('#app .ce-ligne', f) : f(); },
      `<div class="ch-actes"><button type="button" class="btn small ch-pied-act" data-act="wfnew">+ ${esc(F('Dossier'))}</button>${f ? `<span><button type="button" class="ch-lien ch-pied-act" data-act="wfren" data-v="${f.id}">${esc(F('Renommer'))}</button><button type="button" class="ch-lien ch-pied-act" data-act="wfdel" data-v="${f.id}">${esc(F('Supprimer'))}</button></span>` : ''}</div>`);
  }
  else if (a === 'pfmenu') procheMenu(el);
  else if (a === 'pfde') deMenu(el);
  else if (a === 'pfplus') procheFeuille();
  else if (a === 'pfren') procheFeuille(procheVu);
  else if (a === 'pfdel') procheRetirer(procheVu);
  else if (a === 'wfnew') { const n = prompt0('Nom du dossier', '', v => { const id = 'f' + Date.now().toString(36); wish.folders.push(aQui({ id, name: v })); wishFolder = id; saveWish(); render(); }); void n; }
  else if (a === 'wfren') { const f = wish.folders.find(x => x.id === el.dataset.v); if (f) prompt0('Nouveau nom', f.name, v => { f.name = v; saveWish(); render(); }); }
  else if (a === 'wfdel') { const f = wish.folders.find(x => x.id === el.dataset.v); if (f) ask(sansTr(F('Supprimer le dossier « {0} » ? Ses envies restent dans « Sans dossier ».', f.name)), 'Supprimer', () => { wish.items.forEach(x => { if (x.folder === f.id) x.folder = 'f0'; }); wish.folders = wish.folders.filter(x => x !== f); markDeleted(f.id, 'folder'); wishFolder = ''; saveWish(); render(); }); }
  else if (a === 'expclose') { LIEN_EXPIRE = false; if (el.tagName !== 'A') render(); }
  else if (a === 'pushtype1') { pushSetType(el.dataset.k, true); save('pushSuggestAt', Date.now()); toast(tr('C’est remis.')); render(); }
  else if (a === 'pushsuggestno') { save('pushSuggestAt', Date.now()); render(); }
  else if (a === 'bannerclose') { save('bannerClosedAt', collection.length + sealedCol.length); render(); }
  else if (a === 'syncnow') syncNow(true);
  else if (a === 'logout') { if (sb) sb.auth.signOut().then(() => { me = null; mesaPerime(); toast('Déconnecté. Ta collection reste sur cet appareil.'); render(); }); }
  else if (a === 'statsreload') { e.preventDefault(); STATS = null; statsErr = ''; loadStats(); }
  else if (a === 'delacct') { e.preventDefault(); ask('Supprimer ton compte et ta collection en ligne ? La collection reste sur cet appareil. Tes analyses sauvegardées et partagées sont effacées.', 'Supprimer', async () => {
    // Analyses partagées gardées dans le compte (cloudflare/comptes.js) : effacées d'abord, sinon on ne supprime pas le compte
    const jt = await jetonCompte(); if (jt) { const r = await fetch(SHARE_API + '/api/compte/effacer', { method: 'POST', headers: { authorization: 'Bearer ' + jt } }).catch(() => null); if (!r || !r.ok) { toast('Suppression impossible, réessaie'); return; } save('liensAvis', load('liensAvis', []).filter(x => !x.garde)); MESA = null; }
    // Photos envoyées par le compte (publications du Social, erreurs d'impression) : son dossier dans les deux stockages est vidé avant le compte
    const moi = me && me.id;
    if (moi) for (const b of ['social', 'erreurs']) for (let i = 0; i < 50; i++) {
      const l = await sb.storage.from(b).list(moi, { limit: 100 }).catch(() => null); if (!l || l.error) { toast('Suppression impossible, réessaie'); return; }
      const noms = (l.data || []).filter(f => f && f.id && f.name).map(f => moi + '/' + f.name); if (!noms.length) break;
      const r = await sb.storage.from(b).remove(noms).catch(() => null); if (!r || r.error) { toast('Suppression impossible, réessaie'); return; }
      if (!(r.data || []).length) break;
    }
    const { error } = await sb.rpc('supprimer_mon_compte'); if (error) { toast('Suppression impossible, réessaie'); return; } await sb.auth.signOut(); me = null; lastSync = null; save('lastSync', null); toast('Compte supprimé'); render(); }); }
  else if (a === 'slang') { sealedLang = { id: +parseHash().parts[1], l: el.dataset.v }; if (!window.CallItOuAcheter || !CallItOuAcheter.langue(el.dataset.v)) render(); }
  else if (a === 'confid') { e.preventDefault(); confidVers(el.getAttribute('href').split('/').pop(), true); }
  else if (a === 'confidlire') { confidLire(); render(); }
  else if (a === 'versachat') document.querySelector('.oa-titre').scrollIntoView({ behavior: calmMotion() ? 'auto' : 'smooth', block: 'start' });
  else if (a === 'sadd') openSealedSheet(el.dataset.id, el.dataset.lang);
  else if (a === 'sdel') ask('Retirer ce produit de ta collection ?', 'Retirer', () => { sealedCol = sealedCol.filter(x => x.id !== el.dataset.id); markDeleted(el.dataset.id, 'sealed'); saveSealed(); render(); });
  else if (a === 'smore') { sealedShown += 40; render(); }
  else if (a === 'sopen') { const k = el.dataset.k, l = SEAL_PLI || SEAL_OPEN; l.has(k) ? l.delete(k) : l.add(k); const y = el.getBoundingClientRect().top; render(); const n = document.querySelector(`[data-act="sopen"][data-k="${CSS.escape(k)}"]`); if (n) window.scrollBy(0, n.getBoundingClientRect().top - y); }
  else if (a === 'smore2') { SEAL_MORE.set(el.dataset.k, (SEAL_MORE.get(el.dataset.k) || 30) + 30); render(); }
  else if (a === 'setopen') { const k = el.dataset.k; SET_OPEN.has(k) ? SET_OPEN.delete(k) : SET_OPEN.add(k); const y = el.getBoundingClientRect().top; render(); const n = document.querySelector(`[data-act="setopen"][data-k="${CSS.escape(k)}"]`); if (n) window.scrollBy(0, n.getBoundingClientRect().top - y); }
  else if (a === 'gosearch') { const i = surRecherche() && document.getElementById('spq'); if (i) i.focus(); else focusSearch = true; } // spq : le champ du sport, déjà à l'écran
  else if (a === 'cmcond') { const y = window.scrollY; cmCond = el.dataset.v; render(); window.scrollTo(0, y); }
  else if (a === 'flang') { const y = window.scrollY; history.replaceState(history.state, '', location.pathname + location.search + '#/carte/' + encodeURIComponent(el.dataset.key) + '?lang=' + el.dataset.v); render(); window.scrollTo(0, y); }
  else if (a === 'vsort') { const y = window.scrollY; verSort = el.dataset.v; render(); window.scrollTo(0, y); }
  else if (a === 'idx') idxChange(el);
  else if (a === 'ixinfo') ixInfo();
  else if (a === 'ftab') { const avant = ficheTab; rangeeEnvieMaj(); ficheTab = el.dataset.v; app.querySelectorAll('.fc-tabs [role="tab"]').forEach(b => b.setAttribute('aria-selected', b === el)); ficheTabGlisse(avant, ficheTab); }
  else if (a === 'fshare' && window.CallItCherche && !el.dataset.direct) shareChoice(el.dataset.key); // Partager la fiche ou « Je cherche cette carte » (cherche.js)
  else if (a === 'fshare') { const c = BYKEY.get(el.dataset.key), url = 'https://callitcards.com/' + ADR.en(ADR.hash); if (navigator.share) navigator.share({ title: c ? cardName(c) : 'CallIt!', url }).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast(tr('Lien copié')), () => toast(F('Copie impossible'))); }
  else if (a === 'graded1') { gradEd1 = el.dataset.v === '1'; gradeesBloc(EBAY_ANN.get(EBAY_DERNIERE)); }
  else if (a === 'ebaylang') { ebayLang = el.dataset.v || ''; save('ebayLang', ebayLang); loadEbay(); }
  else if (a === 'hp') { if (el.disabled) return; histPeriod = +el.dataset.v; drawHist(); }
  else if (a === 'amore') { artistShown += 30; render(); }
  else if (a === 'lang') { const v = el.dataset.v; if (!S.excluded.includes(v) && S.excluded.length >= LANGS.length - 1) { toast('Garde au moins une langue'); return; } S.excluded = S.excluded.includes(v) ? S.excluded.filter(x => x !== v) : [...S.excluded, v]; S.langsSet = true; saveS(); render(); }
  else if (a === 'unfilter') { const { q } = parseHash(); q.delete(el.dataset.k); if (el.dataset.k === 'set') q.delete('r'); ADR.hash = '#/recherche' + (q.toString() ? '?' + q : ''); }
  else if (a === 'export') exportCol();
  else if (a === 'wipe') ask('Effacer ta collection et tes réglages sur cet appareil ?', 'Tout effacer', () => { try { Object.keys(localStorage).filter(k => k.startsWith(STORE) || k === 'callit.anthropicKey' || k === 'callit.liveIA').forEach(k => localStorage.removeItem(k)); } catch (e) {} ADR.hash = '#/'; location.reload(); });
});
document.addEventListener('change', e => {
  if ((e.target.id === 'ctrfile' || e.target.id === 'ctrfile2') && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; ctrPhoto(f); return; }
  if (e.target.id === 'scanfile' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; runScan(f); return; }
  const el = e.target; const a = el.dataset && el.dataset.act; if (!a) return;
  if (a === 'game') { switchGame(el.value); }
  else if (a === 'sort') { S.sort = el.value; saveS(); shown = 60; render(); }
  else if (a === 'uilang') { S.ui = el.value; S.nameLang = el.value; presetLangs(); saveS(); location.reload(); }
  else if (a === 'set') { const av = userCur(); S[el.dataset.k] = el.value; saveS(); if (userCur() !== av) changeMonnaie(av); render(); }
  else if (a === 'exclsearch') { S.exclSearch = el.checked; saveS(); }
  else if (a === 'pushtype') { pushSetType(el.dataset.k, el.checked); const n = document.querySelector('[data-act="rgpli"][data-v="alertes"] .rg-val'); if (n) n.textContent = pushCompte(); }
  else if (a === 'anylang') { el.checked ? anyLang.add(el.dataset.key) : anyLang.delete(el.dataset.key); save('anyLang', [...anyLang]); toast(el.checked ? 'Cette carte s\'affichera dans toutes les langues' : 'Exception retirée'); }
  else if (a === 'import') importCol(el.files[0]);
  else if (a === 'hclean') { histClean = el.checked; drawHist(); }
  else if (a === 'ctrgraders') { S.soumettre = el.checked; saveS();
    // Sur le résultat du centrage, la mesure est finie : le jury s'ouvre tout de suite (publication, ou création du compte)
    if (el.checked && el.closest('.vc') && window.CallItSalles) CallItSalles.depuisAnalyse(); }
});
let searchT;
document.addEventListener('focusin', e => { if (PKM && e.target.id === 'q') loadCameos(); }); // le nombre de caméos d'un Pokémon est alors là avec ses cartes
document.addEventListener('input', e => {
  if (e.target.id === 'deckq') { const v = e.target.value.trim().toLowerCase(); let n = 0; document.querySelectorAll('#metadecks > .line').forEach(el => { const ok = !v || el.dataset.hay.includes(v); el.style.display = ok ? '' : 'none'; n += ok; }); const none = document.getElementById('deckq-none'); if (none) none.style.display = n ? 'none' : ''; return; }
  if (e.target.id === 'agq') { agSearch(e.target.value); return; }
  if (e.target.id === 'aq') { clearTimeout(searchT); searchT = setTimeout(() => { artistQ = e.target.value; artistShown = 30; render(true); }, 150); return; }
  if (e.target.id !== 'q') return;
  clearTimeout(searchT);
  searchT = setTimeout(() => { const { q } = parseHash(); const raw = e.target.value; raw.trim() ? q.set('q', raw) : q.delete('q'); q.delete('cameo'); history.replaceState(null, '', '#/recherche' + (q.toString() ? '?' + q : '')); render(true); }, 180);
});
document.addEventListener('submit', e => {
  const fm = e.target.dataset.form;
  if (fm === 'ctrask') { e.preventDefault(); const i = e.target.querySelector('#ctrq'); ctrAskSend(i.value); return; }
  if (fm === 'newdeck' || fm === 'editdeck') {
    e.preventDefault(); const f = e.target, name = f.name.value.trim().slice(0, 60) || F('Mon deck'), list = parseDeckText(f.list.value);
    if (fm === 'newdeck') { const nd = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, list, created: new Date().toISOString().slice(0, 10), game: GAME }; myDecks.unshift(nd); saveDecks(); ADR.hash = '#/mondeck/' + nd.id; }
    else { const d = myDecks.find(x => x.id === f.dataset.id); if (d) { d.name = name; d.list = list; d.updated = new Date().toISOString().slice(0, 10); saveDecks(); } deckEditId = ''; render(); }
    const bad = list.filter(x => !x[4]).length; toast(bad ? F(bad > 1 ? '{0} lignes non reconnues : vérifie le nom' : '{0} ligne non reconnue : vérifie le nom', bad) : F('Deck enregistré')); return;
  }
  if (fm === 'cptcode') { e.preventDefault(); compteValider(e.target); return; }
  if (e.target.dataset.act === 'testeur') { e.preventDefault(); sendTester(e.target); return; }
  if (e.target.dataset.act === 'magic') { e.preventDefault(); const v = e.target.email.value.trim(), x = e.submitter ? e.submitter.value === 'connecter' : acctMode === 'connecter'; if (x !== (acctMode === 'connecter')) acctMode = x ? 'connecter' : 'creer'; if (v) { const f = e.target; sendMagicLink(v, x).then(r => { if (r && r !== 'inconnu' && r !== 'deja') { toast(compteErreur(r, v)); return; } if (r !== 'inconnu') testerNote(f, v); render(); if (r !== 'inconnu') codeVise(); if (r === 'deja') codeDit(compteErreur(r, v)); }); } return; }
  if (e.target.dataset.act !== 'search') return; e.preventDefault(); const i = e.target.querySelector('input'); i.blur();
});
