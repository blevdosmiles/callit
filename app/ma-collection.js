/* CallIt! · Ma collection : valeur, ajout et modification d'un exemplaire, import et export. Son écran est dans collection.js et collection-ecran.js. */
'use strict';

/* Valeur de MES exemplaires : la cote, ajustée selon l'état et la langue de chacun. Une seule règle, lue aussi par le Mode Live (live.js).
   Ce sont des règles générales du marché, pas des ventes mesurées : la valeur s'affiche comme une estimation.
   État : Cardmarket donne une cote unique, surtout faite de ventes en très bon état (NM). */
const OWN_COND_K = { MT: 1, NM: 1, EX: 0.85, GD: 0.72, LP: 0.6, PL: 0.45, PO: 0.3 };
// Langue : la cote Cardmarket mélange toutes les langues. Écart habituel du marché européen par rapport à ce mélange :
// l'anglais se vend plus cher, les langues moins demandées moins cher (écart plus fort sur les cartes anciennes).
const OWN_LANG_K = { en: 1.15, de: 0.95, fr: 0.85, it: 0.8, es: 0.8, pt: 0.75, ja: 1, ko: 0.7, 'zh-tw': 0.7, 'zh-cn': 0.6, th: 0.5, id: 0.5 };
const OWN_LANG_K_OLD = { en: 1.25, de: 0.75, fr: 0.7, it: 0.6, es: 0.6, pt: 0.5 };
// Pas d'écart quand la carte n'existe que dans cette langue (sa cote ne mélange rien), quand ses langues ne sont pas connues
// (cartes hors base) ni pour les autres jeux (la règle vient du marché Pokémon)
// Holos anciennes (avant juillet 2003) : les beaux exemplaires européens sont rares, ils ne valent pas moins que la cote
// toutes langues (choix du 26/11/2026, après un Léviator Set de Base italien parti bien au-dessus de l'estimation).
const OWN_LANG_K_OLD_HOLO = { en: 1.25, de: 1, fr: 1, it: 1, es: 1, pt: 1 };
const ownLangK = (c, l) => (!l || !PKM || !c.langs.length || (c.langs.length === 1 && c.langs[0] === l) ? 1 : (isVintage(c) && (c.f & 1 ? OWN_LANG_K_OLD_HOLO : OWN_LANG_K_OLD)[l]) || OWN_LANG_K[l] || 1);
// Montant saisi par l'utilisateur dans une devise (prix payé, estimation) → euros
const curToEur = (v, cur) => { const r = cur && cur !== 'EUR' ? rate(cur) : null; return v == null ? null : r ? v / r : v; };
const ownPaid = it => (it.paid == null ? null : curToEur(it.paid, it.cur));
// Estimation d'UN exemplaire : { v (en euros), u (dans la devise affichée), how, base, ck, lk, holo } ou null si rien ne permet de l'estimer.
// how : 'moi' (ma propre estimation), 'paye' (gradée sans estimation : comptée au prix payé), 'cote' (la cote telle quelle), 'estim' (cote ajustée)
// u est arrondi comme tous les prix (394 €, 48 €, 3,27 €) : les totaux et les plus-values partent de ce montant, celui que l'on voit.
function ownValue(it, c) {
  if (it.grader) { const v = it.val > 0 ? curToEur(it.val, it.cur) : it.paid > 0 ? ownPaid(it) : null; return v == null ? null : { v, u: toUser(v), how: it.val > 0 ? 'moi' : 'paye' }; }
  const q = PKM ? (it.rev && quoteHolo(c)) || quote(c) : null, base = PKM ? (q ? q.v : null) : price(c);
  if (!(base > 0)) return null;
  const ck = OWN_COND_K[it.cond] || 1, lk = ownLangK(c, it.lang), v = base * ck * lk;
  return { v, u: prixAff(v), how: ck === 1 && lk === 1 ? 'cote' : 'estim', base, ck, lk, holo: !!(q && q.holo && it.rev) };
}
// Montant d'une ligne de la collection : sans centimes quand il tombe rond (305 €, 80 €), avec sinon (27,30 €, 1,50 €)
const ownMoney = x => { const y = Math.round(x * 100) / 100, a = Math.abs(y); return money(y, null, a >= 1000 || (a >= 10 && Number.isInteger(y)) ? 0 : 2); };

