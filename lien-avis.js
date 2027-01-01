/* Onglet « Analyse publique » de la page du lien court (callitcards.com/zu42g), 29/11/2026.
   Les visiteurs pointent des défauts sur les photos, votent « Je le vois » / « Je ne le vois pas », donnent leur note,
   ajustent le centrage et peuvent dire un doute sur l'authenticité (vu par le propriétaire seul).
   Rien ne touche l'analyse de l'appli : ces avis s'affichent à part. Serveur : cloudflare/avis.js.
   Un avis par appareil : un nombre tiré au hasard est gardé sur l'appareil (callit.appareil), rien de personnel. */
(function () {
  'use strict';
  const cfgEl = document.getElementById('avis-cfg'); if (!cfgEl) return;
  const aller = u => { if (window.CallItAller) window.CallItAller(u); else location.href = u; }; // dans l'appli du téléphone, c'est elle qui ouvre ses écrans (lien-appli.js)
  const C = JSON.parse(cfgEl.textContent), T = C.T, root = document.getElementById('t-pub');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (s, ...v) => s.replace(/\{(\d)\}/g, (m, i) => v[+i]);
  const nb = x => C.lang === 'en' ? String(x) : String(x).replace('.', ',');
  const PART = { rayure: 'surface', pli: 'surface', tache: 'surface', coin_blanchi: 'coins', coin_arrondi: 'coins', bord_blanchi: 'bords', eclat: 'bords', coin_abime: 'coins', points_blancs: '', autre: '' };
  const TYPES = Object.keys(PART);
  let app = ''; try { app = localStorage.getItem('callit.appareil') || ''; if (!/^[a-z0-9]{16,40}$/.test(app)) { app = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); localStorage.setItem('callit.appareil', app); } } catch (e) { app = ''; }
  const faces = ['recto', 'verso'].filter(k => C.faces[k] || (C.seul && (C.appli || {})[k]));
  // Centrage seul : la photo montre C.marge % autour de la carte. px : place dans la carte (0 à 100) → place dans la photo
  const M = C.marge || 0, px = v => Math.round((v + M) / (100 + 2 * M) * 10000) / 100;
  if (C.seul) faces.forEach(k => { C.faces[k] = C.faces[k] || `/a/${C.code}-${k}.jpg`; });
  let R = C.init || { personnes: 0, defauts: [], centrage: {} }, moi = { d: [], v: {}, n: null, c: {}, dt: false, j: 0, e: {}, et: {} }, monId = '', face = faces[0] || 'recto', mode = '', feuille = null, ctrEd = null;
  /* Compte CallIt! connecté sur ce navigateur (même site que l'appli) : ses avis lui rapportent des points.
     Jeton encore valable : lu tel quel ; expiré : la bibliothèque Supabase de l'appli le renouvelle. Sinon, sans compte. */
  const SUPA = { url: 'https://gumeodpxjyjtkihynnsu.supabase.co', key: 'sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc' };
  let jetonP = null;
  const jeton = () => jetonP || (jetonP = (async () => {
    if (window.CallItJeton) return window.CallItJeton; // dans l'appli du téléphone : elle donne le compte connecté (lien-appli.js)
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
  const api = async (p, o) => fetch('/api/analyse/' + C.code + '/' + p, await avecJeton(o)).then(r => r.ok ? r.json() : r.json().catch(() => ({})).then(x => Promise.reject(x.erreur)));
  let pts = null, qui = null, cla = null, sansCompte = false; // « Se connecter » seulement quand on est sûr que personne ne l'est
  const chargerPts = async () => { if (!(await jeton())) { sansCompte = true; dessine(); return; } try { const r = await fetch('/api/points/moi', await avecJeton()); if (r.ok) { pts = await r.json(); dessine(); } } catch (e) { /* sans points */ } };
  const toast = t => { const d = document.createElement('div'); d.className = 'av-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), Math.max(2600, t.length * 55)); };

  // Le propriétaire a touché « Remercier » : dit une fois, à la visite suivante
  const remercie = () => { const k = 'callit.merci.' + C.code; try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { return; } toast(T.mercP); };
  async function charger() {
    try { const r = await fetch('/api/analyse/' + C.code + '/avis' + (app ? '?app=' + app : '')).then(x => x.ok ? x.json() : Promise.reject(x.status)); if (r.cache) { R = { cache: true }; } else { R = r; if (r.moi) { monId = r.moi.id; if (r.moi.merci) remercie(); moi = { d: place(r.moi.d || []), v: r.moi.v || {}, n: r.moi.n == null ? null : r.moi.n, c: r.moi.c || {}, dt: !!r.moi.dt, j: r.moi.j || 0, e: r.moi.e || {}, et: r.moi.et || {} }; } } } catch (e) { /* on garde ce que la page a reçu */ }
    dessine();
  }
  // Les défauts gardent leur place (leur numéro sert aux votes des autres) : un défaut retiré laisse un trou
  function place(l) { const a = []; l.forEach(x => { a[x.i] = { f: x.f, x: x.x, y: x.y, t: x.t, a: x.a }; }); for (let i = 0; i < a.length; i++) if (!a[i]) a[i] = null; return a; }
  async function envoyer(msg) {
    if (!app) { toast(T.erreur); return false; }
    try { const r = await api('avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app, ...moi }) }); monId = r.id || monId; if (r.gain) gagne = r.gain; retenir(!(await jeton())); if (msg) toast(msg); await charger(); chargerPts(); return true; }
    catch (e) { toast(e === 'connexion' ? T.plein : T.erreur); return false; }
  }
  // Avis laissé sans compte : gardé en mémoire ici, l'appli le rattache au compte créé ensuite (app/lien-analyse.js, avisRattacher)
  function retenir(sans) { try { const k = 'callit.v1.avisSansCompte', l = JSON.parse(localStorage.getItem(k) || '[]').filter(x => x !== C.code); if (sans) l.unshift(C.code); localStorage.setItem(k, JSON.stringify(l.slice(0, 20))); } catch (e) { /* stockage coupé */ } }

  /* « Ce centrage te paraît juste ? » (idée du 29/12/2026) : sur la page d'un centrage seul. On voit les traits, on
     répond d'un toucher, sans compte. Après la réponse (ou tout de suite pour le propriétaire) : le total et les corrections
     réunies quand elles se ressemblent ; en toucher une montre ses traits en bleu. */
  const vote = document.getElementById('t-vote');
  let gagne = 0, choix = -1, compte = null, autres = false; const essais = {};
  const mien = 'mien' in document.documentElement.dataset || (() => { try { return (JSON.parse(localStorage.getItem('callit.v1.liensAvis') || '[]') || []).some(x => x.code === C.code && x.cle); } catch (e) { return false; } })();
  // Propriétaire : la même question (30/12/2026 : « la priorité c'est valider ou non le centrage »). Son oui reste sur cet
  // appareil, pour ne pas gonfler l'avis des visiteurs ; son non ouvre le réglage, puis l'appli avec les nouveaux traits.
  const VAL = 'callit.v1.centrageValide', valides = () => { try { const l = JSON.parse(localStorage.getItem(VAL) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  let valide = mien && valides().includes(C.code);
  const valider = v => { valide = v; try { localStorage.setItem(VAL, JSON.stringify([...(v ? [C.code] : []), ...valides().filter(x => x !== C.code)].slice(0, 50))); } catch (e) { /* stockage coupé */ } };
  jeton().then(j => { compte = !!j; voteDessine(); });
  const rat = (a, b) => `${nb(a)}/${nb(Math.round((100 - a) * 10) / 10)} · ${nb(b)}/${nb(Math.round((100 - b) * 10) / 10)}`;
  // Bord de la carte en blanc, fin de la bordure en vert, arrêtée au bord de la carte (30/12/2026 : « pourquoi on a que
  // les traits verts ? ils sortent un peu de la carte »). Une correction choisie se pose en bleu ; son bord aussi, s'il a bougé.
  const trait = d => `<path d="${d}"/>`, bout = l => [l[0], l[3], l[4], l[7]].map(px);
  const cadre = (l, cls) => { const [x0, x1, y0, y1] = bout(l); return `<g class="${cls}">${[l[1], l[2]].map(x => trait(`M${px(x)} ${y0}V${y1}`)).join('')}${[l[5], l[6]].map(y => trait(`M${x0} ${px(y)}H${x1}`)).join('')}</g>`; };
  const bord = (l, cls) => { const [x0, x1, y0, y1] = bout(l); return `<g class="${cls}">${trait(`M${x0} ${y0}H${x1}V${y1}H${x0}Z`)}</g>`; };
  const bouge = (g, L) => !L || [0, 3, 4, 7].some(i => Math.abs(g[i] - L[i]) >= .3);
  const marge = l => { const [x0, x1, y0, y1] = bout(l), [a, b, c, d] = [l[1], l[2], l[5], l[6]].map(px); return `clip-path:polygon(evenodd,${x0}% ${y0}%,${x1}% ${y0}%,${x1}% ${y1}%,${x0}% ${y1}%,${x0}% ${y0}%,${a}% ${c}%,${b}% ${c}%,${b}% ${d}%,${a}% ${d}%,${a}% ${c}%)`; };
  // Loupe : le bord d'un côté agrandi, avec ses traits [classe, place]. Les corrections se jouent à un ou deux points, soit un ou
  // deux dixièmes de millimètre : invisibles sur la carte entière (30/12/2026 : « ce sera beaucoup plus fin que ça »)
  const loupe = (f, v, mil, W, w, h, traits) => { const H = W * 88 / 63, x = w / 2 - (v ? px(mil) / 100 : .5) * W, y = h / 2 - (v ? .5 : px(mil) / 100) * H;
    return `<img src="${esc(C.faces[f])}" alt="" draggable="false" style="width:${W}px;height:${H}px;left:${x}px;top:${y}px">${traits.map(([c, p]) => `<i class="${c} ${v ? 'v' : 'h'}" style="${v ? `left:${x + px(p) / 100 * W}px` : `top:${y + px(p) / 100 * H}px`}"></i>`).join('')}`; };
  const COTES = [[0, 1], [4, 5], [3, 2], [7, 6]]; // gauche, haut, droite, bas : [bord de la carte, fin de la bordure]
  // Correction choisie : le côté où elle s'écarte le plus, agrandi sur la photo
  const ecart = (L, g) => { const d = COTES.map(([a, b], i) => Math.max(Math.abs(L[a] - g[a]), Math.abs(L[b] - g[b])) * (i % 2 ? 88 / 63 : 1)), i = d.indexOf(Math.max(...d)), [a, b] = COTES[i], v = !(i % 2); if (d[i] < .02) return '';
    return `<div class="vt-lp c${i}">${loupe(face, v, (L[b] + g[b]) / 2, 1500, 132, 96, [['w', L[a]], ['g', L[b]], ...(Math.abs(L[a] - g[a]) > .02 ? [['b', g[a]]] : []), ['b', g[b]]])}</div>`; };
  // La photo sur la même nébuleuse que la page d'une analyse complète, posée une fois pour ne pas repartir à chaque réponse
  function cadreVote() {
    if (!vote.firstChild) {
      let sans = false; try { sans = localStorage.getItem('callit.lienFond') === 'sans'; } catch (e) { /* stockage coupé */ }
      vote.innerHTML = `<div class="scene vt-sc" data-fond="${sans ? 'sans' : 'neb'}"><div class="nb" aria-hidden="true"></div><div class="vt-v"></div></div><div class="stack14"></div>`;
      const A = window.CallItAttente, s = vote.firstChild; if (!sans && A && A.nebuleuse) A.nebuleuse(s, s.firstChild, C.faces[face], () => s.isConnected);
    }
    return [vote.querySelector('.vt-v'), vote.lastElementChild];
  }
  function voteDessine() {
    if (!vote) return;
    const a = (C.appli || {})[face], L = a && a.l, J = R.juste || { oui: 0, non: 0 }, N = J.oui + J.non, dit = mien ? valide : moi.j || Object.keys(moi.c || {}).length;
    const G = R.cache ? [] : ((R.centrage || {})[face] || {}).g || [], reste = ((R.centrage || {})[face] || {}).reste || 0, g = dit || mien ? G[choix] : null;
    const deux = ['recto', 'verso'].filter(k => (C.appli || {})[k]);
    const oui = N ? fmt(J.oui === 1 ? T.vOui1 : T.vOui, J.oui, N) : '';
    const corr = G.length ? `<div class="vt-g">${a ? `<button type="button" data-av="gr" data-v="-1" aria-pressed="${choix < 0}"><i class="v"></i><b>${rat(a.lr, a.tb)}</b><span>${esc(mien ? T.vTaM : T.vMes)}</span></button>` : ''}${G.map((x, i) => `<button type="button" data-av="gr" data-v="${i}" aria-pressed="${choix === i}">${choix === i ? '<i class="b"></i>' : '<i></i>'}<b>${rat(x.lr, x.tb)}</b><span>${esc(x.n > 1 ? fmt(T.vP, x.n) : T.vP1)}</span></button>`).join('')}${reste ? `<div class="small">${esc(reste > 1 ? fmt(T.vAu, reste) : T.vAu1)}</div>` : ''}</div>` : '';
    const jauge = N > 1 && J.oui ? `<div class="vt-j"><i style="width:${Math.round(J.oui / N * 100)}%"></i></div>` : '', nCo = J.non ? (J.non > 1 ? fmt(T.vCo, J.non) : T.vCo1) : '';
    const avis = mien ? (N ? [J.oui ? oui : '', nCo].filter(Boolean).join(' · ') : T.vAtt) : N ? oui : T.v0; // le propriétaire voit toujours ce que disent les visiteurs
    const tete = !dit ? `<div class="vt-t"><h2>${esc(T.v1)}</h2><p>${a ? `<b>${rat(a.lr, a.tb)}</b> · ` : ''}${esc(avis)}</p></div><div class="btns"><button type="button" class="btn p" data-av="juste">${esc(T.vO)}</button><button type="button" class="btn" data-av="ctr">${esc(T.vN)}</button></div>${mien ? jauge + corr : ''}`
      : mien ? `<div class="vt-t"><h2>${esc(T.vOk)}</h2><p>${a ? `<b>${rat(a.lr, a.tb)}</b> · ` : ''}${esc(avis)}</p></div>${jauge}${corr}`
      : `<div class="vt-t"><h2>${esc(T.vM)}</h2><p>${a && !G.length ? `<b>${rat(a.lr, a.tb)}</b>${N > 1 ? ' · ' : ''}` : ''}${esc(N > 1 ? oui : '')}</p></div>${jauge}${corr}`;
    // Une seule action verte : reprendre des traits (propriétaire), sinon créer son compte
    const changer = `<button type="button" class="lnk" data-av="changer">${esc(T.vCh)}</button>`;
    const actions = mien ? (g || dit ? `<div class="btns">${g ? `${g.l ? `<a class="btn${dit ? ' p' : ''}" href="/#/analyses?reprendre=${C.code}&face=${face}&l=${g.l.join('_')}">${esc(T.vRep)}</a>` : ''}<button type="button" class="btn" data-av="quig">${esc(T.qui)}</button>` : ''}${dit ? changer : ''}</div>` : '')
      : !dit ? '' : `${gagne ? `<p class="vt-pl">${esc(fmt(T.vPl, gagne))}</p>` : ''}<div class="btns">${g ? `<button type="button" class="btn s" data-av="quig">${esc(T.qui)}</button>` : ''}${changer}</div>${compte === false ? `<div class="vt-c"><p><b>${esc(T.vCpt)}</b> ${esc(fmt(T.vCptS, C.premiere, C.offertes))}</p><div class="btns"><a class="btn p" href="/?ref=avis-centrage#/reglages?compte=creer">${esc(T.vCr)}</a></div></div>` : ''}`;
    const [haut, bas] = cadreVote(); haut.innerHTML = `<div class="vt-p${mode === 'ajout' ? ' ajout' : ''}" data-av="${mode === 'ajout' ? 'carte' : 'zoom'}"><img src="${esc(C.faces[face] || `/a/${C.code}-${face}.jpg`)}" alt="" draggable="false">${L ? `<i class="vt-h" style="${marge(L)}"></i><svg data-lz viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${M ? bord(L, 'o') + bord(L, 'w') : ''}${cadre(L, 'v')}${g && g.l ? (bouge(g.l, L) ? bord(g.l, 'b') : '') + cadre(g.l, 'b') : ''}</svg>${g && g.l && M ? ecart(L, g.l) : ''}` : ''}${autres && !R.cache ? (R.defauts || []).map((d, i) => d.f === face ? repere(d, i + 1) : '').join('') : ''}${mode === 'ajout' ? '' : `<button type="button" class="vt-z" data-av="zoom" aria-label="${esc(T.vZ)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/></svg></button>`}</div>${mode === 'ajout' ? `<div class="small av-hint">${esc(T.touche)}</div>` : ''}${deux.length > 1 ? `<div class="av-seg">${deux.map(k => `<button type="button" data-av="face" data-v="${k}" class="${k === face ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : ''}`;
    bas.innerHTML = `<div class="box vt-b">${tete}${actions}</div>${R.cache ? '' : `<button type="button" class="lnk vt-d" data-av="defaut">${esc(mode === 'ajout' ? T.annuler : T.vDef)}</button>`}`;
    // Les photos partent juste après la copie du lien : une page ouverte trop vite les redemande quelques fois
    const im = vote.querySelector('img'), k = face; im.onerror = () => { im.style.visibility = 'hidden'; if ((essais[k] = (essais[k] || 0) + 1) < 8) setTimeout(() => { C.faces[k] = `/a/${C.code}-${k}.jpg?e=${essais[k]}`; if (im.isConnected) { im.src = C.faces[k]; } }, 3000); };
    im.onload = () => { im.style.visibility = ''; };
  }
  const repere = (d, n) => `<button type="button" class="av-mk${d.retenu ? '' : ' k'}" data-av="voir" data-id="${d.id}" style="left:${px(d.x)}%;top:${px(d.y)}%">${n}</button>`;
  /* « Non, je l'ajuste » : l'écran du centrage de l'appli, sur cette photo et ces traits. Le propriétaire y reprend son centrage ;
     un visiteur y règle les traits, puis revient ici, où sa correction part (retourAppli). */
  const suite = f => liste(traits(f)).join('_');
  function ajuster() {
    if (mien) { aller(`/#/analyses?reprendre=${C.code}&face=${face}&l=${suite(face)}`); return; }
    aller(`/#/centrage?lien=${C.code}&face=${face}&m=${M}&lang=${C.lang}` + ['recto', 'verso'].filter(k => k === face || (C.appli || {})[k]).map(k => `&${k}=${suite(k)}`).join(''));
  }
  const RETOUR = 'callit.centrageLien';
  async function retourAppli() {
    let d = null; try { d = JSON.parse(sessionStorage.getItem(RETOUR) || 'null'); sessionStorage.removeItem(RETOUR); } catch (e) { return; }
    if (!vote || mien || !d || d.code !== C.code || !d.l) return;
    const c = Object.assign({}, moi.c), av = { j: moi.j, c: moi.c };
    faces.forEach(k => { const v = d.l[k], m = Array.isArray(v) && v.length === 8 && v.every(Number.isFinite) && mesure({ bl: v[0], gl: v[1], gr: v[2], br: v[3], bt: v[4], gt: v[5], gb: v[6], bb: v[7] }, k); if (m) { c[k] = m; face = k; } });
    if (d.face && c[d.face]) face = d.face;
    moi.j = 0; moi.c = c; if (!await envoyer('')) { Object.assign(moi, av); voteDessine(); }
  }
  /* Photo en grand (30/12/2026 : une seule photo, « cliquer pour vérifier les mesures en zoomant », puis « la carte est toute
     petite et je ne vois pas la zone zoomée ») : tout l'écran pour regarder. Molette, deux doigts, − / + ou un côté
     choisi d'un toucher ; la petite carte montre l'endroit agrandi. Les traits gardent leur épaisseur, seule la photo grossit.
     Pour les déplacer : l'écran de l'appli (« pourquoi tu reprends pas l'écran de l'appli »), voir ajuster(). */
  let Z = null;
  const ZMAX = 4200, ZBORD = 2600;
  function zoomOuvre() {
    const el = document.createElement('div'); el.className = 'vz'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T.vZ);
    document.body.appendChild(el); document.documentElement.style.overflow = 'hidden';
    Z = { el, f: face, i: -1, avant: document.activeElement };
    Z.touches = e => {
      if (e.key === 'Escape') { zoomFerme(); return; }
      if (e.key === 'Tab') { const b = [...el.querySelectorAll('button:not([disabled])')], k = b.indexOf(document.activeElement); e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); return; }
    };
    Z.taille = () => { if (Z.W < zoomMin()) zoomPlein(); else zoomPose(); };
    addEventListener('resize', Z.taille); document.addEventListener('keydown', Z.touches);
    zoomEcran(); zoomPlein();
    el.querySelector('[data-av=zferme]').focus();
  }
  function zoomFerme() { if (!Z) return; removeEventListener('resize', Z.taille); document.removeEventListener('keydown', Z.touches); Z.el.remove(); document.documentElement.style.overflow = ''; if (Z.avant && Z.avant.isConnected) Z.avant.focus(); Z = null; }
  function zoomEcran() {
    const f = Z.f, a = (C.appli || {})[f], L = a && a.l, src = esc(C.faces[f]), deux = ['recto', 'verso'].filter(k => (C.appli || {})[k]), dit = mien ? valide : moi.j || Object.keys(moi.c || {}).length;
    const seg = deux.length > 1 ? `<div class="av-seg">${deux.map(k => `<button type="button" data-av="zface" data-v="${k}" class="${k === f ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : '';
    const bas = L && !dit ? `<div class="vz-f"><button type="button" class="btn p" data-av="juste">${esc(T.vO)}</button><button type="button" class="btn" data-av="ctr">${esc(T.vN)}</button></div>` : '';
    Z.el.innerHTML = `<div class="vz-h"><div><b class="num">${a ? rat(a.lr, a.tb) : '–'}</b></div>${seg}<button type="button" class="vz-b" data-av="zferme" aria-label="${esc(T.fermer)}">✕</button></div>
      <div class="vz-s"><div class="vz-c"><img src="${src}" alt="" draggable="false"><svg data-lz viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg></div><div class="vz-m" hidden><img src="${src}" alt="" draggable="false"><i></i></div></div>
      <div class="vz-f"><button type="button" class="vz-b" data-av="zpas" data-v="-1" aria-label="${esc(T.vMoins)}">−</button>${L ? `<div class="av-seg">${T.cotes.map((n, i) => `<button type="button" data-av="zcote" data-v="${i}">${esc(n)}</button>`).join('')}</div>` : ''}<button type="button" class="vz-b" data-av="zpas" data-v="1" aria-label="${esc(T.vPlus)}">+</button></div>${bas}`;
    Z.s = Z.el.querySelector('.vz-s'); Z.c = Z.el.querySelector('.vz-c'); zoomTraits(); zoomGestes(Z.s);
  }
  const zoomL = () => ((C.appli || {})[Z.f] || {}).l;
  const zoomMin = () => Math.min(Z.s.clientWidth - 24, (Z.s.clientHeight - 24) * 63 / 88);
  function zoomTraits() {
    const a = (C.appli || {})[Z.f], L = zoomL(), g = Z.f !== face ? null : (((R.centrage || {})[Z.f] || {}).g || [])[choix];
    if (L) Z.c.querySelector('svg').innerHTML = bord(L, 'o') + bord(L, 'w') + cadre(L, 'v') + (g && g.l ? (bouge(g.l, a.l) ? bord(g.l, 'b') : '') + cadre(g.l, 'b') : '');
  }
  // Un sens plus petit que l'écran reste centré ; sinon la photo ne sort pas de l'écran de plus de la moitié
  function zoomPose() {
    const W = Z.W, H = W * 88 / 63, w = Z.s.clientWidth, h = Z.s.clientHeight, borne = (v, t, e) => t <= e ? (e - t) / 2 : Math.min(e / 2, Math.max(e / 2 - t, v));
    Z.x = borne(Z.x, W, w); Z.y = borne(Z.y, H, h); Z.c.classList.toggle('pl', W < zoomMin() * 1.3); Z.c.style.cssText = `width:${W}px;height:${H}px;transform:translate(${Z.x}px,${Z.y}px)`;
    // Petite carte : l'endroit agrandi reste clair, le reste s'assombrit
    const mi = Z.s.querySelector('.vz-m'), z = mi.lastElementChild, pc = v => Math.max(0, Math.min(100, v * 100)); mi.hidden = W < zoomMin() * 1.3;
    const x0 = pc(-Z.x / W), x1 = pc((w - Z.x) / W), y0 = pc(-Z.y / H), y1 = pc((h - Z.y) / H); z.style.cssText = `left:${x0}%;top:${y0}%;width:${x1 - x0}%;height:${y1 - y0}%`;
    Z.el.querySelectorAll('[data-av=zcote]').forEach((b, k) => { b.classList.toggle('on', k === Z.i); b.setAttribute('aria-pressed', String(k === Z.i)); });
  }
  function zoomVers(W, x, y) { W = Math.max(zoomMin(), Math.min(ZMAX, W)); const k = W / Z.W; Z.x = x - (x - Z.x) * k; Z.y = y - (y - Z.y) * k; Z.W = W; zoomPose(); } // le point (x, y) de l'écran ne bouge pas
  function zoomPlein() { Z.W = zoomMin(); Z.x = Z.y = 0; Z.i = -1; zoomPose(); }
  function zoomCote(i) { const v = !(i % 2), L = zoomL(), m = px((L[COTES[i][0]] + L[COTES[i][1]]) / 2) / 100; Z.i = i; Z.W = ZBORD; Z.x = Z.s.clientWidth / 2 - (v ? m : .5) * Z.W; Z.y = Z.s.clientHeight / 2 - (v ? .5 : m) * Z.W * 88 / 63; zoomPose(); }
  function zoomGestes(s) {
    const P = new Map(); let pince = 0; const ici = e => { const r = s.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    s.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = ici(e); zoomVers(Z.W * Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) / 300), x, y); }, { passive: false });
    s.addEventListener('dblclick', e => { if (e.target.closest('.vz-m')) return; const [x, y] = ici(e); if (Z.W > zoomMin() * 1.05) zoomPlein(); else zoomVers(ZBORD, x, y); });
    s.addEventListener('pointerdown', e => {
      const mi = e.target.closest('.vz-m');
      if (mi) { const r = mi.getBoundingClientRect(); Z.x = Z.s.clientWidth / 2 - (e.clientX - r.left) / r.width * Z.W; Z.y = Z.s.clientHeight / 2 - (e.clientY - r.top) / r.height * Z.W * 88 / 63; zoomPose(); return; }
      const n = ici(e); P.set(e.pointerId, n); s.setPointerCapture(e.pointerId); pince = 0;
    });
    s.addEventListener('pointermove', e => { const o = P.get(e.pointerId), n = ici(e);
      if (!o) return;
      P.set(e.pointerId, n);
      if (P.size === 2) { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pince) zoomVers(Z.W * d / pince, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); pince = d; }
      if (P.size <= 2) { Z.x += (n[0] - o[0]) / P.size; Z.y += (n[1] - o[1]) / P.size; zoomPose(); } });
    ['pointerup', 'pointercancel'].forEach(t => s.addEventListener(t, e => { P.delete(e.pointerId); pince = 0; }));
  }
  /* « Ces défauts te paraissent justes ? » (31/12/2026 : « les gens peuvent contester ou non les défauts, ou en pointer des
     nouveaux ») : la même question que pour le centrage. Oui d'un toucher ; sinon l'écran « Défauts » de l'appli, sur ces photos
     (defauts.js, lienOuvre), qui revient ici avec les réponses. Le propriétaire voit le compte, sans voter sur sa propre carte. */
  const bd = C.defs && document.getElementById('t-def');
  const cleAjout = d => [d.f, d.x, d.y, d.t, d.a || ''].join('|');
  const ecranDef = s => { try { sessionStorage.setItem('callit.defautsMoi', JSON.stringify({ code: C.code, e: moi.e, et: moi.et, d: moi.d.filter(Boolean) })); } catch (e) { /* stockage coupé */ } aller(`/#/defauts?lien=${C.code}&lang=${C.lang}${mien ? '&voir=1' : ''}${s}`); };
  function defDessine() {
    if (!bd) return;
    const J = R.juges || {}, n = R.cache ? 0 : R.nJ || 0, dit = Object.keys(moi.e || {}).length, D = R.cache ? [] : R.defauts || [];
    bd.querySelectorAll('[data-df]').forEach(x => { const j = J[x.dataset.df]; let s = x.querySelector('span'); if (!s) { s = document.createElement('span'); x.appendChild(s); }
      s.hidden = !j || !(dit || mien); if (j) s.textContent = j.non ? `✓ ${j.oui} ✕ ${j.non}` : `✓ ${j.oui}`; x.classList.toggle('moins', !!j && (dit || mien) && j.non >= 2 && j.non > j.oui); });
    const p = bd.querySelector('.df-t p'), h = bd.querySelector('h2'); if (!bd.dataset.n) bd.dataset.n = h.textContent;
    h.textContent = mien ? bd.dataset.n : dit ? T.vM : T.dQ; p.hidden = false;
    p.textContent = [mien ? '' : bd.dataset.n, n ? (n > 1 ? fmt(T.dA, n) : T.dA1) : mien ? T.dA0 : ''].filter(Boolean).join(' · ');
    const vis = D.length ? `<div class="df-g"><h3>${esc(T.dV)}</h3><div class="df-l">${D.map((d, i) => `<button type="button" data-av="dvoir" data-id="${d.id}" aria-label="${esc(nom(d))}" style="${gros(d)}"><b>${i + 1}</b><span>✓ ${d.oui}${d.non ? ` ✕ ${d.non}` : ''}</span></button>`).join('')}</div></div>` : '';
    // Ce que les autres voient à la place du type donné par l'analyse : « 2 · Coin abîmé (3) »
    const dits = dit || mien ? Object.entries(J).flatMap(([i, j]) => { const t = Object.entries(j.t || {}).sort((a, b) => b[1] - a[1])[0], x = bd.querySelector(`[data-df="${i}"] b`); return t && x ? [`${x.textContent} · ${T.types[t[0]] || t[0]} (${t[1]})`] : []; }) : [];
    bd.querySelector('.df-b').innerHTML = `${dits.length ? `<p class="small" style="margin:0">${dits.map(esc).join('<br>')}</p>` : ''}${vis}${mien || R.cache ? '' : dit ? `<div class="btns"><button type="button" class="btn" data-av="dnon">${esc(T.vCh)}</button><button type="button" class="btn" data-av="dajout">${esc(T.dP)}</button></div>` : `<div class="btns"><button type="button" class="btn p" data-av="doui">${esc(T.dO)}</button><button type="button" class="btn" data-av="dnon">${esc(T.dN)}</button></div><button type="button" class="lnk" data-av="dajout">${esc(T.dP)}</button>`}`;
  }
  const gros = d => { const W = (100 + 2 * M) / 16, H = W * 88 / 63, q = (v, k) => ((px(v) / 100 * k - .5) / (k - 1) * 100).toFixed(2); return `background-image:url('${esc(C.faces[d.f] || '')}');background-size:${(W * 100).toFixed(1)}% ${(H * 100).toFixed(1)}%;background-position:${q(d.x, W)}% ${q(d.y, H)}%`; };
  async function retourDefauts() {
    let o = null; try { o = JSON.parse(sessionStorage.getItem('callit.defautsLien') || 'null'); sessionStorage.removeItem('callit.defautsLien'); } catch (e) { return; }
    if (!bd || mien || !o || o.code !== C.code) return;
    // Un défaut déjà pointé garde sa place (elle porte les votes des autres) ; un défaut retiré la libère
    const av = { e: moi.e, et: moi.et, d: moi.d }, neufs = new Map((o.d || []).map(d => [cleAjout(d), d])), d = moi.d.map(x => { if (!x) return null; const k = cleAjout(x); if (!neufs.has(k)) return null; neufs.delete(k); return x; });
    [...neufs.values()].forEach(x => { const i = d.indexOf(null); if (i >= 0) d[i] = x; else if (d.length < 8) d.push(x); });
    while (d.length && d[d.length - 1] === null) d.pop();
    Object.assign(moi, { e: o.e || {}, et: o.et || {}, d }); if (!await envoyer(T.merci)) { Object.assign(moi, av); dessine(); }
    bd.scrollIntoView({ block: 'start' });
  }
  const nom = d => d.t === 'autre' && d.a ? d.a : T.types[d.t] || d.t;
  const sous = d => [T.partie[PART[d.t]] || '', d.f === 'verso' ? (C.T.verso || '') : ''].filter(Boolean).join(' · ');

  function dessine() {
    if (R.cache) { root.innerHTML = `<div class="box small">${esc(T.cache)}</div>`; defDessine(); return; }
    const D = R.defauts || [], ici = D.map((d, i) => ({ d, n: i + 1 })).filter(o => o.d.f === face);
    const ret = D.filter(d => d.retenu).length, cf = (R.centrage || {})[face];
    const mk = o => `<button type="button" class="av-mk${o.d.retenu ? '' : ' k'}" data-av="voir" data-id="${o.d.id}" style="left:${o.d.x}%;top:${o.d.y}%">${o.n}</button>`;
    const seg = faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="face" data-v="${k}" class="${k === face ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : '';
    const row = (d, n) => {
      const mv = d.id.startsWith(monId) && monId ? 0 : moi.v[d.id] || 0, mien = monId && d.id.startsWith(monId);
      return `<div class="av-it${d.retenu ? '' : ' off'}" id="av-${d.id}"><button type="button" class="av-gp" data-av="dvoir" data-id="${d.id}" aria-label="${esc(T.vZ)}" style="${gros(d)}"><span class="av-n${d.retenu ? '' : ' k'}">${n}</span></button><div class="av-tx"><b>${esc(nom(d))}</b><small>${esc(d.retenu ? sous(d) : T.pasRetenu)}${d.qui ? ` · <button type="button" class="lnk av-qui" data-av="qui" data-id="${d.id}">${esc(T.qui)}</button>` : ''}</small></div>
      ${mien ? `<button type="button" class="av-vt" data-av="retirer" data-id="${d.id}">${esc(T.retirer)}</button>` : `<button type="button" class="av-vt${mv > 0 ? ' on' : ''}" data-av="oui" data-id="${d.id}" aria-label="${esc(T.voit)}">✓ ${d.oui}</button><button type="button" class="av-vt${mv < 0 ? ' no' : ''}" data-av="non" data-id="${d.id}" aria-label="${esc(T.voitPas)}">✕ ${d.non}</button>`}</div>`;
    };
    root.innerHTML = `${C.seul ? '' : `<div class="av-top">
      <div class="av-col"><div class="av-card${mode === 'ajout' ? ' ajout' : ''}" data-av="carte">${M ? '<span class="av-cr">' : ''}<img src="${esc(C.faces[face] || '')}" alt="" draggable="false">${M ? '</span>' : ''}${ici.map(mk).join('')}</div>${seg}</div>
      <div class="box av-sum">${R.personnes ? `<div class="small">${esc(R.personnes > 1 ? fmt(T.avisDe, R.personnes) : T.avisDe1)}</div>
        ${R.note != null ? `<div class="av-big"><b>${nb(R.note)}</b> <span class="small">${esc(T.auMieux)}</span></div>` : ''}
        <div class="small">${esc(ret === 1 ? T.retenu1 : fmt(T.retenus, ret))}</div>${cf ? `<div class="small">${esc(fmt(T.ctr, `${cf.lr}/${100 - cf.lr} · ${cf.tb}/${100 - cf.tb}`, cf.n))}</div>` : ''}`
        : `<div class="small">${esc(T.aucun)}</div>`}
        <button type="button" class="btn p s" data-av="ajout">${mode === 'ajout' ? esc(T.annuler) : '＋ ' + esc(T.pointer)}</button>
        <button type="button" class="lnk" data-av="ctr">${esc(T.ajCtr)}</button></div></div>
      ${mode === 'ajout' ? `<div class="small av-hint">${esc(T.touche)}</div>` : ''}`}
      ${D.length ? `<div class="list av-list">${D.map((d, i) => row(d, i + 1)).join('')}</div><div class="row sp small"><span>${esc(T.legende)}</span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`
        : `<div class="row sp small"><span></span><button type="button" class="lnk" data-av="signaler">${esc(T.signaler)}</button></div>`}
      <div class="row av-dt"><button type="button" class="btn s${moi.dt ? ' on' : ''}" data-av="doute" aria-pressed="${moi.dt}">${esc(moi.dt ? '✓ ' + T.doute : T.doute)}</button><span class="small">${esc(T.douteS)}</span></div>
      ${pts ? `<div class="box row sp av-oeil"><span class="av-rg r${pts.rang}" aria-hidden="true"></span><div style="flex:1;min-width:0"><div class="small">${esc(T.tonOeil)}</div><b>${esc(T.rangs[pts.rang])}</b><div class="small">${esc(fmt(T.pts, pts.total))}${pts.mois ? ' · ' + esc(fmt(T.ptsMois, pts.mois)) : ''}${pts.place ? ' (' + esc(fmt(T.place, pts.place)) + ')' : ''}</div></div><button type="button" class="btn s" data-av="classement">${esc(T.classer)}</button></div>`
        : `${sansCompte ? `<div class="box row sp av-oeil"><span class="small" style="flex:1">${esc(T.gagner).replace('CallIt!', 'Call<i class="it">It!</i>')}</span><a class="btn s" href="/#/reglages">${esc(T.connecter)}</a></div>` : ''}
      <div class="row"><button type="button" class="lnk" data-av="classement">${esc(T.classement)}</button></div>`}`;
    feuilleDessine(); ctrDessine(); quiDessine(); voteDessine(); defDessine();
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
    if (!el) { el = document.createElement('div'); el.id = 'av-ctr'; el.className = 'av-sheet av-ctr'; document.body.appendChild(el); }
    const E = ctrEd, L = E.l[E.f], m = mesure(L, E.f), a = (C.appli || {})[E.f];
    const ln = (k, cls, pos, v) => `<i class="av-ln ${cls} ${v ? 'v' : 'h'}" data-ln="${k}" style="${v ? 'left' : 'top'}:${px(pos)}%"></i>`;
    el.innerHTML = `<div class="av-grab"></div><div class="row sp"><b class="h2">${esc(T.ctrT)}</b>${faces.length > 1 ? `<div class="av-seg">${faces.map(k => `<button type="button" data-av="cface" data-v="${k}" class="${k === E.f ? 'on' : ''}">${esc(C.T[k])}</button>`).join('')}</div>` : ''}</div>
      <div class="av-cc" id="av-cc"><img src="${esc(C.faces[E.f])}" alt="" draggable="false">
        ${ln('bl', 'b', L.bl, 1)}${ln('br', 'b', L.br, 1)}${ln('bt', 'b', L.bt, 0)}${ln('bb', 'b', L.bb, 0)}${ln('gl', 'g', L.gl, 1)}${ln('gr', 'g', L.gr, 1)}${ln('gt', 'g', L.gt, 0)}${ln('gb', 'g', L.gb, 0)}</div>
      <div class="small" style="text-align:center">${esc(T.ctrAide)}</div>
      <div class="box"><div class="row sp"><span class="small">${esc(T.ctrT)}</span><b class="num">${m ? rat(m.lr, m.tb) : '–'}</b></div>${a ? `<div class="row sp"><span class="small">${esc(T.ctrApp)}</span><span class="small num">${nb(a.lr)}/${nb(Math.round((100 - a.lr) * 10) / 10)} · ${nb(a.tb)}/${nb(Math.round((100 - a.tb) * 10) / 10)}</span></div>` : ''}</div>
      <div class="row sp"><button type="button" class="btn s" data-av="fermer">${esc(T.annuler)}</button><div class="row"><span class="small">${esc(T.unAvis)}</span><button type="button" class="btn p" data-av="cenvoyer"${m ? '' : ' disabled'}>${esc(T.envoyer)}</button></div></div>`;
  }
  const liste = l => [l.bl, l.gl, l.gr, l.br, l.bt, l.gt, l.gb, l.bb];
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
    const t = e.target.closest('.av-ln'); if (!t || !ctrEd) return;
    const box = document.getElementById('av-cc').getBoundingClientRect(); drag = { k: t.dataset.ln, v: t.classList.contains('v'), box };
    t.setPointerCapture && t.setPointerCapture(e.pointerId); e.preventDefault();
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const b = drag.box, p = drag.v ? (e.clientX - b.left) / b.width * 100 : (e.clientY - b.top) / b.height * 100;
    ctrEd.l[ctrEd.f][drag.k] = Math.round((Math.max(0, Math.min(100, p)) * (100 + 2 * M) / 100 - M) * 10) / 10;
    const el = document.querySelector(`.av-ln[data-ln="${drag.k}"]`); if (el) el.style[drag.v ? 'left' : 'top'] = px(ctrEd.l[ctrEd.f][drag.k]) + '%';
    const m = mesure(ctrEd.l[ctrEd.f], ctrEd.f), nEl = document.querySelector('#av-ctr .num'); if (nEl) nEl.textContent = m ? rat(m.lr, m.tb) : '–';
  });
  document.addEventListener('pointerup', () => { if (drag) { drag = null; ctrDessine(); } });

  document.addEventListener('input', e => { const i = e.target.closest('[data-av-in]'); if (i && feuille) { feuille.a = i.value; const b = document.querySelector('#av-sheet [data-av="envoyer"]'); if (b) b.disabled = !i.value.trim(); } });
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-av]'); if (!b) return; const a = b.dataset.av;
    if (a === 'carte') {
      if (mode !== 'ajout') return; const r = b.getBoundingClientRect();
      // Centrage seul : la photo déborde de la carte, la place du défaut se compte sur la carte
      const pl = v => Math.round((C.seul ? Math.max(0, Math.min(100, v * (100 + 2 * M) - M)) : v * 100) * 10) / 10, x = pl((e.clientX - r.left) / r.width), y = pl((e.clientY - r.top) / r.height);
      feuille = { f: face, x, y, t: '', a: '', n: moi.n }; mode = ''; dessine(); return;
    }
    if (a === 'face') { face = b.dataset.v; choix = -1; dessine(); return; }
    if (a === 'zoom') { if (!Z) zoomOuvre(); return; }
    if (a === 'zferme') { zoomFerme(); return; }
    if (a === 'zcote') { zoomCote(+b.dataset.v); return; }
    if (a === 'zpas') { zoomVers(Z.W * (b.dataset.v > 0 ? 1.6 : 1 / 1.6), Z.s.clientWidth / 2, Z.s.clientHeight / 2); return; }
    if (a === 'zface') { Z.f = b.dataset.v; const i = Z.i; zoomEcran(); if (i >= 0) zoomCote(i); else zoomPlein(); return; }
    if (a === 'juste') zoomFerme();
    if (a === 'ctr' && C.seul) { if (Z) face = Z.f; ajuster(); return; }
    if ((a === 'juste' || a === 'changer') && mien) { valider(a === 'juste'); choix = -1; voteDessine(); return; }
    if (a === 'juste') { vote.querySelectorAll('button').forEach(x => { x.disabled = true; }); const c = moi.c; moi.j = 1; moi.c = {}; if (!await envoyer('')) { moi.j = 0; moi.c = c; voteDessine(); } return; }
    if (a === 'changer') { const v = { j: moi.j, c: moi.c }; moi.j = 0; moi.c = {}; choix = -1; if (!await envoyer('')) { Object.assign(moi, v); voteDessine(); } return; }
    if (a === 'gr') { choix = +b.dataset.v; voteDessine(); return; }
    if (a === 'quig') { const g = (((R.centrage || {})[face] || {}).g || [])[choix]; if (g) { qui = { g }; quiDessine(); } return; }
    if (a === 'defaut') { autres = true; root.hidden = false; mode = mode === 'ajout' ? '' : 'ajout'; dessine(); if (mode) vote.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (a === 'doui') { bd.querySelectorAll('.df-b button').forEach(x => { x.disabled = true; }); moi.e = Object.fromEntries(C.defs.map((f, i) => [i, 1])); moi.et = {}; if (!await envoyer('')) { moi.e = {}; defDessine(); } return; }
    if (a === 'dnon') { ecranDef(''); return; }
    if (a === 'dajout' || (a === 'ajout' && bd && !mien)) { ecranDef('&ajout=1'); return; }
    if (a === 'dvoir') { ecranDef('&vis=' + b.dataset.id); return; } // en gros plan, sur l'écran de l'appli (01/01/2027)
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
    if (a === 'cface') { ctrEd.f = b.dataset.v; ctrDessine(); return; }
    if (a === 'cenvoyer') { const m = mesure(ctrEd.l[ctrEd.f], ctrEd.f); if (!m) return; const av = { j: moi.j, c: moi.c }; moi.j = 0; moi.c = Object.assign({}, moi.c, { [ctrEd.f]: m }); ctrEd = null; if (!await envoyer(vote ? '' : T.merci)) { Object.assign(moi, av); dessine(); } return; }
  });

  // Un gros plan touché : l'écran « Défauts » sur ce défaut, avec les réponses déjà données
  if (bd) bd.addEventListener('click', e => { const x = e.target.closest('[data-df]'); if (!x || e.ctrlKey || e.metaKey || e.button) return; e.preventDefault(); ecranDef('&n=' + x.dataset.df); });

  // Onglets : Analyse CallIt! (ouverte d'abord, mise en page v25) et Analyse publique (avis des visiteurs)
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    document.getElementById('t-pub').hidden = b.dataset.tab !== 'pub'; document.getElementById('t-app').hidden = b.dataset.tab !== 'app';
  }));
  dessine(); charger().then(retourAppli).then(retourDefauts); chargerPts();
})();
