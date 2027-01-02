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
  const B = Object.assign({ cond: 'NM', taille: 'm', alpha: 1, petite: false }, load('bulle', {}));
  B.show = Object.assign({ img: true, etat: true, langue: true, details: false, max: true, autres: true }, B.show || {});
  const saveB = () => save('bulle', B), pctB = () => CallItMax.pct(); // le même pourcentage que partout (mon-max.js)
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
  const lv = { etat: 'off', mode: 'cherche', key: null, cand: null, n: 0, vu: 0, t0: 0, lang: null, grad: false, soc: 'PSA', note: 10, maxEur: null, panneau: null, paye: null, euCond: 'NM', cv: null, iaRate: false };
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
    return `<div class="bl-card">${B.show.img ? `<span class="bl-img">${cimg(c)}</span>` : ''}<div class="bl-info"><b class="bl-name">${esc(cardName(c))}</b><div class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</div>
        <div class="bl-price num">${e ? eur(e.mid) : '—'}</div><div class="small">${e ? (e.kind === 'cote' ? tr('Cote, moyenne 30 jours') : F('Estimation {0}', (st.lang ? langueH(st.lang) + ' ' : '') + etatH(B.cond))) : tr('Pas de cote')}</div></div></div>
      ${B.show.max && e && pctB() ? `<div class="bl-max">${F('Mon max ({0} %) :', pctB())} <b class="num">${eur(e.mid * pctB() / 100)}</b></div>` : ''}
      ${B.show.etat ? `<div class="chips bl-chips">${CONDS.map(([k]) => chip(B.cond === k, 'cond', k, condDot(k) + k)).join('')}</div>` : ''}
      ${B.show.langue && c.langs && c.langs.length > 1 ? `<div class="chips bl-chips">${chip(!st.lang, 'lang', '', 'Toutes')}${c.langs.map(l => chip(st.lang === l, 'lang', l, langueH(l))).join('')}</div>` : ''}
      ${B.show.details ? `<div class="bl-det small"><span>Moy. 30 j</span> <b class="num">${eur(pos(moy30(c)))}</b> · <span>Moy. 7 j</span> <b class="num">${eur(pos(pf(c, 'avg7')))}</b> · <span>Prix bas</span> <b class="num">${eur(pos(pf(c, 'low')))}</b></div>` : ''}
      ${al ? `<div class="bl-alert">${esc(al)}</div>` : ''}
      ${others.length ? `<div class="small bl-lab">Pas celle-ci ?</div><div class="bl-list">${others.map(row).join('')}</div>` : ''}
      <button type="button" class="linkbtn bl-fiche" data-b="fiche">Ouvrir la fiche</button>`;
  }
  const estPromo = c => !!(c && c.set && (/promo|black star/i.test((c.set.name && (c.set.name.en || c.set.name.fr)) || '') || /-p$|^p-|promo/i.test(c.set.id || '') || c.pr));
  const row = c => { const b = API().basePrice(c); return `<button type="button" class="bl-row" data-b="pick" data-v="${esc(c.key)}"><span><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span></span><b class="num">${b ? eur(b.v) : '—'}</b></button>`; };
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
      ${peutSuivre() ? `<label class="bl-check"><input type="checkbox" data-bia="1"${B.iaLive ? ' checked' : ''}> ${tr('Lire le live : utiliser une de mes lectures si la carte n’est pas reconnue')}</label>` : ''}
      <div class="bl-lab">Mon prix max (% de la cote)</div><input id="blpct" inputmode="numeric" value="${pctB() || ''}" aria-label="Pourcentage de la cote">
      <button type="button" class="btn small primary" data-b="cfg" style="margin-top:10px">Terminé</button></div>`;
  }
  /* ---------- « Lire le live » (version du 11/12/2026, maquette validée) ----------
     L'utilisateur dit quand le vendeur montre une nouvelle carte (« Nouvelle carte ») : la bulle cherche (cercle et barre
     qui avancent), affiche la carte trouvée et ne bouge plus jusqu'à la carte suivante. Pas trouvée en 12 s : « Réessayer »
     ou « Lire la carte » (une de ses lectures du mois). Bandeau : cote CallIt! et sa courbe 30 j, mon max, prix du milieu des
     annonces eBay « Achat immédiat » par état (≥ 3 annonces, sinon notre estimation, en gris) dans la langue choisie,
     gradées par société et note, liens eBay puis Cardmarket, et « Je l'ai eu ! » qui ajoute la carte à la collection. */
  const CHERCHE_MS = 12000;
  // Les mêmes drapeaux que partout dans l'appli (29/12/2026) : les drapeaux en émoji s'écrivent « FR », « GB » sur Windows
  const FLAG = Object.fromEntries(Object.keys(LANG_FLAG).map(k => [k, `<i class="lg-pic" aria-hidden="true">${LANG_FLAG[k]}</i>`]));
  const COND_TXT = { EX: '#16161a', GD: '#16161a', LP: '#16161a' };
  const SOCS = ['PSA', 'CGC', 'BGS', 'PCA'], NOTES = [10, 9, 8, 7];
  const caseIA = () => `<label class="bl-check small bl-lv-ia"><input type="checkbox" data-bia="1"${B.iaLive ? ' checked' : ''}> ${tr('Carte pas reconnue : utiliser une lecture')}</label>`;
  const nomL = l => tr((LANG[l] || { name: l }).name);
  const langDe = c => (lv.lang && c.langs.includes(lv.lang) ? lv.lang : (B.lang && c.langs.includes(B.lang) ? B.lang : prefLang(c)));
  const ebayL = l => (l === 'zh-tw' || l === 'zh-cn' ? 'zh' : l);
  // Annonces eBay de la carte (serveur CallIt!, gardées 6 h là-bas) ; une demande par carte et langue
  const EB = new Map(), EBW = new Set();
  function annoncesEbay(c, l) {
    const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, k = c.key + '|' + l + '|' + m;
    if (EB.has(k)) return EB.get(k);
    EB.set(k, 'attente');
    fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c), m, l: ebayL(l), v: c.set && c.set.date && c.set.date < '2021' ? '1' : '0' }))
      .then(r => (r.ok ? r.json() : null)).catch(() => null)
      .then(d => { EB.set(k, d || null); EBW.forEach(f => { try { f(c, l); } catch (e) {} }); if (lv.key === c.key && lv.mode === 'carte') draw(); });
    return 'attente';
  }
  // Courbe de la cote sur 30 jours : la même que la fiche (nos relevés du matin)
  const HB = new Map();
  function courbe(c) {
    if (!c.cm || typeof histPer !== 'function') return null;
    if (!HB.has(c.key)) {
      HB.set(c.key, null);
      const n = histCle(c.cm, c);
      (HIST.has(n) ? Promise.resolve() : fetch('historique/' + n + '.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(h => { if (h) HIST.set(n, h); }).catch(() => {}))
        .then(() => {
          const h = HIST.get(n); if (!h) return;
          HB.set(c.key, histPts(h, c.cm));
          if (lv.key === c.key && lv.mode === 'carte') draw();
        });
    }
    return histPer(c, HB.get(c.key) || [], B.per || 30);
  }
  /* Mini-courbe de la cote (14/12/2026, « c'est quoi cette courbe ? ») :
     - échelle d'au moins 12 % de haut : un écart de 2 % reste presque plat (avant, le min et le max prenaient toute la hauteur
       et une cote stable avait l'air de grimper) ;
     - ligne pointillée = le prix de départ du pourcentage (notre premier relevé, comme sur la fiche), à côté de la date
       du premier et du dernier point ; couleur neutre quand la variation est de 0 % ;
     - changement de période : l'ancienne courbe se transforme en la nouvelle (règle « flow », jamais de fondu). */
  const SPK_N = 41, SPK = new Map();
  function sparkYs(s) {
    const v = s.pts.map(p => p[1]), t = s.pts.map(p => p[0].getTime()), a = t[0], z = t[t.length - 1] - a || 1;
    const base = s.base || v[0], lo = Math.min(base, ...v), hi = Math.max(base, ...v), mid = (lo + hi) / 2, span = Math.max(hi - lo, mid * 0.12) || 1;
    const y = x => Math.round((12 - (x - mid) / span * 18) * 10) / 10, ys = [];
    for (let i = 0, k = 0; i < SPK_N; i++) {
      const ti = a + z * i / (SPK_N - 1);
      while (k < t.length - 2 && t[k + 1] < ti) k++;
      const f = t[k + 1] > t[k] ? Math.min(1, Math.max(0, (ti - t[k]) / (t[k + 1] - t[k]))) : 1;
      ys.push(y(v[k] + (v[k + 1] - v[k]) * f));
    }
    return { ys, ref: y(base) };
  }
  const sens = pc => (pc > 0 ? 'gain' : pc < 0 ? 'loss' : 'zero');
  const spkPts = ys => ys.map((y, i) => `${Math.round(i * 800 / (SPK_N - 1)) / 10},${y}`).join(' ');
  function spark(s, k) {
    if (!s || s.pts.length < 2) return '';
    const { ys, ref } = sparkYs(s), l = spkPts(ys);
    return `<svg class="bl-spk ${sens(s.pc)}" viewBox="0 0 80 24" preserveAspectRatio="none" aria-hidden="true"${k ? ` data-k="${k}" data-ys="${ys.join(' ')}" data-ref="${ref}"` : ''}><line class="bl-spk-ref" x1="0" x2="80" y1="${ref}" y2="${ref}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2.5" vector-effect="non-scaling-stroke"/><polygon points="0,24 ${l} 80,24" fill="currentColor" opacity=".13"/><polyline points="${l}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  // Bloc complet : courbe, dates du premier et du dernier point, variation (même chiffre que la ligne pointillée)
  function sparkBloc(s, k) {
    if (!s || s.pts.length < 2 || s.pc == null) return '';
    const L = typeof LOCALE !== 'undefined' ? LOCALE : undefined, d = x => x.toLocaleDateString(L, { day: 'numeric', month: 'short' }).replace(/\.$/, '');
    const t0 = s.pts[0][0], t1 = s.pts[s.pts.length - 1][0], ref = tr('Pointillés : cote du premier jour.');
    if (k) queueMicrotask(sparkMorph);
    return `<span class="bl-k10-cb" title="${esc(F('Cote du {0} au {1}.', d(t0), d(t1)) + ' ' + ref)}">${spark(s, k)}<span class="bl-spk-d"><span>${esc(d(t0))}</span><span>${esc(d(t1))}</span></span><b class="bl-k10-pc ${sens(s.pc)}">${s.pc > 0 ? '+' : ''}${s.pc} %</b></span>`;
  }
  // Transformation continue de l'ancienne courbe vers la nouvelle (450 ms) ; reprend où elle en était si l'écran se redessine
  function sparkMorph() {
    const docs = [document]; try { const w = window.documentPictureInPicture && window.documentPictureInPicture.window; if (w) docs.push(w.document); } catch (e) {}
    docs.forEach(doc => doc.querySelectorAll('svg.bl-spk[data-k]:not([data-vu])').forEach(svg => {
      svg.setAttribute('data-vu', '1');
      const k = svg.dataset.k, ys = svg.dataset.ys.split(' ').map(Number), ref = +svg.dataset.ref, win = doc.defaultView || window;
      const col = win.getComputedStyle(svg).color, prev = SPK.get(k), now = win.performance.now();
      const fin = { ys, ref, col };
      if (!prev || win.matchMedia('(prefers-reduced-motion: reduce)').matches || (prev.fin.ys.join() === ys.join() && prev.fin.ref === ref && prev.fin.col === col && !prev.anim)) { SPK.set(k, { fin, cur: fin }); return; }
      const de = prev.cur, t0 = now, D = 450, poly = svg.querySelector('polyline'), pg = svg.querySelector('polygon'), ln = svg.querySelector('line');
      const pas = tt => {
        const t = Math.min(1, tt), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const cy = ys.map((y, i) => Math.round((de.ys[i] + (y - de.ys[i]) * e) * 10) / 10), cr = de.ref + (ref - de.ref) * e, l = spkPts(cy);
        poly.setAttribute('points', l); pg.setAttribute('points', `0,24 ${l} 80,24`); ln.setAttribute('y1', cr); ln.setAttribute('y2', cr);
        svg.style.color = t < 1 ? `color-mix(in srgb, ${col} ${Math.round(e * 100)}%, ${de.col})` : '';
        const cur = { ys: cy, ref: cr, col: svg.style.color || col };
        SPK.set(k, { fin, cur, anim: t < 1 });
      };
      pas(0);
      const tic = () => { if (!svg.isConnected) return; const t = (win.performance.now() - t0) / D; pas(t); if (t < 1) win.requestAnimationFrame(tic); };
      win.requestAnimationFrame(tic);
    }));
  }
  /* Prix par état (non gradée) : une seule source pour toute la rangée (02/01/2027). « NM 84 € » venait des annonces eBay, « EX ≈27 € » de la
     cote : ensemble, ils ne voulaient rien dire. Tout vient de la cote ; les annonces eBay (3 au moins par état) seulement si la carte n'en a pas. */
  function prixEtats(c, l, d) {
    const A = API(), cur = d && d.devise, cote = LV_CONDS.map(k => { const x = A.estimer(c, { cond: k, lang: l }); return { k, v: x ? x.mid : null, est: true }; });
    return cote.some(x => x.v != null) ? cote : LV_CONDS.map(k => {
      const e = d && d.etats && d.etats[k], v = e && e.n >= 3 && cur ? enEur(e.med, cur) : null;
      if (v != null) return { k, v, n: e.n };
      return { k, v: null, est: true };
    });
  }
  // Sous les prix : combien d'annonces eBay et, non gradée, le prix du milieu (un prix demandé, pas une vente)
  function srcEbay(d0, d, soc) {
    const b = d && !soc && d.brutes, nb = d ? (soc ? Object.values((d.notes || {})[soc] || {}).reduce((a, x) => a + x.n, 0) : (b || {}).n || 0) : null, v = b && b.n >= 3 && b.med && d.devise ? enEur(b.med, d.devise) : null;
    return `<span class="bl-src-t">${d0 === 'attente' ? esc(tr('Annonces eBay…')) : !nb ? esc(tr('Pas d’annonce eBay : notre estimation')) : v ? F('{0} annonces eBay, vers {1}', nb, `<b class="num">${eur(v)}</b>`) : F(nb > 1 ? '{0} annonces eBay' : '{0} annonce eBay', nb)}</span>`;
  }
  function prixNotes(d, soc) {
    soc = soc || lv.soc;
    const o = d && d.notes && d.notes[soc], cur = d && d.devise;
    return NOTES.map(n => { const x = o && o[n], v = x && cur ? enEur(x.med, cur) : null; return { k: soc + ' ' + n, n0: n, v, n: x ? x.n : 0, est: x ? x.n < 3 : false }; });
  }
  function maxDe(c, l, d) {
    if (lv.maxEur != null) return { v: lv.maxEur, sous: tr('montant choisi') };
    if (!pctB()) return null;
    if (lv.grad) { const p = prixNotes(d).find(x => x.n0 === lv.note); return p && p.v ? { v: p.v * pctB() / 100, sous: F('{0} % du prix {1}', pctB(), lv.soc + ' ' + lv.note) } : null; }
    const e = API().estimer(c, { cond: 'NM', lang: l });
    return e ? { v: e.mid * pctB() / 100, sous: F('{0} % de la cote', pctB()) } : null;
  }
  const marque = `<b class="call">Call</b><span class="it">It!</span>`;
  const radar = (on) => `<span class="bl-radar${on ? '' : ' rate'}" aria-hidden="true"></span>`;
  const stopBtn = `<button type="button" class="iconbtn sm bl-stop" data-b="lvstop" aria-label="${tr('Arrêter la lecture du live')}">⏸</button>`;
  function statutCherche() {
    if (lv.statut === 'ia') return tr('Lecture de la carte…');
    if (lv.statut === 'hesite' && lv.cand) { const c = BYKEY.get(lv.cand); if (c) return F('Je crois voir {0}… je vérifie.', esc(cardName(c))); }
    return tr('Montre-la en entier et bien droite.');
  }
  function liveHtml() {
    if (lv.etat === 'demande') return `<div class="bl-lv bl-lv-etat">${radar(true)}<div class="bl-lv-t"><b>${tr('Partage de l’écran')}</b><span class="small">${tr('Accepte le partage de l’écran pour commencer.')}</span></div>${stopBtn}</div>`;
    if (lv.mode === 'cherche') return `<div class="bl-lv bl-lv-cherche"><div class="bl-lv-etat">${radar(true)}<div class="bl-lv-t"><b>${tr('Je cherche la carte…')}</b><span class="small" id="blst">${statutCherche()}</span></div><button type="button" class="btn small soft" data-b="annule">${tr('Annuler')}</button></div><div class="bl-barre"><span style="animation-duration:${Math.max(0.5, (CHERCHE_MS - (Date.now() - lv.t0)) / 1000)}s"></span></div>${caseIA()}</div>`;
    if (lv.mode === 'rate' || !lv.key) {
      const ia = window.CallItIA && API().iaPret && API().iaPret() && lv.cv;
      return `<div class="bl-lv"><div class="bl-lv-etat">${radar(false)}<div class="bl-lv-t"><b>${lv.mode === 'rate' ? tr('Carte pas trouvée') : tr('Prêt')}</b><span class="small">${lv.mode === 'rate' ? (lv.iaRate ? tr('La lecture ne l’a pas reconnue non plus.') : tr('Elle était trop coupée ou en mouvement.')) : tr('Touche « Nouvelle carte » quand le vendeur montre une carte.')}</span></div>${stopBtn}</div>
        <div class="bl-b2">${lv.mode === 'rate' ? `<button type="button" class="btn small primary" data-b="nouvelle">${tr('Réessayer')}</button>${ia && !lv.iaRate ? `<button type="button" class="btn small soft" data-b="ia">${tr('Lire la carte')}</button>` : ''}` : `<button type="button" class="btn small primary" data-b="nouvelle">${tr('Nouvelle carte')}</button>`}</div></div>`;
    }
    const c = BYKEY.get(lv.key), l = langDe(c), d0 = annoncesEbay(c, l), d = d0 === 'attente' ? null : d0;
    const cote = API().estimer(c, { cond: 'NM', lang: l }), s = courbe(c), mx = maxDe(c, l, d);
    const tete = `<div class="bl-t10"><button type="button" class="bl-lv-img" data-b="fiche" aria-label="${tr('Ouvrir la fiche')}">${cimg(c)}</button><div class="bl-t10-n"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span></div>${lv.mode === 'eu' ? `<button type="button" class="iconbtn sm bl-stop" data-b="eufin" aria-label="${tr('Fermer')}">✕</button>` : stopBtn}</div>`;
    if (lv.mode === 'eu') return euHtml(c, l, d, mx, tete);
    const perL = n => { const x = (typeof HIST_PER !== 'undefined' ? HIST_PER : []).find(q => q[0] === n); return x ? tr(x[1]) : n + ' j'; };
    const kc = `<div class="bl-k10"><div class="bl-k10-c bl-k10-cote"><span class="bl-k10-l">${F('Cote {0}', marque)}</span><button type="button" class="bl-k10-f" data-b="fiche"><b class="num">${cote ? eur(cote.mid) : '—'}</b>${s && s.pts.length > 1 ? sparkBloc(s, 'b' + c.key) : `<span class="bl-k10-s">${tr('Courbe sur la fiche')}</span>`}</button>${s && s.pts.length > 1 ? `<span><button type="button" class="bl-pill bl-per" data-b="perp">${perL(s.days)} ▾</button></span>` : ''}</div>
      <button type="button" class="bl-k10-c" data-b="maxp"><span class="bl-k10-l">${tr('Mon max')}</span><span class="bl-k10-v"><b class="num g">${mx ? eur(mx.v) : '—'}</b><span class="bl-pc">${lv.maxEur != null ? (userCur() === 'EUR' ? '€' : userCur()) : pctB() ? pctB() + ' %' : tr('Choisir')} ▾</span></span><span class="bl-k10-s">${mx ? mx.sous : ''}</span></button></div>`;
    const panneau = lv.panneau === 'max' ? `<div class="bl-rg">${[60, 70, 80, 90].map(v => `<button type="button" class="bl-opt${lv.maxEur == null && pctB() === v ? ' on' : ''}" data-b="pct" data-v="${v}">${v} %</button>`).join('')}<label class="bl-eur"><input id="blmax" type="number" inputmode="decimal" min="0" step="1" placeholder="${tr('Autre')}" value="${lv.maxEur != null ? Math.round(toUser(lv.maxEur)) : ''}"><span>${esc(userCur() === 'EUR' ? '€' : userCur())}</span></label></div>`
      : lv.panneau === 'lang' ? `<div class="bl-rg bl-wrap">${c.langs.map(x => `<button type="button" class="bl-opt${x === l ? ' on' : ''}" data-b="langue" data-v="${x}">${FLAG[x] || ''} ${esc(nomL(x))}</button>`).join('')}</div>`
      : lv.panneau === 'soc' ? `<div class="bl-rg">${SOCS.map(x => `<button type="button" class="bl-opt${x === lv.soc ? ' on' : ''}" data-b="soc" data-v="${x}">${x}</button>`).join('')}</div>` : '';
    const langBtn = `<button type="button" class="bl-pill" data-b="langp">${FLAG[l] || ''} ${esc(nomL(l).length > 11 ? (LANG[l] || { short: l }).short : nomL(l))} ▾</button>`;
    const src = srcEbay(d0, d, lv.grad ? lv.soc : '');
    const segB = (on, v, t) => `<button type="button" class="${on ? 'on' : ''}" data-b="grad" data-v="${v}" data-t="${tr(t)}">${tr(t)}</button>`;
    const seg = `<span class="bl-seg">${segB(!lv.grad, 0, 'Non gradée')}${segB(lv.grad, 1, 'Gradée')}</span>`;
    const cells = lv.grad
      ? prixNotes(d).map(p => `<button type="button" class="bl-lv-p${p.est || !p.v ? ' est' : ''}${p.n0 === lv.note ? ' vu' : ''}" data-b="note" data-v="${p.n0}"><i class="bl-cnd gr">${esc(p.k)}</i><b class="num">${p.v ? eur(p.v) : '—'}</b><span class="n">${p.n ? F(p.n > 1 ? '{0} ann.' : '{0} ann.', p.n) : tr('aucune')}</span></button>`).join('')
      : prixEtats(c, l, d).map(p => `<span class="bl-lv-p${p.est ? ' est' : ''}"><i class="bl-cnd" style="--c:${COND_COL[p.k]};--t:${COND_TXT[p.k] || '#fff'}">${p.k}</i><b class="num">${p.v ? (p.est ? '<small>≈</small>' : '') + eur(p.v) : '—'}</b>${p.est ? '' : `<span class="n">${F('{0} ann.', p.n)}</span>`}</span>`).join('');
    const eb = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(ebayQuery(c, l) + (lv.grad ? ' ' + lv.soc + ' ' + lv.note : ''))}&LH_BIN=1`);
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, [l], 'NM') : `https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}`;
    const liens = boutonsAchat(eb, cm, lv.grad ? '' : filtreH(l, 'NM'), true);
    const perPan = lv.panneau === 'per' ? `<div class="bl-rg">${(typeof HIST_PER !== 'undefined' ? HIST_PER : [[30, '1 mois']]).map(([n, l]) => { const ok = !s || !s.av || s.av.includes(n); return `<button type="button" class="bl-opt${(s ? s.days : (B.per || 30)) === n ? ' on' : ''}" data-b="per" data-v="${n}"${ok ? '' : ' disabled'}>${tr(l)}</button>`; }).join('')}</div>` : '';
    return `<div class="bl-lv bl-v10">${tete}${kc}${lv.panneau === 'max' ? panneau : ''}${perPan}
      <div class="bl-lv-prix">${cells}</div><div class="bl-src">${src}${lv.grad ? `<button type="button" class="bl-pill" data-b="socs">${lv.soc} ▾</button>` : ''}${langBtn}</div>${lv.panneau === 'soc' || lv.panneau === 'lang' ? panneau : ''}<div class="bl-src">${seg}</div>
      <div class="bl-b10"><button type="button" class="btn small soft" data-b="eu">${tr('Je l’ai eu !')}</button><button type="button" class="btn small primary" data-b="nouvelle">${tr('Nouvelle carte')}</button></div>${liens}</div>`;
  }
  // « Je l'ai eu ! » : prix payé (le max proposé), état (ou note si gradée), langue, puis ajout à la collection
  function euHtml(c, l, d, mx, tete) {
    const cur = userCur() === 'EUR' ? '€' : userCur();
    const paye = lv.paye != null ? lv.paye : mx ? Math.round(prixAff(mx.v)) : '';
    const ecart = mx && lv.paye != null ? Math.round(prixAff(mx.v) - lv.paye) : null;
    const choix = lv.grad
      ? `<button type="button" class="bl-pill" data-b="socs">${lv.soc} ▾</button>${NOTES.map(n => `<button type="button" class="bl-opt${lv.note === n ? ' on' : ''}" data-b="eunote" data-v="${n}">${n}</button>`).join('')}`
      : LV_CONDS.map(k => `<button type="button" class="bl-cndb${(lv.euCond || 'NM') === k ? ' on' : ''}" style="--c:${COND_COL[k]};--t:${COND_TXT[k] || '#fff'}" data-b="eucond" data-v="${k}">${k}</button>`).join('');
    return `<div class="bl-lv bl-v10">${tete}<span class="small bl-eu-t">${tr('Je l’ai eu ! Ajoute-la à ta collection.')}</span>
      <div class="bl-rg"><span class="small bl-lab">${tr('Payé')}</span><label class="bl-eur big"><input id="blpaye" type="number" inputmode="decimal" min="0" step="1" value="${paye}"><span>${esc(cur)}</span></label><span class="small bl-ecart" id="blecart">${ecart == null ? '' : ecart > 0 ? F('{0} sous ton max', eur(fromUserToEur(ecart))) : ecart < 0 ? F('{0} au-dessus de ton max', eur(fromUserToEur(-ecart))) : tr('pile ton max')}</span></div>
      ${lv.panneau === 'soc' ? `<div class="bl-rg">${SOCS.map(x => `<button type="button" class="bl-opt${x === lv.soc ? ' on' : ''}" data-b="soc" data-v="${x}">${x}</button>`).join('')}</div>` : ''}
      <div class="bl-rg">${choix}<button type="button" class="bl-pill bl-fin" data-b="langp" aria-label="${esc(nomL(l))}">${FLAG[l] || esc((LANG[l] || { short: l }).short)} ▾</button></div>
      ${lv.panneau === 'lang' ? `<div class="bl-rg bl-wrap">${c.langs.map(x => `<button type="button" class="bl-opt${x === l ? ' on' : ''}" data-b="langue" data-v="${x}">${FLAG[x] || ''} ${esc(nomL(x))}</button>`).join('')}</div>` : ''}
      <div class="bl-b10"><button type="button" class="btn small soft" data-b="eufin">${tr('Annuler')}</button><button type="button" class="btn small bl-add" data-b="euok"><span>${tr('Ajouter à')} ${marque}</span></button></div></div>`;
  }
  // Deux vrais boutons côte à côte : eBay d'abord (lien partenaire signalé), puis les offres Cardmarket déjà filtrées
  function boutonsAchat(eb, cm, filtre, court) {
    return `<div class="bl-go"><a class="bl-gb" href="${esc(eb.url)}" target="_blank" rel="noopener${eb.partner ? ' sponsored' : ''}"><b class="bl-ebay">${window.EBAY_LOGO ? `<span class="ebay-marque">${EBAY_LOGO}</span>` : 'eBay'} ↗</b><span>${eb.partner ? tr('lien partenaire') : tr('Achat immédiat')}</span></a><a class="bl-gb" href="${esc(cm)}" target="_blank" rel="noopener"><b>${court ? 'Cardmarket' : tr('Offres Cardmarket')} ↗</b><span>${filtre || esc(tr('Toutes langues'))}</span></a></div>`; // filtre : déjà prêt à afficher (drapeau et pastille)
  }
  // Partagé avec le Mode Live (live.js) : mêmes prix eBay par état, même courbe, mêmes boutons, même feu d'artifice
  window.CallItPrix = {
    annonces: annoncesEbay, prixEtats, srcEbay, prixNotes: (d, soc) => prixNotes(d, soc), spark, sparkBloc, feu: el => feu(el), boutonsAchat, FLAG, COND_TXT, SOCS,
    quandPret(f) { EBW.add(f); },
  };
  function ajouterCollection() {
    const c = BYKEY.get(lv.key); if (!c || typeof collection === 'undefined') return false;
    const l = langDe(c), inp = app.querySelector('#blpaye'), p = inp && inp.value !== '' ? +inp.value : null;
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: c.key, lang: l, cond: lv.grad ? 'NM' : (lv.euCond || 'NM'), rev: false,
      grader: lv.grad ? lv.soc : '', grade: lv.grad ? String(lv.note) : '', val: null, qty: 1, paid: p != null && p >= 0 ? p : null, cur: userCur(), date: new Date().toISOString().slice(0, 10), note: '' };
    collection.push(rec); saveCol(); if (typeof recordHistory === 'function') recordHistory();
    return true;
  }
  // Feu d'artifice (1,4 s, couleurs CallIt! et des états) ; rien si l'appareil demande moins d'animations
  function feu(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas'), r = el.getBoundingClientRect(), k = devicePixelRatio || 1;
    cv.className = 'bl-feu'; cv.width = r.width * k; cv.height = r.height * k; el.appendChild(cv);
    const x = cv.getContext('2d'), cols = ['#4cc98a', '#368439', '#8aa833', '#c99a12', '#d9761f', '#ffffff'], t0 = performance.now();
    const B3 = [[0.22, 0.3, 0, 0], [0.78, 0.26, 0.18, 3], [0.5, 0.16, 0.36, 1]];
    (function f(now) {
      const t = (now - t0) / 1000; x.clearRect(0, 0, cv.width, cv.height);
      for (const [bx, by, d0, ci] of B3) {
        const tt = t - d0; if (tt < 0 || tt > 1.2) continue;
        for (let i = 0; i < 34; i++) {
          const a = i / 34 * Math.PI * 2 + ci, R = 0.17 * cv.width * (0.75 + ((i * 37) % 10) / 40), e = 1 - Math.pow(1 - Math.min(tt, 1), 3), dd = e * R, g = tt * tt * 0.06 * cv.height;
          const px = bx * cv.width + Math.cos(a) * dd, py = by * cv.height + Math.sin(a) * dd + g, d2 = Math.max(0, dd - R * 0.28);
          const qx = bx * cv.width + Math.cos(a) * d2, qy = by * cv.height + Math.sin(a) * d2 + g * 0.8, c = cols[(i + ci) % cols.length];
          x.globalAlpha = Math.max(0, 1 - Math.max(0, tt - 0.35) * 1.4);
          const gr = x.createLinearGradient(qx, qy, px, py); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, c);
          x.strokeStyle = gr; x.lineWidth = 1.4 * k; x.lineCap = 'round'; x.beginPath(); x.moveTo(qx, qy); x.lineTo(px, py); x.stroke();
          x.fillStyle = c; x.beginPath(); x.arc(px, py, 1.6 * k, 0, 7); x.fill();
        }
      }
      if (t < 1.6) requestAnimationFrame(f); else cv.remove();
    })(t0);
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
    if (on) { Object.assign(lv, { etat: 'demande', key: null, cand: null, n: 0, vieux: false, flou: 0, panneau: null }); chercher(); if (API() && API().iaPret) API().iaPret(); nat('taille', 'live'); draw(); nat('suivre', true); }
    else { lv.etat = 'off'; nat('suivre', false); nat('taille', B.taille); app.querySelector('.bulle').outerHTML = view(); }
  }
  // « Nouvelle carte » : on oublie la carte affichée et on cherche la suivante (12 s au plus)
  function chercher() {
    lv.ancienne = lv.mode === 'carte' ? lv.key : lv.ancienne || null;
    Object.assign(lv, { mode: 'cherche', key: null, cand: null, t0: Date.now(), vieux: false, flou: 0, statut: null, panneau: null, maxEur: null, paye: null, lang: null, iaFait: false, iaRate: false });
    lv.votes.clear(); lv.voteVu.clear(); nat('encore');
    // L'appli n'envoie une image que si l'écran change : sans image du tout pendant 12 s, on le dit quand même
    clearTimeout(lv.tm); lv.tm = setTimeout(() => { if (lv.etat === 'marche' && lv.mode === 'cherche') { lv.mode = 'rate'; draw(); } }, CHERCHE_MS + 500);
  }
  function trouvee() { lv.mode = 'carte'; lv.vieux = false; lv.panneau = null; hautVue = 0; }
  // « Lire la carte » après un échec : sur la dernière image, avec une lecture du mois (geste de l'utilisateur)
  async function lectureIA() {
    if (!lv.cv || !window.CallItIA) return;
    lv.mode = 'cherche'; lv.t0 = Date.now(); lv.statut = 'ia'; draw(); clearTimeout(lv.tm);
    const j = await CallItIA.identify(lv.cv.toDataURL('image/jpeg', 0.9)).catch(() => null);
    if (lv.mode !== 'cherche') return;
    if (j && j.results && j.results.length && (j.sure || j.results.length === 1)) { lv.key = j.results[0].key; trouvee(); } else { lv.mode = 'rate'; lv.iaRate = true; }
    lv.statut = null; draw();
  }
  function majStatut() { const e = app.querySelector('#blst'); if (e) e.innerHTML = statutCherche(); }
  /* Une image de l'écran : la bulle est grisée (zone), puis la carte est lue comme avec « Scanner » (CallItLiveAPI.lireCarte :
     carte repérée et redressée, dessin, puis nom et numéro si le dessin hésite), sur le téléphone, sans IA.
     Vote sur les dernières images : chaque lecture donne des voix à la carte vue (plus si elle est sûre), les voix des images
     précédentes s'effacent de moitié à chaque image. Une carte s'affiche quand elle a nettement plus de voix que les autres.
     Plus aucune voix pour la carte affichée depuis 3 images : elle reste, grisée (« dernière carte lue »).
     Encore rien après 2 images d'une même carte et lectures IA disponibles : une lecture IA (une seule par carte montrée). */
  const VOTE_MIN = 3;
  // IA sans geste : avec la clé de l'appareil, ou si l'utilisateur l'a permis dans les réglages de la bulle (ses lectures du mois)
  const iaLive = () => { try { return !!(API().iaPret && API().iaPret() && window.CallItIA && (CallItIA.auto() || B.iaLive)); } catch (e) { return false; } };
  lv.votes = new Map(); lv.voteVu = new Map(); lv.flou = 0; lv.vieux = false;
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
      if (lv.etat === 'demande') { lv.etat = 'marche'; chercher(); change = true; }
      // Carte affichée (ou formulaire, ou pas trouvée) : rien à lire tant que l'utilisateur ne demande pas une nouvelle carte
      if (lv.mode !== 'cherche') return;
      if (Date.now() - lv.t0 > CHERCHE_MS) { lv.mode = 'rate'; change = true; return; }
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = data; });
      const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
      // Écran protégé (image noire) : on le dit et on arrête
      const t = g.getImageData(0, 0, cv.width, cv.height).data; let m = 0; for (let i = 0; i < t.length; i += 4096) m = Math.max(m, t[i], t[i + 1], t[i + 2]);
      if (m < 12) { toast(F('Cette appli cache son écran : impossible de lire la carte.')); liveOn(false); return; }
      if (zone) { g.fillStyle = '#808080'; g.fillRect(zone[0] * cv.width - 4, zone[1] * cv.height - 4, (zone[2] - zone[0]) * cv.width + 8, (zone[3] - zone[1]) * cv.height + 8); }
      for (const [k, v] of lv.votes) { const n = v / 2; if (n < 0.4) lv.votes.delete(k); else lv.votes.set(k, n); }
      lv.cv = cv; // gardée pour « Lire la carte » si la carte n'est pas trouvée
      const r = await API().lireCarte(cv);
      if (lv.mode !== 'cherche') return; // l'utilisateur a annulé pendant la lecture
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
      if (decider()) { trouvee(); change = true; } else majStatut();
      // Rien de sûr depuis 2 images et l'IA est disponible (lectures du compte) : une lecture IA pour cette carte
      // Une seule lecture IA par carte montrée : si l'image reste la même (carte posée, vendeur qui parle), on ne relit pas
      // tant qu'une nouvelle carte n'a pas été vue (lv.iaFait remis à zéro quand la carte affichée change), ou 30 s plus tard
      // Une seule lecture IA par carte cherchée (remise à zéro par « Nouvelle carte »)
      if (!change && lv.flou >= 2 && !lv.iaFait && iaLive()) {
        lv.iaFait = true;
        lv.statut = 'ia'; majStatut();
        const j = window.CallItIA ? await CallItIA.identify(cv.toDataURL('image/jpeg', 0.9)).catch(() => null) : null;
        if (lv.mode !== 'cherche') return;
        if (j && j.results && j.results.length && j.sure) { voter(j.results[0].key, 6); if (decider()) { trouvee(); change = true; } }
        if (lv.statut === 'ia') { lv.statut = 'rien'; majStatut(); }
      }
      if (lv.mode === 'cherche' && Date.now() - lv.t0 > CHERCHE_MS) { lv.mode = 'rate'; change = true; }
    } catch (e) { /* image suivante */ }
    finally { if (change) draw(); nat('pret'); }
  }

  /* ---------- Actions ---------- */
  let tmr = 0;
  app.addEventListener('input', ev => {
    if (!isBulle()) return;
    const t = ev.target;
    if (t.id === 'bq') { st.q = t.value.trim(); clearTimeout(tmr); tmr = setTimeout(() => { st.results = search(st.q); st.key = st.results.length === 1 ? st.results[0].key : null; st.lang = null; st.cfg = false; draw(); }, 120); }
    else if (t.id === 'blpaye') { lv.paye = t.value === '' ? null : +t.value; const c = BYKEY.get(lv.key), e = app.querySelector('#blecart'); if (c && e) { const mx = maxDe(c, langDe(c), null), x = mx && lv.paye != null ? Math.round(prixAff(mx.v) - lv.paye) : null; e.textContent = x == null ? '' : x > 0 ? F('{0} sous ton max', eur(fromUserToEur(x))) : x < 0 ? F('{0} au-dessus de ton max', eur(fromUserToEur(-x))) : tr('pile ton max'); } }
    else if (t.id === 'blpct') CallItMax.garder(t.value);
  });
  app.addEventListener('change', ev => {
    if (!isBulle()) return;
    const k = ev.target.dataset && ev.target.dataset.bshow; if (k) { B.show[k] = ev.target.checked; saveB(); }
    if (ev.target.dataset && ev.target.dataset.bia) { B.iaLive = ev.target.checked; saveB(); }
    if (ev.target.id === 'blmax') { const n = parseFloat(ev.target.value); lv.maxEur = n > 0 ? fromUserToEur(n) : null; lv.panneau = null; draw(); }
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
    else if (a === 'nouvelle') { chercher(); draw(); }
    else if (a === 'annule') { clearTimeout(lv.tm); lv.mode = lv.ancienne ? 'carte' : 'rate'; lv.key = lv.ancienne || null; draw(); }
    else if (a === 'ia') lectureIA();
    else if (a === 'eu') { lv.mode = 'eu'; lv.panneau = null; lv.paye = null; draw(); }
    else if (a === 'eufin') { lv.mode = 'carte'; lv.panneau = null; draw(); }
    else if (a === 'euok') { if (ajouterCollection()) { lv.mode = 'carte'; lv.panneau = null; draw(); const r = app.querySelector('.bl-lv'); if (r) { feu(r); r.insertAdjacentHTML('beforeend', `<div class="bl-ok"><b>✓ ${tr('Ajoutée à ta collection')}</b></div>`); setTimeout(() => { const o = app.querySelector('.bl-ok'); if (o) o.remove(); }, 1800); } } }
    else if (a === 'perp') { lv.panneau = lv.panneau === 'per' ? null : 'per'; draw(); }
    else if (a === 'per') { B.per = +v; saveB(); lv.panneau = null; draw(); }
    else if (a === 'maxp') { lv.panneau = lv.panneau === 'max' ? null : 'max'; draw(); }
    else if (a === 'pct') { CallItMax.garder(v); lv.maxEur = null; lv.panneau = null; draw(); }
    else if (a === 'langp') { lv.panneau = lv.panneau === 'lang' ? null : 'lang'; draw(); }
    else if (a === 'langue') { lv.lang = v; B.lang = v; saveB(); lv.panneau = null; draw(); }
    else if (a === 'grad') { lv.grad = v === '1'; lv.panneau = null; draw(); }
    else if (a === 'socs') { lv.panneau = lv.panneau === 'soc' ? null : 'soc'; draw(); }
    else if (a === 'soc') { lv.soc = v; lv.panneau = null; draw(); }
    else if (a === 'note' || a === 'eunote') { lv.note = +v; draw(); }
    else if (a === 'eucond') { lv.euCond = v; draw(); }
    else if (a === 'lvstop') liveOn(false);
    else if (a === 'fiche' && (lv.etat !== 'off' ? lv.key : st.key)) { const h = '#/carte/' + encodeURIComponent(lv.etat !== 'off' ? lv.key : st.key); if (N) nat('ouvrirAppli', h); else location.hash = h; }
  });
  // Appelé par l'appli quand on rouvre la bulle : le curseur revient dans la recherche, texte sélectionné
  window.CallItBulle = {
    // « Lire le live » : une image de l'écran (data:) et la place de la bulle [x0, y0, x1, y1] en parts de l'écran
    image(data, zone) { lireImage(data, zone); },
    // Banc d'essai : « Nouvelle carte » avant chaque carte montrée
    nouvelle() { chercher(); draw(); },
    // Essais de l'écran (captures) : affiche une carte comme si elle venait d'être trouvée
    montrer(key) { if (!BYKEY.has(key)) return false; if (lv.etat === 'off') { lv.etat = 'marche'; nat('taille', 'live'); } lv.key = key; trouvee(); draw(); return true; },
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
  ecran(function () {
    if (isBulle()) {
      if (grande) { grande = false; nat('taille', B.taille); } // retour de la mesure : la bulle reprend sa taille
      document.body.classList.add('bulle-mode'); document.title = 'Bulle · CallIt!';
      if (!app.querySelector('.bulle')) { app.innerHTML = view(); if (lv.etat !== 'off') draw(); if (B.alpha !== 1) nat('transparence', B.alpha); }
      else draw();
      return true;
    }
    document.body.classList.remove('bulle-mode');
  });
  if (isBulle()) render();
})();