/* Valeur de la collection et mouvements réels du guide Cardmarket */
// value : valeur estimée de tout ; paid : tout ce qui a été payé ; gain et base : plus-value et mise des seuls éléments dont on connaît
// le prix payé ET la valeur (sinon une carte sans prix payé compterait comme un gain entier)
function portfolio(l = colVue(), sc = mesScelles()) { // la personne regardée (app/proches.js) ; l'accueil et le profil passent les miennes
  let value = 0, paid = 0, gain = 0, base = 0, n = 0;
  const add = (v, pd, q) => { if (v != null) value += v * q; if (pd != null) { paid += pd * q; if (v != null) { gain += (v - pd) * q; base += pd * q; } } };
  for (const it of l) {
    const c = BYKEY.get(it.key); if (!c) continue;
    const q = it.qty || 1, e = ownValue(it, c); n += q;
    add(e ? e.u : null, toUser(ownPaid(it)), q);
  }
  for (const it of sc) { const x = SEALED ? SEALED.byId.get(it.pid) : null; add(x ? prixAff(sPrice(x)) : null, toUser(ownPaid(it)), it.qty || 1); }
  return { value, paid, gain, base, n };
}
function recordHistory() {
  if (!DB || !collection.length) return;
  const HK = PKM ? 'history' : 'history.' + GAME, RK = PKM ? 'histRule' : 'histRule.' + GAME; const h = load(HK, {}); const day = priceDate().slice(0, 10) || new Date().toISOString().slice(0, 10);
  let v = 0, cote = 0, avant = 0; // valeur du jour (en euros) avec la règle actuelle, puis avec les deux précédentes
  for (const it of collection) {
    const c = BYKEY.get(it.key); if (!c) continue;
    const n = it.qty || 1, e = ownValue(it, c); if (e) v += e.v * n;
    if (!it.grader) { cote += (price(c) || 0) * n; avant += ((c.p && (c.p[1] != null ? c.p[1] : c.p[0])) || 0) * n; }
  }
  // Quand la règle change, les jours déjà notés sont ramenés une fois à la nouvelle, sinon la courbe ferait une fausse marche.
  // Règle 2 (25/11/2026) : la cote CallIt! au lieu de la « tendance ». Règle 3 : la valeur de chaque exemplaire (état, langue, cartes gradées).
  const rule0 = load(RK, PKM ? 1 : 2); let rule = rule0;
  const scale = k => { if (k > 0 && isFinite(k)) for (const d of Object.keys(h)) if (d !== day) h[d] = Math.round(h[d] * k * 100) / 100; };
  if (rule < 2) { if (avant > 0) scale(cote / avant); rule = 2; }
  if (rule < 3) { if (cote > 0) scale(v / cote); rule = 3; }
  if (rule !== rule0) save(RK, rule);
  h[day] = Math.round(v * 100) / 100; save(HK, h);
}
// « Mes decks » seulement pour ceux qui jouent (12/12/2026 : la plupart des collectionneurs ne jouent pas) :
// case « Je joue aussi » dans le menu ⋯ de Ma collection, ou dès qu'on a un deck.
const showDecks = () => !!S.joue || myDecks.length > 0;
// La valeur de la collection, en haut des quatre onglets : rien ne bouge en passant de l'un à l'autre (collection-ecran.js, 25/12/2026)
const colHaut = () => (window.CallItColScreen && CallItColScreen.haut ? CallItColScreen.haut() : '');
const colTabs = cur => `<div class="pad"><div class="ce-seg" role="tablist" aria-label="${esc(F('Ma collection'))}">${(chezProche() ? [['col', '#/collection', 'Cartes'], ['envies', '#/envies', 'Envies'], ['classeurs', '#/classeurs', 'Classeurs'], ['decks', '#/decks', 'Mes decks']] : [['col', '#/collection', 'Mes cartes'], ['envies', '#/envies', 'Mes envies'], ['classeurs', '#/classeurs', 'Mes classeurs'], ['decks', '#/decks', 'Mes decks']]).filter(([k]) => k !== 'decks' || cur === 'decks' || (!chezProche() && showDecks())).map(([k, h, l]) => `<a role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" href="${h}">${esc(F(l))}</a>`).join('')}</div></div>`;
// Ma collection : toutes mes cartes s'y voient, quel que soit leur état (le réglage « État minimum » ne sert qu'aux achats)
function viewCollection() { return window.CallItColScreen ? CallItColScreen.view() : `<div class="top top-start"><h1 class="title">Ma collection</h1></div>${tabs('collection')}`; }
function importBox(mode) {
  // Importer depuis une autre appli et exporter en CSV (import-collection.js, 13/12/2026) ; la sauvegarde CallIt! (JSON) reste en dessous
  const imp = !!window.CallItImport, apps = ['Collectr', 'Dex', 'PokéCardex', 'PriceCharting', 'Cardmarket', 'TCGplayer', 'Ton tableur'];
  if (mode === 'vide' && imp) return `<div class="panel stack ib-vide" style="margin-top:12px"><b style="font-size:var(--t-m)">Tu viens d’une autre appli ?</b><div class="sub">Récupère ta collection en une fois, avec un fichier Excel ou CSV, ou le lien de ta collection PriceCharting.</div><div class="ib-apps">${apps.map(a => `<a href="#/importer" data-act="import-nouveau" data-appli="${esc(a)}">${esc(tr(a))}</a>`).join('')}</div><div class="row" style="flex-wrap:wrap"><a class="btn small" href="#/importer" data-act="import-nouveau">Importer ma collection</a></div></div>`;
  return `<div style="margin-top:12px;border:1.5px dashed var(--field-line);border-radius:16px;padding:12px 14px" class="stack"><b style="font-size:var(--t-m)">${imp ? 'Importer ou exporter' : 'Sauvegarder ou importer'}</b>${imp ? `<div class="row" style="flex-wrap:wrap"><a class="btn small" href="#/importer" data-act="import-nouveau">Importer depuis une autre appli</a><button class="btn small" data-act="export-csv">Exporter en Excel (CSV)</button></div>${CallItImport.listeImports()}<div class="small ib-sauve">Sauvegarde CallIt! : <button class="lien" data-act="export">Sauvegarder</button> · <label class="lien">Importer<input type="file" accept="application/json,.json" data-act="import" class="sr"></label></div>` : `<div class="sub">Garde une copie de ta collection dans un fichier, ou importe une sauvegarde CallIt!.</div><div class="row" style="flex-wrap:wrap"><button class="btn small" data-act="export">Sauvegarder</button><label class="btn small">Importer une sauvegarde<input type="file" accept="application/json,.json" data-act="import" class="sr"></label></div>`}</div>`;
}

