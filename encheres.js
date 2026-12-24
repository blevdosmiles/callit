/* CallIt! · Mes enchères : préparer un « Call it jusqu'à X » sur une enchère eBay.
   Étape 1 (disponible) : l'utilisateur colle le lien d'une enchère, note sa fin et VALIDE lui-même un montant maximum.
   CallIt! le prévient avant la fin (notification tant que CallIt! est ouvert, ou rappel dans son agenda) et ouvre l'annonce.
   Étape 2 (préparée) : placer l'enchère de dernière seconde via l'API officielle d'eBay (Buy Offer, accès sur dossier).
   Règles : jamais d'enchère sans validation de l'utilisateur, une validation PAR annonce, montant validé figé ;
   rien ne se connecte au compte eBay de l'utilisateur, aucun mot de passe. Tout reste sur l'appareil.
   Fichier séparé de app.js : il réutilise ses fonctions (load, save, esc, money, userCur, backBtn, toast, F…) et s'ajoute au routeur. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  /* ---------- Liens partenaires eBay (eBay Partner Network) ----------
     Si CAMPID est vide, les liens restent des liens eBay normaux, sans commission, et ne sont pas marqués.
     Une fois le numéro de campagne EPN obtenu (public, il apparaît dans chaque lien), on le met ici :
     les liens d'annonces deviennent des liens partenaires, toujours signalés « lien partenaire ». */
  const CAMPID = '5339262505'; // campagne EPN « CallIt app », créée le 26/11/2026
  const ROTATION = { com: '711-53200-19255-0', 'co.uk': '710-53481-19255-0', de: '707-53477-19255-0', fr: '709-53476-19255-0', it: '724-53478-19255-0',
    es: '1185-53479-19255-0', at: '5221-53469-19255-0', ch: '5222-53480-19255-0', nl: '1346-53482-19255-0', be: '1553-53471-19255-0',
    ie: '5282-53468-19255-0', pl: '4908-226936-19255-0', ca: '706-53473-19255-0', 'com.au': '705-53470-19255-0' };
  const ebayDomOf = u => { const m = /^https?:\/\/(?:[a-z0-9-]+\.)*ebay\.([a-z.]+?)(?:\/|$)/i.exec(u || ''); return m ? m[1].toLowerCase() : null; };
  function partnerLink(url) {
    const dom = ebayDomOf(url);
    if (!CAMPID || !dom || !ROTATION[dom]) return { url, partner: false };
    try {
      const u = new URL(url);
      Object.entries({ mkcid: '1', mkrid: ROTATION[dom], campid: CAMPID, toolid: '10001', mkevt: '1' }).forEach(([k, v]) => u.searchParams.set(k, v));
      return { url: u.toString(), partner: true };
    } catch (e) { return { url, partner: false }; }
  }
  window.callitPartnerLink = partnerLink;

  /* ---------- Données (sur l'appareil) ---------- */
  const REMINDS = [[60, '1 h avant'], [10, '10 min avant'], [2, '2 min avant']];
  let items = load('encheres', []); // [{id, url, title, end, max, cur, okAt, remind:[min], done:{min:true}}]
  const saveItems = () => save('encheres', items);
  const st = { form: false, err: '', edit: null }; // 13/12/2026 : liste vide = présentation + bouton, plus le formulaire brut à l'arrivée
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const isHere = () => DB && S.face && route() === 'encheres';
  const itemId = u => { const m = /\/itm\/(?:[^/?#]*\/)?(\d{9,15})/.exec(u || ''); return m ? m[1] : null; };
  /* Lien reçu par « Partager » (appli eBay, navigateur) : #/encheres?lien=…&titre=…
     Le texte partagé ressemble à « Regarde cet objet sur eBay : Titre https://ebay.us/m/… » : on garde le lien eBay et le titre. */
  const SHORT = /^https?:\/\/(?:www\.)?ebay\.(?:us|to)\//i;
  function fromShare(text, subject) {
    const urls = String(text || '').match(/https?:\/\/[^\s<>"']+/gi) || [];
    let url = urls.find(u => ebayDomOf(u) && !SHORT.test(u)) || urls.find(u => SHORT.test(u)) || '';
    url = url.replace(/[).,;!]+$/, '');
    const id = itemId(url), dom = ebayDomOf(url);
    if (id && dom && !SHORT.test(url)) url = 'https://www.ebay.' + dom + '/itm/' + id; // lien propre, sans les marqueurs de partage d'eBay
    const clean = t => String(t || '').replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^[^:]{0,60}\bebay\b[^:]{0,40}:\s*/i, '').replace(/\s*[|·-]\s*eBay\s*$/i, '').replace(/^["«“]+|["»”]+$/g, '').trim();
    let title = clean(subject);
    if (!title || /^ebay$/i.test(title)) title = clean(text);
    return { url, title: title.slice(0, 120) };
  }
  // « 2 j 4 h 15 min », « 2d 4h », « 45 min », « 1g 3o » : durée restante affichée par eBay → date de fin
  function parseLeft(s) {
    s = String(s || '').toLowerCase().replace(',', '.');
    let ms = 0, ok = false; const re = /(\d+(?:\.\d+)?)\s*(j|d|g|t|h|o|std|st|m|min|mn|s|sec)?(?![a-z])/g; let m;
    while ((m = re.exec(s))) {
      const v = parseFloat(m[1]), u = m[2] || (ok ? 'm' : 'h');
      ms += v * ({ j: 864e5, d: 864e5, g: 864e5, t: 864e5, h: 36e5, o: 36e5, std: 36e5, st: 36e5, s: 1e3, sec: 1e3 }[u] || 6e4); ok = true;
    }
    return ok && ms > 0 ? Date.now() + ms : null;
  }
  function takeShare() {
    const h = location.hash, i = h.indexOf('?'); if (i < 0) return;
    const q = new URLSearchParams(h.slice(i + 1)); if (!q.has('lien') && !q.has('texte')) return;
    history.replaceState(null, '', location.pathname + location.search + '#/encheres');
    const got = fromShare([q.get('lien'), q.get('texte')].filter(Boolean).join(' '), q.get('titre'));
    st.err = ''; st.edit = null;
    if (!got.url) { st.form = true; st.draft = null; st.err = F('Le lien partagé n’est pas une annonce eBay.'); return; }
    const id = itemId(got.url), old = id && items.find(x => itemId(x.url) === id);
    if (old) { st.form = false; st.draft = null; st.edit = old.id; toast(F('Cette enchère est déjà dans ta liste')); return; }
    st.form = true; st.shared = true; st.cardRef = null;
    st.draft = { url: got.url, title: got.title, end: null, max: null, remind: [10, 2] };
  }
  window.CallItEnchereLien = (lien, titre) => { location.hash = '#/encheres?lien=' + encodeURIComponent(lien || '') + (titre ? '&titre=' + encodeURIComponent(titre) : ''); };
  const parseNum = s => { const v = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  const pad2 = n => String(n).padStart(2, '0');
  const localInput = t => { const d = new Date(t); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  function left(ms) {
    if (ms <= 0) return F('Terminée');
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d) return F('{0} j {1} h', d, h);
    if (h) return F('{0} h {1} min', h, pad2(m));
    return F('{0} min {1} s', m, pad2(sec));
  }
  const fmtEnd = t => { try { return new Date(t).toLocaleString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return new Date(t).toLocaleString(); } };

  /* ---------- Rappels ---------- */
  const canNotify = () => 'Notification' in window;
  async function notify(title, body) {
    toast(title);
    if (!canNotify() || Notification.permission !== 'granted') return;
    try {
      const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'callit-' + title }); return; }
    } catch (e) {}
    try { new Notification(title, { body, icon: 'icons/icon-192.png' }); } catch (e) {}
  }
  function tick() {
    const now = Date.now(); let changed = false;
    for (const it of items) {
      if (!it.end || it.end < now - 6e4) continue;
      for (const min of it.remind || []) {
        if (it.done && it.done[min]) continue;
        const at = it.end - min * 6e4;
        if (now >= at && now < it.end) {
          it.done = Object.assign({}, it.done, { [min]: true }); changed = true;
          notify(F('Enchère : fin dans {0} min', Math.max(1, Math.round((it.end - now) / 6e4))),
            F('{0} · ton maximum validé : {1}', it.title, it.max != null ? money(it.max, it.cur) : F('aucun')));
        }
      }
    }
    if (changed) saveItems();
    if (isHere()) { const box = document.querySelectorAll('[data-en-left]'); box.forEach(el => { const it = items.find(x => x.id === el.dataset.enLeft); if (it) el.textContent = left(it.end - now); }); }
  }
  setInterval(tick, 1000);

  // Rappel dans l'agenda (fonctionne même CallIt! fermé) : un fichier .ics avec une alarme par rappel choisi
  function icsFor(it) {
    const z = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const txt = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const desc = (it.max != null ? F('Maximum validé : {0}', money(it.max, it.cur)) + '\\n' : '') + txt(it.url);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CallIt!//Encheres//FR', 'BEGIN:VEVENT', 'UID:' + it.id + '@callitcards.com', 'DTSTAMP:' + z(Date.now()),
      'DTSTART:' + z(it.end - 5 * 6e4), 'DTEND:' + z(it.end), 'SUMMARY:' + txt(F('Fin d’enchère : {0}', it.title)), 'DESCRIPTION:' + desc, 'URL:' + txt(it.url),
      ...(it.remind || []).flatMap(m => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + txt(F('Enchère : fin dans {0} min', m)), 'TRIGGER;RELATED=END:-PT' + m + 'M', 'END:VALARM']),
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function downloadIcs(it) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([icsFor(it)], { type: 'text/calendar' }));
    a.download = 'enchere-' + (itemId(it.url) || it.id) + '.ics';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- La carte de l'annonce : cote CallIt!, maximum conseillé, lien Cardmarket ----------
     Retrouvée à partir du titre (même recherche que le Mode Live), sur l'appareil. On ne lit rien sur eBay. */
  const API = () => window.CallItLiveAPI;
  let byKey = null;
  const cardOf = k => { if (!k || typeof CARDS === 'undefined') return null; if (!byKey || byKey.n !== CARDS.length) { byKey = new Map(CARDS.map(c => [c.key, c])); byKey.n = CARDS.length; } return byKey.get(k) || null; };
  const LANG_RE = [['ja', /\b(japanese|japonaise?|japan|jap|jpn|jp|giapponese|japanisch|japones[a]?)\b/], ['ko', /\b(korean|coreenne?|coreana?|koreanisch|kor)\b/],
    ['fr', /\b(francaise?|french|vf|fr|francese|franzosisch|frances[a]?)\b/], ['it', /\b(italiano|italiana|italienne?|italian|italienisch|ita)\b/],
    ['de', /\b(deutsch|allemande?|german|tedesco|tedesca|aleman[a]?|ger)\b/], ['es', /\b(espanol|espanola|espagnole?|spanish|spagnolo|spanisch|esp)\b/],
    ['pt', /\b(portugues|portuguese|portugaise?|portoghese)\b/], ['en', /\b(english|anglaise?|inglese|englisch|ingles[a]?|eng)\b/]];
  const COND_RE = [['NM', /near ?mint|\bnm\b/], ['MT', /\bmint\b|\bmt\b/], ['LP', /light(ly)? played|\blp\b/], ['PL', /\bplayed\b|\bpl\b/], ['GD', /\bgood\b|\bgd\b/], ['PO', /\bpoor\b/]];
  const GRADED_RE = /\b(psa|bgs|cgc|beckett|pca|sgc|ace)\s*(gem\s*(mint|mt)\s*)?\d/;
  const pctMax = () => { const v = +(load('live', {}).maxPct); return Math.min(200, Math.max(5, v || 70)); };
  function matchCard(ref, title) {
    if (ref.card !== undefined) return;
    const t = norm(title || ''); ref.card = ''; ref.alts = [];
    if (!t || !API() || !API().liveMatch) return;
    if (typeof ensureHay === 'function') ensureHay(); // texte de recherche préparé après le premier affichage
    const m = API().liveMatch(title);
    // Le titre d'une annonce donne souvent le nom ET le numéro : on préfère une carte dont le nom est dans le titre
    const named = c => Object.values(c.n || {}).some(n => { const k = norm(n); return k.length >= 3 && (' ' + t + ' ').replace(/[^a-z0-9]+/g, ' ').includes(' ' + k.replace(/[^a-z0-9]+/g, ' ').trim() + ' '); });
    let res = m.results.slice();
    if (!res.some(named) && m.nums.length) {
      const more = CARDS.filter(c => m.nums.some(([a, b]) => a === c.numN && (!c.set.count || String(c.set.count) === b.replace(/\D/g, ''))) && named(c));
      res = more.concat(res);
    }
    res.sort((a, b) => named(b) - named(a));
    // Numéro et nom ne vont pas ensemble (titre approximatif) : on propose aussi les cartes du nom lu
    ref.odd = !!(res[0] && !named(res[0]));
    if (!res.length || ref.odd) {
      const pr = c => { const q = typeof price === 'function' ? price(c) : null; return q == null ? -1 : q; };
      const byName = CARDS.filter(named).sort((a, b) => pr(b) - pr(a)).slice(0, 5);
      res = res.slice(0, 3).concat(byName.filter(c => !res.includes(c)));
    }
    ref.alts = res.slice(0, 8).map(c => c.key); ref.card = ref.alts[0] || '';
    const c = cardOf(ref.card);
    ref.cl = (LANG_RE.find(([, re]) => re.test(t)) || [])[0] || (c && c.set.reg === 'ja' ? 'ja' : '');
    ref.cd = (COND_RE.find(([, re]) => re.test(t)) || [])[0] || ''; ref.cc = ref.cd || 'NM'; // cd : écrit par le vendeur, cc : choisi à l'écran
    ref.gr = GRADED_RE.test(t);
  }
  function cardBlock(ref, id, inForm) {
    const c = cardOf(ref.card);
    const alts = (ref.alts || []).map(cardOf).filter(Boolean);
    const pickSel = alts.length > 1 || (!c && alts.length) ? `<label class="small en-pick">${F('Autre carte ?')} <select data-en-sel="card" data-v="${esc(id)}"><option value="">${F('Aucune de ces cartes')}</option>${alts.map(a => `<option value="${esc(a.key)}" ${a === c ? 'selected' : ''}>${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numLabel(a))}</option>`).join('')}</select></label>` : '';
    if (!c) return `<div class="en-card" data-en-card="${esc(id)}"><span class="small">${alts.length ? F('Carte non choisie.') : esc(F('Carte pas reconnue dans le titre : ajoute son nom et son numéro (ex. {0}) pour voir sa cote.', carteExemple()))}</span>${pickSel}</div>`;
    const API_ = API(), est = API_ && API_.estimer ? API_.estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }) : null;
    const cote = est && est.mid ? est.mid : null;
    const langOpts = ['', ...LANGS.map(l => l[0]).filter(l => !c.langs || c.langs.includes(l) || l === ref.cl)];
    const lg = ref.cl && CM_LANG[ref.cl] ? ref.cl : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], ref.cc || 'NM') : null;
    const sugg = cote && !ref.gr ? toUser(cote) * pctMax() / 100 : null;
    const suggV = sugg == null ? null : sugg >= 10 ? Math.round(sugg) : Math.round(sugg * 10) / 10;
    return `<div class="en-card" data-en-card="${esc(id)}">
      <a class="en-thumb" href="#/carte/${encodeURIComponent(c.key)}" aria-label="${esc(cardName(c))}">${cimg(c, { lang: ref.cl || undefined })}</a>
      <div class="stack" style="gap:6px;min-width:0">
        <div><b>${esc(cardName(c))}</b> <span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</span></div>
        ${ref.odd && ref.card === (ref.alts || [])[0] ? `<div class="small" style="color:var(--loss)">${F('Le nom du titre ne correspond pas au numéro : vérifie la carte ci-dessous.')}</div>` : ''}
        <div class="row en-sels"><select data-en-sel="cl" data-v="${esc(id)}" aria-label="${F('Langue')}">${langOpts.map(l => `<option value="${l}" ${l === (ref.cl || '') ? 'selected' : ''}>${l ? esc(tr((LANG[l] || { name: l }).name)) : F('Toutes langues')}</option>`).join('')}</select>
          <select data-en-sel="cc" data-v="${esc(id)}" aria-label="${F('État')}">${CONDS.map(([k, n]) => `<option value="${k}" ${k === (ref.cc || 'NM') ? 'selected' : ''}>${k} · ${esc(n)}</option>`).join('')}</select></div>
        <div>${F('Cote CallIt!')} <b class="num">${cote ? eurC(cote) : '—'}</b>${est && est.kind === 'estim' ? ` <span class="small">${F('estimation')}</span>` : ''}</div>
        ${ref.gr ? `<div class="small">${F('Carte gradée : la cote est celle de la carte non gradée, une carte gradée se vend souvent plus cher.')}</div>` : ''}
        ${inForm && suggV ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><span>${F('Maximum conseillé ({0} % de la cote)', pctMax())} <b class="num">${money(suggV, userCur(), suggV >= 10 ? 0 : 2)}</b></span>${id === 'form' ? `<button class="btn small" type="button" data-en="usemax" data-v="${suggV}">${F('Utiliser')}</button>` : ''}</div>` : ''}
        ${cm ? `<div class="stack" style="gap:4px;align-items:flex-start"><a class="btn small" href="${esc(cm)}" target="_blank" rel="noopener">${F('Comparer sur Cardmarket')}</a><span class="small">${esc([lg ? LANG[lg].short : tr('Toutes langues'), F('{0} ou mieux', ref.cc || 'NM')].join(' · '))} · ${F('lien externe, sans commission')}</span></div>` : ''}
        ${pickSel}
      </div></div>`;
  }
  // Référence de la carte : l'enchère enregistrée, ou celle du formulaire ouvert
  const refOf = id => id === 'form' ? st.cardRef : id === 'check' ? chk.ref : items.find(x => x.id === id);
  function redrawCard(id) {
    if (id === 'check') { draw2(); return; }
    const ref = refOf(id), el = ref && app.querySelector(`[data-en-card="${CSS.escape(id)}"]`);
    if (el) el.outerHTML = cardBlock(ref, id, id === 'form' || id === 'check');

  }

  /* ---------- Vérifier une annonce eBay (#/annonce) ----------
     L'utilisateur partage une annonce depuis l'appli eBay (ou colle son lien et son titre) : CallIt! retrouve la carte,
     donne sa cote, un prix maximum conseillé, compare au prix de l'annonce et ouvre Cardmarket pour comparer.
     Le bouton « Voir l'annonce » est un lien partenaire signalé, que l'utilisateur touche lui-même. */
  const chk = { url: '', title: '', price: '', ref: null };
  const isCheck = () => DB && S.face && route() === 'annonce';
  // Nouvelle annonce : on oublie tout ce qui venait de la précédente (photos, centrage, annonces eBay de la carte)
  const neuve = o => Object.assign(chk, { price: '', pAuto: false, ref: null, editing: false, a: undefined, ctr: undefined, ctrK: '', face: 'recto', m: undefined, mK: '', h: undefined, hK: '' }, o);
  function takeCheck() {
    const h = location.hash, i = h.indexOf('?'); if (i < 0) return;
    const q = new URLSearchParams(h.slice(i + 1)); if (!q.has('lien') && !q.has('texte')) return;
    history.replaceState(null, '', location.pathname + location.search + '#/annonce');
    const got = fromShare([q.get('lien'), q.get('texte')].filter(Boolean).join(' '), q.get('titre'));
    neuve({ url: got.url, title: got.title, err: got.url ? '' : F('Le lien partagé n’est pas une annonce eBay.') });
  }

  /* ---------- Ce que l'écran va chercher tout seul (12/12/2026, Jérémie : « super vide et plat comme page ») ----------
     - l'annonce elle-même (API d'eBay, annonce-photos.js) : titre si on n'a que le lien, prix, enchère et fin, photos ;
     - les traits du centrage posés sur les photos du vendeur (recto, et le dos s'il y en a une photo) ;
     - les annonces eBay de la carte : prix demandés, 3 moins chères, prix demandé à chaque note PSA ;
     - l'évolution de la cote (historique/, relevé de chaque matin). */
  const ANN = () => window.CallItAnnonce;
  const prixUser = (v, dev) => { if (v == null) return null; if (!dev || dev === userCur()) return v; const e = typeof enEur === 'function' ? enEur(v, dev) : null; return e == null ? null : toUser(e); };
  function charger(c) {
    const A = ANN(), id = A && chk.url && A.numeroDe(chk.url);
    if (id && chk.a === undefined) {
      chk.a = 'wait';
      A.lire(id, A.domaineDe(chk.url)).then(a => {
        chk.a = a && !a.erreur ? a : null;
        if (chk.a) {
          if (!chk.title && a.titre) { chk.title = a.titre; chk.ref = null; chk.err = ''; }
          const p = prixUser(a.prix, a.devise);
          if (!chk.price && p != null) { chk.price = String(p >= 10 ? Math.round(p) : Math.round(p * 100) / 100).replace('.', ','); chk.pAuto = true; }
        } else if (!chk.title) chk.err = F('Écris le titre de l’annonce, par exemple {0}.', carteExemple());
        draw2();
      });
    }
    if (!c) return;
    if (chk.a && chk.a.photos && chk.a.photos.length && chk.ctrK !== c.key) {
      chk.ctrK = c.key; chk.ctr = 'wait';
      A.centreAuto(chk.a, c.key).then(r => { if (chk.ctrK !== c.key) return; chk.ctr = r || null; chk.face = r && !(r.recto && r.recto.ok) && r.verso && r.verso.ok ? 'verso' : 'recto'; draw2(); });
    }
    const ref = chk.ref, mk = c.key + '|' + (ref.cl || '');
    if (chk.mK !== mk && typeof ebayApiQuery === 'function') {
      chk.mK = mk; chk.m = 'wait';
      const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, l = ref.cl === 'zh-tw' || ref.cl === 'zh-cn' ? 'zh' : ref.cl || '';
      fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c), m, l, v: PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', sport: typeof SPORT_ON !== 'undefined' && SPORT_ON ? '1' : '0' }))
        .then(r => r.ok ? r.json() : null).catch(() => null).then(d => { if (chk.mK === mk) { chk.m = d; draw2(); } });
    }
    // Évolution de la cote : relevé de chaque matin, la même courbe que le Live et la fiche (18/12/2026, Jérémie : « on a plus l'évolution ? »)
    if (chk.hK !== c.key && c.cm && typeof histCle === 'function' && typeof HIST !== 'undefined') {
      chk.hK = c.key; chk.h = null;
      const n = histCle(c.cm);
      (HIST.has(n) ? Promise.resolve(HIST.get(n)) : fetch('historique/' + n + '.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(h => { if (h) HIST.set(n, h); return h; }))
        .then(h => {
          if (chk.hK !== c.key || !h || !h.p) return;
          const t0 = new Date(h.start + 'T12:00:00').getTime();
          chk.h = (h.p[c.cm] || []).map((v, i) => (v == null ? null : [new Date(t0 + i * 864e5), v / 100])).filter(Boolean);
          draw2();
        });
    }
  }

  // Note PSA au mieux selon l'état choisi (proposée le 12/12/2026) : la note possible est la plus basse entre celle-ci et celle du centrage
  const ETAT_PSA = { MT: 10, NM: 9, EX: 7, GD: 6, LP: 5, PL: 3, PO: 1 };
  const ratioCls = w => w <= 55 ? 'ok' : w <= 65 ? 'mid' : 'loss';
  const ratio = v => `${v}/${100 - v}`;
  const pastille = (k, kc) => `<span class="av-etat" style="--c:${COND_COL[kc || k] || '#888'}">${esc(k)}</span>`;
  function blocCentrage(c, ref) {
    const a = chk.a; if (!a || a === 'wait' || !a.photos || !a.photos.length) return '';
    const R = chk.ctr && chk.ctr !== 'wait' ? chk.ctr : null;
    if (!R) return `<div class="av-ctr"><div class="av-ctr-img av-wait"><img src="${esc(ANN().petite(a.photos[0]))}" alt=""></div><div class="av-ctr-info"><span class="small">${F('Mesure du centrage sur la photo du vendeur…')}</span></div></div>`;
    const face = R[chk.face] ? chk.face : 'recto', f = R[face] || { ok: false, i: 0 };
    const faces = R.verso ? `<div class="av-faces" role="group" aria-label="${F('Face')}">${['recto', 'verso'].map(k => `<button type="button" class="av-face${k === face ? ' on' : ''}" data-av-face="${k}" aria-pressed="${k === face}">${F(k === 'recto' ? 'Recto' : 'Dos')}${R[k].ok ? '' : '<span class="av-dot" aria-hidden="true"></span>'}</button>`).join('')}</div>` : '';
    const tag = `<span class="av-count">${F(face === 'recto' ? 'Recto' : 'Dos')} · ${f.i + 1}/${a.photos.length}</span>`;
    if (!f.ok) return `<div class="av-ctr"><div class="av-ctr-img"><img src="${esc(ANN().petite(a.photos[f.i]))}" alt="">${tag}</div>
      <div class="av-ctr-info">${faces}<span class="small av-ctr-txt">${F('Les coins de la carte ne sont pas trouvés sur cette photo. Cale-la pour mesurer le centrage.')}</span>
      <button type="button" class="btn small av-adj" data-av-ajuster="${face}">${F('Caler la carte')}</button></div></div>`;
    const lines = f.L.map((v, i) => `<i class="ctr-line ${i < 4 ? 'v' : 'h'} ${[0, 3, 4, 7].includes(i) ? 'out' : 'in'}" style="${i < 4 ? 'left' : 'top'}:${v.toFixed(2)}%"></i>`).join('');
    const ok = ['recto', 'verso'].map(k => R[k]).filter(x => x && x.ok), psaC = Math.min(...ok.map(x => x.psa)), psaE = ETAT_PSA[ref.cc || 'NM'] || 10, note = Math.min(psaC, psaE);
    const etat = pastille(ref.cc || 'NM'); // état en couleur (18/12/2026)
    const AE = window.CallItAnnonceEtat, vu = AE && !ref.gr ? AE.note(a, c, R, psaE, etat) : null; // défauts lus sur les photos (annonce-etat.js)
    const why = psaE < psaC ? F('limitée par l’état {0}', etat) : psaC < psaE ? F('limitée par le centrage') : F('centrage et état {0}', etat);
    const m = chk.m && chk.m !== 'wait' ? chk.m : null, g = m && m.notes && m.notes.PSA && m.notes.PSA[note];
    const gp = g && g.med ? prixUser(g.med, m.devise) : null;
    const grade = gp != null ? `<span class="small av-gp">${F('En PSA {0} : {1} demandés sur eBay', note, moneyR(gp, userCur()))}</span>` : '';
    return `<div class="av-ctr"><div class="av-ctr-img" style="aspect-ratio:${f.w} / ${f.h}"><img src="${f.url}" alt="${esc(F('Photo du vendeur'))}">${lines}${tag}</div>
      <div class="av-ctr-info">${faces}
        <div class="av-rat"><span class="av-pill ${ratioCls(Math.max(f.lr, 100 - f.lr))}" title="${F('Gauche / Droite')}">↔ ${ratio(f.lr)}</span><span class="av-pill ${ratioCls(Math.max(f.tb, 100 - f.tb))}" title="${F('Haut / Bas')}">↕ ${ratio(f.tb)}</span></div>
        <span class="small av-auto">${F('Traits posés tout seuls, à vérifier')}</span>
        ${ref.gr ? '' : `<div class="av-note"><span class="small">${F(vu ? 'Note au mieux' : 'Note possible')}</span><b>${vu ? `${vu.n}<small>/10</small>` : 'PSA ' + note}</b><span class="small">${vu ? vu.why : why}</span>${vu ? '' : grade}</div>`}
        <button type="button" class="btn small av-adj" data-av-ajuster="${face}">${F('Ajuster les traits')}</button>
      </div></div>`;
  }
  // La règle des prix : la photo de l'annonce posée là où tombe son prix, à côté du maximum conseillé, de la cote et des prix demandés sur eBay
  // Achat immédiat / Enchère (et sa fin), en tête du bloc prix
  function liveTag(a) {
    if (!a) return '';
    const fin = a.fin ? Date.parse(a.fin) - Date.now() : null;
    const reste = fin == null ? '' : fin <= 0 ? F('terminée') : fin < 3600e3 ? F('fin dans {0} min', Math.max(1, Math.round(fin / 60e3))) : fin < 86400e3 ? F('fin dans {0} h', Math.floor(fin / 3600e3)) : F('fin dans {0} j', Math.floor(fin / 86400e3));
    return `<span class="av-live${a.enchere && fin != null && fin < 3600e3 ? ' vite' : ''}">${a.enchere ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${esc(F('Enchère') + (reste ? ', ' + reste : ''))}` : esc(F('Achat immédiat'))}</span>`;
  }
  /* Le bloc prix (refait le 18/12/2026, Jérémie : « rends ça le plus agréable possible ») :
     1. en tête, le verdict en toutes lettres (seule couleur du bloc) et Achat immédiat / Enchère ;
     2. une seule règle : chaque petite carte grise = une autre annonce eBay non gradée de la carte, la zone verte va jusqu'à ton max,
        le seul trait = la cote CallIt!, la grande carte posée dessus = cette annonce, son prix écrit une seule fois (le toucher le modifie) ;
        une fourchette de prix par état écrit par les vendeurs (traits de couleur sous la ligne, prix dessous) ;
     3. une phrase simple : plus chère (ou moins chère) que combien des autres annonces. */
  let largeurRegle = 0; // largeur de la règle des prix, mesurée après l'affichage (tranches des petites cartes)
  function gauge(ref) {
    const c = cardOf(ref && ref.card), est = c && API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null });
    const cote = est && est.mid ? toUser(est.mid) : null, p = parseNum(chk.price);
    if (!cote) return '';
    const a = chk.a && chk.a !== 'wait' ? chk.a : null;
    const mx = cote * pctMax() / 100, m = chk.m && chk.m !== 'wait' ? chk.m : null, br = m && m.brutes && m.brutes.n >= 3 ? m.brutes : null;
    const bHi = br ? prixUser(br.med, m.devise) : null;
    const S = Math.max(cote * 1.6, mx * 1.15, p ? p * 1.15 : 0, bHi ? bHi * 1.05 : 0), pos = v => Math.max(0, Math.min(100, v / S * 100)).toFixed(1) + '%';
    const r = p ? p / cote : null, ench = a && a.enchere;
    const cls = r == null ? '' : prixSuspect(r, cote) ? 'mid' : r <= pctMax() / 100 ? 'gain' : r <= 1.05 ? '' : 'loss';
    const tag = r == null ? '' : r < 0.95 ? F('{0} % sous la cote', Math.round((1 - r) * 100)) : r <= 1.05 ? F('Proche de la cote') : F('{0} % au-dessus de la cote', Math.round((r - 1) * 100));
    const phr = [ench ? F('Le prix d’une enchère peut encore monter.') : '', ref.gr ? F('La cote est celle de la carte non gradée.') : '', est.kind === 'estim' && ref.cl && LANG[ref.cl] ? F('Cote estimée en {0}.', tr(LANG[ref.cl].name).toLowerCase()) : ''].filter(Boolean).join(' ');
    const v = n => money(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10, userCur(), n >= 10 ? 0 : 2);
    // Les autres annonces eBay non gradées de la carte (sans celle-ci), au prix de l'utilisateur
    const autres = (m && m.vendeurs || []).filter(x => !x.g && !x.hors && x.prix && !(a && x.id === a.id)).map(x => ({ v: prixUser(x.prix, m.devise), e: COND_COL[x.e] ? x.e : null })).filter(x => x.v != null);
    // Rangées par tranche de prix et empilées : plus la pile est haute, plus il y a d'annonces à ce prix
    // Tranches d'au moins 16 px (l'étiquette d'un état en fait 15) : la largeur de la règle est mesurée à l'affichage (largeurRegle)
    const NB = Math.max(10, Math.min(44, Math.floor((largeurRegle || (innerWidth < 700 ? innerWidth - 100 : 460)) / 16))), pile = {};
    const points = autres.filter(x => x.v <= S).sort((x, y) => x.v - y.v).map(x => { const i = Math.min(NB - 1, Math.floor(x.v / S * NB)), h = pile[i] = (pile[i] || 0) + 1;
      return `<i class="av-pt" style="left:${((i + 0.5) / NB * 100).toFixed(1)}%;--h:${h - 1}"></i>`; }).join('');
    // Une fourchette par état écrit par les vendeurs (18/12/2026, Jérémie : « une fourchette par état plutôt ? ») : de l'annonce la moins
    // chère à la plus chère de cet état. Sur la règle, un fin trait de la couleur de l'état sous la ligne ; dessous, les prix, l'état choisi
    // d'abord et en gras. Rien quand aucun vendeur n'écrit l'état.
    const TXT = (window.CallItPrix && window.CallItPrix.COND_TXT) || {}, choisi = ref.cc || 'NM';
    // 19/12/2026 (Jérémie : « pourquoi le NM en début de ligne ? ») : rangées par prix, de la moins chère à la plus chère, comme la règle ;
    // celles qui commencent au-delà de la règle n'ont pas de trait et viennent au bout, après « › », comme le « +14 » des petites cartes.
    const parEtat = CONDS.map(([k]) => { const t = autres.filter(x => x.e === k).map(x => x.v).sort((x, y) => x - y); return t.length ? { k, lo: t[0], hi: t[t.length - 1], hors: t[0] > S } : null; }).filter(Boolean)
      .sort((x, y) => x.lo - y.lo || x.hi - y.hi);
    const dans = parEtat.filter(f => !f.hors);
    const traits = dans.map((f, k) => { const a0 = f.lo / S * 100, a1 = Math.min(f.hi, S) / S * 100;
      return `<i class="av-fr-t${f.k === choisi ? ' choisi' : ''}" style="left:${a0.toFixed(1)}%;width:max(4px, ${(a1 - a0).toFixed(1)}%);--k:${k};--c:${COND_COL[f.k]}"></i>`; }).join('');
    const etat = f => `<span class="av-fr-i${f.k === choisi ? ' choisi' : ''}"><b class="av-fr-k" style="--c:${COND_COL[f.k]};--t:${TXT[f.k] || '#fff'}">${f.k}</b>${f.lo === f.hi ? v(f.lo) : `${v(f.lo)} – ${v(f.hi)}`}</span>`;
    const horsR = parEtat.filter(f => f.hors);
    const fourchettes = parEtat.length ? `<div class="small av-fr" title="${esc(F('État écrit par le vendeur'))}">${dans.map(etat).join('')}${horsR.length ? `<span class="av-fr-hors" aria-hidden="true">›</span>${horsR.map(etat).join('')}` : ''}</div>` : '';
    // Une pile haute se tasse (les cartes se chevauchent) pour ne jamais dépasser 48 px
    const hMax = Math.max(0, ...Object.values(pile)), pas = hMax > 1 ? Math.min(11, 39 / (hMax - 1)) : 11, hPile = hMax ? Math.round((hMax - 1) * pas + 9 + 10) : 0;
    // Celles qui sortent de la règle (plus chères) sont comptées au bout : « +15 », pour que le compte de la phrase se retrouve
    const hors = autres.filter(x => x.v > S).length;
    const plus = p ? autres.filter(x => x.v < p).length : 0, moins = p ? autres.filter(x => x.v > p).length : 0;
    const n = autres.length, rang = !p || n < 3 ? '' : moins === n ? F('Moins chère que les {0} annonces eBay, tous états', n) : plus === n ? F('Plus chère que les {0} annonces eBay, tous états', n)
      : plus >= moins ? F('Plus chère que {0} des {1} annonces eBay, tous états', plus, n) : F('Moins chère que {0} des {1} annonces eBay, tous états', moins, n);
    // Les deux mentions sous la règle : celle de gauche finit à son repère, celle de droite part du sien (« ton max » ne sort plus de l'écran)
    const labMax = `${F('ton max')} <b>${v(mx)}</b>`, labCote = `${logo(12)} <b>${eurC(est.mid)}</b>`;
    const mxG = mx <= cote;
    return `<div class="av-px">
      <div class="av-px-h">${tag ? `<span class="av-verd ${cls}">${tag}</span>` : ''}${a || phr || !tag ? `<span class="small av-px-phr">${liveTag(a)}${a && phr ? ' · ' : ''}${phr || (tag ? '' : F('Tape le prix de l’annonce pour le situer'))}</span>` : ''}</div>
      <div class="av-ruler-wrap${p ? (chk.pAuto ? '' : ' carte') : ' sans'}${hors ? ' plus' : ''}" style="--ph:${hPile}px"><div class="av-ruler" style="--st:${pas.toFixed(1)}px">
        ${points}${hors ? `<span class="av-plus">+${hors}</span>` : ''}
        <span class="av-ok" style="width:${pos(mx)}"></span>${traits}<span class="av-tick strong" style="left:${pos(cote)}"></span>
        ${p ? `<span class="av-pin ${cls}" style="--x:${pos(p)}">${chk.pAuto ? `<button type="button" class="av-pin-p" data-en-chk="prix" title="${esc(F('Modifier le prix'))}">${v(p)}</button>` : ''}<span class="av-pin-card">${cimg(c, { lang: ref.cl || undefined })}</span></span>` : ''}
      </div>
      <div class="av-labels"${dans.length ? ` style="margin-top:${12 + dans.length * 5}px"` : ''}>${(([g, d, pg, pd]) => `<span class="av-lab right" style="width:${pos(pg)}">${g}</span><span class="av-lab" style="margin-left:calc(${pos(pd)} - ${pos(pg)})">${d}</span>`)(mxG ? [labMax, labCote, mx, cote] : [labCote, labMax, cote, mx])}</div></div>
      ${fourchettes}
      ${rang ? `<div class="small av-rang"><i class="av-pt-sw" aria-hidden="true"></i>${rang}</div>` : ''}
      ${evolution(c)}
    </div>`;
  }
  // La petite courbe de la cote du Live (bulle.js) : dates du premier et du dernier jour, variation ; aucun prix écrit dessus
  // (elle suit la cote de la carte, toutes langues, la règle suit l'état et la langue choisis)
  function evolution(c) {
    const Px = window.CallItPrix, s = chk.h && chk.hK === c.key && typeof histPer === 'function' ? histPer(c, chk.h, 30) : null;
    const b = s && s.pts.length > 1 && s.pc != null && Px ? Px.sparkBloc(s, 'av' + c.key) : '';
    return b ? `<div class="av-evo"><span class="small">${F('Évolution de la cote')}</span>${b}</div>` : '';
  }
  /* Points à vérifier de l'annonce (17/12/2026, contrefaçons, inspiré du « fake spotter » de card-skill) : seulement des faits
     lus dans l'annonce, rien n'est affiché s'il n'y en a aucun. Jamais « fausse » : on dit quoi demander au vendeur. */
  // Prix à moins de 40 % de la cote, pour une carte d'au moins 20 € (une enchère peut encore monter : pas de signal)
  const prixSuspect = (r, cote) => r != null && r < 0.4 && cote >= toUser(20) && !(chk.a && chk.a !== 'wait' && chk.a.enchere);
  // Mots des copies dans le titre (le mot trouvé est montré tel quel)
  const MOTS_COPIE = /(?:^|[^\p{L}])(proxy|proxies|replica|r[ée]plique|replika|custom|orica|fan[ -]?made|fan[ -]?art|fake|non[ -]officiel(?:le)?|unofficial|non ufficiale|inoffiziell|copie|copy card)(?=$|[^\p{L}])/iu;
  function signaux(ref) {
    const c = cardOf(ref && ref.card), est = c && API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null });
    const cote = est && est.mid ? toUser(est.mid) : null, p = parseNum(chk.price), r = p && cote ? p / cote : null, L = [];
    if (prixSuspect(r, cote)) L.push([F('Prix très bas'), F('Une vraie se vend rarement à {0} % de sa cote.', Math.max(1, Math.round(r * 100)))]);
    const m = MOTS_COPIE.exec(chk.title || ''); if (m) L.push([F('« {0} » dans le titre', m[1].toLowerCase()), F('Mot utilisé pour les copies.')]);
    const v = chk.a && chk.a !== 'wait' && chk.a.vendeurAvis;
    if (v && v.n < 10) L.push([v.n ? F('Vendeur avec {0} avis', v.n) : F('Vendeur sans avis'), '']);
    else if (v && v.pc && v.pc < 97) L.push([F('{0} % d’avis positifs', String(Math.round(v.pc * 10) / 10).replace('.', ',')), '']);
    if (!L.length) return '';
    return `<div class="av-flags"><div class="av-flags-h"><span class="av-pill mid">${L.length > 1 ? F('{0} points à vérifier', L.length) : F('1 point à vérifier')}</span>${PKM ? `<a href="${guideHref('fausse-carte')}">${F('Comment vérifier')} ›</a>` : ''}</div>
      ${L.map(([t, d]) => `<div class="av-flag"><b>${esc(t)}</b>${d ? `<span class="small">${esc(d)}</span>` : ''}</div>`).join('')}
      <div class="small av-flags-f">${F('Demande au vendeur une photo du dos et de la tranche.')}</div></div>`;
  }
  function ailleurs(c, ref, cm, lg) {
    const m = chk.m && chk.m !== 'wait' ? chk.m : null, p = parseNum(chk.price), id = chk.a && chk.a.id;
    const l = m && m.liste ? m.liste.filter(x => x.id !== id && !GRADED_RE.test(norm(x.titre))).slice(0, 3) : [];
    const cmTxt = cm ? `<a class="av-link" href="${esc(cm)}" target="_blank" rel="noopener">${F('Comparer sur Cardmarket')}</a> <span class="small">${esc([lg ? LANG[lg].short : tr('Toutes langues'), F('{0} ou mieux', ref.cc || 'NM')].join(' · '))}, ${F('sans commission')}</span>` : '';
    if (!l.length) return cm ? `<div class="panel av-others"><div class="av-cm">${cmTxt}</div></div>` : '';
    return `<div class="panel av-others"><div class="between"><b>${F('Ailleurs sur eBay')}</b><span class="small">${F('achat immédiat')}</span></div>
      ${l.map(x => { const q = prixUser(x.prix, m.devise), lk = partnerLink(x.url); return `<a class="av-rec" href="${esc(lk.url)}" target="_blank" rel="noopener${lk.partner ? ' sponsored' : ''}"><img src="${esc(x.image)}" alt="" loading="lazy"><span class="av-rec-t"><b class="num${p && q != null && q < p ? ' av-moins' : ''}">${q != null ? moneyR(q, userCur()) : '—'}</b><span class="small">${esc(x.titre)}</span></span><span class="btn small">${F('Voir')}</span></a>`; }).join('')}
      <div class="small">${F('Liens partenaires eBay.')} ${cmTxt}</div></div>`;
  }
  // Dernières vérifications (sur l'appareil seulement) : carte, écart à la cote, lien de l'annonce
  const RECENTS = 'annonceRecents';
  function retenir(c, ref) {
    const p = parseNum(chk.price), est = API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }), cote = est && est.mid ? toUser(est.mid) : null;
    const k = chk.url || chk.title, l = load(RECENTS, []).filter(x => x.k !== k);
    l.unshift({ k, url: chk.url, title: chk.title, key: c.key, cl: ref.cl || '', ecart: p && cote ? Math.round((p / cote - 1) * 100) : null, t: Date.now() });
    save(RECENTS, l.slice(0, 5));
  }
  const ilYa = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? F('à l’instant') : m < 60 ? F('il y a {0} min', m) : m < 1440 ? F('il y a {0} h', Math.round(m / 60)) : m < 2880 ? F('hier') : F('il y a {0} j', Math.round(m / 1440)); };
  function videView() {
    const l = load(RECENTS, []).filter(x => cardOf(x.key)), coller = navigator.clipboard && navigator.clipboard.readText;
    const demo = typeof videRiche === 'function' ? videRiche({ demo: 'annonce', cls: 'vr-dans', titre: F('Le plus rapide : depuis l’appli eBay'), texte: F('Sur l’annonce, touche Partager puis choisis CallIt! : tu vois tout de suite son centrage, sa cote et le prix à ne pas dépasser.') }) : '';
    return `${demo}<form class="panel av-form" data-en-check="1" autocomplete="off">
        <label class="field">${F('Lien ou titre de l’annonce')}<input name="q" placeholder="${esc(F('Lien eBay ou titre, ex. {0}', carteExemple()))}" value="${esc(chk.url || chk.title)}"></label>
        ${chk.err ? `<div class="note" role="alert">${esc(chk.err)}</div>` : ''}
        <div class="av-form-act"><button class="btn primary" type="submit">${F('Vérifier')}</button>${coller ? `<button class="btn" type="button" data-av-coller="1">${F('Coller le lien')}</button>` : ''}</div>
      </form>

      ${l.length ? `<div class="panel av-recent"><div class="between"><b>${F('Tes dernières vérifications')}</b><button class="linkbtn small" type="button" data-av-effacer="1">${F('Effacer')}</button></div>
        ${l.map((x, i) => { const c = cardOf(x.key); return `<button type="button" class="av-rec" data-av-recent="${i}"><span class="av-rec-img">${cimg(c, { lang: x.cl || undefined })}</span><span class="av-rec-t"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numLabel(c))} · ${ilYa(x.t)}</span></span>${x.ecart != null ? `<span class="av-tag ${x.ecart <= pctMax() - 100 ? 'gain' : x.ecart > 5 ? 'loss' : ''}">${x.ecart > 0 ? '+' : x.ecart < 0 ? '−' : ''}${Math.abs(x.ecart)} %</span>` : ''}</button>`; }).join('')}</div>` : ''}`;
  }
  function checkView() {
    if (!chk.ref && chk.title) { chk.ref = {}; matchCard(chk.ref, chk.title); }
    const ref = chk.ref, c = ref && cardOf(ref.card), link = chk.url ? partnerLink(chk.url) : null;
    const top = `<div class="top">${backBtn()}<h1 class="title">${F('Vérifier une annonce eBay')}</h1></div>`;
    if (!ref || chk.editing) {
      const attente = !chk.editing && chk.url && chk.a === 'wait';
      return `${top}<div class="pad stack" style="gap:14px">${attente ? `<div class="panel small">${F('Lecture de l’annonce…')}</div>` : videView()}</div>`;
    }
    const src = `<div class="en-src small av-src"><span>${esc(chk.title)}</span><button class="linkbtn small" type="button" data-en-chk="edit">${F('Modifier')}</button></div>`;
    const alts = (ref.alts || []).map(cardOf).filter(Boolean);
    const pick = alts.length > 1 || (!c && alts.length) ? `<label class="en-pick small">${F('Autre carte ?')}<select data-en-sel="card" data-v="check"><option value="">${F('Aucune de ces cartes')}</option>${alts.map(a => `<option value="${esc(a.key)}" ${a === c ? 'selected' : ''}>${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numLabel(a))}</option>`).join('')}</select></label>` : '';
    if (!c) return `${top}<div class="pad stack" style="gap:14px">${src}<div class="panel stack" style="gap:10px"><span class="small">${alts.length ? F('Carte non choisie.') : esc(F('Carte pas reconnue dans le titre : ajoute son nom et son numéro (ex. {0}) pour voir sa cote.', carteExemple()))}</span>${pick}</div></div>`;
    const est = API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }), cote = est && est.mid ? est.mid : null;
    const lg = ref.cl && CM_LANG[ref.cl] ? ref.cl : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], ref.cc || 'NM') : null;
    const langOpts = ['', ...LANGS.map(l => l[0]).filter(l => !c.langs || c.langs.includes(l) || l === ref.cl)];
    const a = chk.a && chk.a !== 'wait' ? chk.a : null, live = liveTag(a), g = gauge(ref);
    return `${top}<div class="pad av-grid">${src}
      <div class="panel av-hero">
        <div class="av-head"><div style="min-width:0"><a class="en-chk-name av-name" href="#/carte/${encodeURIComponent(c.key)}">${esc(cardName(c))}</a><div class="small">${esc(setName(c.set))} · ${esc(numLabel(c))}</div></div>
          <div class="en-pills"><select data-en-sel="cl" data-v="check" aria-label="${F('Langue')}">${langOpts.map(l => `<option value="${l}" ${l === (ref.cl || '') ? 'selected' : ''}>${l ? esc(LANG[l].short) : F('Toutes')}</option>`).join('')}</select>
            <select data-en-sel="cc" data-v="check" aria-label="${F('État')}">${CONDS.map(([k]) => `<option value="${k}" ${k === (ref.cc || 'NM') ? 'selected' : ''}>${k}</option>`).join('')}</select></div></div>
        ${ref.odd && ref.card === alts[0] ? `<div class="small en-warn">${F('Le nom du titre ne correspond pas au numéro : vérifie la carte ci-dessous.')}</div>` : ''}
        ${blocCentrage(c, ref)}${window.CallItAnnonceEtat ? CallItAnnonceEtat.bloc(a, c, ref, chk.ctr, pastille) : ''}
        ${chk.pAuto && chk.price && g ? '' : `<div class="av-prixrow">${g ? '' : live}<label class="av-prix"><span class="small">${F(a && a.enchere ? 'Prix actuel' : 'Prix')}</span><input name="chkprice" inputmode="decimal" placeholder="${F('à taper')}" value="${esc(chk.price)}" aria-label="${F('Prix de l’annonce')}"><span class="av-cur">${esc(money(0, userCur(), 0).replace(/[\d\s\u00a0\u202f.,-]/g, ''))}</span></label></div>`}
        <div data-en-verdict>${g}${signaux(ref)}</div>
        ${link ? `<div class="av-act"><a class="btn primary" href="${esc(link.url)}" target="_blank" rel="noopener${link.partner ? ' sponsored' : ''}" data-en-go="1">${F('Voir l’annonce sur eBay')}</a><span class="small">${esc(linkTag(link))}</span></div>` : ''}
        ${wiseNote(a)}
      </div>
      <div class="av-side">${ailleurs(c, ref, cm, lg)}${pick ? `<div class="panel">${pick}</div>` : ''}</div>
    </div>`;
  }

  // Annonce dans une autre devise (eBay UK, US…) : ce que coûte le prix avec Wise et au taux des banques du pays,
  // d'après le comparatif public de Wise (/api/wise/change, cloudflare/wise.js). 18/12/2026, idée de Jérémie. Lien partenaire signalé.
  const WISE = 'https://wise.prf.hn/click/camref:1100l6A6Lk';
  const DEV_NOM = { GBP: 'livres', USD: 'dollars', CAD: 'dollars canadiens', AUD: 'dollars australiens', CHF: 'francs suisses', JPY: 'yens', EUR: 'euros' };
  const wiseCh = {};
  function wiseNote(a) {
    const cur = userCur();
    if (!a || !a.devise || !a.prix || a.devise === cur) return '';
    const k = [a.devise, cur, a.prix, S.country].join('|');
    if (!(k in wiseCh)) {
      wiseCh[k] = 'wait';
      fetch(SHARE_API + '/api/wise/change?' + new URLSearchParams({ de: a.devise, vers: cur, montant: a.prix, pays: S.country || '' }))
        .then(r => r.ok ? r.json() : null).catch(() => null).then(d => { wiseCh[k] = d && d.wise ? d : null; const el = app.querySelector('[data-wise]'); if (el) el.outerHTML = wiseNote(a); });
    }
    const w = wiseCh[k], lien = `<a href="${WISE}" target="_blank" rel="noopener sponsored">${F('Payer avec Wise')}</a> · ${F('lien partenaire')}`;
    const nom = DEV_NOM[a.devise] ? F(DEV_NOM[a.devise]) : a.devise;
    const un = money(1, a.devise, 0), tx = v => money(v, cur, 3), jour = d => d ? new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric' }) : '';
    if (!w || w === 'wait') return `<div class="small av-wise" data-wise>${F('Annonce en {0}', esc(nom))} · ${lien}</div>`;
    // 19/12/2026 (Jérémie) : sur eBay on paie par carte. Une ligne par banque du pays avec ses frais publiés de paiement par carte
    // hors de sa devise (gratuites comprises), + Wise et PayPal, du moins cher au plus cher (jamais selon la commission).
    // Banque régionale (une grille par caisse) : la fourchette. Pays sans grille vérifiée : Wise et PayPal seulement.
    const pct = n => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 }) + ' %', fx = n => money(n, cur, n % 1 ? 2 : 0);
    const frais = r => r.wise ? F('carte Wise') : r.paypal ? F('taux PayPal') : !r.f ? F('selon ta caisse') : !r.f[1] && !r.f[0] ? F('sans frais')
      : [r.f[1] ? pct(r.f[1]) : '', r.f[0] ? fx(r.f[0]) : ''].filter(Boolean).join(' + ') + (r.f[3] ? ' · ' + F('max {0}', fx(r.f[3])) : '');
    const prix = r => r.coutMax && Math.round(r.coutMax) !== Math.round(r.cout) ? `${money(Math.round(r.cout), cur, 0)} – ${money(Math.round(r.coutMax), cur, 0)}` : money(r.cout, cur, 2);
    const mil = r => r.coutMax ? (r.cout + r.coutMax) / 2 : r.cout; // une fourchette est rangée par son milieu
    // 19/12/2026 (Jérémie, « Wise sans PayPal ») : Wise face aux banques classiques du pays ; ni PayPal, ni banques en ligne sans frais.
    const classiques = (w.cartes || []).filter(r => !r.f || r.f[0] || r.f[1]);
    if (!classiques.length) return `<div class="small av-wise" data-wise>${F('Annonce en {0}', esc(nom))} · ${lien}</div>`;
    const rows = [...classiques, Object.assign({ wise: true }, w.wise)]
      .sort((x, y) => mil(x) - mil(y));
    const src = w.source ? F('Frais publiés par les banques, relevé {0} du {1}.', w.source.url ? `<a href="${esc(w.source.url)}" target="_blank" rel="noopener">${esc(w.source.nom)}</a>` : esc(w.source.nom), jour(w.source.maj))
      : F('Les frais de ta carte bancaire dépendent de ta banque.');
    return `<div class="av-wise" data-wise>
      <div class="small av-wise-h">${F('{0} selon le moyen de paiement', esc(moneyR(a.prix, a.devise)))}</div>
      ${rows.map((r, i) => `<div class="av-wise-r small${r.wise ? ' wise' : ''}"><span>${esc(r.nom)}</span><span class="av-wise-f">${frais(r)}</span><b class="num${i ? "" : " gain"}">${prix(r)}</b></div>`).join('')}
      <div class="av-wise-act"><a class="btn small" href="${WISE}" target="_blank" rel="noopener sponsored">${F('Payer avec Wise')}</a><span class="small">${F('lien partenaire')}</span></div>
      <span class="av-wise-src">${src} ${F('Taux du jour : {0} = {1}.', un, tx(w.vrai))}</span></div>`;
  }

  /* ---------- Vue ---------- */
  const GAVEL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4l6 6M11 7l6 6M12.5 5.5l-5 5 6 6 5-5M10.5 13.5L4 20"/><path d="M13 21h8"/></svg>';
  function formHtml(it) {
    const x = st.draft || it || { url: '', title: '', end: null, max: null, remind: [10, 2] };
    return `<form class="panel stack" style="gap:12px" data-en-form="1" autocomplete="off">
      <b style="font-size:var(--t-m)">${it ? F('Modifier l’enchère') : F('Ajouter une enchère')}</b>
      <label class="field">${F('Lien de l’annonce eBay')}<input name="url" type="url" inputmode="url" required placeholder="https://www.ebay.fr/itm/…" value="${esc(x.url)}"></label>
      <label class="field">${F('Nom (pour toi)')}<input name="title" placeholder="${esc(F('ex. {0} PSA 9', carteExemple()))}" value="${esc(x.title)}"></label>
      ${(() => { if (!st.cardRef) { const src = it || x; st.cardRef = { card: src.card, alts: src.alts, cl: src.cl, cc: src.cc, gr: src.gr }; } matchCard(st.cardRef, x.title); return cardBlock(st.cardRef, 'form', true); })()}
      ${st.shared && !it ? `<div class="note">${F('Lien reçu depuis eBay. eBay ne partage pas l’heure de fin : recopie le temps restant affiché sur l’annonce.')}</div>` : ''}
      <label class="field">${F('Se termine dans (comme sur eBay)')}<input name="left" inputmode="text" placeholder="${F('ex. 2 j 4 h 15 min')}" value=""></label>
      <label class="field">${F('ou fin de l’enchère (heure de ton appareil)')}<input name="end" type="datetime-local" value="${x.end ? localInput(x.end) : ''}"></label>
      <label class="field">${F('Call it jusqu’à ({0}, frais de port compris)', userCur())}<input name="max" inputmode="decimal" placeholder="${F('ton prix maximum')}" value="${x.max != null ? esc(String(x.max).replace('.', ',')) : ''}"></label>
      <label class="row small" style="gap:8px;align-items:flex-start"><input type="checkbox" name="ok" style="margin-top:2px"><span>${F('Je valide ce montant maximum pour cette annonce. CallIt! ne dépassera jamais ce montant et ne fera rien sans mon accord.')}</span></label>
      <div class="stack" style="gap:6px"><span class="small" style="font-weight:600">${F('Me prévenir')}</span><div class="chips">${REMINDS.map(([m, l]) => `<label class="chip"><input type="checkbox" name="r${m}" ${x.remind.includes(m) ? 'checked' : ''} style="margin-right:6px">${F(l)}</label>`).join('')}</div></div>
      ${st.err ? `<div class="note" role="alert">${esc(st.err)}</div>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" type="submit">${it ? F('Enregistrer') : F('Ajouter')}</button>${items.length ? `<button class="btn" type="button" data-en="cancel">${F('Annuler')}</button>` : ''}</div>
    </form>`;
  }
  function itemHtml(it, now) {
    const ms = it.end - now, over = ms <= 0, soon = !over && ms < 15 * 6e4;
    const link = partnerLink(it.url);
    return `<div class="panel stack en-item${soon ? ' soon' : ''}${over ? ' over' : ''}" style="gap:8px">
      <div class="between" style="gap:10px;align-items:flex-start"><b style="font-size:var(--t-m);min-width:0;overflow-wrap:anywhere">${esc(it.title)}</b><b class="num en-left" data-en-left="${esc(it.id)}">${left(ms)}</b></div>
      <div class="small">${F('Fin : {0}', esc(fmtEnd(it.end)))}${ebayDomOf(it.url) ? ' · eBay.' + esc(ebayDomOf(it.url)) : ''}</div>
      ${(matchCard(it, it.title), it.card ? cardBlock(it, it.id, false) : '')}
      <div class="en-max">${it.max != null ? `${F('Call it jusqu’à')} <b class="num">${money(it.max, it.cur)}</b> <span class="small">${F('validé le {0}', esc(new Date(it.okAt).toLocaleDateString(LOCALE)))}</span>` : `<span class="small">${F('Pas encore de montant validé.')}</span>`}</div>
      <div class="small">${(it.remind || []).length ? F('Rappels : {0}', (it.remind || []).map(m => REMINDS.find(r => r[0] === m)).filter(Boolean).map(r => F(r[1])).join(', ')) : F('Aucun rappel')}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <a class="btn small primary" href="${esc(link.url)}" target="_blank" rel="noopener" data-en="open" data-v="${esc(it.id)}">${F('Ouvrir l’annonce')}</a>
        ${!over ? `<button class="btn small" type="button" data-en="ics" data-v="${esc(it.id)}">${F('Ajouter à mon agenda')}</button>` : ''}
        <button class="linkbtn small" type="button" data-en="edit" data-v="${esc(it.id)}">${F('Modifier')}</button>
        <button class="linkbtn small" type="button" data-en="del" data-v="${esc(it.id)}">${F('Retirer')}</button></div>
      <div class="small">${link.partner ? F('Lien partenaire : CallIt! touche une petite commission d’eBay si tu achètes, sans frais pour toi.') + ' ' + F('Ça nous aide à garder un maximum de fonctionnalités gratuites.') : F('Lien eBay direct, sans commission.')}${it.max != null ? ' ' + F('Le montant est copié pour que tu le colles dans « Enchérir ».') : ''}</div>
    </div>`;
  }
  function view() {
    const now = Date.now();
    const list = items.slice().sort((a, b) => (a.end < now) - (b.end < now) || (a.end < now ? b.end - a.end : a.end - b.end));
    const perm = canNotify() ? Notification.permission : 'absent';
    const editing = st.edit && items.find(x => x.id === st.edit);
    return `<div class="top">${backBtn()}<h1 class="title">${F('Mes enchères')}</h1></div>
    ${!items.length && !st.form && !editing && typeof videRiche === 'function' ? videRiche({ demo: 'encheres', titre: F('Ne rate plus la fin d’une enchère'), texte: F('Colle le lien d’une enchère eBay et valide ton prix maximum : CallIt! te prévient avant la fin et ouvre l’annonce. C’est toi qui enchéris, CallIt! ne se connecte jamais à ton compte eBay.'), actions: [[null, `${GAVEL} ${F('Ajouter une enchère')}`, true, ' data-en="new"']] }) : ''}
    <div class="pad stack" style="gap:14px${!items.length && !st.form && !editing ? ';padding-top:14px' : ''}">
      ${perm === 'default' ? `<div class="panel row" style="gap:10px;align-items:center;justify-content:space-between"><span class="small">${F('Autorise les notifications pour recevoir une alerte quand CallIt! est ouvert.')}</span><button class="btn small" type="button" data-en="perm">${F('Activer')}</button></div>` : ''}
      ${st.form || editing ? formHtml(editing) : !items.length ? '' : `<button class="btn" type="button" data-en="new" style="align-self:flex-start">${GAVEL} ${F('Ajouter une enchère')}</button>`}
      ${list.map(it => itemHtml(it, now)).join('')}
      ${items.length || !st.form ? '' : `<div class="note">${F('Colle le lien d’une enchère eBay et valide ton prix maximum : CallIt! te prévient avant la fin et ouvre l’annonce. C’est toi qui enchéris, CallIt! ne se connecte jamais à ton compte eBay.')}</div>`}
      ${perm === 'denied' ? `<div class="note">${F('Notifications bloquées dans ce navigateur : utilise « Ajouter à mon agenda ».')}</div>` : ''}
      ${items.length ? `<div class="small">${F('Les notifications marchent tant que CallIt! est ouvert (onglet ou appli). Pour ne rien rater, ajoute l’enchère à ton agenda.')}</div>` : ''}
      <!-- Enchère de dernière seconde : encart retiré tant que la fonction n’existe pas (revue du 27/11/2026) -->
    </div>`;
  }
  const draw = () => { if (isHere()) render(); };
  const draw2 = () => { if (isCheck()) render(); };

  /* ---------- Actions ---------- */
  function submit(form) {
    const fd = new FormData(form), url = String(fd.get('url') || '').trim(), endS = String(fd.get('end') || ''), maxS = String(fd.get('max') || '').trim();
    const leftS = String(fd.get('left') || '').trim(), byLeft = leftS ? parseLeft(leftS) : null;
    const end = byLeft || (endS ? new Date(endS).getTime() : NaN), max = maxS ? parseNum(maxS) : null;
    st.err = '';
    if (!ebayDomOf(url)) st.err = F('Colle le lien d’une annonce eBay (il commence par https://www.ebay.).');
    else if (leftS && !byLeft) st.err = F('Écris le temps restant comme sur eBay, par exemple 2 j 4 h 15 min.');
    else if (isNaN(end)) st.err = F('Indique le temps restant ou l’heure de fin de l’enchère.');
    else if (maxS && (max == null || max <= 0)) st.err = F('Le montant maximum doit être un nombre, par exemple 42,50.');
    else if (max != null && !fd.get('ok')) st.err = F('Coche la case pour valider ton montant maximum.');
    if (st.err) { st.draft = { url, title: String(fd.get('title') || ''), end: isNaN(end) ? null : end, max: max != null ? max : (maxS || null), remind: REMINDS.map(r => r[0]).filter(m => fd.get('r' + m)) }; draw(); return; }
    st.draft = null;
    const old = st.edit && items.find(x => x.id === st.edit);
    const remind = REMINDS.map(r => r[0]).filter(m => fd.get('r' + m));
    const title = String(fd.get('title') || '').trim() || (itemId(url) ? F('Annonce eBay {0}', itemId(url)) : F('Annonce eBay'));
    const cr = st.cardRef || {};
    const it = { id: old ? old.id : Date.now().toString(36), url, title, end, max, cur: userCur(), okAt: max != null ? Date.now() : null, remind, done: {},
      card: cr.card, alts: cr.alts, cl: cr.cl, cc: cr.cc, gr: cr.gr };
    if (old && old.end === end) Object.keys(old.done || {}).forEach(m => { if (remind.includes(+m)) it.done[m] = true; });
    items = old ? items.map(x => (x.id === old.id ? it : x)) : [it, ...items];
    saveItems(); st.form = false; st.edit = null; st.shared = false; st.cardRef = null;
    toast(old ? F('Enchère enregistrée') : F('Enchère ajoutée'));
    draw();
  }
  document.addEventListener('click', ev => {
    const k = ev.target.closest && ev.target.closest('[data-en-chk]');
    if (k && isCheck()) { if (k.dataset.enChk === 'prix') { chk.pAuto = false; draw2(); const i = app.querySelector('input[name="chkprice"]'); if (i) i.focus(); return; } chk.editing = true; draw2(); return; }
    const b = ev.target.closest && ev.target.closest('[data-en]'); if (!b || !isHere()) return;
    const a = b.dataset.en, it = items.find(x => x.id === b.dataset.v);
    if (a === 'new') { st.cardRef = null; st.shared = false; st.draft = null; st.form = true; st.edit = null; st.err = ''; draw(); }
    else if (a === 'cancel') { st.cardRef = null; st.shared = false; st.draft = null; st.form = false; st.edit = null; st.err = ''; draw(); }
    else if (a === 'usemax') { const f = app.querySelector('[data-en-form] input[name="max"]'); if (f) { f.value = String(b.dataset.v).replace('.', ','); f.focus(); } }
    else if (a === 'edit' && it) { st.cardRef = null; st.draft = null; st.edit = it.id; st.form = false; st.err = ''; draw(); window.scrollTo(0, 0); }
    else if (a === 'del' && it) { items = items.filter(x => x !== it); saveItems(); toast(F('Enchère retirée')); draw(); }
    else if (a === 'ics' && it) downloadIcs(it);
    else if (a === 'open' && it && it.max != null && navigator.clipboard) navigator.clipboard.writeText(String(it.max).replace('.', ',')).catch(() => {});
    else if (a === 'perm' && canNotify()) Notification.requestPermission().then(draw);
  });
  // Langue, état ou autre carte choisis ; titre modifié dans le formulaire : on recherche la carte à nouveau
  document.addEventListener('change', ev => {
    const el = ev.target; if (!(isHere() || isCheck()) || !el) return;
    if (el.dataset && el.dataset.enSel) {
      const id = el.dataset.v, ref = refOf(id); if (!ref) return;
      ref[el.dataset.enSel] = el.value;
      if (el.dataset.enSel === 'card') { const c = cardOf(el.value); if (c && !ref.cl && c.set.reg === 'ja') ref.cl = 'ja'; }
      if (id !== 'form' && id !== 'check') saveItems();
      redrawCard(id);
    } else if (el.name === 'title' && el.form && el.form.dataset.enForm && st.cardRef) {
      st.cardRef = { card: undefined }; matchCard(st.cardRef, el.value); redrawCard('form');
    }
  });
  document.addEventListener('input', ev => {
    const el = ev.target; if (!isCheck() || !el || el.name !== 'chkprice') return;
    chk.price = el.value; chk.pAuto = false; const v = app.querySelector('[data-en-verdict]'); if (v) v.innerHTML = gauge(chk.ref) + signaux(chk.ref);
    const c = chk.ref && cardOf(chk.ref.card); if (c) retenir(c, chk.ref);
  });
  function verifier(texte) {
    const got = fromShare(texte, '');
    if (got.url && got.url === chk.url && !chk.editing) return;
    neuve({ url: got.url, title: got.url ? '' : got.title, err: '' });
    if (!got.url && !got.title) chk.err = F('Colle le lien d’une annonce eBay, ou écris son titre, par exemple {0}.', carteExemple());
    else if (!got.url && /https?:\/\//i.test(texte)) chk.err = F('Colle le lien d’une annonce eBay (il commence par https://www.ebay.).');
    draw2();
  }
  document.addEventListener('submit', ev => {
    if (!(ev.target.dataset && ev.target.dataset.enCheck && isCheck())) return;
    ev.preventDefault(); verifier(String(new FormData(ev.target).get('q') || '').trim());
  });
  document.addEventListener('click', ev => {
    const t = ev.target.closest && ev.target.closest('[data-ae-go], [data-ae-zoom], [data-av-face], [data-av-ajuster], [data-av-coller], [data-av-effacer], [data-av-recent]'); if (!t || !isCheck()) return;
    ev.preventDefault();
    if (t.dataset.aeGo || t.dataset.aeZoom) {
      const c = chk.ref && cardOf(chk.ref.card), AE = window.CallItAnnonceEtat; if (!c || !chk.a || chk.a === 'wait' || !AE) return;
      if (t.dataset.aeGo === 'compte') AE.compte(chk.a, c); else if (t.dataset.aeZoom) AE.zoom(chk.a, c, t.dataset.aeZoom, +t.dataset.i); else AE.lancer(chk.a, c, chk.ctr, '#/annonce?' + new URLSearchParams({ lien: chk.url, titre: chk.title }), draw2);
      return;
    }
    if (t.dataset.avFace) { chk.face = t.dataset.avFace; draw2(); return; }
    if (t.dataset.avAjuster) { const f = chk.ctr && chk.ctr[t.dataset.avAjuster]; if (chk.a && chk.a.photos) ANN().ajuster(chk.a, f ? f.i : 0, t.dataset.avAjuster, chk.ref && chk.ref.card); return; }
    if (t.dataset.avColler) { navigator.clipboard.readText().then(x => { const f = app.querySelector('[data-en-check] input[name="q"]'); if (f) f.value = x || ''; if (x) verifier(x.trim()); }).catch(() => toast(F('Le presse-papiers ne s’ouvre pas : colle le lien dans le champ.'))); return; }
    if (t.dataset.avEffacer) { save(RECENTS, []); draw2(); return; }
    const x = load(RECENTS, []).filter(y => cardOf(y.key))[+t.dataset.avRecent]; if (!x) return;
    neuve({ url: x.url || '', title: x.title || '', err: '' }); if (x.cl) { chk.ref = {}; matchCard(chk.ref, chk.title); chk.ref.cl = x.cl; } draw2();
  });
  document.addEventListener('submit', ev => { if (ev.target.dataset && ev.target.dataset.enForm && isHere()) { ev.preventDefault(); submit(ev.target); } });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    // Un lien partagé arrive dans « Vérifier une annonce » (ancienne adresse #/encheres?texte=… comprise)
    if (DB && S.face && route() === 'encheres' && /[?&](lien|texte)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + location.hash.replace('#/encheres', '#/annonce'));
    if (isCheck()) {
      if (/[?&](lien|texte)=/.test(location.hash)) { takeCheck(); window.scrollTo(0, 0); }
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      app.innerHTML = checkView() + tabs(''); document.title = tr('Vérifier une annonce eBay') + ' · CallIt!';
      // Les petites cartes de la règle vont par tranches de 16 px : sa vraie largeur n'est connue qu'une fois affichée
      const rg = app.querySelector('.av-px .av-ruler'); if (rg && rg.clientWidth && Math.abs(rg.clientWidth - largeurRegle) > 8) { largeurRegle = rg.clientWidth; app.innerHTML = checkView() + tabs(''); }
      const c = chk.ref && cardOf(chk.ref.card); charger(c && !chk.editing ? c : null);
      if (c && !chk.editing) retenir(c, chk.ref);
      return;
    }
    if (isHere()) {
      const shared = /[?&](lien|texte)=/.test(location.hash); if (shared) takeShare();
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      app.innerHTML = view() + tabs(''); document.title = tr('Mes enchères') + ' · CallIt!';
      if (shared) { window.scrollTo(0, 0); const f = app.querySelector('[data-en-form] input[name="left"]'); if (f && st.draft) f.focus(); }
      return;
    }
    baseRender(keepFocus);
  };
  if (isHere() || isCheck()) render();
})();
