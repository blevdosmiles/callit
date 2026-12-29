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
      const more = CARDS.filter(c => m.nums.some(([a, b]) => a === c.numN && (!totN(c) || totN(c) === b.replace(/\D/g, ''))) && named(c));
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
    const pickSel = alts.length > 1 || (!c && alts.length) ? `<label class="small en-pick">${F('Autre carte ?')} <select data-en-sel="card" data-v="${esc(id)}"><option value="">${F('Aucune de ces cartes')}</option>${alts.map(a => `<option value="${esc(a.key)}" ${a === c ? 'selected' : ''}>${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numCode(a))}</option>`).join('')}</select></label>` : '';
    if (!c) return `<div class="en-card" data-en-card="${esc(id)}"><span class="small">${alts.length ? F('Carte non choisie.') : esc(F('Carte pas reconnue dans le titre : ajoute son nom et son numéro (ex. {0}) pour voir sa cote.', carteExemple()))}</span>${pickSel}</div>`;
    const API_ = API(), est = API_ && API_.estimer ? API_.estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }) : null;
    const cote = est && est.mid ? est.mid : null;
    const langOpts = ['', ...LANGS.map(l => l[0]).filter(l => !c.langs || c.langs.includes(l) || l === ref.cl)];
    const lg = ref.cl && CM_LANG[ref.cl] ? ref.cl : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], ref.cc || 'NM') : null;
    const suggV = cote && !ref.gr ? prixAff(cote * pctMax() / 100) : null; // comme « Mon max » du Live
    return `<div class="en-card" data-en-card="${esc(id)}">
      <a class="en-thumb" href="#/carte/${encodeURIComponent(c.key)}" aria-label="${esc(cardName(c))}">${cimg(c, { lang: ref.cl || undefined })}</a>
      <div class="stack" style="gap:6px;min-width:0">
        <div><b>${esc(cardName(c))}</b> <span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span></div>
        ${ref.odd && ref.card === (ref.alts || [])[0] ? `<div class="small" style="color:var(--loss)">${F('Le nom du titre ne correspond pas au numéro : vérifie la carte ci-dessous.')}</div>` : ''}
        <div class="row en-sels"><select data-en-sel="cl" data-v="${esc(id)}" aria-label="${F('Langue')}">${langOpts.map(l => `<option value="${l}" ${l === (ref.cl || '') ? 'selected' : ''}>${l ? esc(tr((LANG[l] || { name: l }).name)) : F('Toutes langues')}</option>`).join('')}</select>
          <select data-en-sel="cc" data-v="${esc(id)}" aria-label="${F('État')}">${CONDS.map(([k, n]) => `<option value="${k}" ${k === (ref.cc || 'NM') ? 'selected' : ''}>${k} · ${esc(n)}</option>`).join('')}</select></div>
        <div>${F('Cote CallIt!')} <b class="num">${cote ? eurC(cote) : '—'}</b>${est && est.kind === 'estim' ? ` <span class="small">${F('estimation')}</span>` : ''}</div>
        ${ref.gr ? `<div class="small">${F('Carte gradée : la cote est celle de la carte non gradée, une carte gradée se vend souvent plus cher.')}</div>` : ''}
        ${inForm && suggV ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><span>${F('Maximum conseillé ({0} % de la cote)', pctMax())} <b class="num">${prixEn(suggV)}</b></span>${id === 'form' ? `<button class="btn small" type="button" data-en="usemax" data-v="${suggV}">${F('Utiliser')}</button>` : ''}</div>` : ''}
        ${cm ? `<div class="stack" style="gap:4px;align-items:flex-start"><a class="btn small" href="${esc(cm)}" target="_blank" rel="noopener">${F('Comparer sur Cardmarket')}</a><span class="small">${[lg ? langueH(lg) : esc(tr('Toutes langues')), condDot(ref.cc || 'NM') + esc(F('{0} ou mieux', ref.cc || 'NM'))].join(lg ? ' ' : ' · ')} · ${F('lien externe, sans commission')}</span></div>` : ''}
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
  const neuve = o => Object.assign(chk, { price: '', pAuto: false, prixVu: false, ref: null, editing: false, a: undefined, ctr: undefined, ctrK: '', adj: null, phK: '', face: 'recto', m: undefined, mK: '', h: undefined, hK: '' }, o);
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
  const prete = u => { const im = new Image(); im.src = u; return Promise.race([im.decode().catch(() => {}), new Promise(r => setTimeout(r, 1500))]); };
  function charger(c) {
    const A = ANN(), id = A && chk.url && A.numeroDe(chk.url);
    if (id && chk.a === undefined) {
      chk.a = 'wait';
      A.lire(id, A.domaineDe(chk.url)).then(async a => {
        if (a && a.photos && a.photos[0]) await prete(A.moyenne(a.photos[0])); // la photo est là avant que la carte se retourne
        if (A.numeroDe(chk.url) !== id || chk.a !== 'wait') return;
        chk.a = a && !a.erreur ? a : null;
        if (chk.a) {
          if (!chk.title && a.titre) { chk.title = a.titre; chk.ref = null; chk.err = ''; }
          const p = prixUser(a.prix, a.devise);
          if (!chk.price && p != null) { chk.price = String(arrondi(p)).replace('.', ','); chk.pAuto = true; }
        } else if (!chk.title) chk.err = F('Écris le titre de l’annonce, par exemple {0}.', carteExemple());
        draw2();
      });
    }
    // Titre qui ne suffit pas (pas de numéro de carte, ou un nom qui ne va pas avec) : la carte est reconnue sur la photo du vendeur, sur l'appareil, comme au Scanner
    const E = window.CallItEmpreinte;
    if (chk.ref && (!cardOf(chk.ref.card) || chk.ref.odd || !/\d{1,4}\s*\/\s*\w{1,4}/.test(chk.title)) && chk.a && chk.a.photos && chk.a.photos.length && !chk.phK && E && E.on()) {
      const k = chk.phK = chk.a.id;
      A.blobDe(chk.a.photos[0]).then(b => E.match(b)).catch(() => null).then(m => {
        if (chk.phK !== k || !chk.ref || chk.ref.main || !m || !m.sure || !m.list || !m.list.length) return;
        const l = [m.list[0].c, ...(m.group || [])].map(x => x.key), k0 = l.includes(chk.ref.card) ? chk.ref.card : l[0]; // même dessin en réimpression : le titre départage
        chk.ref.card = k0; chk.ref.odd = false; chk.ref.alts = [...new Set([k0, ...l])].slice(0, 8); draw2();
      });
    }
    if (!c) return;
    if (chk.a && chk.a.photos && chk.a.photos.length && chk.ctrK !== c.key) {
      chk.ctrK = c.key; chk.ctr = 'wait'; chk.adj = null; suivre();
      A.centreAuto(chk.a, c.key).then(async r => { await Promise.all(['recto', 'verso'].map(k => r && r[k] && r[k].url && prete(r[k].url))); if (chk.ctrK !== c.key) return; chk.ctr = r || null; chk.face = r && !(r.recto && r.recto.ok) && r.verso && r.verso.ok ? 'verso' : 'recto'; draw2(); });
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
      const n = histCle(c.cm, c);
      (HIST.has(n) ? Promise.resolve(HIST.get(n)) : fetch('historique/' + n + '.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(h => { if (h) HIST.set(n, h); return h; }))
        .then(h => {
          if (chk.hK !== c.key || !h || !h.p) return;
          chk.h = histPts(h, c.cm);
          draw2();
        });
    }
  }

  // Note PSA au mieux selon l'état choisi (proposée le 12/12/2026) : la note possible est la plus basse entre celle-ci et celle du centrage
  const ETAT_PSA = Object.fromEntries(Object.entries(COND_PSA).map(([k, r]) => [k, r[1]]));
  const ratioCls = w => w <= 55 ? 'ok' : w <= 65 ? 'mid' : 'loss';
  const ratio = v => `${v}/${100 - v}`;
  const pastille = (k, kc) => `<span class="av-etat" style="--c:${COND_COL[kc || k] || '#888'}">${esc(k)}</span>`;
  // Les deux rapports d'une face ; e-Card (Expedition…) : haut/droite et gauche/bas, les seuls côtés comparables
  const rapports = f => { const [x, y] = f.ec ? F('haut/droite · gauche/bas').split(' · ') : ['↔', '↕'];
    return `<div class="av-rat"><span class="av-pill ${ratioCls(Math.max(f.lr, 100 - f.lr))}"${f.ec ? '' : ` title="${F('Gauche / Droite')}"`}>${x} ${ratio(f.lr)}</span><span class="av-pill ${ratioCls(Math.max(f.tb, 100 - f.tb))}"${f.ec ? '' : ` title="${F('Haut / Bas')}"`}>${y} ${ratio(f.tb)}</span></div>`; };
  const traitsDe = (L, sel) => L.map((v, i) => `<i class="ctr-line ${i < 4 ? 'v' : 'h'} ${[0, 3, 4, 7].includes(i) ? 'out' : 'in'}${i === sel ? ' sel' : ''}" data-i="${i}" style="${i < 4 ? 'left' : 'top'}:${v.toFixed(2)}%"></i>`).join('');
  /* Le centrage dans la page (24/12/2026, Jérémie : « comme le scanner », « pas de changement d'écran ») : la carte reconnue, puis la
     photo du vendeur qui se redresse, puis les traits. data-v : ce que la photo montre ; data-q : la carte sur la photo d'origine. */
  function blocCentrage(c, ref) {
    const a = chk.a;
    if (a === 'wait') return `<div class="av-ctr"><div class="av-ctr-img av-wait" data-v="carte">${c ? cimg(c, { lang: ref.cl || undefined }) : ''}</div><div class="av-ctr-info">${c ? `<span class="small">${F('Lecture de l’annonce…')}</span>` : ''}</div></div>`;
    if (!a || !a.photos || !a.photos.length) return '';
    if (chk.adj) return blocReglage(a);
    const R = chk.ctr && chk.ctr !== 'wait' ? chk.ctr : null, img = i => `<img src="${esc(ANN().moyenne(a.photos[i]))}" alt="">`;
    if (!R) return `<div class="av-ctr"><div class="av-ctr-img av-wait" data-v="p0">${img(0)}</div><div class="av-ctr-info"><span class="small">${F('Mesure du centrage sur la photo du vendeur…')}</span></div></div>`;
    const face = R[chk.face] ? chk.face : 'recto', f = R[face] || { ok: false, i: 0 };
    const faces = R.verso ? `<div class="av-faces" role="group" aria-label="${F('Face')}">${['recto', 'verso'].map(k => `<button type="button" class="av-face${k === face ? ' on' : ''}" data-av-face="${k}" aria-pressed="${k === face}">${F(k === 'recto' ? 'Recto' : 'Dos')}${R[k] && R[k].ok ? '' : '<span class="av-dot" aria-hidden="true"></span>'}</button>`).join('')}</div>` : '';
    const tag = `<span class="av-count">${F(face === 'recto' ? 'Recto' : 'Dos')} · ${f.i + 1}/${a.photos.length}</span>`;
    if (!f.ok) return `<div class="av-ctr"><div class="av-ctr-img" data-v="p${f.i}">${img(f.i)}${tag}</div>
      <div class="av-ctr-info">${faces}<span class="small av-ctr-txt">${F('Les coins de la carte ne sont pas trouvés sur cette photo. Recadre-la pour mesurer le centrage.')}</span>
      <button type="button" class="btn small av-adj" data-av-ajuster="${face}">${F('Cadrer la carte')}</button></div></div>`;
    const ok = ['recto', 'verso'].map(k => R[k]).filter(x => x && x.ok), psaC = Math.min(...ok.map(x => x.psa)), psaE = ETAT_PSA[ref.cc || 'NM'] || 10, note = Math.min(psaC, psaE);
    const etat = pastille(ref.cc || 'NM'); // état en couleur (18/12/2026)
    const AE = window.CallItAnnonceEtat, vu = AE && !ref.gr ? AE.note(a, c, R, psaE, etat) : null; // défauts lus sur les photos (annonce-etat.js)
    const rep = vu ? AE.reperes(a, c, face, f) : ''; // les défauts entourés sur la photo, comme sur la carte du Scanner
    const why = psaE < psaC ? F('limitée par l’état {0}', etat) : psaC < psaE ? F('limitée par le centrage') : F('centrage et état {0}', etat);
    const m = chk.m && chk.m !== 'wait' ? chk.m : null, g = m && m.notes && m.notes.PSA && m.notes.PSA[note];
    const gp = g && g.med ? prixUser(g.med, m.devise) : null;
    const grade = gp != null ? `<span class="small av-gp">${F('En PSA {0} : {1} demandés sur eBay', note, prixEn(gp))}</span>` : '';
    return `<div class="av-ctr"><div class="av-ctr-img${rep && !AE.caches() ? ' dcar-on' : ''}" data-v="${face}${f.i}" data-de="p${f.i}" data-q="${f.q ? f.q.flat().map(v => v.toFixed(4)).join() : ''}" style="aspect-ratio:${f.w} / ${f.h}"><img src="${f.url}" alt="${esc(F('Photo du vendeur'))}">${traitsDe(f.L)}${tag}${rep}</div>
      <div class="av-ctr-info">${faces}
        ${rapports(f)}
        <span class="small av-auto">${f.main ? '' : F('Traits posés tout seuls, à vérifier')}</span>
        ${ref.gr ? '' : `<div class="av-note"><span class="small">${vu ? F('Note {0}', logo(12)) : F('Note possible')}</span><b>${vu ? `${vu.n}<small>/10</small>` : 'PSA ' + note}</b><span class="small">${vu ? [vu.psa, vu.why].filter(Boolean).join(' · ') : why}</span>${vu ? '' : grade}</div>`}
        <button type="button" class="btn small av-adj" data-av-ajuster="${face}">${F('Ajuster les traits')}</button>
      </div></div>`;
  }
  /* Le réglage, sur la page même : la photo grandit, on glisse un trait (ou un coin), les rapports suivent. chk.adj : { face, i, f, L } pour
     les traits, { face, i, q, asp } pour les coins, attend : la photo se redresse. */
  function blocReglage(a) {
    const J = chk.adj, coins = !!J.q, vign = coins && a.photos.length > 1 ? `<div class="av-vigns">${a.photos.slice(0, 10).map((u, i) => `<button type="button" class="ap-vign${i === J.i ? ' on' : ''}" data-av-photo="${i}" aria-label="${esc(F('Photo {0} de l’annonce', i + 1))}"><img src="${esc(ANN().petite(u))}" alt=""></button>`).join('')}</div>` : '';
    const boite = coins ? `<div class="av-ctr-img" data-v="p${J.i}" style="aspect-ratio:${J.asp.toFixed(4)}"><img src="${esc(ANN().moyenne(a.photos[J.i]))}" alt=""><svg class="av-quad" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${CallItRedresse.traceCarte(J.q.map(([x, y]) => [x * 100, y * 100]))}"/></svg>${J.q.map(([x, y], i) => `<i class="av-coin" data-i="${i}" style="left:${x * 100}%;top:${y * 100}%"></i>`).join('')}</div>`
      : `<div class="av-ctr-img" data-v="${J.face}${J.i}" data-de="p${J.i}" data-q="${J.f.q ? J.f.q.flat().map(v => v.toFixed(4)).join() : ''}" style="aspect-ratio:${J.f.w} / ${J.f.h}"><img src="${J.f.url}" alt="${esc(F('Photo du vendeur'))}">${traitsDe(J.L, J.sel)}</div>`;
    const x = coins ? null : ANN().chiffres(J.L, J.face, J.f.ec, J.f.w / J.f.h);
    return `<div class="av-ctr av-regle">${boite}<div class="av-ctr-info">
      ${coins ? vign : x ? rapports(Object.assign({ ec: J.f.ec }, x)) : ''}
      <span class="small av-ctr-txt">${F(J.attend ? 'Mesure du centrage…' : coins ? 'Pose chaque point sur un coin de la carte.' : 'Glisse les traits blancs sur les bords de la carte, les verts sur le cadre.')}</span>
      <div class="av-regle-b"><button type="button" class="btn small primary" data-av-ok="1"${J.attend ? ' disabled' : ''}>${F('C’est bon')}</button><button type="button" class="btn small" data-av-non="1">${F('Annuler')}</button>${coins ? '' : `<button type="button" class="linkbtn small" data-av-caler="1">${F('Recadrer la carte')}</button>`}</div>
      ${coins ? '' : `<div class="av-pas"><button type="button" class="iconbtn" data-av-pas="-1" aria-label="${F('Reculer le trait')}">${J.sel < 4 ? '←' : '↑'}</button><span class="small">${F(CTR_NAMES[J.sel])}</span><button type="button" class="iconbtn" data-av-pas="1" aria-label="${F('Avancer le trait')}">${J.sel < 4 ? '→' : '↓'}</button></div>`}
    </div></div>`;
  }
  const COINS0 = [[.12, .1], [.88, .1], [.88, .9], [.12, .9]];
  function regler(face, coins) {
    const f = chk.ctr && chk.ctr !== 'wait' && chk.ctr[face] || { ok: false, i: 0 };
    chk.adj = f.ok && !coins ? { face, i: f.i, f, L: f.L.slice(), sel: 0 } : { face, i: f.i, f, q: (f.q || COINS0).map(p => p.slice()), asp: f.asp || .75 };
    suivre(); draw2();
  }
  function suivre() {
    const J = chk.adj; if (!J) { CallItPage.reglage(null); return; }
    let im = 0; const o = { L: J.q ? null : J.L, q: J.q || null, sel: J.sel || 0, annule: () => { chk.adj = null; suivre(); draw2(); }, fini: () => { J.sel = o.sel; draw2(); },
      // Pendant le geste, seuls les deux rapports changent (la page n'est redessinée qu'au lever du doigt)
      bouge: () => { if (J.q || im) return; im = requestAnimationFrame(() => { im = 0; const x = ANN().chiffres(J.L, J.face, J.f.ec, J.f.w / J.f.h), r = app.querySelector('.av-regle .av-rat'); if (x && r) { const t = document.createElement('template'); t.innerHTML = rapports(Object.assign({ ec: J.f.ec }, x)); [...t.content.firstChild.children].forEach((n, i) => { const e = r.children[i]; if (e) { CallItPage.change(e); e.className = n.className; e.textContent = n.textContent; } }); } }); } };
    CallItPage.reglage(o);
  }
  async function validerReglage(c) {
    const J = chk.adj, a = chk.a; if (!J || J.attend) return;
    if (!J.q) { const x = ANN().chiffres(J.L, J.face, J.f.ec, J.f.w / J.f.h); if (x) chk.ctr[J.face] = Object.assign({}, J.f, { L: J.L, main: true }, x); chk.adj = null; suivre(); draw2(); return; }
    J.attend = true; CallItPage.reglage(null); draw2();
    const m = await ANN().mesureFace(a.photos[J.i], J.face, c.key, J.q); if (chk.adj !== J) return;
    if (!m.ok) { J.attend = false; suivre(); draw2(); toast(F('Cette photo ne s’ouvre pas. Essaie une autre photo de l’annonce.')); return; }
    const f = chk.ctr[J.face] = Object.assign({ i: J.i }, m); chk.face = J.face; chk.adj = f.sur ? null : { face: J.face, i: J.i, f, L: f.L.slice(), sel: 1 }; suivre(); draw2();
  }
  async function autrePhoto(i) { // une autre photo de l'annonce pour cette face : ses propres coins, s'ils sont trouvés
    const J = chk.adj, u = chk.a.photos[i]; if (!J || J.i === i) return;
    const im = new Image(); im.src = ANN().moyenne(u); await im.decode().catch(() => {}); if (chk.adj !== J) return;
    Object.assign(J, { i, q: COINS0.map(p => p.slice()), asp: im.naturalWidth ? im.naturalWidth / im.naturalHeight : .75 }); suivre(); draw2();
  }
  /* À grader ? dans la page, une fois l'état lu : la note au mieux, le prix demandé sur eBay dans cette note, et ce que coûtent l'achat et la
     gradation PSA, hors envoi (mêmes tarifs que l'écran « À grader ? »). Rien n'est estimé : des prix affichés, côte à côte. */
  function aGrader(c, ref, a) {
    const AE = window.CallItAnnonceEtat, R = chk.ctr, vu = AE && a && !ref.gr && R && R !== 'wait' ? AE.note(a, c, R, ETAT_PSA[ref.cc || 'NM'] || 10, '') : null; if (!vu) return '';
    const g = Math.min(vu.psaHi, vu.v >= 9.5 ? 10 : Math.floor(vu.v)), m = chk.m && chk.m !== 'wait' ? chk.m : null, n = m && m.notes && m.notes.PSA && m.notes.PSA[g];
    const ligne = (v, cls, t) => `<div class="av-gr"><b>${F('À grader ?')}</b><span class="av-pill ${cls}">${F(v)}</span><span class="small">${t}</span></div>`;
    if (g <= 7) return ligne('Plutôt non', 'loss', F('PSA {0} au mieux.', g));
    const p = parseNum(chk.price), r = rate(userCur()) || 1, gv = n && n.med != null && n.n >= 3 ? enEur(+n.med, m.devise) : null, fr = gv != null ? gradeTier(GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], gv) : null;
    if (!p || gv == null || fr == null) return ligne('À voir', 'mid', chk.m === 'wait' ? '' : F('Pas assez d’annonces PSA {0} pour comparer.', g));
    const cout = p / r + fr, oui = gv > cout, e = v => prixEn(v * r);
    return ligne(oui ? 'Oui, ça peut valoir le coup' : 'Plutôt non', oui ? 'ok' : 'loss', F('PSA {0} demandée {1} sur eBay. Achat et gradation : {2}, hors envoi.', g, e(gv), e(cout)));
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
    const v = n => prixEn(n);
    // L'état d'abord (24/12/2026, Jérémie, sur les prix avant l'analyse : « j'ai un petit doute ») : une fois l'état vu, le prix tient en une ligne ; la toucher rouvre la règle
    if (p && chk.pAuto && !chk.prixVu && window.CallItAnnonceEtat && CallItAnnonceEtat.fait(a, c)) return `<button type="button" class="av-plie" data-av-prix="1" aria-expanded="false"><b class="num">${v(p)}</b><span class="${cls}">${tag}</span><i aria-hidden="true">›</i></button>`;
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
      <div class="av-px-h">${tag ? `<span class="av-verd ${cls}">${tag}</span>` : ''}${a || phr || !tag ? `<span class="small av-px-phr">${liveTag(a)}${a && phr ? ' · ' : ''}${phr || (tag || chk.a === 'wait' ? '' : F('Tape le prix de l’annonce pour le situer'))}</span>` : ''}</div>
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
    const cmTxt = cm ? `<a class="av-link" href="${esc(cm)}" target="_blank" rel="noopener">${F('Comparer sur Cardmarket')}</a> <span class="small">${[lg ? langueH(lg) : esc(tr('Toutes langues')), condDot(ref.cc || 'NM') + esc(F('{0} ou mieux', ref.cc || 'NM'))].join(lg ? ' ' : ' · ')}, ${F('sans commission')}</span>` : '';
    if (!l.length) return cm ? `<div class="panel av-others"><div class="av-cm">${cmTxt}</div></div>` : '';
    return `<div class="panel av-others"><div class="between"><b>${F('Ailleurs sur eBay')}</b><span class="small">${F('achat immédiat')}</span></div>
      ${l.map(x => { const q = prixUser(x.prix, m.devise), lk = partnerLink(x.url); return `<a class="av-rec" href="${esc(lk.url)}" target="_blank" rel="noopener${lk.partner ? ' sponsored' : ''}"><img src="${esc(x.image)}" alt="" loading="lazy"><span class="av-rec-t"><b class="num${p && q != null && q < p ? ' av-moins' : ''}">${q != null ? prixEn(q) : '—'}</b><span class="small">${esc(x.titre)}</span></span><span class="btn small">${F('Voir')}</span></a>`; }).join('')}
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
    const demo = typeof videRiche === 'function' ? videRiche({ demo: 'annonce', cls: 'vr-dans', titre: F('Depuis l’appli eBay'), texte: F('Sur l’annonce, touche Partager puis CallIt! : centrage, cote et prix à ne pas dépasser.') }) : '';
    return `${demo}<form class="panel av-form" data-en-check="1" autocomplete="off">
        <label class="field">${F('Lien ou titre de l’annonce')}<input name="q" placeholder="${esc(F('Lien eBay ou titre, ex. {0}', carteExemple()))}" value="${esc(chk.url || chk.title)}"></label>
        <div class="av-form-act"><button class="btn primary" type="submit">${F('Vérifier')}</button>${coller ? `<button class="btn" type="button" data-av-coller="1">${F('Coller le lien')}</button>` : ''}</div>
        ${chk.err ? `<div class="note" role="alert">${esc(chk.err)}</div>` : '' /* sous les boutons : au-dessus, il les poussait sous le doigt (25/12/2026) */}
      </form>

      ${l.length ? `<div class="panel av-recent"><div class="between"><b>${F('Tes dernières vérifications')}</b><button class="linkbtn small" type="button" data-av-effacer="1">${F('Effacer')}</button></div>
        ${l.map((x, i) => { const c = cardOf(x.key); return `<button type="button" class="av-rec" data-av-recent="${i}"><span class="av-rec-img">${cimg(c, { lang: x.cl || undefined })}</span><span class="av-rec-t"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))} · ${ilYa(x.t)}</span></span>${x.ecart != null ? `<span class="av-tag ${x.ecart <= pctMax() - 100 ? 'gain' : x.ecart > 5 ? 'loss' : ''}">${x.ecart > 0 ? '+' : x.ecart < 0 ? '−' : ''}${Math.abs(x.ecart)} %</span>` : ''}</button>`; }).join('')}</div>` : ''}`;
  }
  function checkView() {
    if (!chk.ref && chk.title) { chk.ref = {}; matchCard(chk.ref, chk.title); }
    const ref = chk.ref, c = ref && cardOf(ref.card), link = chk.url ? partnerLink(chk.url) : null;
    const top = `<div class="top av-top">${backBtn()}<h1 class="title">${F('Vérifier une annonce')}</h1></div>${onglets('annonce')}`;
    if (!ref || chk.editing) {
      const attente = !chk.editing && chk.url && chk.a === 'wait';
      // Le lien seul : la page a déjà sa forme, elle se remplit au fur et à mesure
      if (attente) return `${top}<div class="pad av-grid"><div class="panel av-hero"><div class="av-head"><div style="min-width:0"><span class="en-chk-name av-name">${F('Lecture de l’annonce…')}</span><div class="small">&nbsp;</div></div></div>${blocCentrage(null, {})}</div><div class="av-side"></div></div>`;
      return `${top}<div class="pad stack" style="gap:14px">${videView()}</div>`;
    }
    const src = `<div class="en-src small av-src"><span>${esc(chk.title)}</span><button class="linkbtn small" type="button" data-en-chk="edit">${F('Modifier')}</button></div>`;
    const alts = (ref.alts || []).map(cardOf).filter(Boolean);
    const pick = alts.length > 1 || (!c && alts.length) ? `<label class="en-pick small">${F('Autre carte ?')}<select data-en-sel="card" data-v="check"><option value="">${F('Aucune de ces cartes')}</option>${alts.map(a => `<option value="${esc(a.key)}" ${a === c ? 'selected' : ''}>${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numCode(a))}</option>`).join('')}</select></label>` : '';
    if (!c) return `${top}<div class="pad stack" style="gap:14px">${src}<div class="panel stack" style="gap:10px"><span class="small">${alts.length ? F('Carte non choisie.') : esc(F('Carte pas reconnue dans le titre : ajoute son nom et son numéro (ex. {0}) pour voir sa cote.', carteExemple()))}</span>${pick}</div></div>`;
    const est = API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }), cote = est && est.mid ? est.mid : null;
    const lg = ref.cl && CM_LANG[ref.cl] ? ref.cl : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], ref.cc || 'NM') : null;
    const langOpts = ['', ...LANGS.map(l => l[0]).filter(l => !c.langs || c.langs.includes(l) || l === ref.cl)];
    const a = chk.a && chk.a !== 'wait' ? chk.a : null, live = liveTag(a), lit = chk.a === 'wait', g = lit ? '' : gauge(ref);
    const propose = !!chk.adj || !!(window.CallItAnnonceEtat && CallItAnnonceEtat.propose(a, c, ref, chk.ctr)); // l'analyse est l'étape suivante : un seul bouton vert à la fois
    const vu = !chk.adj && !!(window.CallItAnnonceEtat && a && CallItAnnonceEtat.fait(a, c)); // ordinateur : la suite passe sous la photo (encheres.css)
    return `${top}<div class="pad av-grid">${src}
      <div class="panel av-hero${vu ? ' vu' : ''}">
        <div class="av-head"><div style="min-width:0"><a class="en-chk-name av-name" href="#/carte/${encodeURIComponent(c.key)}">${esc(cardName(c))}</a><div class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</div></div>
          <div class="en-pills"><select data-en-sel="cl" data-v="check" aria-label="${F('Langue')}">${langOpts.map(l => `<option value="${l}" ${l === (ref.cl || '') ? 'selected' : ''}>${l ? esc(LANG[l].short) : F('Toutes')}</option>`).join('')}</select>
            <select data-en-sel="cc" data-v="check" aria-label="${F('État')}">${CONDS.map(([k]) => `<option value="${k}" ${k === (ref.cc || 'NM') ? 'selected' : ''}>${k}</option>`).join('')}</select>${ref.gr || vu ? '' : `<span class="small en-psa">${psaDe(ref.cc || 'NM')}</span>`}</div></div>
        ${ref.odd && ref.card === alts[0] ? `<div class="small en-warn">${F('Le nom du titre ne correspond pas au numéro : vérifie la carte ci-dessous.')}</div>` : ''}
        ${blocCentrage(c, ref)}${chk.adj ? '' : (window.CallItAnnonceEtat ? CallItAnnonceEtat.bloc(lit ? null : a, c, ref, chk.ctr, pastille, lit) : '')}
        <div class="av-bas">${chk.adj ? '' : aGrader(c, ref, a)}
        ${chk.a === 'wait' || chk.pAuto && chk.price && g ? '' : `<div class="av-prixrow">${g ? '' : live}<label class="av-prix"><span class="small">${F(a && a.enchere ? 'Prix actuel' : 'Prix')}</span><input name="chkprice" inputmode="decimal" placeholder="${F('à taper')}" value="${esc(chk.price)}" aria-label="${F('Prix de l’annonce')}"><span class="av-cur">${esc(curSym())}</span></label></div>`}
        <div data-en-verdict>${g}${signaux(ref)}</div>
        ${link && !lit ? `<div class="av-act"><a class="btn${propose ? '' : ' primary'}" href="${esc(link.url)}" target="_blank" rel="noopener${link.partner ? ' sponsored' : ''}" data-en-go="1">${F('Voir l’annonce sur eBay')}</a>${a && a.enchere ? (n => `<button type="button" class="btn" data-en-chk="suivre"${n ? ' disabled' : ''}>${F(n ? 'Suivie' : 'Suivre l’enchère')}</button>`)(items.some(x => itemId(x.url) === a.id)) : ''}<span class="small">${esc(linkTag(link))}</span></div>` : ''}
        ${wiseNote(a)}</div>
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
      <div class="small av-wise-h">${F('{0} selon le moyen de paiement', esc(prixEn(a.prix, a.devise)))}</div>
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
      <label class="field">${F('Call it jusqu’à ({0}, frais de port compris)', userCur())}<input name="max" inputmode="decimal" placeholder="${F('ton prix maximum')}" value="${x.max != null ? esc(String(x === it ? saisi(it.max, it.cur) : x.max).replace('.', ',')) : ''}"></label>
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
  /* ---------- Mes enchères, refait le 29/12/2026 (demande de Jérémie) ----------
     Des enchères de ses préférés proposées d'office, le centrage gardé avec l'enchère, tout effacé 48 h après la fin. */
  const GARDE = 48 * 36e5;
  const onglets = ici => `<div class="pad en-ong"><div class="face" role="group">${[['encheres', 'Mes enchères'], ['annonce', 'Vérifier une annonce']].map(([k, n]) => `<a href="#/${k}" class="${k === ici ? 'on' : ''}"${k === ici ? ' aria-current="page"' : ''}>${F(n)}</a>`).join('')}</div></div>`;
  const SLAB_RE = /\b(psa|bgs|cgc|beckett|pca|sgc|ace|ccc|graad|aura|collectaura|nova|tag \d|gradee?|graded|slab|gem mint|(9|10|8)[.,]5)\b/;
  // Le numéro écrit dans le titre doit être celui de la carte, total compris : une cote d'une autre carte ferait une fausse affaire
  const CODE_RE = /\b(?:sm|xy|swsh|svp?|bw|tg|gg)\s?0*(\d{2,3})\b/i, memeNumero = (t, c) => { const m = /(\d{1,3})\s*\/\s*(\d{2,3})/.exec(t); if (m) return +m[1] === parseInt(c.numN, 10) && +totN(c) === +m[2]; const k = CODE_RE.exec(t); return !!k && numCode(c).replace(/\s/g, '').toLowerCase().endsWith(k[0].replace(/\s/g, '').toLowerCase()); };
  const REEDITION = /celebr|\b(25|30)\s?(ans|th|anni|jahre)|reprint|classi[cqk]/; // réédition d'une vieille carte, même numéro : pas la même cote
  const PROP = { k: '', l: undefined }, uneParCarte = l => { const v = new Set(); return l.filter(x => !v.has(x.c.key) && v.add(x.c.key)); };
  // Enchères des préférés dont la carte est reconnue et dont le prix est encore sous la cote
  function proposer() {
    const R = window.CallItRevenus, q = R && R.encheresFavs ? R.encheresFavs() : null; if (!q) return;
    if (PROP.k === q.k) return;
    PROP.k = q.k; PROP.l = undefined;
    q.lire().then(listes => {
      if (PROP.k !== q.k) return;
      const vu = new Set();
      PROP.l = (listes || []).flat().filter(e => { const id = itemId(e.url); return id && !vu.has(id) && vu.add(id) && !SLAB_RE.test(norm(e.titre)) && !MOTS_COPIE.test(e.titre) && !/\b(lot|chin|coree|korea|thai|indo)/.test(norm(e.titre)); }).map(e => {
        const ref = {}; matchCard(ref, e.titre); const c = cardOf(ref.card); if (!c || ref.odd || !memeNumero(e.titre, c) || (REEDITION.test(norm(e.titre)) && String(c.set.date || '') < '2021')) return null;
        const est = API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null }), cote = est && est.mid ? toUser(est.mid) : null, p = prixUser(e.prix, e.devise);
        return cote && p != null && p < cote ? { e, ref, c, cote, p } : null;
      }).filter(Boolean).sort((x, y) => Date.parse(x.e.fin) - Date.parse(y.e.fin));
      draw();
    });
  }
  const petite = u => String(u || '').replace(/\/s-l\d+\./, '/s-l300.');
  const vig = (u, c, cl) => `<span class="en-vig">${u ? `<img src="${esc(petite(u))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : c ? cimg(c, { lang: cl || undefined }) : ''}</span>`;
  const versAnnonce = (u, t) => '#/annonce?' + new URLSearchParams({ lien: u, titre: t || '' });
  const prixDe = (v, n) => `<span class="en-l-px">${n == null ? '' : `<span class="small">${n ? F(n > 1 ? '{0} offres' : '{0} offre', n) : F('Départ')}</span>`}<b class="num">${prixEn(v)}</b></span>`;
  const ligne = (href, v, c, titre, prix, rangs, cls) => `<div class="en-l${cls || ''}"><a class="en-l-a" href="${esc(href)}" aria-label="${esc(c ? cardName(c) : titre)}"></a>${v}
      <span class="en-l-t"><span class="en-r"><b class="en-1l">${esc(c ? cardName(c) : titre)}</b>${prix}</span><span class="small en-1l">${c ? esc(setName(c.set)) + ' · ' + esc(numCode(c)) : ''}</span>${rangs}</span></div>`;
  const rang = (g, d) => `<span class="small en-r"><span class="en-1l">${g}</span>${d || ''}</span>`;
  function ligneSuivie(it, now) {
    matchCard(it, it.title); const c = cardOf(it.card), ms = it.end - now, fini = ms <= 0, k = it.ctr;
    const centre = k ? `${F('Centrage')} <span class="av-pill ${k.main ? ratioCls(k.w) : 'pv'}">${k.w}/${100 - k.w}</span>${k.main ? '' : ' ' + F('à vérifier')}` : k === 0 ? F('Centrage à mesurer') : F('Mesure du centrage…');
    // Analysée : la note CallIt! et ses 4 notes, à la place du centrage et de l'état. Sinon l'état écrit par le vendeur, jamais un état supposé
    const A4 = it.ana && it.ana.s, no = v => v == null ? '–' : v.toLocaleString(LOCALE), etat = it.gr ? F('Carte gradée') : it.cd ? `${condDot(it.cd)}${it.cd} · ${psaDe(it.cd)}` : F('État non précisé');
    const rangs = (A4 ? `<span class="en-ana"><span class="en-r small"><span>${F('Analyse {0}', logo(12))}</span><b>${no(it.ana.n)}<small>/10</small></b></span><span class="en-4">${[['centrage', 'Centrage'], ['coins', 'Coins'], ['bords', 'Bords'], ['surface', 'Surface']].map(([q, t]) => `<span><small>${F(t)}</small><b>${no(A4[q])}</b></span>`).join('')}</span></span>`
      : rang(centre) + rang(etat, fini || it.gr ? '' : `<button type="button" class="linkbtn" data-en="analyser" data-v="${esc(it.id)}">${F('Analyser')}</button>`))
      + rang(`<span class="en-l-r${!fini && ms < 36e5 ? ' vite' : ''}"${fini ? '' : ` data-en-left="${esc(it.id)}"`}>${fini ? F('Terminée, s’efface dans {0} h', Math.max(1, Math.ceil((it.end + GARDE - now) / 36e5))) : left(ms)}</span>`,
        fini ? '' : `<button type="button" class="linkbtn" data-en="edit" data-v="${esc(it.id)}" aria-expanded="${st.edit === it.id}">${it.max != null ? F('Ton max {0}', prixEn(it.max, it.cur)) : F('Fixer mon max')}</button>`);
    return ligne(versAnnonce(it.url, it.title), vig(it.img, c, it.cl), c, it.title, it.p != null ? prixDe(it.p, fini ? null : it.nb) : '', rangs, fini ? ' fini' : '') + (st.edit === it.id ? reglageMax(it, c) : '');
  }
  function reglageMax(it, c) {
    const est = c && API() && API().estimer(c, { cond: it.cc || 'NM', lang: it.cl || null }), sg = est && est.mid && !it.gr ? prixAff(est.mid * pctMax() / 100) : null;
    return `<form class="en-max2" data-en-max="${esc(it.id)}" autocomplete="off"><label class="small">${F('Ton maximum, port compris')}<input name="max" inputmode="decimal" value="${it.max != null ? esc(String(it.max).replace('.', ',')) : ''}" placeholder="${sg ? esc(F('conseillé {0}', prixEn(sg))) : ''}"></label>
      <div class="en-rap small" role="group" aria-label="${F('Me prévenir')}"><span>${F('Me prévenir')}</span>${REMINDS.map(([m]) => `<label><input type="checkbox" name="r${m}" ${it.remind.includes(m) ? 'checked' : ''}>${m === 60 ? '1 h' : m + ' min'}</label>`).join('')}</div>
      <div class="en-max2-b"><button class="btn small primary" type="submit">${F('Valider')}</button><button class="btn small" type="button" data-en="ics" data-v="${esc(it.id)}">${F('Agenda')}</button><button class="linkbtn small" type="button" data-en="del" data-v="${esc(it.id)}">${F('Ne plus suivre')}</button></div></form>`;
  }
  const ligneProposee = x => { const ms = Date.parse(x.e.fin) - Date.now(); return ligne(versAnnonce(x.e.url, x.e.titre), vig(x.e.image), x.c, '', prixDe(x.p, x.e.encheres),
    `<span class="en-r"><span class="small">${F('Cote {0}', prixEn(x.cote))}<br><span class="en-l-r${ms < 36e5 ? ' vite' : ''}">${left(ms)}</span></span><button type="button" class="btn small" data-en="suivre" data-v="${esc(itemId(x.e.url))}">${F('Suivre')}</button></span>`); };
  function view() {
    const now = Date.now();
    if (items.some(x => x.end + GARDE < now)) { items = items.filter(x => x.end + GARDE >= now); saveItems(); }
    proposer();
    const list = items.slice().sort((a, b) => (a.end < now) - (b.end < now) || (a.end < now ? b.end - a.end : a.end - b.end));
    const pris = new Set(items.map(x => itemId(x.url)));
    const prop = uneParCarte((PROP.l || []).filter(x => !pris.has(itemId(x.e.url)) && Date.parse(x.e.fin) > now + 6e4)).slice(0, 6);
    return `<div class="top">${backBtn()}<h1 class="title">${F('Mes enchères')}</h1></div>${onglets('encheres')}
    <div class="pad en-page">
      <div class="en-g">${`<form class="en-add" data-en-lien="1" autocomplete="off"><input name="q" inputmode="url" aria-label="${F('Lien de l’annonce eBay')}" placeholder="${F('Lien de l’enchère eBay')}"><button class="btn primary" type="submit">${F('Ajouter')}</button></form>`}
      ${list.length ? `<div class="panel en-list">${list.map(it => ligneSuivie(it, now)).join('')}</div>` : ''}</div>
      ${prop.length ? `<div class="en-d"><div class="en-h"><h2 class="h2">${F('Pour toi')}</h2><a class="small" href="#/preferes">${F('Mes préférés')}</a></div>
        <div class="panel en-list">${prop.map(ligneProposee).join('')}</div><div class="small en-foot">${F('Liens partenaires eBay.')}</div></div>` : ''}
    </div>`;
  }
  // Suivre une enchère : prix, fin et photo viennent d'eBay, le centrage se mesure sur la photo du vendeur et reste avec elle
  async function suivreEnchere(url, titre, nb) {
    const A = ANN(), id = itemId(url); if (!A || !id) { toast(F('Colle le lien d’une annonce eBay (il commence par https://www.ebay.).')); return; }
    if (items.some(x => itemId(x.url) === id)) { toast(F('Cette enchère est déjà dans ta liste')); return; }
    const a = await A.lire(id, A.domaineDe(url));
    if (!a || a.erreur || !a.enchere || !a.fin) { toast(F('Ce lien n’est pas une enchère en cours.')); return; }
    const it = { id: Date.now().toString(36), url: a.url || url, title: a.titre || titre || '', end: Date.parse(a.fin), max: null, cur: userCur(), okAt: null, remind: [10], done: {}, img: (a.photos || [])[0], p: prixUser(a.prix, a.devise), nb };
    items = [it, ...items]; saveItems(); draw();
    matchCard(it, it.title); garderCentrage(it, it.card ? await A.centreAuto(a, it.card).catch(() => null) : null); draw();
  }
  function garderCentrage(it, r) {
    const ok = r ? ['recto', 'verso'].map(f => r[f]).filter(x => x && x.ok) : [];
    it.ctr = ok.length ? { w: Math.max(...ok.map(x => x.worst)), psa: Math.min(...ok.map(x => x.psa)), main: ok.every(x => x.main) } : it.ctr || 0; saveItems();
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
    if (k && isCheck()) { if (k.dataset.enChk === 'suivre') { suivreEnchere(chk.url, chk.title).then(draw2); return; } if (k.dataset.enChk === 'prix') { chk.pAuto = false; draw2(); const i = app.querySelector('input[name="chkprice"]'); if (i) i.focus(); return; } chk.editing = true; draw2(); return; }
    const b = ev.target.closest && ev.target.closest('[data-en]'); if (!b || !isHere()) return;
    const a = b.dataset.en, it = items.find(x => x.id === b.dataset.v);
    if (a === 'new') { st.cardRef = null; st.shared = false; st.draft = null; st.form = true; st.edit = null; st.err = ''; draw(); }
    else if (a === 'cancel') { st.cardRef = null; st.shared = false; st.draft = null; st.form = false; st.edit = null; st.err = ''; draw(); }
    else if (a === 'usemax') { const f = app.querySelector('[data-en-form] input[name="max"]'); if (f) { f.value = String(b.dataset.v).replace('.', ','); f.focus(); } }
    else if (a === 'edit' && it) { st.cardRef = null; st.draft = null; st.edit = st.edit === it.id ? null : it.id; draw(); }
    else if (a === 'del' && it) { items = items.filter(x => x !== it); saveItems(); toast(F('Enchère retirée')); draw(); }
    else if (a === 'suivre') { const x = (PROP.l || []).find(y => itemId(y.e.url) === b.dataset.v); if (x) { b.disabled = true; suivreEnchere(x.e.url, x.e.titre, x.e.encheres); } }
    else if (a === 'analyser' && it) location.hash = versAnnonce(it.url, it.title);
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
      if (el.dataset.enSel === 'card') { ref.main = true; // choisie à la main : la photo ne la change plus
        const c = cardOf(el.value); if (c && !ref.cl && c.set.reg === 'ja') ref.cl = 'ja'; }
      if (id !== 'form' && id !== 'check') saveItems();
      redrawCard(id);
    } else if (el.name === 'title' && el.form && el.form.dataset.enForm && st.cardRef) {
      st.cardRef = { card: undefined }; matchCard(st.cardRef, el.value); redrawCard('form');
    }
  });
  document.addEventListener('input', ev => {
    const el = ev.target; if (!isCheck() || !el || el.name !== 'chkprice') return;
    chk.price = el.value; chk.pAuto = false; draw2();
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
  // Une case de l'analyse touchée : la photo montre la face concernée, et seulement ses défauts (annonce-etat.js)
  document.addEventListener('callit:case', ev => {
    const AE = window.CallItAnnonceEtat, c = isCheck() && chk.ref && cardOf(chk.ref.card), k = ev.detail.k; if (!c || !chk.a || chk.a === 'wait' || !chk.ctr || chk.ctr === 'wait' || chk.adj) return;
    const f = AE.suit(chk.a, c, chk.ctr, k, chk.ctr[chk.face] ? chk.face : 'recto'), bouge = f !== chk.face || k && AE.caches(); if (!bouge) return;
    chk.face = f; if (k) AE.oeil(false); draw2();
  });
  document.addEventListener('click', ev => {
    const t = ev.target.closest && ev.target.closest('[data-ae-go], [data-ae-zoom], [data-ae-oeil], [data-av-face], [data-av-ajuster], [data-av-coller], [data-av-effacer], [data-av-recent], [data-av-ok], [data-av-non], [data-av-caler], [data-av-pas], [data-av-photo], [data-av-prix]'); if (!t || !isCheck()) return;
    ev.preventDefault();
    if (t.dataset.aeOeil) { CallItAnnonceEtat.oeil(); draw2(); return; }
    if (t.dataset.aeGo || t.dataset.aeZoom) {
      const c = chk.ref && cardOf(chk.ref.card), AE = window.CallItAnnonceEtat; if (!c || !chk.a || chk.a === 'wait' || !AE) return;
      if (t.dataset.aeGo === 'compte') AE.compte(chk.a, c); else if (t.dataset.aeZoom) AE.zoom(chk.a, c, t.dataset.aeZoom, +t.dataset.i); else AE.lancer(chk.a, c, chk.ctr, '#/annonce?' + new URLSearchParams({ lien: chk.url, titre: chk.title }), draw2);
      return;
    }
    if (t.dataset.avPrix) { chk.prixVu = true; draw2(); return; }
    if (t.dataset.avFace) { chk.face = t.dataset.avFace; draw2(); return; }
    if (t.dataset.avAjuster) { regler(t.dataset.avAjuster); return; }
    if (t.dataset.avOk) { const c = chk.ref && cardOf(chk.ref.card); if (c) validerReglage(c); return; }
    if (t.dataset.avNon) { chk.adj = null; suivre(); draw2(); return; }
    if (t.dataset.avCaler) { regler(chk.adj.face, true); return; }
    if (t.dataset.avPas) { CallItPage.pas(+t.dataset.avPas); return; }
    if (t.dataset.avPhoto) { autrePhoto(+t.dataset.avPhoto); return; }
    if (t.dataset.avColler) { navigator.clipboard.readText().then(x => { const f = app.querySelector('[data-en-check] input[name="q"]'); if (f) f.value = x || ''; if (x) verifier(x.trim()); }).catch(() => toast(F('Le presse-papiers ne s’ouvre pas : colle le lien dans le champ.'))); return; }
    if (t.dataset.avEffacer) { save(RECENTS, []); draw2(); return; }
    const x = load(RECENTS, []).filter(y => cardOf(y.key))[+t.dataset.avRecent]; if (!x) return;
    neuve({ url: x.url || '', title: x.title || '', err: '' }); if (x.cl) { chk.ref = {}; matchCard(chk.ref, chk.title); chk.ref.cl = x.cl; } draw2();
  });
  document.addEventListener('submit', ev => {
    const id = ev.target.dataset && ev.target.dataset.enMax, it = id && isHere() && items.find(x => x.id === id); if (!it) return;
    ev.preventDefault(); const fd = new FormData(ev.target), t = String(fd.get('max') || '').trim(), v = t ? parseNum(t) : null;
    if (t && !(v > 0)) { toast(F('Le montant maximum doit être un nombre, par exemple 42,50.')); return; }
    Object.assign(it, { max: v, cur: userCur(), okAt: v ? Date.now() : null, remind: REMINDS.map(r => r[0]).filter(m => fd.get('r' + m)) }); st.edit = null; saveItems(); draw();
  });
  document.addEventListener('submit', ev => { if (ev.target.dataset && ev.target.dataset.enLien && isHere()) { ev.preventDefault(); const g = fromShare(String(new FormData(ev.target).get('q') || ''), ''); suivreEnchere(g.url, g.title); } });
  document.addEventListener('submit', ev => { if (ev.target.dataset && ev.target.dataset.enForm && isHere()) { ev.preventDefault(); submit(ev.target); } });

  /* ---------- Branchement dans l'appli ---------- */
  const baseRender = render;
  render = function (keepFocus) {
    // Un lien partagé arrive dans « Vérifier une annonce » (ancienne adresse #/encheres?texte=… comprise)
    if (DB && S.face && route() === 'encheres' && /[?&](lien|texte)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + location.hash.replace('#/encheres', '#/annonce'));
    if (isCheck()) {
      if (/[?&](lien|texte)=/.test(location.hash)) { takeCheck(); window.scrollTo(0, 0); }
      document.body.dataset.face = G() ? 'galerie' : 'marche';
      charger(null); // l'annonce se lit avant le premier dessin : la page arrive tout de suite dans sa forme
      CallItPage.poser(app, checkView() + tabs('')); document.title = tr('Vérifier une annonce eBay') + ' · CallIt!';
      // Les petites cartes de la règle vont par tranches de 16 px : sa vraie largeur n'est connue qu'une fois affichée
      const rg = app.querySelector('.av-px .av-ruler'); if (rg && rg.clientWidth && Math.abs(rg.clientWidth - largeurRegle) > 8) { largeurRegle = rg.clientWidth; CallItPage.poser(app, checkView() + tabs(''), true); }
      const c = chk.ref && cardOf(chk.ref.card); charger(c && !chk.editing ? c : null);
      const sv = chk.a && chk.a.id && chk.ctr && chk.ctr !== 'wait' && items.find(x => itemId(x.url) === chk.a.id); if (sv) { garderCentrage(sv, chk.ctr); const AE = window.CallItAnnonceEtat, n = c && AE && AE.fait(chk.a, c) ? AE.note(chk.a, c, chk.ctr, 10, '') : null; if (n) { sv.ana = { n: n.v, s: AE.quatre(chk.a, c, chk.ctr) }; saveItems(); } }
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