/* ---------- Formulaire d'ajout / modification ---------- */
// Ajout en un toucher (17/12/2026, test avec 6 profils : la fenêtre de 11 champs arrêtait le nouveau venu). L'exemplaire
// le plus courant : langue préférée, Near Mint, brute, un exemplaire, aujourd'hui. « Modifier » ouvre la fenêtre complète.
function quickAdd(key, surPlace) {
  const c = BYKEY.get(key); if (!c) return;
  collection.push(aQui({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key, lang: prefLang(c), cond: 'NM', rev: false, grader: '', grade: '', val: null, paid: null, cur: userCur(), qty: 1, date: new Date().toISOString().slice(0, 10), note: '' }));
  saveCol(); recordHistory(); if (!surPlace) { toast(motAjoutee()); render(); }
  return collection[collection.length - 1];
}
// Prix payé et quantité sur une seule ligne, le même morceau pour une carte et pour un scellé (01/01/2027)
const champPaye = (v, q) => `<div class="field fl"><span>${esc(F('Prix payé'))}</span><span class="fl-2"><input name="paid" inputmode="decimal" placeholder="${esc(userCur())}" aria-label="${esc(F('Prix payé'))} (${esc(userCur())})" value="${esc(v)}"><i aria-hidden="true">×</i><input class="fl-c" name="qty" type="number" min="1" max="999" aria-label="${esc(F('Quantité'))}" title="${esc(F('Quantité'))}" value="${q}"></span></div>`;
function openItemSheet(key, id, pre) { // pre : { lang, cond, rev } proposés (ex. depuis l'analyse de la carte)
  const c = BYKEY.get(key); const it = id ? collection.find(x => x.id === id) : null; if (!c) return;
  const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
  const others = LANGS.map(l => l[0]).filter(l => !langs.includes(l) && (c.set.reg === 'en' ? !ASIA.has(l) : ASIA.has(l)));
  const defLang = it ? it.lang : pre && pre.lang && LANG[pre.lang] ? pre.lang : prefLang(c);
  const hasRev = PKM && !!quoteHolo(c); // la carte existe aussi en reverse ou en holo, avec sa propre cote
  // Un montant déjà saisi (dans la devise du moment) est montré dans la devise affichée aujourd'hui
  const shown = v => (v == null ? '' : String(saisi(v, it.cur)).replace('.', ','));
  carteDe = it ? deQui(it) : quiVu(); // à qui elle est : le bouton à droite du nom (app/proches.js)
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog">${colExtra('photoField', it, c) || `<div class="between">${ligneDe(`<b style="font-size:var(--t-l)">${esc(cardName(c))}</b>`)}<span class="sub">${esc(setName(c.set))} · ${esc(numCode(c))}</span></div>`}
  ${it && ctrLigne(it) ? `<div class="small ctr-garde"><b>${esc(F('Centrage'))}</b> ${esc(ctrLigne(it))}${it.ctr.d ? ` <span class="sub">(${esc(new Date(it.ctr.d + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }))})</span>` : ''}</div>` : ''}${it && it.ctr ? `<div class="ctr-garde-vue" data-ctrvue="${esc(it.id)}"></div>` : ''}
  <label class="field fl"><span>Langue</span><select name="lang">${langs.map(l => `<option value="${l}" ${l === defLang ? 'selected' : ''}>${LANG[l].name}</option>`).join('')}${others.length ? `<optgroup label="Autres langues">${others.map(l => `<option value="${l}" ${l === defLang ? 'selected' : ''}>${LANG[l].name}</option>`).join('')}</optgroup>` : ''}</select></label>
  <div class="field fl"><span>${esc(F('Gradation'))}</span><span class="fl-2"><select name="grader" aria-label="${esc(F('Brute ou gradée'))}"><option value="">Brute</option>${GRADERS.map(g => `<option ${it && it.grader === g ? 'selected' : ''}>${g}</option>`).join('')}</select><input class="fl-c" data-show="graded" name="grade" inputmode="decimal" placeholder="ex. 9" aria-label="${esc(F('Note'))}" value="${esc(it ? it.grade || '' : '')}"></span></div>
  <div class="sous-notes" data-show="graded" role="group" aria-label="${esc(F('Les 4 notes (facultatif)'))}"><b>${esc(F('Les 4 notes (facultatif)'))}</b><div>${SOUS_NOTES.map((n, i) => `<label class="field">${esc(tr(n))}<input name="sn${i}" inputmode="decimal" maxlength="4" value="${esc(it && Array.isArray(it.sn) ? it.sn[i] || '' : '')}"></label>`).join('')}</div></div>
  <div class="field fl" data-show="raw"><span>${esc(F('État'))}</span><span class="fl-2"><select name="cond" aria-label="${esc(F('État'))}">${CONDS.map(([k, n]) => `<option value="${k}" ${(it ? it.cond : pre && pre.cond || 'NM') === k ? 'selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="linkbtn small" data-sc="guide" data-psa title="${esc(F('Comment estimer l’état ?'))}"></button></span></div>
  ${hasRev ? `<label class="field fl" data-show="raw"><span>Version</span><select name="rev"><option value="">Normale</option><option value="1" ${(it ? it.rev : pre && pre.rev) ? 'selected' : ''}>Reverse ou holo</option></select></label>` : ''}
  <label class="field fl" data-show="graded"><span>${esc(F('Estimation'))}</span><input name="val" inputmode="decimal" placeholder="${esc(userCur())} (${esc(tr('facultatif'))})" value="${it ? shown(it.val) : ''}"></label>
  ${champPaye(it ? shown(it.paid) : '', it ? it.qty || 1 : 1)}
  <label class="field fl"><span>Date d'achat</span><input name="date" type="date" value="${esc(it ? it.date || '' : new Date().toISOString().slice(0, 10))}"></label>
  <label class="field fl"><span>Remarque</span><input name="note" maxlength="140" value="${esc(it ? it.note || '' : '')}" placeholder="${esc(tr('facultatif'))}"></label>
  ${colExtra('sellFields', it)}
  <div class="note" data-est></div>
  ${it ? `<button type="button" class="linkbtn small" data-autre style="align-self:flex-start">${tr('Ajouter un autre exemplaire')}</button>` : ''}
  <div class="btns">${it ? '<button class="btn" value="delete">Retirer</button>' + colExtra('soldBtn') : '<button class="btn" value="cancel">Annuler</button>'}<button class="btn primary" value="ok">${it ? 'Enregistrer' : 'Ajouter'}</button></div></form>`;
  document.body.appendChild(d);
  { const bx = d.querySelector('[data-ctrvue]'); if (bx && it) ctrVueRemplir(bx, it); }
  const f = d.querySelector('form'), est = f.querySelector('[data-est]');
  const num = el => { const x = parseFloat(String(el.value).replace(/\s/g, '').replace(',', '.')); return isNaN(x) ? null : x; };
  // Les 4 notes : de 1 à 10, vide si rien n'est rempli
  const lireSn = () => { const l = SOUS_NOTES.map((_, i) => { const x = num(f['sn' + i]); return x >= 1 && x <= 10 ? String(x).replace('.', virgule() ? ',' : '.') : ''; }); return f.grader.value && l.some(Boolean) ? l : null; };
  // L'exemplaire tel que le formulaire le décrit en ce moment
  const draft = () => Object.assign({ lang: f.lang.value, cond: f.cond.value, rev: hasRev ? f.rev.value === '1' : !!(it && it.rev), grader: f.grader.value || '', grade: f.grader.value ? f.grade.value.trim() : '', sn: lireSn(), val: f.grader.value ? num(f.val) : null, paid: num(f.paid), cur: userCur() }, f.sell ? { sell: f.sell.checked, goal: f.sell.checked ? num(f.goal) : null } : {});
  const pctK = k => '\u00a0' + (k > 1 ? '+' : '−') + Math.round(Math.abs(k - 1) * 100) + '\u00a0%'; // espaces insécables : « Excellent −15 % » ne se coupe pas
  // Ce que vaut CET exemplaire, avec le détail du calcul : la cote, puis l'écart dû à l'état et à la langue
  function sync() {
    const x = draft(), g = !!x.grader, e = ownValue(x, c);
    f.querySelectorAll('[data-show="graded"]').forEach(el => { el.style.display = g ? '' : 'none'; });
    f.querySelectorAll('[data-show="raw"]').forEach(el => { el.style.display = g ? 'none' : ''; });
    { const el = f.querySelector('[data-psa]'); if (el) el.textContent = psaDe(x.cond) + ' ?'; }
    let html;
    if (g) {
      const q = ((PKM ? cardName(c, 'en') || cardName(c) : c.n.en || cardName(c)) + ' ' + (PKM ? numLabel(c) : c.num) + ' ' + (x.grader === 'Autre' ? '' : x.grader) + ' ' + x.grade).replace(/\s+/g, ' ').trim();
      html = (x.val > 0 ? '' : esc(F('Sans estimation de ta part, une carte gradée compte au prix payé.')) + ' ') + (l => `<a href="${esc(l.url)}" target="_blank" rel="noopener sponsored">${esc(F('Voir les ventes terminées sur eBay'))}</a> <span class="small">(${esc(linkTag(l))})</span>`)(ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`));
    } else if (!e) html = esc(F('Pas de cote pour cette carte : elle ne compte pas dans la valeur de ta collection.'));
    else if (e.how === 'cote') html = F('Elle vaut {0}, sa cote {1}.', `<b class="num">${ownMoney(e.u)}</b>`, esc(SRC()));
    else html = F('Elle vaut environ {0}', `<b class="num">${ownMoney(e.u)}</b>`) + `<div class="small" style="margin-top:4px">${[F('Cote {0}', eurC(e.base)) + (e.holo ? ' (' + esc(F('reverse ou holo')) + ')' : ''), e.ck !== 1 ? etatH(x.cond, true) + pctK(e.ck) : '', e.lk !== 1 ? langueH(x.lang) + pctK(e.lk) : ''].filter(Boolean).join(' · ')}</div>`;
    est.innerHTML = html;
    colExtra('sellSync', f, x, c); // « À revendre » : ce qu'il resterait au prix visé
  }
  f.addEventListener('change', sync); [f.val, f.paid, f.goal].forEach(el => el && el.addEventListener('input', sync)); sync();
  // Un autre exemplaire de la même carte : ce qui vient d'être saisi est gardé aussi
  { const b = f.querySelector('[data-autre]'); if (b) b.onclick = () => { d.addEventListener('close', () => openItemSheet(key), { once: true }); d.close('ok'); }; }
  // « Créer une annonce » : ce qui vient d'être saisi est gardé, la fenêtre se ferme, puis l'annonce s'ouvre
  f.addEventListener('click', e => { const a = e.target.closest('a[href^="#/vendre/"]'); if (!a) return; e.preventDefault(); const h = a.getAttribute('href'); d.close('ok'); ADR.hash = h; });
  d.addEventListener('close', () => {
    const v = d.returnValue;
    if (v === 'ok') {
      const rec = Object.assign({ id: it ? it.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key }, draft(), { qty: Math.max(1, parseInt(f.qty.value, 10) || 1), date: f.date.value, note: f.note.value.trim() });
      const qui = carteDe, passe = it && deQui(it) !== qui; aQui(rec, qui);
      if (it) aQui(Object.assign(it, rec), qui); else collection.push(rec);
      if (passe && window.CallItClasseurs && CallItClasseurs.partie) CallItClasseurs.partie([it.id]); // elle quitte les classeurs de l'autre personne
      saveCol(); recordHistory(); toast(passe ? (qui ? sansTr(F('Elle est à {0}', nomProche(qui))) : tr('Elle est à toi')) : it ? 'Modifié' : qui ? sansTr(F('Ajoutée à la collection de {0}', nomProche(qui))) : 'Ajoutée à ta collection'); render();
    } else if (v === 'sold' && it) { colExtra('soldOpen', it.id);
    } else if (v === 'delete' && it) {
      collection = collection.filter(x => x !== it); markDeleted(it.id, 'card'); ctrDbDel(it.id).catch(() => {}); saveCol(); toast('Retirée de ta collection'); render();
    }
    d.remove();
  });
  d.showModal();
}
// Cartes d'une langue que je ne collectionne pas, sous un voile dans la recherche (26/12/2026) : pourquoi, et où changer
function openVoileSheet() {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${F('Cartes grisées')}</b><div class="sub">${F('Elles sont dans une langue que tu ne collectionnes pas.')}</div><div class="btns"><button class="btn primary" value="langues">${F('Choisir mes langues')}</button><button class="btn" value="">${F('Fermer')}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('click', e => { if (e.target === d) d.close(''); });
  d.addEventListener('close', () => { if (d.returnValue === 'langues') ADR.hash = '#/langues'; d.remove(); });
  d.showModal();
}
function openCondSheet() {
  const d = document.createElement('dialog'); d.className = 'sheet ch-sheet ch-menu';
  d.innerHTML = `<form class="sheet-in" method="dialog"><div class="ch-tete"><b>État minimum</b><button class="ch-fermer" value="" aria-label="Fermer">✕</button></div><div class="ch-liste" role="listbox">${CONDS.map(([k, n]) => `<button class="ch-opt" role="option" value="${k}" aria-selected="${S.minCond === k}"><span>${condDot(k)}${n}${k === 'PO' ? '' : ' et mieux'}</span>${S.minCond === k ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS.check}</svg>` : ''}</button>`).join('')}</div>
  <div class="small">Sert aux liens vers les offres.</div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => { if (COND_RANK[d.returnValue] != null) { S.minCond = d.returnValue; saveS(); render(); } d.remove(); });
  d.showModal();
}

function exportCol() {
  const blob = new Blob([JSON.stringify({ app: 'CallIt!', version: 1, exported: new Date().toISOString(), settings: S, collection, sealed: sealedCol, wish, decks: myDecks, anyLang: [...anyLang], suivi: sauvegardeSuivie() }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'callit-collection-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const manqueUn = (l, ici, cle) => { const s = new Set(ici.map(x => x.id)); return Array.isArray(l) && l.some(x => x && x[cle] && !s.has(x.id)); };
function enviesManquent(w) {
  if (!w || typeof w !== 'object') return false;
  const d = new Set(wish.folders.map(f => f.id)), i = new Set(wish.items.map(x => x.id));
  return cleanList(w.folders, 'folder').some(f => !d.has(f.id)) || cleanList(w.items, 'wish').some(x => x.key && !i.has(x.id) && !wished(x.key, deQui(x)));
}
function importEnvies(w, quand) { // les envies étaient dans le fichier, mais n'en revenaient pas (02/01/2027)
  if (!w || typeof w !== 'object') return;
  const d = new Set(wish.folders.map(f => f.id)), i = new Set(wish.items.map(x => x.id)); let n = 0;
  for (const f of cleanList(w.folders, 'folder')) if (!d.has(f.id)) { f.m = quand; wish.folders.push(f); d.add(f.id); n++; }
  for (const x of cleanList(w.items, 'wish')) if (x.key && !i.has(x.id) && !wished(x.key, deQui(x))) { x.m = quand; if (!d.has(x.folder)) x.folder = 'f0'; wish.items.push(x); n++; }
  if (n) saveWish();
}
function importCol(file) {
  if (!file) return;
  file.text().then(t => {
    const j = JSON.parse(t); if (!j || !Array.isArray(j.collection)) throw new Error('format');
    j.collection = cleanList(j.collection, 'card'); j.sealed = cleanList(j.sealed, 'sealed'); j.decks = cleanList(j.decks, 'deck');
    const known = j.collection.filter(it => it && knownKey(it.key)); const ids = new Set(collection.map(x => x.id));
    const add = known.filter(it => !ids.has(it.id));
    // Toutes les cartes sont déjà là : il peut manquer un classeur, une vente, une envie… Sinon on le dit, sans demander « Ajouter 0 carte » (02/01/2027)
    const reste = !add.length && !!(suivieManque(j.suivi) || enviesManquent(j.wish) || manqueUn(j.sealed, sealedCol, 'pid') || manqueUn(j.decks, myDecks, 'id'));
    if (!add.length && !reste && known.length === j.collection.length) { toast('Tout est déjà dans ta collection'); return; }
    ask(reste ? 'Reprendre ce qui manque depuis cette sauvegarde ?' : `Ajouter ${pl(add.length, 'carte', 'cartes')} à ta collection ?` + (j.collection.length - known.length ? ` (${pl(j.collection.length - known.length, 'non reconnue ignorée', 'non reconnues ignorées')})` : ''), 'Ajouter', () => {
    const quand = Date.now(); add.forEach(it => { it.m = quand; }); // restaurée exprès : passe devant une suppression faite ailleurs
    collection.push(...add); saveCol(); importEnvies(j.wish, quand); restaurerSuivie(j.suivi); if (Array.isArray(j.sealed)) { const sid = new Set(sealedCol.map(x => x.id)); sealedCol.push(...j.sealed.filter(x => x && x.pid && !sid.has(x.id))); saveSealed(); } if (Array.isArray(j.decks)) { const dd = new Set(myDecks.map(x => x.id)); myDecks.push(...j.decks.filter(x => x && x.id && !dd.has(x.id))); saveDecks(); } (j.anyLang || []).forEach(k => anyLang.add(k)); save('anyLang', [...anyLang]); toast(reste ? 'Sauvegarde reprise' : pl(add.length, 'carte importée', 'cartes importées')); render(); });
  }).catch(() => toast("Ce fichier n'est pas une sauvegarde CallIt!"));
}
