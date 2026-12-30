/* Onglet « Analyse publique » de la page du lien court (callitcards.com/zu42g), 29/11/2026.
   Les visiteurs pointent des défauts sur les photos, votent « Je le vois » / « Je ne le vois pas », donnent leur note,
   ajustent le centrage et peuvent dire un doute sur l'authenticité (vu par le propriétaire seul).
   Rien ne touche l'analyse de l'appli : ces avis s'affichent à part. Serveur : cloudflare/avis.js.
   Un avis par appareil : un nombre tiré au hasard est gardé sur l'appareil (callit.appareil), rien de personnel. */
(function () {
  'use strict';
  const cfgEl = document.getElementById('avis-cfg'); if (!cfgEl) return;
  const C = JSON.parse(cfgEl.textContent), T = C.T, root = document.getElementById('t-pub');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (s, ...v) => s.replace(/\{(\d)\}/g, (m, i) => v[+i]);
  const nb = x => C.lang === 'en' ? String(x) : String(x).replace('.', ',');
  const PART = { rayure: 'surface', pli: 'surface', tache: 'surface', coin_blanchi: 'coins', coin_arrondi: 'coins', bord_blanchi: 'bords', eclat: 'bords', autre: '' };
  const TYPES = Object.keys(PART);
  let app = ''; try { app = localStorage.getItem('callit.appareil') || ''; if (!/^[a-z0-9]{16,40}$/.test(app)) { app = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); localStorage.setItem('callit.appareil', app); } } catch (e) { app = ''; }
  const faces = ['recto', 'verso'].filter(k => C.faces[k] || (C.seul && (C.appli || {})[k]));
  // Centrage seul : la photo montre C.marge % autour de la carte. px : place dans la carte (0 à 100) → place dans la photo
  const M = C.marge || 0, px = v => Math.round((v + M) / (100 + 2 * M) * 10000) / 100;
  if (C.seul) faces.forEach(k => { C.faces[k] = C.faces[k] || `/a/${C.code}-${k}.jpg`; });
  let R = C.init || { personnes: 0, defauts: [], centrage: {} }, moi = { d: [], v: {}, n: null, c: {}, dt: false, j: 0 }, monId = '', face = faces[0] || 'recto', mode = '', feuille = null, ctrEd = null;
  /* Compte CallIt! connecté sur ce navigateur (même site que l'appli) : ses avis lui rapportent des points.
     Jeton encore valable : lu tel quel ; expiré : la bibliothèque Supabase de l'appli le renouvelle. Sinon, sans compte. */
  const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
  let jetonP = null;
  const jeton = () => jetonP || (jetonP = (async () => {
    let s = null; try { s = JSON.parse(localStorage.getItem('sb-gumeodpxjyjtkihynnsu-auth-token') || 'null'); } catch (e) { return ''; }
    if (!s || !s.refresh_token) return '';
    if (s.access_token && s.expires_at && s.expires_at * 1000 > Date.now() + 60e3) return s.access_token;
    try {
      if (!window.supabase) await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = '/vendor/supabase/supabase.js'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); });
      const c = window.supabase.createClient(SUPA.url, SUPA.key, { auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
      const { data } = await c.auth.getSession(); return data.session ? data.session.access_token : '';
    } catch (e) { return ''; }
  })());
  const avecJeton = async (o = {}) => { const j = await jeton(); return j ? { ...o, headers: { ...(o.headers || {}), authorization: 'Bearer ' + j } } : o; };
  const api = async (p, o) => fetch('/api/analyse/' + C.code + '/' + p, await avecJeton(o)).then(r => r.ok ? r.json() : Promise.reject(r.status));
  let pts = null, qui = null, cla = null;
  const chargerPts = async () => { if (!(await jeton())) return; try { const r = await fetch('/api/points/moi', await avecJeton()); if (r.ok) { pts = await r.json(); dessine(); } } catch (e) { /* sans points */ } };
  const toast = t => { const d = document.createElement('div'); d.className = 'av-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); };

  async function charger() {
    try { const r = await fetch('/api/analyse/' + C.code + '/avis' + (app ? '?app=' + app : '')).then(x => x.ok ? x.json() : Promise.reject(x.status)); if (r.cache) { R = { cache: true }; } else { R = r; if (r.moi) { monId = r.moi.id; moi = { d: place(r.moi.d || []), v: r.moi.v || {}, n: r.moi.n == null ? null : r.moi.n, c: r.moi.c || {}, dt: !!r.moi.dt, j: r.moi.j || 0 }; } } } catch (e) { /* on garde ce que la page a reçu */ }
    dessine();
  }
  // Les défauts gardent leur place (leur numéro sert aux votes des autres) : un défaut retiré laisse un trou
  function place(l) { const a = []; l.forEach(x => { a[x.i] = { f: x.f, x: x.x, y: x.y, t: x.t, a: x.a }; }); for (let i = 0; i < a.length; i++) if (!a[i]) a[i] = null; return a; }
  async function envoyer(msg) {
    if (!app) { toast(T.erreur); return false; }
    try { const r = await api('avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app, ...moi }) }); monId = r.id || monId; if (r.gain) gagne = r.gain; retenir(!(await jeton())); if (msg) toast(msg); await charger(); chargerPts(); return true; }
    catch (e) { toast(T.erreur); return false; }
  }
  // Avis laissé sans compte : gardé en mémoire ici, l'appli le rattache au compte créé ensuite (app.js, avisRattacher)
  function retenir(sans) { try { const k = 'callit.v1.avisSansCompte', l = JSON.parse(localStorage.getItem(k) || '[]').filter(x => x !== C.code); if (sans) l.unshift(C.code); localStorage.setItem(k, JSON.stringify(l.slice(0, 20))); } catch (e) { /* stockage coupé */ } }

  /* « Ce centrage te paraît juste ? » (29/12/2026, idée de Jérémie) : sur la page d'un centrage seul. On voit les traits, on
     répond d'un toucher, sans compte. Après la réponse (ou tout de suite pour le propriétaire) : le total et les corrections
     réunies quand elles se ressemblent ; en toucher une montre ses traits en bleu. */
  const vote = document.getElementById('t-vote');
  let gagne = 0, choix = -1, compte = null, autres = false; const essais = {};
  const mien = (() => { try { return (JSON.parse(localStorage.getItem('callit.v1.liensAvis') || '[]') || []).some(x => x.code === C.code && x.cle); } catch (e) { return false; } })();
  jeton().then(j => { compte = !!j; voteDessine(); });
  const rat = (a, b) => `${nb(a)}/${nb(Math.round((100 - a) * 10) / 10)} · ${nb(b)}/${nb(Math.round((100 - b) * 10) / 10)}`;
  // Bord de la carte en blanc, fin de la bordure en vert, arrêtée au bord de la carte (30/12/2026, Jérémie : « pourquoi on a que
  // les traits verts ? ils sortent un peu de la carte »). Une correction choisie se pose en bleu ; son bord aussi, s'il a bougé.
  const trait = d => `<path d="${d}"/>`, bout = l => [l[0], l[3], l[4], l[7]].map(px);
  const cadre = (l, cls) => { const [x0, x1, y0, y1] = bout(l); return `<g class="${cls}">${[l[1], l[2]].map(x => trait(`M${px(x)} ${y0}V${y1}`)).join('')}${[l[5], l[6]].map(y => trait(`M${x0} ${px(y)}H${x1}`)).join('')}</g>`; };
  const bord = (l, cls) => { const [x0, x1, y0, y1] = bout(l); return `<g class="${cls}">${trait(`M${x0} ${y0}H${x1}V${y1}H${x0}Z`)}</g>`; };
  const bouge = (g, L) => !L || [0, 3, 4, 7].some(i => Math.abs(g[i] - L[i]) >= .3);
  const marge = l => { const [x0, x1, y0, y1] = bout(l), [a, b, c, d] = [l[1], l[2], l[5], l[6]].map(px); return `clip-path:polygon(evenodd,${x0}% ${y0}%,${x1}% ${y0}%,${x1}% ${y1}%,${x0}% ${y1}%,${x0}% ${y0}%,${a}% ${c}%,${b}% ${c}%,${b}% ${d}%,${a}% ${d}%,${a}% ${c}%)`; };
  // Loupe : le bord d'un côté agrandi, avec ses traits [classe, place]. Les corrections se jouent à un ou deux points, soit un ou
  // deux dixièmes de millimètre : invisibles sur la carte entière (30/12/2026, Jérémie : « ce sera beaucoup plus fin que ça »)
  const loupe = (f, v, mil, W, w, h, traits) => { const H = W * 88 / 63, x = w / 2 - (v ? px(mil) / 100 : .5) * W, y = h / 2 - (v ? .5 : px(mil) / 100) * H;
    return `<img src="${esc(C.faces[f])}" alt="" draggable="false" style="width:${W}px;height:${H}px;left:${x}px;top:${y}px">${traits.map(([c, p]) => `<i class="${c} ${v ? 'v' : 'h'}" style="${v ? `left:${x + px(p) / 100 * W}px` : `top:${y + px(p) / 100 * H}px`}"></i>`).join('')}`; };
  const COTES = [[0, 1], [4, 5], [3, 2], [7, 6]]; // gauche, haut, droite, bas : [bord de la carte, fin de la bordure]
  // Correction choisie : le côté où elle s'écarte le plus, agrandi sur la photo
  const ecart = (L, g) => { const d = COTES.map(([a, b], i) => Math.max(Math.abs(L[a] - g[a]), Math.abs(L[b] - g[b])) * (i % 2 ? 88 / 63 : 1)), i = d.indexOf(Math.max(...d)), [a, b] = COTES[i], v = !(i % 2); if (d[i] < .02) return '';
    return `<div class="vt-lp c${i}">${loupe(face, v, (L[b] + g[b]) / 2, 1500, 132, 96, [['w', L[a]], ['g', L[b]], ...(Math.abs(L[a] - g[a]) > .02 ? [['b', g[a]]] : []), ['b', g[b]]])}</div>`; };
  function voteDessine() {
    if (!vote) return;
    const a = (C.appli || {})[face], L = a && a.l, J = R.juste || { oui: 0, non: 0 }, N = J.oui + J.non, dit = mien || moi.j || Object.keys(moi.c || {}).length;
    const G = R.cache ? [] : ((R.centrage || {})[face] || {}).g || [], reste = ((R.centrage || {})[face] || {}).reste || 0, g = dit ? G[choix] : null;
    const deux = ['recto', 'verso'].filter(k => (C.appli || {})[k]);
    const oui = N ? fmt(J.oui === 1 ? T.vOui1 : T.vOui, J.oui, N) : '';
    const corr = G.length ? `<div class="vt-g">${a ? `<button type="button" data-av="gr" data-v="-1" aria-pressed="${choix < 0}"><i class="v"></i><b>${rat(a.lr, a.tb)}</b><span>${esc(mien ? T.vTaM : T.vMes)}</span></button>` : ''}${G.map((x, i) => `<button type="button" data-av="gr" data-v="${i}" aria-pressed="${choix === i}">${choix === i ? '<i class="b"></i>' : '<i></i>'}<b>${rat(x.lr, x.tb)}</b><span>${esc(x.n > 1 ? fmt(T.vP, x.n) : T.vP1)}</span></button>`).join('')}${reste ? `<div class="small">${esc(reste > 1 ? fmt(T.vAu, reste) : T.vAu1)}</div>` : ''}</div>` : '';
    const tete = !dit ? `<div class="vt-t"><h2>${esc(T.v1)}</h2><p><b>${a ? rat(a.lr, a.tb) : ''}</b> · ${esc(N ? oui : T.v0)}</p></div><div class="btns"><button type="button" class="btn p" data-av="juste">${esc(T.vO)}</button><button type="button" class="btn" data-av="ctr">${esc(T.vN)}</button></div>`
      : `<div class="vt-t"><h2>${esc(mien ? (J.oui ? oui : J.non ? (J.non > 1 ? fmt(T.vCo, J.non) : T.vCo1) : T.vAtt) : T.vM)}</h2>${mien ? (J.non && J.oui ? `<p>${esc(J.non > 1 ? fmt(T.vCo, J.non) : T.vCo1)}</p>` : '') : `<p>${a && !G.length ? `<b>${rat(a.lr, a.tb)}</b>${N > 1 ? ' · ' : ''}` : ''}${esc(N > 1 ? oui : '')}</p>`}</div>${N > 1 ? `<div class="vt-j"><i style="width:${Math.round(J.oui / N * 100)}%"></i></div>` : ''}${corr}`;
    // Une seule action verte : reprendre des traits (propriétaire), sinon créer son compte
    const actions = !dit ? '' : mien ? (g ? `<div class="btns">${g.l ? `<a class="btn p" href="/#/analyses?reprendre=${C.code}&face=${face}&l=${g.l.join('_')}">${esc(T.vRep)}</a>` : ''}<button type="button" class="btn" data-av="quig">${esc(T.qui)}</button></div>` : '')
      : `${gagne ? `<p class="vt-pl">${esc(fmt(T.vPl, gagne))}</p>` : ''}<div class="btns">${g ? `<button type="button" class="btn s" data-av="quig">${esc(T.qui)}</button>` : ''}<button type="button" class="lnk" data-av="changer">${esc(T.vCh)}</button></div>${compte === false ? `<div class="vt-c"><p><b>${esc(T.vCpt)}</b> ${esc(fmt(T.vCptS, C.premiere, C.offertes))}</p><div class="btns"><a class="btn p" href="/?ref=avis-centrage#/reglages?compte=creer">${esc(T.vCr)}</a></div></div>` : ''}`;
    vote.innerHTML = `<div class="vt-v"><div class="vt-p"><img src="${esc(C.faces[face] || `/a/${C.code}-${face}.jpg`)}" alt="" draggable="false">${L ? `<i class="vt-h" style="${marge(L)}"></i><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${M ? bord(L, 'o') + bord(L, 'w') : ''}${cadre(L, 'v')}${g && g.l ? (bouge(g.l, L) ? bord(g.l, 'b') : '') + cadre(g.l, 'b') : ''}</svg>${g && g.l && M ? ecart(L, g.l) : ''}` : ''}</div>${deux.length > 1 ? `<div class="av-seg">${deux.map(k => `<button type="button" data-av="face" data-v="${k}" class="${k === face ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : ''}</div>
      <div class="box vt-b">${tete}${actions}</div>${autres ? '' : `<button type="button" class="lnk vt-d" data-av="defaut">${esc(T.vDef)}</button>`}`;
    // Les photos partent juste après la copie du lien : une page ouverte trop vite les redemande quelques fois
    const im = vote.querySelector('img'), k = face; im.onerror = () => { im.style.visibility = 'hidden'; if ((essais[k] = (essais[k] || 0) + 1) < 8) setTimeout(() => { C.faces[k] = `/a/${C.code}-${k}.jpg?e=${essais[k]}`; if (im.isConnected) { im.src = C.faces[k]; } }, 3000); };
    im.onload = () => { im.style.visibility = ''; };
  }
  const nom = d => d.t === 'autre' && d.a ? d.a : T.types[d.t] || d.t;
  const sous = d => [T.partie[PART[d.t]] || '', d.f === 'verso' ? (C.T.verso || '') : ''].filter(Boolean).join(' · ');

  function dessine() {
    if (R.cache) { root.innerHTML = `<div class="box small">${esc(T.cache)}</div>`; return; }
    const D = R.defauts || [], ici = D.map((d, i) => ({ d, n: i + 1 })).filter(o => o.d.f === face);
    const ret = D.filter(d => d.retenu).length, cf = (R.centrage || {})[face];
    const mk = o => `<button type="button" class="av-mk${o.d.retenu ? '' : ' k'}" data-av="voir" data-id="${o.d.id}" style="left:${o.d.x}%;top:${o.d.y}%">${o.n}</button>`;
    const seg = faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="face" data-v="${k}" class="${k === face ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : '';
    const row = (d, n) => {
      const mv = d.id.startsWith(monId) && monId ? 0 : moi.v[d.id] || 0, mien = monId && d.id.startsWith(monId);
      return `<div class="av-it${d.retenu ? '' : ' off'}" id="av-${d.id}"><span class="av-n${d.retenu ? '' : ' k'}">${n}</span><div class="av-tx"><b>${esc(nom(d))}</b><small>${esc(d.retenu ? sous(d) : T.pasRetenu)}${d.qui ? ` · <button type="button" class="lnk av-qui" data-av="qui" data-id="${d.id}">${esc(T.qui)}</button>` : ''}</small></div>
      ${mien ? `<button type="button" class="av-vt" data-av="retirer" data-id="${d.id}">${esc(T.retirer)}</button>` : `<button type="button" class="av-vt${mv > 0 ? ' on' : ''}" data-av="oui" data-id="${d.id}" aria-label="${esc(T.voit)}">✓ ${d.oui}</button><button type="button" class="av-vt${mv < 0 ? ' no' : ''}" data-av="non" data-id="${d.id}" aria-label="${esc(T.voitPas)}">✕ ${d.non}</button>`}</div>`;
    };
    root.innerHTML = `<div class="av-top">
      <div class="av-col"><div class="av-card${mode === 'ajout' ? ' ajout' : ''}" data-av="carte">${M ? '<span class="av-cr">' : ''}<img src="${esc(C.faces[face] || '')}" alt="" draggable="false">${M ? '</span>' : ''}${ici.map(mk).join('')}</div>${seg}</div>
      <div class="box av-sum">${R.personnes ? `<div class="small">${esc(R.personnes > 1 ? fmt(T.avisDe, R.personnes) : T.avisDe1)}</div>
        ${R.note != null ? `<div class="av-big"><b>${nb(R.note)}</b> <span class="small">${esc(T.auMieux)}</span></div>` : ''}
        <div class="small">${esc(ret === 1 ? T.retenu1 : fmt(T.retenus, ret))}</div>${cf ? `<div class="small">${esc(fmt(T.ctr, `${cf.lr}/${100 - cf.lr} · ${cf.tb}/${100 - cf.tb}`, cf.n))}</div>` : ''}`
        : `<div class="small">${esc(T.aucun)}</div>`}
        <button type="button" class="btn p s" data-av="ajout">${mode === 'ajout' ? esc(T.annuler) : '＋ ' + esc(T.pointer)}</button>
        <button type="button" class="lnk" data-av="ctr">${esc(T.ajCtr)}</button></div></div>
      ${mode === 'ajout' ? `<div class="small av-hint">${esc(T.touche)}</div>` : ''}
      ${D.length ? `<div class="list av-list">${D.map((d, i) => row(d, i + 1)).join('')}</div><div class="row sp small"><span>${esc(T.legende)}</span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`
        : `<div class="row sp small"><span></span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`}
      <div class="row"><button type="button" class="btn s${moi.dt ? ' on' : ''}" data-av="doute" aria-pressed="${moi.dt}">${esc(moi.dt ? '✓ ' + T.doute : T.doute)}</button><span class="small">${esc(T.douteS)}</span></div>
      ${pts ? `<div class="box row sp av-oeil"><span class="av-rg r${pts.rang}" aria-hidden="true"></span><div style="flex:1;min-width:0"><div class="small">${esc(T.tonOeil)}</div><b>${esc(T.rangs[pts.rang])}</b><div class="small">${esc(fmt(T.pts, pts.total))}${pts.mois ? ' · ' + esc(fmt(T.ptsMois, pts.mois)) : ''}${pts.place ? ' (' + esc(fmt(T.place, pts.place)) + ')' : ''}</div></div><button type="button" class="btn s" data-av="classement">${esc(T.classer)}</button></div>`
        : `<div class="box row sp av-oeil"><span class="small" style="flex:1">${esc(T.gagner).replace('CallIt!', 'Call<i class="it">It!</i>')}</span><a class="btn s" href="/#/reglages">${esc(T.connecter)}</a></div>
      <div class="row"><button type="button" class="lnk" data-av="classement">${esc(T.classement)}</button></div>`}`;
    feuilleDessine(); ctrDessine(); quiDessine(); voteDessine();
  }

  // Feuille « Qu'est-ce que c'est ? » après avoir touché la carte
  function feuilleDessine() {
    let el = document.getElementById('av-sheet');
    if (!feuille) { if (el) el.remove(); const v = document.getElementById('av-dim'); if (v && !ctrEd) v.remove(); return; }
    if (!document.getElementById('av-dim')) document.body.insertAdjacentHTML('beforeend', '<div id="av-dim" class="av-dim" data-av="fermer"></div>');
    if (!el) { el = document.createElement('div'); el.id = 'av-sheet'; el.className = 'av-sheet'; document.body.appendChild(el); }
    const f = feuille, part = PART[f.t];
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.quoi)}</b>${part ? `<span class="av-tag">${esc(T.partie[part])}</span>` : ''}</div>
      <div class="av-chips">${TYPES.map(t => `<button type="button" class="chip${f.t === t ? ' on' : ''}" data-av="type" data-v="${t}">${esc(T.types[t])}</button>`).join('')}</div>
      ${f.t === 'autre' ? `<input class="av-in" maxlength="40" placeholder="${esc(T.precise)}" value="${esc(f.a || '')}" data-av-in="a">` : ''}
      <div class="small" style="margin-top:10px">${esc(T.taNote)}</div>
      <div class="av-chips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button type="button" class="chip${f.n === n ? ' on' : ''}" data-av="note" data-v="${n}">${n}</button>`).join('')}</div>
      <div class="row sp" style="margin-top:14px"><button type="button" class="btn s" data-av="fermer">${esc(T.annuler)}</button><div class="row"><span class="small">${esc(T.unAvis)}</span><button type="button" class="btn p" data-av="envoyer"${f.t && (f.t !== 'autre' || (f.a || '').trim()) ? '' : ' disabled'}>${esc(T.envoyer)}</button></div></div>`;
  }

  // « Qui le voit ? » (comme les réactions Facebook) et « Classement du mois » : une feuille en bas de l'écran
  function quiDessine() {
    let el = document.getElementById('av-qui');
    if (!qui) { if (el) el.remove(); if (!feuille && !ctrEd) { const v = document.getElementById('av-dim'); if (v) v.remove(); } return; }
    if (!document.getElementById('av-dim')) document.body.insertAdjacentHTML('beforeend', '<div id="av-dim" class="av-dim" data-av="fermer"></div>');
    if (!el) { el = document.createElement('div'); el.id = 'av-qui'; el.className = 'av-sheet'; document.body.appendChild(el); }
    const pers = x => `<div class="av-it"><span class="av-rg r${x.r}" aria-hidden="true"></span><div class="av-tx"><b>${esc(x.p)}</b><small>${esc(T.rangs[x.r])}</small></div>${x.n != null ? `<span class="num">${esc(fmt(T.pts, x.n))}</span>` : ''}</div>`;
    if (qui.cla) {
      const c = cla;
      el.innerHTML = `<div class="av-grab"></div><b class="h2">${esc(T.classement)}</b>${!c ? '<div class="small">…</div>' : c.top.length ? `<div class="list">${c.top.map((x, i) => pers({ ...x, p: (i + 1) + '. ' + x.p })).join('')}</div>` : `<div class="small">${esc(T.videC)}</div>`}
        <div class="row sp"><span></span><button type="button" class="btn s" data-av="fermer">${esc(T.fermer)}</button></div>`;
      return;
    }
    const listeH = L => { const reste = [L.m ? (L.m > 1 ? fmt(T.membres, L.m) : T.membre1) : '', L.s ? (L.s > 1 ? fmt(T.sans, L.s) : T.sans1) : ''].filter(Boolean);
      return `${L.c.length ? `<div class="list">${L.c.map(pers).join('')}</div>` : ''}${reste.length ? `<div class="small">${esc(reste.join(' · '))}</div>` : ''}${!L.c.length && !reste.length ? `<div class="small">${esc(T.personne)}</div>` : ''}`; };
    if (qui.g) { el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.quiC)}</b><span class="av-tag">${rat(qui.g.lr, qui.g.tb)}</span></div>${listeH(qui.g.qui)}<div class="row sp"><span></span><button type="button" class="btn s" data-av="fermer">${esc(T.fermer)}</button></div>`; return; }
    const d = (R.defauts || []).find(x => x.id === qui.id); if (!d || !d.qui) { qui = null; quiDessine(); return; }
    const L = d.qui[qui.s > 0 ? 'oui' : 'non'];
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.quiT)}</b><span class="av-tag">${esc(nom(d))}</span></div>
      <div class="av-seg" style="align-self:flex-start"><button type="button" data-av="quis" data-v="1" class="${qui.s > 0 ? 'on' : ''}">✓ ${d.oui}</button><button type="button" data-av="quis" data-v="-1" class="${qui.s < 0 ? 'on' : ''}">✕ ${d.non}</button></div>
      ${listeH(L)}
      <div class="row sp"><span></span><button type="button" class="btn s" data-av="fermer">${esc(T.fermer)}</button></div>`;
  }

  // Ajuster le centrage : 4 traits bleus (bord de la carte) et 4 verts (début du dessin), à faire glisser
  function ctrDessine() {
    let el = document.getElementById('av-ctr');
    if (!ctrEd) { if (el) el.remove(); const v = document.getElementById('av-dim'); if (v && !feuille) v.remove(); return; }
    if (!document.getElementById('av-dim')) document.body.insertAdjacentHTML('beforeend', '<div id="av-dim" class="av-dim" data-av="fermer"></div>');
    if (!el) { el = document.createElement('div'); el.id = 'av-ctr'; el.className = 'av-sheet av-ctr' + (M ? ' fin' : ''); document.body.appendChild(el); }
    const E = ctrEd, L = E.l[E.f], m = mesure(L, E.f), a = (C.appli || {})[E.f];
    const ln = (k, cls, pos, v) => `<i class="av-ln ${cls}${C.seul ? ' w' : ''} ${v ? 'v' : 'h'}" data-ln="${k}" style="${v ? 'left' : 'top'}:${px(pos)}%"></i>`;
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.ctrT)}</b>${faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="cface" data-v="${k}" class="${k === E.f ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : ''}</div>
      <div class="av-cc" id="av-cc"><img src="${esc(C.faces[E.f])}" alt="" draggable="false">
        ${ln('bl', 'b', L.bl, 1)}${ln('br', 'b', L.br, 1)}${ln('bt', 'b', L.bt, 0)}${ln('bb', 'b', L.bb, 0)}${ln('gl', 'g', L.gl, 1)}${ln('gr', 'g', L.gr, 1)}${ln('gt', 'g', L.gt, 0)}${ln('gb', 'g', L.gb, 0)}</div>
      ${M ? fin(L) : `<div class="small" style="text-align:center">${esc(C.seul ? T.ctrAideB : T.ctrAide)}</div>`}
      <div class="box"><div class="row sp"><span class="small">${esc(T.ctrT)}</span><b class="num">${m ? rat(m.lr, m.tb) : '–'}</b></div>${a ? `<div class="row sp"><span class="small">${esc(T.ctrApp)}</span><span class="small num">${nb(a.lr)}/${nb(Math.round((100 - a.lr) * 10) / 10)} · ${nb(a.tb)}/${nb(Math.round((100 - a.tb) * 10) / 10)}</span></div>` : ''}</div>
      <div class="row sp"><button type="button" class="btn s" data-av="fermer">${esc(T.annuler)}</button><div class="row"><span class="small">${esc(T.unAvis)}</span><button type="button" class="btn p" data-av="cenvoyer"${m ? '' : ' disabled'}>${esc(T.envoyer)}</button></div></div>`;
  }
  // Réglage fin (centrage seul) : un côté à la fois, agrandi ; on glisse un des deux traits, ou on l'avance pas à pas
  const CLE = [['bl', 'gl'], ['bt', 'gt'], ['br', 'gr'], ['bb', 'gb']];
  const finTaille = () => { const w = Math.min(320, innerWidth - 32 - 2 * 44 - 16); return [w, 128]; };
  function finEchelle(L) { const E = ctrEd, i = E.c || 0, v = !(i % 2), [w, h] = finTaille(), [a, b] = CLE[i], d = Math.max(1, Math.abs(L[a] - L[b])) / (100 + 2 * M); if (!E.z) E.z = { W: Math.min(1700, (v ? w : h * 63 / 88) / d / 1.8), m: (L[a] + L[b]) / 2 }; return E.z; }
  function finLoupe(L) { const E = ctrEd, i = E.c || 0, [w, h] = finTaille(), z = finEchelle(L), [a, b] = CLE[i]; return loupe(E.f, !(i % 2), z.m, z.W, w, h, [['w' + (E.t ? ' on' : ''), L[a]], ['g' + (E.t ? '' : ' on'), L[b]]]); }
  function fin(L) { const E = ctrEd, i = E.c || 0, [w, h] = finTaille(), f = i % 2 ? ['↑', '↓'] : ['←', '→'];
    return `<div class="av-seg av-cot">${T.cotes.map((n, k) => `<button type="button" data-av="cote" data-v="${k}" class="${k === i ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      <div class="av-fin"><button type="button" class="btn" data-av="pas" data-v="-1" aria-label="${esc(T.plus[0])}">${f[0]}</button><div class="av-lp" id="av-lp" style="width:${w}px;height:${h}px">${finLoupe(L)}</div><button type="button" class="btn" data-av="pas" data-v="1" aria-label="${esc(T.plus[1])}">${f[1]}</button></div>`; }
  // Un trait a bougé : la photo, la loupe et la mesure suivent, sans tout redessiner sous le doigt
  function pose(k, val) {
    const L = ctrEd.l[ctrEd.f]; L[k] = Math.round(Math.max(-M, Math.min(100 + M, val)) * 100) / 100;
    const el = document.querySelector(`.av-ln[data-ln="${k}"]`); if (el) el.style[/[lr]$/.test(k) ? 'left' : 'top'] = px(L[k]) + '%';
    const lp = document.getElementById('av-lp'); if (lp) lp.innerHTML = finLoupe(L);
    const m = mesure(L, ctrEd.f), n = document.querySelector('#av-ctr .num'), e = document.querySelector('#av-ctr [data-av="cenvoyer"]'); if (n) n.textContent = m ? rat(m.lr, m.tb) : '–'; if (e) e.disabled = !m;
  }
  // Bordures inégales par dessin (e-Card…) : l'appli en tient compte dans sa mesure, le même écart s'ajoute à celle du visiteur
  function mesure(L, f) {
    const m = brute(L), a = (C.appli || {})[f], v = a && a.l, o = m && v && brute({ bl: v[0], gl: v[1], gr: v[2], br: v[3], bt: v[4], gt: v[5], gb: v[6], bb: v[7] });
    if (o) ['lr', 'tb'].forEach(k => { m[k] = Math.round(Math.max(0, Math.min(100, m[k] + a[k] - o[k])) * 10) / 10; });
    return m;
  }
  function brute(L) {
    const l = L.gl - L.bl, r = L.br - L.gr, t = L.gt - L.bt, b = L.bb - L.gb;
    if (l <= 0 || r <= 0 || t <= 0 || b <= 0) return null;
    return { lr: Math.round(l / (l + r) * 1000) / 10, tb: Math.round(t / (t + b) * 1000) / 10, l: [L.bl, L.gl, L.gr, L.br, L.bt, L.gt, L.gb, L.bb] };
  }
  // Traits de départ : bord de la photo pour le bleu, et une bordure d'environ 6 % répartie comme le centrage de l'appli
  function traits(f) {
    // Sa correction d'avant, sinon les vrais traits du centrage partagé
    const v = ((moi.c || {})[f] || {}).l || ((C.appli || {})[f] || {}).l; if (v) return { bl: v[0], gl: v[1], gr: v[2], br: v[3], bt: v[4], gt: v[5], gb: v[6], bb: v[7] };
    const a = (C.appli || {})[f] || { lr: 50, tb: 50 }, bl = 1, br = 99, bt = 1, bb = 99, W = 2 * 5.5, H = 2 * 4.2;
    return { bl, br, bt, bb, gl: bl + W * a.lr / 100, gr: br - W * (100 - a.lr) / 100, gt: bt + H * a.tb / 100, gb: bb - H * (100 - a.tb) / 100 };
  }
  // Glisser un trait
  let drag = null;
  document.addEventListener('pointerdown', e => {
    const lp = ctrEd && e.target.closest('#av-lp');
    if (lp) { // le trait le plus proche du doigt, déplacé à l'échelle de la loupe
      const L = ctrEd.l[ctrEd.f], i = ctrEd.c || 0, v = !(i % 2), z = finEchelle(L), r = lp.getBoundingClientRect(), T1 = (v ? z.W : z.W * 88 / 63) / (100 + 2 * M), p = z.m + (v ? e.clientX - r.left - r.width / 2 : e.clientY - r.top - r.height / 2) / T1;
      ctrEd.t = Math.abs(L[CLE[i][0]] - p) < Math.abs(L[CLE[i][1]] - p) ? 1 : 0; const k = CLE[i][ctrEd.t ? 0 : 1];
      drag = { k, v, fin: T1, d: v ? e.clientX : e.clientY, o: L[k] }; lp.setPointerCapture && lp.setPointerCapture(e.pointerId); pose(k, L[k]); e.preventDefault(); return;
    }
    const t = e.target.closest('.av-ln'); if (!t || !ctrEd) return;
    const box = document.getElementById('av-cc').getBoundingClientRect(); drag = { k: t.dataset.ln, v: t.classList.contains('v'), box };
    t.setPointerCapture && t.setPointerCapture(e.pointerId); e.preventDefault();
    if (M) { const c = CLE.findIndex(x => x.includes(drag.k)); if (c !== (ctrEd.c || 0)) ctrEd.z = null; ctrEd.c = c; ctrEd.t = drag.k[0] === 'b' ? 1 : 0; }
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return; if (drag.fin) { pose(drag.k, drag.o + ((drag.v ? e.clientX : e.clientY) - drag.d) / drag.fin); return; }
    const b = drag.box, p = drag.v ? (e.clientX - b.left) / b.width * 100 : (e.clientY - b.top) / b.height * 100;
    if (M) { pose(drag.k, p * (100 + 2 * M) / 100 - M); return; }
    ctrEd.l[ctrEd.f][drag.k] = Math.round((Math.max(0, Math.min(100, p)) * (100 + 2 * M) / 100 - M) * 10) / 10;
    const el = document.querySelector(`.av-ln[data-ln="${drag.k}"]`); if (el) el.style[drag.v ? 'left' : 'top'] = px(ctrEd.l[ctrEd.f][drag.k]) + '%';
    const m = mesure(ctrEd.l[ctrEd.f], ctrEd.f), nEl = document.querySelector('#av-ctr .num'); if (nEl) nEl.textContent = m ? rat(m.lr, m.tb) : '–';
  });
  document.addEventListener('pointerup', () => { if (drag) { drag = null; if (ctrEd) ctrEd.z = null; ctrDessine(); } });

  document.addEventListener('input', e => { const i = e.target.closest('[data-av-in]'); if (i && feuille) { feuille.a = i.value; const b = document.querySelector('#av-sheet [data-av="envoyer"]'); if (b) b.disabled = !i.value.trim(); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-av]'); if (!b) return; const a = b.dataset.av;
    if (a === 'carte') {
      if (mode !== 'ajout') return; const r = b.getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      feuille = { f: face, x, y, t: '', a: '', n: moi.n }; mode = ''; dessine(); return;
    }
    if (a === 'face') { face = b.dataset.v; choix = -1; dessine(); return; }
    if (a === 'juste') { vote.querySelectorAll('button').forEach(x => { x.disabled = true; }); const c = moi.c; moi.j = 1; moi.c = {}; if (!await envoyer('')) { moi.j = 0; moi.c = c; voteDessine(); } return; }
    if (a === 'changer') { const v = { j: moi.j, c: moi.c }; moi.j = 0; moi.c = {}; choix = -1; if (!await envoyer('')) { Object.assign(moi, v); voteDessine(); } return; }
    if (a === 'gr') { choix = +b.dataset.v; voteDessine(); return; }
    if (a === 'quig') { const g = (((R.centrage || {})[face] || {}).g || [])[choix]; if (g) { qui = { g }; quiDessine(); } return; }
    if (a === 'defaut') { autres = true; root.hidden = false; dessine(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'ajout') { mode = mode === 'ajout' ? '' : 'ajout'; dessine(); return; }
    if (a === 'voir') { const r = document.getElementById('av-' + b.dataset.id); if (r) { r.scrollIntoView({ behavior: 'smooth', block: 'center' }); r.classList.add('flash'); setTimeout(() => r.classList.remove('flash'), 1200); } return; }
    if (a === 'type') { feuille.t = b.dataset.v; feuilleDessine(); return; }
    if (a === 'note') { const n = +b.dataset.v; feuille.n = feuille.n === n ? null : n; feuilleDessine(); return; }
    if (a === 'fermer') { feuille = null; ctrEd = null; qui = null; dessine(); return; }
    if (a === 'qui') { qui = { id: b.dataset.id, s: 1 }; quiDessine(); return; }
    if (a === 'quis') { qui.s = +b.dataset.v; quiDessine(); return; }
    if (a === 'classement') { qui = { cla: true }; quiDessine(); if (!cla) { try { cla = await fetch('/api/classement', await avecJeton()).then(r => r.json()); } catch (er) { cla = { top: [] }; } if (qui && qui.cla) quiDessine(); } return; }
    if (a === 'envoyer') {
      const nv = { f: feuille.f, x: feuille.x, y: feuille.y, t: feuille.t, a: feuille.t === 'autre' ? (feuille.a || '').trim().slice(0, 40) : '' };
      const trou = moi.d.indexOf(null); if (moi.d.length < 8) moi.d.push(nv); else moi.d[trou >= 0 ? trou : 7] = nv; moi.n = feuille.n;
      b.disabled = true; feuille = null; await envoyer(T.merci); return;
    }
    if (a === 'oui' || a === 'non') { const s = a === 'oui' ? 1 : -1, id = b.dataset.id; if (moi.v[id] === s) delete moi.v[id]; else moi.v[id] = s; dessine(); await envoyer(''); return; }
    if (a === 'retirer') { const i = +b.dataset.id.slice(6); if (!Number.isInteger(i) || !moi.d[i]) return; moi.d[i] = null; while (moi.d.length && moi.d[moi.d.length - 1] === null) moi.d.pop(); await envoyer(''); return; }
    if (a === 'doute') { moi.dt = !moi.dt; dessine(); await envoyer(moi.dt ? T.douteOn : ''); return; }
    if (a === 'signaler') { try { await api('signaler', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(app ? { app } : {}) }); toast(T.signale); } catch (er) { toast(T.erreur); } return; }
    if (a === 'ctr') { const l = {}; faces.forEach(k => { l[k] = traits(k); }); ctrEd = { f: face, l }; dessine(); return; }
    if (a === 'cote') { ctrEd.c = +b.dataset.v; ctrEd.z = null; ctrDessine(); return; }
    if (a === 'pas') { const k = CLE[ctrEd.c || 0][ctrEd.t ? 0 : 1]; pose(k, ctrEd.l[ctrEd.f][k] + .05 * b.dataset.v); return; } // environ un demi-point
    if (a === 'cface') { ctrEd.z = null; ctrEd.f = b.dataset.v; ctrDessine(); return; }
    if (a === 'cenvoyer') { const m = mesure(ctrEd.l[ctrEd.f], ctrEd.f); if (!m) return; const av = { j: moi.j, c: moi.c }; moi.j = 0; moi.c = Object.assign({}, moi.c, { [ctrEd.f]: m }); ctrEd = null; if (!await envoyer(vote ? '' : T.merci)) { Object.assign(moi, av); dessine(); } return; }
  });

  // Onglets : Analyse CallIt! (ouverte d'abord, mise en page v25) et Analyse publique (avis des visiteurs)
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    document.getElementById('t-pub').hidden = b.dataset.tab !== 'pub'; document.getElementById('t-app').hidden = b.dataset.tab !== 'app';
  }));
  dessine(); charger(); chargerPts();
})();
