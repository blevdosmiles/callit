/* CallIt! · Bulle (#/bulle) : la page affichée dans la bulle flottante de l'appli Android, par-dessus un live eBay.
   On tape un numéro (150/165, SWSH020, 4/102…) ou un nom, la cote s'affiche tout de suite.
   Tout se règle ici (taille, transparence, éléments affichés, état et langue par défaut, prix max) et s'améliore
   sans nouvelle version de l'appli. Dans l'appli, la fenêtre est pilotée par l'objet natif « CallItBulleNatif ».
   Ce fichier ajoute aussi le bouton « Bulle » du Mode Live (appli Android 0.5 et plus). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;
  const N = window.CallItBulleNatif || null;
  const API = () => window.CallItLiveAPI;
  const SHOW = [['img', 'Image'], ['etat', 'État'], ['langue', 'Langue'], ['details', 'Moyennes et prix bas'], ['max', 'Mon prix max'], ['autres', 'Autres versions']];
  const B = Object.assign({ cond: 'NM', maxPct: 70, taille: 'm', alpha: 1, petite: false }, load('bulle', {}));
  B.show = Object.assign({ img: true, etat: true, langue: true, details: false, max: true, autres: true }, B.show || {});
  const saveB = () => save('bulle', B);
  const st = { q: '', key: null, lang: null, results: [], cfg: false, promo: false };
  window.addEventListener('callit:jeu', () => { Object.assign(st, { q: '', key: null, lang: null, results: [] }); }); // changement de jeu
  const isBulle = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] === 'bulle';
  const nat = (f, ...a) => { try { if (N && typeof N[f] === 'function') N[f](...a); } catch (e) {} };
  // Appli Android 0.9 et plus : la bulle peut prendre une image de l'écran (partage d'écran accordé par l'utilisateur)
  const peutCapturer = () => { try { return !!(N && typeof N.capturer === 'function' && N.peutCapturer()); } catch (e) { return false; } };
  let grande = false; // panneau agrandi le temps d'une mesure
  // Appli Android avec « Lire le live » (10/12/2026) : l'appli envoie des images de l'écran tant que c'est allumé
  const peutSuivre = () => { try { return !!(N && typeof N.suivre === 'function' && N.peutSuivre()); } catch (e) { return false; } };
  /* lv.etat : off | demande | marche ; lv.key = carte affichée ; lv.cand = carte vue une fois (attend une 2e lecture) */
  const lv = { etat: 'off', key: null, cand: null, n: 0, vu: 0 };
  const LV_CONDS = ['NM', 'EX', 'GD', 'LP'];

  /* ---------- Recherche : numéro et code de set d'abord (comme le scan), puis le nom ---------- */
  function search(q) {
    const A = API(); if (!A || !q) return [];
    const seen = new Set(), out = [], add = c => { if (c && !seen.has(c.key)) { seen.add(c.key); out.push(c); } };
    if (/\d/.test(q)) A.liveMatch(q).results.forEach(add);
    if (q.length >= 2) A.find(q).forEach(add);
    return out.slice(0, 60);
  }
  const pos = v => (v > 0 ? v : null);

  /* ---------- Affichage ---------- */
  const chip = (on, act, v, label) => `<button type="button" class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-b="${act}" data-v="${esc(v)}">${label}</button>`;
  function cardHtml(c) {
    const A = API(), e = A.estimer(c, { cond: B.cond, lang: st.lang });
    const al = A.alertOf(c);
    const others = B.show.autres ? st.results.filter(x => x.key !== c.key).slice(0, 4) : [];
    return `<div class="bl-card">${B.show.img ? `<span class="bl-img">${cimg(c)}</span>` : ''}<div class="bl-info"><b class="bl-name">${esc(cardName(c))}</b><div class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</div>
        <div class="bl-price num">${e ? eur(e.mid) : '—'}</div><div class="small">${e ? (e.kind === 'cote' ? tr('Cote, moyenne 30 jours') : esc(F('Estimation {0}', B.cond + (st.lang ? ' · ' + (LANG[st.lang] || { short: st.lang }).short : '')))) : tr('Pas de cote')}</div></div></div>
      ${B.show.max && e ? `<div class="bl-max">${F('Mon max ({0} %) :', B.maxPct)} <b class="num">${eur(e.mid * B.maxPct / 100)}</b></div>` : ''}
      ${B.show.etat ? `<div class="chips bl-chips">${CONDS.map(([k]) => chip(B.cond === k, 'cond', k, k)).join('')}</div>` : ''}
      ${B.show.langue && c.langs && c.langs.length > 1 ? `<div class="chips bl-chips">${chip(!st.lang, 'lang', '', 'Toutes')}${c.langs.map(l => chip(st.lang === l, 'lang', l, esc((LANG[l] || { short: l }).short))).join('')}</div>` : ''}
      ${B.show.details ? `<div class="bl-det small"><span>Moy. 30 j</span> <b class="num">${eur(pos(pf(c, 'avg30')))}</b> · <span>Moy. 7 j</span> <b class="num">${eur(pos(pf(c, 'avg7')))}</b> · <span>Prix bas</span> <b class="num">${eur(pos(pf(c, 'low')))}</b></div>` : ''}
      ${al ? `<div class="bl-alert">${esc(al)}</div>` : ''}
      ${others.length ? `<div class="small bl-lab">Pas celle-ci ?</div><div class="bl-list">${others.map(row).join('')}</div>` : ''}
      <button type="button" class="linkbtn bl-fiche" data-b="fiche">Ouvrir la fiche</button>`;
  }
  const estPromo = c => !!(c && c.set && (/promo|black star/i.test((c.set.name && (c.set.name.en || c.set.name.fr)) || '') || /-p$|^p-|promo/i.test(c.set.id || '') || c.pr));
  const row = c => { const b = API().basePrice(c); return `<button type="button" class="bl-row" data-b="pick" data-v="${esc(c.key)}"><span><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span></span><b class="num">${b ? eur(b.v) : '—'}</b></button>`; };
  function bodyHtml() {
    if (!DB || !API()) return `<div class="small bl-hint">Chargement des cartes…</div>`;
    if (st.cfg) return cfgHtml();
    const c = st.key && BYKEY.get(st.key);
    if (c) return cardHtml(c);
    if (st.results.length) {
      // « Promos seulement » : un numéro comme 22 existe dans des dizaines de sets ; les promos d'un live passent devant
      const promos = st.results.filter(estPromo), liste = st.promo && promos.length ? promos : st.results;
      const filtre = promos.length && promos.length < st.results.length ? `<div class="bl-filtre">${chip(st.promo, 'promo', '1', F('Promos seulement ({0})', promos.length))}</div>` : '';
      return `${filtre}<div class="bl-list">${liste.slice(0, 12).map(row).join('')}</div>`;
    }
    if (st.q.length >= 1) return `<div class="small bl-hint">${esc(F('Rien trouvé pour « {0} ». Essaie le numéro complet (ex. 4/102) ou le nom.', st.q))}</div>`;
    return `<div class="small bl-hint">${F('Tape le numéro de la carte montrée (ex. {0}) ou son nom : la cote s’affiche tout de suite.', '<b>150/165</b>, <b>SWSH020</b>')}</div>`;
  }
  function cfgHtml() {
    const seg = (act, cur, opts) => `<div class="face bl-seg">${opts.map(([v, l]) => `<button type="button" data-b="${act}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
    return `<div class="bl-cfg">
      ${N ? `<div class="bl-lab">Taille de la bulle</div>${seg('taille', B.taille, [['s', 'Petite'], ['m', 'Moyenne'], ['l', 'Grande']])}
      <div class="bl-lab">Transparence</div>${seg('alpha', B.alpha, [['1', 'Aucune'], ['0.9', 'Légère'], ['0.75', 'Forte']])}
      <div class="bl-lab">Pastille</div>${seg('petite', B.petite, [['false', 'Normale'], ['true', 'Petite']])}` : ''}
      <div class="bl-lab">Afficher</div>${SHOW.map(([k, l]) => `<label class="bl-check"><input type="checkbox" data-bshow="${k}"${B.show[k] ? ' checked' : ''}> ${l}</label>`).join('')}
      ${peutSuivre() ? `<label class="bl-check"><input type="checkbox" data-bia="1"${B.iaLive ? ' checked' : ''}> ${tr('Lire le live : lecture IA si la carte n’est pas reconnue (utilise tes lectures IA)')}</label>` : ''}
      <div class="bl-lab">Mon prix max (% de la cote)</div><input id="blpct" inputmode="numeric" value="${B.maxPct}" aria-label="Pourcentage de la cote">
      <button type="button" class="btn small primary" data-b="cfg" style="margin-top:10px">Terminé</button></div>`;
  }
  /* ---------- « Lire le live » : bandeau compact, la carte montrée et sa cote par état ---------- */
  // Lecture IA en secours, à portée de doigt (avant : cachée sous ⚙)
  const caseIA = () => `<label class="bl-check small bl-lv-ia"><input type="checkbox" data-bia="1"${B.iaLive ? ' checked' : ''}> ${tr('Lecture IA si la carte n’est pas reconnue')}</label>`;
  // Ce que fait la bulle quand aucune carte n'est encore affichée : l'utilisateur voit qu'elle travaille
  function statutVide() {
    if (lv.etat === 'demande') return tr('Accepte le partage de l’écran pour commencer.');
    if (lv.statut === 'ia') return tr('Lecture IA de la carte…');
    if (lv.statut === 'hesite' && lv.cand) { const c = BYKEY.get(lv.cand); if (c) return F('Je crois voir {0}… je vérifie.', esc(cardName(c))); }
    if (lv.n) return F('Je regarde le live : {0} images lues, pas encore de carte reconnue.', lv.n);
    return tr('Je lis la carte dès qu’elle est bien visible dans le live.');
  }
  function liveHtml() {
    const A = API(), c = lv.key && BYKEY.get(lv.key);
    const stop = `<button type="button" class="iconbtn sm bl-lv-stop" data-b="lvstop" aria-label="Arrêter la lecture du live">⏸</button>`;
    if (!c) return `<div class="bl-lv bl-lv-vide"><span class="bl-lv-dot${lv.etat === 'marche' ? ' on' : ''}"></span><span class="bl-lv-txt"><span class="small">${lv.etat === 'demande' ? tr('Accepte le partage de l’écran pour commencer.') : statutVide()}</span>${caseIA()}</span>${stop}</div>`;
    const e0 = A.estimer(c, { cond: 'NM' });
    const cells = LV_CONDS.map(k => { const e = A.estimer(c, { cond: k }); return `<span class="bl-lv-p"><span class="small">${k}</span><b class="num">${e ? eur(e.mid) : '—'}</b></span>`; }).join('');
    return `<div class="bl-lv${lv.vieux ? ' vieux' : ''}"><div class="bl-lv-haut"><button type="button" class="bl-lv-img" data-b="fiche" aria-label="Ouvrir la fiche">${cimg(c)}</button>
      <div class="bl-lv-nom"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span>
      <span class="small bl-lv-max"><span class="bl-lv-dot${lv.etat === 'marche' ? ' on' : ''}"></span>${lv.vieux ? tr('Dernière carte lue') + ' · ' : ''}${e0 ? F('Mon max ({0} %) :', B.maxPct) + ` <b class="num">${eur(e0.mid * B.maxPct / 100)}</b>` : tr('Pas de cote')}</span></div>${stop}</div>
      <div class="bl-lv-prix">${cells}</div></div>`;
  }
  function view() {
    return `<div class="bulle"><form class="bl-top" data-bform="1" autocomplete="off"><input id="bq" type="search" enterkeyhint="search" placeholder="Numéro ou nom" aria-label="Numéro ou nom de la carte" value="${esc(st.q)}">
      <button type="button" class="iconbtn sm" data-b="cfg" aria-label="Réglages de la bulle" aria-pressed="${st.cfg}">⚙</button></form>
      ${peutSuivre() || peutCapturer() ? `<div class="bl-actions">${peutSuivre() ? `<div class="bl-ecran"><button type="button" class="btn small primary" data-b="lvgo">${F('Lire le live')}</button><span class="bl-lv-txt"><span class="small">${F('La cote de la carte montrée s’affiche toute seule.')}</span>${caseIA()}</span></div>` : ''}${peutCapturer() ? `<div class="bl-ecran"><button type="button" class="btn small soft" data-b="ecran">${F('Mesurer')}</button><span class="small">${F('Le centrage de la carte affichée derrière.')}</span></div>` : ''}</div>` : ''}
      <div id="bbody">${bodyHtml()}</div></div>`;
  }
  const draw = () => {
    if (lv.etat !== 'off') { const r = app.querySelector('.bulle'); if (r) { r.innerHTML = liveHtml(); ajuster(r); } return; }
    const b = app.querySelector('#bbody'); if (b) b.innerHTML = bodyHtml(); else if (app.querySelector('.bulle')) app.querySelector('.bulle').outerHTML = view();
  };
  // « Lire le live » : la fenêtre prend la hauteur de ce qui est affiché (appli 0.13 et plus, sinon taille « live » fixe)
  let hautVue = 0;
  function ajuster(r) {
    const lvEl = r.querySelector('.bl-lv'); if (!lvEl) return;
    lvEl.querySelectorAll('img').forEach(i => { if (!i.complete) i.addEventListener('load', () => ajuster(r), { once: true }); });
    const cs = getComputedStyle(r), h = Math.ceil(lvEl.getBoundingClientRect().height + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom));
    if (Math.abs(h - hautVue) < 4) return; hautVue = h; nat('hauteur', h);
  }
  function liveOn(on) {
    hautVue = 0;
    if (on) { Object.assign(lv, { etat: 'demande', key: null, cand: null, n: 0, vieux: false, flou: 0, iaAt: 0 }); lv.votes.clear(); lv.voteVu.clear(); if (API() && API().iaPret) API().iaPret(); nat('taille', 'live'); draw(); nat('suivre', true); }
    else { lv.etat = 'off'; nat('suivre', false); nat('taille', B.taille); app.querySelector('.bulle').outerHTML = view(); }
  }
  /* Une image de l'écran : la bulle est grisée (zone), puis la carte est lue comme avec « Scanner » (CallItLiveAPI.lireCarte :
     carte repérée et redressée, dessin, puis nom et numéro si le dessin hésite), sur le téléphone, sans IA.
     Vote sur les dernières images : chaque lecture donne des voix à la carte vue (plus si elle est sûre), les voix des images
     précédentes s'effacent de moitié à chaque image. Une carte s'affiche quand elle a nettement plus de voix que les autres.
     Plus aucune voix pour la carte affichée depuis 3 images : elle reste, grisée (« dernière carte lue »).
     Encore rien après 2 images d'une même carte et lectures IA disponibles : une lecture IA (une seule par carte montrée). */
  const VOTE_MIN = 3;
  // IA sans geste : avec la clé de l'appareil, ou si l'utilisateur l'a permis dans les réglages de la bulle (ses lectures du mois)
  const iaLive = () => { try { return !!(API().iaPret && API().iaPret() && window.CallItIA && (CallItIA.auto() || B.iaLive)); } catch (e) { return false; } };
  lv.votes = new Map(); lv.voteVu = new Map(); lv.flou = 0; lv.vieux = false; lv.iaAt = 0;
  // Une voix pour une carte ; une édition au même dessin qu'une carte déjà votée compte pour celle-ci (même carte en vrai)
  function voter(key, v) {
    const M = window.CallItEmpreinte && CallItEmpreinte.memeDessin;
    let k = key; if (!lv.votes.has(k) && M) for (const x of lv.votes.keys()) if (M(x, key)) { k = x; break; }
    lv.votes.set(k, (lv.votes.get(k) || 0) + v); lv.voteVu.set(k, lv.n);
    // La carte affichée sous une autre édition : la voix va à celle affichée
    if (lv.key && k !== lv.key && M && M(lv.key, k)) { lv.votes.set(lv.key, (lv.votes.get(lv.key) || 0) + lv.votes.get(k)); lv.votes.delete(k); lv.voteVu.set(lv.key, lv.n); }
  }
  function decider() {
    const top = [...lv.votes.entries()].sort((a, b) => b[1] - a[1]);
    const [k1, v1] = top[0] || [null, 0], v2 = top[1] ? top[1][1] : 0;
    if (k1 && v1 >= VOTE_MIN && v1 >= 2 * v2 + 1) {
      if (k1 !== lv.key || lv.vieux) { lv.key = k1; lv.vieux = false; lv.vu = Date.now(); return true; }
    }
    return false;
  }
  async function lireImage(data, zone) {
    let change = false;
    try {
      if (lv.etat === 'off' || !API() || !API().lireCarte) return;
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = data; });
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
      // Écran protégé (image noire) : on le dit et on arrête
      const t = g.getImageData(0, 0, cv.width, cv.height).data; let m = 0; for (let i = 0; i < t.length; i += 4096) m = Math.max(m, t[i], t[i + 1], t[i + 2]);
      if (m < 12) { toast(F('Cette appli cache son écran : impossible de lire la carte.')); liveOn(false); return; }
      if (zone) { g.fillStyle = '#808080'; g.fillRect(zone[0] * cv.width - 4, zone[1] * cv.height - 4, (zone[2] - zone[0]) * cv.width + 8, (zone[3] - zone[1]) * cv.height + 8); }
      for (const [k, v] of lv.votes) { const n = v / 2; if (n < 0.4) lv.votes.delete(k); else lv.votes.set(k, n); }
      const r = await API().lireCarte(cv);
      lv.n++;
      lv.dernier = r ? { via: r.via, vue: r.vue, cherche: !!r.cherche, sure: r.sure, best: r.best, gap: r.gap, keys: (r.results || []).slice(0, 3).map(c => c.key) } : null;
      if (r && r.results && r.results.length) {
        const c = r.results[0];
        /* Poids mesurés sur le banc d'essai (600 images, 10/12/2026) : dessin sûr à distance ≤ 40 : 235 justes, 0 fausse ;
           dessin pas sûr mais proche (≤ 20) : 36 justes, 2 fausses ; texte seul (dessin loin) : 14 justes, 214 fausses. */
        const d = r.best == null ? 99 : r.best;
        const v = r.sure && r.via === 'dessin' && d <= 40 ? 4 : r.sure ? 1 : d <= 20 ? 2 : d <= 40 ? 1.5 : 0.3;
        // Carte nette et différente : les voix des cartes d'avant comptent beaucoup moins (le vendeur a changé de carte)
        if (v >= 4) for (const [k, x] of lv.votes) { const M = window.CallItEmpreinte && CallItEmpreinte.memeDessin; if (k !== c.key && !(M && M(k, c.key))) lv.votes.set(k, x * 0.25); }
        voter(c.key, v);
      }
      lv.flou = r && r.sure ? 0 : lv.flou + 1;
      lv.cand = r && r.results && r.results.length ? r.results[0].key : null;
      lv.statut = lv.cand && r.best != null && r.best <= 40 ? 'hesite' : 'rien';
      change = decider();
      if (!lv.key) change = true; // rien d'affiché : on montre que la bulle travaille
      // La carte affichée n'a plus de voix : elle reste, grisée
      // (aucune voix pour elle sur les 2 dernières images)
      if (lv.key && !lv.vieux && lv.n - (lv.voteVu.get(lv.key) || 0) >= 2) { lv.vieux = true; change = true; }
      // Rien de sûr depuis 2 images et l'IA est disponible (lectures du compte) : une lecture IA pour cette carte
      // Une seule lecture IA par carte montrée : si l'image reste la même (carte posée, vendeur qui parle), on ne relit pas
      // tant qu'une nouvelle carte n'a pas été vue (lv.iaFait remis à zéro quand la carte affichée change), ou 30 s plus tard
      if (lv.key !== lv.iaKey) lv.iaFait = false;
      if (!change && lv.flou >= 2 && !(lv.iaFait && Date.now() - lv.iaAt < 30000) && Date.now() - lv.iaAt > 8000 && iaLive()) {
        lv.iaFait = true; lv.iaKey = lv.key;
        lv.iaAt = Date.now();
        if (!lv.key) { lv.statut = 'ia'; draw(); }
        const j = window.CallItIA ? await CallItIA.identify(cv.toDataURL('image/jpeg', 0.9)).catch(() => null) : null;
        if (j && j.results && j.results.length && j.sure) { voter(j.results[0].key, 6); change = decider() || change; }
        if (lv.statut === 'ia') { lv.statut = 'rien'; change = true; }
      }
      if (lv.etat === 'demande') { lv.etat = 'marche'; change = true; }
    } catch (e) { /* image suivante */ }
    finally { if (change) draw(); nat('pret'); }
  }

  /* ---------- Actions ---------- */
  let tmr = 0;
  app.addEventListener('input', ev => {
    if (!isBulle()) return;
    const t = ev.target;
    if (t.id === 'bq') { st.q = t.value.trim(); clearTimeout(tmr); tmr = setTimeout(() => { st.results = search(st.q); st.key = st.results.length === 1 ? st.results[0].key : null; st.lang = null; st.cfg = false; draw(); }, 120); }
    else if (t.id === 'blpct') { const n = parseInt(t.value, 10); if (n >= 5 && n <= 200) { B.maxPct = n; saveB(); } }
  });
  app.addEventListener('change', ev => {
    if (!isBulle()) return;
    const k = ev.target.dataset && ev.target.dataset.bshow; if (k) { B.show[k] = ev.target.checked; saveB(); }
    if (ev.target.dataset && ev.target.dataset.bia) { B.iaLive = ev.target.checked; saveB(); }
  });
  app.addEventListener('submit', ev => {
    if (!isBulle() || !ev.target.dataset.bform) return; ev.preventDefault();
    clearTimeout(tmr); st.q = ev.target.querySelector('input').value.trim(); st.results = search(st.q);
    // Un numéro seul (ex. 150/165) existe dans plusieurs sets : on montre la liste plutôt que de choisir au hasard
    const numOnly = /^[\d\s/]+$/.test(st.q) && st.results.length > 1;
    st.key = st.results[0] && !numOnly ? st.results[0].key : null; st.lang = null; st.cfg = false; draw(); ev.target.querySelector('input').blur();
  });
  app.addEventListener('click', ev => {
    if (!isBulle()) return;
    const el = ev.target.closest('[data-b]'); if (!el) return;
    const a = el.dataset.b, v = el.dataset.v;
    if (a === 'pick') { st.key = v; st.lang = null; draw(); }
    else if (a === 'promo') { st.promo = !st.promo; draw(); }
    else if (a === 'cond') { B.cond = v; saveB(); draw(); }
    else if (a === 'lang') { st.lang = v || null; draw(); }
    else if (a === 'cfg') { st.cfg = !st.cfg; const b = app.querySelector('[data-b="cfg"][aria-pressed]'); if (b) b.setAttribute('aria-pressed', st.cfg); draw(); }
    else if (a === 'taille') { B.taille = v; saveB(); nat('taille', v); draw(); }
    else if (a === 'alpha') { B.alpha = +v; saveB(); nat('transparence', +v); draw(); }
    else if (a === 'petite') { B.petite = v === 'true'; saveB(); nat('pastille', B.petite); draw(); }
    else if (a === 'ecran') nat('capturer');
    else if (a === 'lvgo') liveOn(true);
    else if (a === 'lvstop') liveOn(false);
    else if (a === 'fiche' && (lv.etat !== 'off' ? lv.key : st.key)) { const h = '#/carte/' + encodeURIComponent(lv.etat !== 'off' ? lv.key : st.key); if (N) nat('ouvrirAppli', h); else location.hash = h; }
  });
  // Appelé par l'appli quand on rouvre la bulle : le curseur revient dans la recherche, texte sélectionné
  window.CallItBulle = {
    // « Lire le live » : une image de l'écran (data:) et la place de la bulle [x0, y0, x1, y1] en parts de l'écran
    image(data, zone) { lireImage(data, zone); },
    // Pour le banc d'essai (outils/essai_live_bulle.mjs) : ce que la bulle affiche
    etat() { return { key: lv.key, vieux: lv.vieux, n: lv.n, dernier: lv.dernier || null }; },
    // État envoyé par l'appli : marche, refus, arret, erreur
    suivi(etat) {
      if (etat === 'marche') { if (lv.etat === 'off') { lv.etat = 'demande'; nat('taille', 'live'); } draw(); return; }
      if (lv.etat === 'off') return;
      if (etat === 'refus') toast(F('Partage de l’écran refusé : rien n’est lu.'));
      else if (etat === 'erreur') toast(F('La lecture du live n’a pas pu démarrer. Réessaie.'));
      lv.etat = 'off'; nat('taille', B.taille); const b = app.querySelector('.bulle'); if (b) b.outerHTML = view();
    },
    ouverte() { if (lv.etat !== 'off') return; const q = app.querySelector('#bq'); if (q) { q.focus(); q.select(); } },
    // Image de l'écran prise par l'appli (« Mesurer la carte à l'écran ») : mesurée ici, jamais gardée
    capture(data, err) {
      if (!data) { toast(F(err === 'refus' ? 'Partage de l’écran refusé : rien n’est mesuré.' : 'L’image de l’écran n’a pas pu être prise. Réessaie.')); return; }
      const img = new Image();
      img.onload = () => {
        // Une appli qui protège son écran donne une image noire : on le dit plutôt que de mesurer du noir
        const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 64);
        const d = x.getImageData(0, 0, 32, 64).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i], d[i + 1], d[i + 2]);
        if (m < 12) { toast(F('Cette appli cache son écran. Partage plutôt l’annonce vers CallIt!.')); return; }
        // data: → fichier (sans fetch : la politique de sécurité du site n'autorise pas fetch sur data:)
        const bin = atob(data.slice(data.indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        if (!grande) { grande = true; nat('taille', 'xl'); }
        if (window.CallItAnnonce && CallItAnnonce.depuisEcran) CallItAnnonce.depuisEcran(new File([u8], 'ecran.jpg', { type: 'image/jpeg' }));
      };
      img.src = data;
    },
  };

  /* ---------- Bouton « Bulle » dans le Mode Live (appli Android avec la bulle) ---------- */
  const plugin = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Bulle;
  window.CallItBulleBouton = () => (plugin() ? `<button type="button" class="btn small primary" data-bulle-open="1">◉ Bulle par-dessus eBay</button>` : '');
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-bulle-open]'); if (!b || !plugin()) return;
    plugin().ouvrir().then(r => {
      if (r && r.autorisee === false) toast('Autorise « Afficher par-dessus les autres applis » pour CallIt!, puis reviens et touche à nouveau « Bulle ».');
      else toast('Bulle ouverte : va dans l’appli eBay, la pastille CallIt! reste par-dessus.');
    }).catch(() => toast('Impossible d’ouvrir la bulle'));
  });

  /* ---------- Branchement ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    if (isBulle()) {
      if (grande) { grande = false; nat('taille', B.taille); } // retour de la mesure : la bulle reprend sa taille
      document.body.classList.add('bulle-mode'); document.title = 'Bulle · CallIt!';
      if (!app.querySelector('.bulle')) { app.innerHTML = view(); if (lv.etat !== 'off') draw(); if (B.alpha !== 1) nat('transparence', B.alpha); }
      else draw();
      return;
    }
    document.body.classList.remove('bulle-mode');
    baseRender(keepFocus);
  };
  if (isBulle()) render();
})();
