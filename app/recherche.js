/* CallIt! · Moteur de recherche : mots, numéros, codes, caméos et fautes de frappe. */
'use strict';

/* ---------- Recherche ---------- */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), q: new URLSearchParams(qs || '') };
}
const FULLART = new Set(['Illustration rare', 'Special illustration rare', 'Full Art Trainer', 'Character Rare', 'Character Super Rare', 'Shiny Ultra Rare', 'Ultra Rare', 'Hyper rare', 'Secret Rare', 'Mega Hyper Rare'].map(r => r));
const AR_SIR = new Set(['Illustration rare', 'Special illustration rare']);
const PRESETS = {
  illus: { label: 'Pleine illustration', test: c => FULLART.has(rar(c)) && c.set.date >= '2016' },
  holo: { label: 'Holo anciennes', test: c => (c.f & 1) && c.set.date && c.set.date < '2003-07' && c.set.reg === 'en' },
  japon: { label: 'Japonaises', test: c => c.set.reg === 'ja' && c.langs.includes('ja') },
  first: { label: 'Éditions 1', test: c => c.f & 2 },
  petitprix: { get label() { return 'IR et SIR à moins de ' + money(5 * echDevise(), null, 0); }, test: c => AR_SIR.has(rar(c)) && price(c) != null && toUser(price(c)) < 5 * echDevise() }
};

// Noms français connus pour des cartes dont la base n'a que le nom anglais
const NAME_ALIAS = { 'Ancient Mew': 'Mew Antique', 'Pokémon Illustrator': 'Pikachu Illustrator' };
/* Texte de recherche de chaque carte (hay) : tous ses noms, son set, son illustrateur, son Pokémon.
   Préparé par petits morceaux pendant les temps morts après le premier affichage (prepareHay), pour que l'appli s'ouvre
   sans attendre ; ensureHay() finit le travail d'un coup si une recherche arrive avant. */
let hayAt = 0; // cartes de CARDS déjà prêtes (CARDS ne fait que grandir ; rangé avec chaque jeu par setGame)
// Noms aussi sans espaces ni tirets : « mcharizard » trouve « M Charizard EX », « mdracaufeu » trouve « M-Dracaufeu EX ».
// Même texte que norm([noms, alias, noms du set, set, illustrateur, Pokémon, noms serrés].join(' | ')), en plus rapide
// (vérifié identique sur les 40 201 cartes) : le set, l'illustrateur et le Pokémon ne sont mis en forme qu'une fois par base,
// un nom avec accents ou dans une autre écriture une fois en tout, et le texte sans accent saute la décomposition.
const NON_ASCII = /[^\x00-\x7f]/, TIGHT_CH = /[\s\-‐]/; // TIGHT_CH : les caractères qu'enlève nameTight
const normQ = s => (NON_ASCII.test(s) ? norm(s) : s.replace(/`/g, "'").toLowerCase());
const normNQ = new Map();
const normN = s => { if (!NON_ASCII.test(s)) return s.replace(/`/g, "'").toLowerCase(); let v = normNQ.get(s); if (v === undefined) { v = norm(s); normNQ.set(s, v); } return v; };
let hayDB = null, haySet = null, hayIll = null, haySp = null;
function cardHay(c) {
  if (hayDB !== DB) { hayDB = DB; haySet = new Map(); hayIll = []; haySp = {}; }
  const st = c.set, n = c.n, tk = [];
  let a = '', t = '';
  for (const l in n) {
    const s = n[l], q = normN(s); a += q + ' | ';
    const ts = TIGHT_CH.test(s) ? nameTight(s) : s;
    if (!tk.includes(ts)) { tk.push(ts); t += ' | ' + (ts === s ? q : normN(ts)); }
  }
  let sq = haySet.get(st); if (sq === undefined) { sq = normQ(Object.values(st.name).concat(st.id, codesTapes(st).filter(k => k !== 'mew'), (st.reg === 'ja' && window.CallItSet && CallItSet.ANGLAIS[st.id]) || [], !PKM && /-/.test(st.id) ? nameTight(st.id) : []).join(' | ')); haySet.set(st, sq); } // « OP-05 » se tape aussi « op05 »
  let iq = ''; if (c.i != null) { iq = hayIll[c.i]; if (iq === undefined) iq = hayIll[c.i] = normQ(DB.ills[c.i] || ''); }
  let pq = ''; if (c.dex) { pq = haySp[c.dex]; if (pq === undefined) pq = haySp[c.dex] = normQ(DB.species[c.dex] || ''); }
  // ev : événement ou offre qui a distribué la carte (« Munch: A Retrospective ») : on la retrouve en le tapant
  if (c.ev) iq += ' | ' + normQ(c.ev);
  a += normQ(NAME_ALIAS[n.en] || '') + ' | '; c.hn = a.length; c.hi = c.hn + sq.length + iq.length + 3; // entre hn et hi : le set, l'illustrateur, l'événement ; tout le reste nomme la carte
  return a + sq + ' | ' + iq + ' | ' + pq + t;
}
function ensureHay(ms) {
  const t0 = ms ? performance.now() : 0;
  for (; hayAt < CARDS.length; hayAt++) {
    const c = CARDS[hayAt]; if (c.hay == null) c.hay = cardHay(c);
    // Nom affiché mais absent de la base (repris d'une autre carte) : on trouve aussi la carte en le tapant
    if (PKM && !c.hayL) { if (ms && !c.n[S.nameLang] && !c.n.en && nlEtape()) return false; c.hayL = 1; const t = nomLocal(c), o = c.set.reg === 'ja' && c.n.ja && latin(c.n.ja) ? autresNoms(c, '')[0] : ''; for (const v of [t, o]) if (v) { const q = normN(v); if (!c.hay.includes(q)) c.hay += ' | ' + q; } }
    if (ms && (hayAt & 127) === 127 && performance.now() - t0 > ms) { hayAt++; return false; }
  }
  return true;
}
// Rend la main à l'écran entre deux tranches d'un long calcul (setTimeout attendrait au moins 4 ms)
const souffler = () => new Promise(ok => { const mc = new MessageChannel(); mc.port1.onmessage = () => { mc.port1.close(); ok(); }; mc.port2.postMessage(0); });
const whenIdle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(() => fn(null), 80));
// Commencé juste après le premier affichage, par tranches de 8 ms : l'écran reste fluide, et tout est prêt en moins d'une seconde.
// Les tranches s'enchaînent par un MessageChannel (setTimeout attendrait au moins 4 ms entre deux tranches).
// Une seule préparation à la fois : après un changement de jeu, elle continue sur les cartes du jeu affiché.
let hayMC = null;
function prepareHay() {
  if (hayMC) return;
  const mc = hayMC = new MessageChannel();
  mc.port1.onmessage = () => { if (ensureHay(8)) { mc.port1.close(); hayMC = null; preparerRecherche(); } else mc.port2.postMessage(0); };
  mc.port2.postMessage(0);
}
// Mew RGB du 30e anniversaire (23/12/2026) : trois cartes nommées « Mew » tout court, numérotées R, G et B. On les trouve aussi par
// « mew rgb » et par leur couleur (« mew rouge »). La couleur ne compte qu'avec un autre mot : « red » seul reste le Dresseur Red.
const RGB_MOTS = new Map([['rgb rvb r/g/b', 'rgb'], ['rouge red rot rojo rosso rossa 赤', 'r'], ['vert verte green grun verde 緑', 'g'], ['bleu bleue blue blau azul blu 青', 'b']]
  .flatMap(([mots, v]) => mots.split(' ').map(m => [m, v])));
const estRGB = c => rar(c) === 'RGB Rare';
// Numéro à lettres tapé (« h1/h32 », « tg05 ») : comparé sans les zéros, avec ou sans le total
const NUM_LET = /^[a-z]{1,4}\d{1,3}[a-z]?(\/[a-z]{0,4}\d{1,3})?$/;
const sansZeroLet = x => x.toLowerCase().replace(/([a-z])0+(?=\d)/g, '$1');
const memeNumLet = (c, t) => { const [a, b] = sansZeroLet(t).split('/'); return a === sansZeroLet(c.numN) && (!b || b.replace(/\D/g, '') === totN(c)); };
// Nom et numéro écrits comme sur Cardmarket ou dans une annonce (30/12/2026, Jérémie) : « Dracaufeu n°4/102 », « #4 », « (4/102) »,
// « 4 / 102 », « Dracaufeu, 4/102 » → « Dracaufeu 4/102 »
const numTape = s => s.replace(/(^|\s)(?:n\s?[°º]|n[or]\.|#)\s*(?=[a-z]{0,4}\d)/gi, '$1').replace(/(\d)\s*\/\s*(?=[a-z]{0,4}\d)/gi, '$1/').replace(/\s*[,;(\[]\s*(?=(?:n\s?[°º]|#)?\s*[a-z]{0,4}\d{1,3}(?:\D|$))/gi, ' ').replace(/(\d)[)\]]/g, '$1').replace(/(^|\s)(?:n\s?[°º]|#)\s*(?=[a-z]{0,4}\d)/gi, '$1').trim();
/* Le code imprimé des autres jeux (31/12/2026, revue des parcours : « OP01-001 » ou « ALIN-EN042 » ne trouvaient rien) : avec ou sans tiret ni
   zéros, en deux mots (« op05 119 »), dans une autre langue que celle de la base (« ALIN-FR042 »), ou le numéro seul après un nom (« luffy 001 »). */
function motifNum(a, b) {
  const t = (b == null ? a : a + '-' + b).replace(/\/\d+$/, ''), m = /^([a-z0-9]{1,6})-([a-z]{1,3})?0*(\d{1,4})([a-z]?)$/.exec(t) || /^([a-z]{1,4}\d{0,2})([a-z]{1,2})?0*(\d{3})([a-z]?)$/.exec(t);
  if (/^\d+$/.test(a)) return b == null ? { re: new RegExp('(?:^|[^0-9])0*' + a.replace(/^0+(?=\d)/, '') + '(?=$| )') } : null;
  if (!/\d/.test(t) || !/^[a-z0-9-]{3,}$/.test(t) || !/[a-z]/.test(t)) return null;
  return { t, pre: m && m[1], n: m && m[3] + m[4], re: new RegExp('^(?:' + (m ? m[1] + '-?(?:[a-z]{1,2})?' + (m[2] || '').slice(2) + '0*' + m[3] + m[4] + '|' : '') + t.replace(/-/g, '').split('').join('-?') + ')(?![0-9a-z])', 'i') };
}
const memeCode = (c, x) => (x.pre && c.numN === x.n && c.set.id.toLowerCase() === x.pre ? 8 : !x.re.test(c.num) ? 0 : !x.pre ? 2 : c.num.toLowerCase() === x.t ? 7 : c.num.toLowerCase().split(' ')[0] === x.t ? 6.5 : 6); // les points : le code exact d'abord, puis ses versions (« p1 »), 0 = pas elle
/* Les cartes dont le code imprimé est écrit dans un texte, comme le titre d'une annonce : « Roronoa Zoro OP01-001 », « LOB-FR001 », « LEA 161 » (un
   code en deux mots ne compte qu'avec le nom). La version ordinaire d'abord ; une version spéciale si le texte en parle : « Luffy OP05-119 » donnait
   la sienne à 3 600 €, et une carte ordinaire passait pour une affaire (31/12/2026). */
const VERSION_SPE = /\b(parallel[a-z]*|alt|alternat[a-z]*|manga|sp|special[a-z]*|wanted|(full|extended) art)\b/;
function cartesDuCode(text) {
  if (PKM || SPORT_ON || !DB) return [];
  const t = norm(text), mots = t.split(/[^a-z0-9/-]+/).filter(Boolean).slice(0, 60), plat = s => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ', tp = plat(t);
  const num = m => /^\d{1,4}[a-z]?(\/\d+)?$/.test(m || ''), codes = mots.flatMap(m => { const l = m.split('-'); return (l.length > 2 ? [m, l.slice(-2).join('-'), l.slice(0, 2).join('-')] : [m]).map(x => motifNum(x)); }).filter(x => x && x.pre); // « RAR-BROL-FR094 »
  const duos = mots.flatMap((m, i) => (/^[a-z0-9]{2,6}$/.test(m) && !num(m) ? [mots[i + 1], mots[i - 1]].filter(num).map(n => motifNum(m, n)) : [])).filter(Boolean);
  // Magic, Lorcana, Riftbound : un numéro sans lettres (« Elsa 42/204 »), le sigle ou le surnom du set (« CMM », « Beta ») ne comptent qu'avec le nom.
  // « PSA 9 », « lot de 40 » et « 4x » ne sont pas des numéros
  const seuls = mots.filter((m, i) => num(m) && !/^(psa|bgs|cgc|sgc|pca|ccc|de|x)$/.test(mots[i - 1] || '') && !/^(x|cartes?|cards?)$/.test(mots[i + 1] || '')).map(m => m.replace(/\/.*/, '').replace(/^0+(?=\d)/, ''));
  const sets = GAME === 'mtg' ? mots.map(m => ({ alpha: 'lea', beta: 'leb', unlimited: '2ed', revised: '3ed' }[m] || m)).filter(m => m.length > 2) : [];
  if (!codes.length && !duos.length && !seuls.length && !sets.length) return [];
  const pts = (c, x) => { const p = Math.round(memeCode(c, x)); // 6,5 → 7 : la version se choisit plus bas
    return p === 8 || (p && x.re.exec(c.num)[0].length === c.num.split(/[ _]/)[0].length) ? p : 0; }; // « ST-01 » seul : un set, pas une carte
  const nomme = c => Object.values(c.n).some(n => n && tp.includes(plat(n))), out = [];
  for (const c of CARDS) { let p = 0; for (const x of codes) p = Math.max(p, pts(c, x)); if (!p && (p = duos.some(x => pts(c, x)) ? 6 : (seuls.includes(c.numN) ? 5 : 0) || (sets.includes(c.set.id) ? 4 : 0)) && !nomme(c)) p = 0; if (p) out.push([c, p]); }
  const spe = VERSION_SPE.test(t), autre = c => /[ _]/.test(c.num) === spe, prix = c => (price(c) == null ? 1e9 : price(c));
  const rar = c => { const r = (DB.rars || [])[c.r], v = /[ (]([a-z0-9]+)\)?$/.exec(c.num.toLowerCase()); return r && tp.includes(plat(r)) ? r.length : v && mots.includes(v[1]) ? 1 : 0; }; // « Secret Rare », « p1 »
  return out.sort(([a, p], [b, q]) => q - p || rar(b) - rar(a) || autre(b) - autre(a) || (price(b) != null) - (price(a) != null) || (!spe ? prix(a) - prix(b) : /\bmanga\b/.test(t) ? prix(b) - prix(a) : 0)).map(x => x[0]);
}
// Un mot commence là : avant lui, ni lettre ni chiffre (« Monkey.D.Luffy », « Dracaufeu-ex »)
const debutMot = (h, i) => { if (!i) return true; const x = h.charCodeAt(i - 1); return !((x >= 97 && x <= 122) || (x >= 48 && x <= 57) || x > 127); };
function searchCards(params) {
  const raw = numTape((params.get('q') || '').trim().replace(/[\uff01-\uff9f]+/g, s => s.normalize('NFKC'))); // « ４/１０２ », « ﾋﾟｶﾁｭｳ » : lettres et chiffres d'un clavier japonais
  const dem = PKM && window.CallItSet ? CallItSet.mots(norm(raw).split(/\s+/).filter(Boolean)) : null; // « gempack », « 151c chase card » (cartes-set.js)
  const tokens = dem ? dem.l : (PKM ? norm(raw) : norm(raw).replace(/(\d)_([pr]\d)\b/g, '$1 $2')).split(/\s+/).filter(Boolean), asie = new Map(); // asie : mot tapé en japonais, chinois… → le même nom dans ta langue
  if (PKM && !latin(raw)) {
    const mots = tokens.filter(t => !latin(t)), tout = mots.join('');
    if (mots.length > 1 && nlTape(tout)) tokens.splice(0, tokens.length, tout, ...tokens.filter(latin)); // « ガラル ジグザグマ » : un seul nom
    for (const t of tokens) { const v = latin(t) ? null : nlTape(t); if (v) asie.set(t, v); }
  }
  if (tokens.some(t => RGB_MOTS.get(t) === 'rgb')) { const i = tokens.indexOf('rare'); if (i >= 0) tokens.splice(i, 1); } // « RGB Rare », le nom de la rareté
  const rgb = tokens.map(t => { const v = PKM && RGB_MOTS.get(t); return v && (v === 'rgb' || tokens.length > 1) ? v : ''; });
  const ill = params.get('ill'), dex = params.get('dex'), set = params.get('set'), preset = PRESETS[params.get('preset')];
  const illSet = ill != null ? ((artistIndex().byKey.get(illKey(ill)) || {}).idx || new Set([DB.ills.indexOf(ill)])) : null;
  // Caméos : les cartes où ce Pokémon est dessiné sans en être le sujet (le nom tapé ne compte plus)
  const camSet = params.get('cameo') ? (PKM ? new Set((CAMEOS && CAMEOS.d[params.get('cameo')]) || []) : camGSet(params.get('cameo'))) : null;
  if (camSet) tokens.length = 0;
  if (!tokens.length && illSet == null && !dex && set == null && !preset && !camSet) return null;
  ensureHay(); // après : la Recherche vide n'a pas besoin du texte des cartes
  const serre = v => nameTight(v).replace(/\./g, ''), colle = serre(tokens.join('')), colleL = serre(tokens.map(t => (asie.has(t) ? asie.get(t)[0] : t)).join(''));
  const codes = PKM ? [] : tokens.map(t => motifNum(t)), duos = PKM ? [] : tokens.map((t, i) => (/^\d{1,4}[a-z]?(\/\d+)?$/.test(tokens[i + 1] || '') && /^[a-z0-9]{1,6}$/.test(t) && !/^\d+$/.test(t) ? motifNum(t, tokens[i + 1]) : null));
  // Un mot qui n'existe dans aucun nom, set ou illustrateur (faute de frappe) : inutile de parcourir les cartes
  if (FZ && FZ.n === CARDS.length && FZ.db === DB && tokens.some((t, i) => !rgb[i] && !codes[i] && !duos[i] && /^[a-z0-9'.]+$/.test(t) && !/^0*\d+[a-z]?(\/\d+)?$/.test(t) && !(PKM && NUM_LET.test(t)) && !FZ.blob.includes(t))) return [];
  /* Code du set puis numéro, comme en bas à gauche de la carte (« CRI 040/086 », « me4 40 », « cri fr 40 ») : la carte elle-même
     d'abord. Le code seul (« cri ») : son set d'abord, les plus chères en tête. « mew » reste le Pokémon : « mew 25 » trouve aussi
     la carte 25 de 151 (code MEW), après les Mew. */
  const cn = PKM && tokens.length > 1 && setsParCode(tokens[0]) ? tokens.slice(1).filter((t, i) => i || !/^(fr|en|de|it|es|pt)$/.test(t)) : [];
  const cm = cn.length === 1 && /^0*(\d+[a-z]?)(?:\/0*(\d+))?$/.exec(cn[0]), parCode = cm ? setsParCode(tokens[0]) : null;
  const codeSeul = PKM && tokens.length === 1 && tokens[0] !== 'mew' && setsParCode(tokens[0]);
  const out = [];
  for (const c of CARDS) {
    if (camSet && !camSet.has(camSet.byName ? nameKey(c.n.en) : c.key)) continue;
    if (illSet && !illSet.has(c.i)) continue;
    if (dex && String(c.dex) !== dex) continue;
    if (set != null && String(c.s) !== set) continue;
    if (preset && !preset.test(c)) continue;
    if (parCode && c.numN === cm[1] && parCode.has(c.set) && !(tokens[0] === 'mew' && c.hay.includes('mew')) && (!cm[2] || !totN(c) || totN(c) === cm[2])) { out.push([c, tokens[0] === 'mew' ? 2 : 50]); continue; }
    let ok = true, score = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const duo = duos[i] ? memeCode(c, duos[i]) : 0, code = duo || (codes[i] ? memeCode(c, codes[i]) : 0);
      if (code) { score += code; if (duo) i++; continue; }
      if (rgb[i] && (rgb[i] === 'rgb' || c.numN === rgb[i]) && estRGB(c)) { score += 3; continue; }
      if (t.length === 1 && t >= 'a' && t <= 'z' && c.numN === t) { score += 3; continue; } // numéro d'une seule lettre : « mew r », « zarbi a »
      const m = /^0*(\d+[a-z]?)\/0*(\d+)$/.exec(t); // « 040/086 » : les zéros imprimés
      if (m) { const tt = c.numN === m[1] ? totN(c) : null; // « 4/102 » : le bon total avant les promos sans total ; dans les autres jeux, la base compte aussi les cartes secrètes (9/204 dans un set de 216)
        if (tt != null && (!tt || tt === m[2] || !PKM)) { score += tt === m[2] ? 3 : tt && +tt >= +m[2] ? 3 - (tt - m[2]) / tt : 2; continue; } ok = false; break; }
      if (/^\d+[a-z]?$/.test(t) && c.numN === t.replace(/^0+(?=\d)/, '')) { score += 2; continue; }
      if (c.imp && NUM_LET.test(t) && memeNumLet(c, t)) { score += 3; continue; } // « H1/H32 », « h01 », « swsh148 »
      let at = c.hay.indexOf(t);
      if (at < 0 && asie.has(t)) for (const v of asie.get(t)) { at = c.hay.indexOf(v); if (at >= 0) break; }
      if (at < 0 && i && !PKM && c.num.toLowerCase().split(/[ _()]+/).indexOf(t) > 0) { score += 2; continue; } // « OP01-001 p1 », « LOB-005 ur » : la version, écrite après le code
      if (at < 0) { ok = false; break; }
      if (debutMot(c.hay, at)) score += at < c.hn || at >= c.hi ? 3 : 1; // dans son nom, avant les cartes d'un set ou d'un illustrateur qui porte ce mot
    }
    if (!ok) continue;
    if (tokens.length && Object.values(c.n || {}).concat(cardName(c)).some(n => { const v = serre(norm(n)); return v === colle || v === colleL; })) score += 5;
    if (c.x) score -= 1; // fiche Cardmarket seule (sans image) : après la carte de la base
    out.push([c, score]);
  }
  const by = S.sort !== 'pert' || !dem || set != null ? S.sort : dem.cher ? 'prix-' : 'pert', duSet = by === 'pert' && dem && !parCode && set == null && (codeSeul ? c => codeSeul.has(c.set) : CallItSet.parPrix(tokens, out));
  const pr = c => price(c) == null ? -1 : price(c);
  out.sort((a, b) =>
    by === 'prix-' ? pr(b[0]) - pr(a[0]) :
    by === 'prix+' ? ((pr(a[0]) < 0) - (pr(b[0]) < 0)) || pr(a[0]) - pr(b[0]) :
    by === 'ancien' ? (a[0].set.date || '9').localeCompare(b[0].set.date || '9') :
    by === 'recent' ? (b[0].set.date || '').localeCompare(a[0].set.date || '') :
    duSet ? duSet(b[0]) - duSet(a[0]) || pr(b[0]) - pr(a[0]) :
    (b[1] - a[1]) || (b[0].set.date || '').localeCompare(a[0].set.date || ''));
  return out.map(x => x[0]);
}

/* ---------- Caméos ----------
   Un Pokémon dessiné dans l'illustration d'une autre carte (Dresseur, Stade, autre Pokémon…), sans en être le sujet.
   Liste de RotomAmiti (« RotomAmiti's Cameo Pokémon Card Database », Google Sheets public), utilisée avec son accord
   du 29/11/2026 : gratuite pour tous (jamais réservée à Pro) et toujours créditée avec le lien vers son tableau.
   data/cameos.json est construit par outils/cameos.py : seules les lignes dont le set et le numéro collent à une de nos
   cartes y sont, rien n'est deviné. Chargé à la première recherche d'un Pokémon. */
let CAMEOS = null, cameosLoading = null;
const loadCameos = () => cameosLoading || (cameosLoading = fetch('data/cameos.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => (CAMEOS = d || { d: {} })));
const cameoCount = dex => CAMEOS ? ((CAMEOS.d[dex] || []).filter(k => BYKEY.get(k)).length) : 0;
/* Caméo trop évident (17/12/2026, Jérémie sur « Tu avais remarqué Léviator ? » posé sur « Lien Spirituel Léviator » : « un peu
   obvious ») : le Pokémon est dans le nom de la carte, dans une des langues à alphabet latin (Lien Spirituel X, Méga-X-ex,
   Fossile …, Poupée Ronflex…), ou c'est sa propre carte (même n° de Pokédex, autre forme). Ces cartes restent dans la liste
   (recherche, compteur), mais Découvrir et le quiz ne les présentent plus comme un Pokémon « à remarquer ». */
let CAM_NOMS = null;
const camNorm = t => ' ' + (t || '').replace(/♀/g, ' f ').replace(/♂/g, ' m ').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const camSfx = t => (t || '').trim().replace(/[- ](ex|gx|v|vmax|vstar|break|lv\.? ?x|prime|legend)$/i, '');
function camEvident(c, dex) {
  if (!c) return false;
  if (c.dex && String(c.dex) === String(dex)) return true;
  if (!CAM_NOMS) { // nom le plus courant de chaque espèce dans chaque langue
    const cnt = new Map(), faits = new Map(); // cnt : espèce → langue → nom → nombre de cartes ; faits : un même nom n'est mis au propre qu'une fois
    for (const x of CARDS) if (x.dex && x.n) {
      let e = cnt.get(x.dex); if (!e) cnt.set(x.dex, e = {});
      for (const l in x.n) {
        const v = x.n[l]; let n = faits.get(v); if (n === undefined) faits.set(v, n = latin(v) ? camNorm(camSfx(v)) : '');
        if (n) { const m = e[l] || (e[l] = new Map()); m.set(n, (m.get(n) || 0) + 1); }
      }
    }
    CAM_NOMS = new Map();
    for (const [dex, e] of cnt) {
      const s = CAM_NOMS.get(String(dex)) || CAM_NOMS.set(String(dex), new Set()).get(String(dex));
      for (const l in e) { let b = '', n = 0; for (const [v, j] of e[l]) if (j > n) { b = v; n = j; } s.add(b); }
    }
    for (const [d, v] of Object.entries(DB.species || {})) (CAM_NOMS.get(String(d)) || CAM_NOMS.set(String(d), new Set()).get(String(d))).add(camNorm(camSfx(v)));
  }
  const noms = [...(CAM_NOMS.get(String(dex)) || [])].filter(s => s.length >= 5), siens = c.dex ? [...(CAM_NOMS.get(String(c.dex)) || [])] : [];
  // « Porygon-Z » n'est pas « Porygon » : on enlève d'abord le nom de l'espèce de la carte elle-même
  return Object.values(c.n || {}).some(v => { if (!latin(v)) return false; let t = camNorm(v); for (const s of siens) t = t.split(s).join(' '); return noms.some(s => t.includes(s)); });
}
/* Caméos des autres jeux (data/cameos/<jeu>.json, outils/cameos_jeux.py, relevé chaque mois) :
   Magic : étiquettes des illustrations du projet Tagger de Scryfall (données Scryfall : jamais payantes) ;
   Yu-Gi-Oh! : pages « Card Trivia » de Yugipedia (texte sous licence CC BY-SA 4.0 : crédit + lien).
   by = "key" (clés de cartes) ou "name" (nom anglais : toutes les impressions de la carte). Gratuit pour tous. */
const CAM_G = {}, CAM_G_SRC = { mtg: ['Scryfall Tagger', 'https://tagger.scryfall.com/'], ygo: ['Yugipedia', 'https://yugipedia.com/'] };
const nameKey = n => norm(n || '').replace(/[^a-z0-9]/g, '');
const loadCameosG = g => CAM_G[g] || (CAM_G[g] = fetch('data/cameos/' + g + '.json').then(r => r.ok ? r.json() : null).catch(() => null)
  .then(d => { d = d || { d: {}, names: {} }; d.idx = new Map(Object.entries(d.names || {}).map(([i, n]) => [nameKey(n), i])); return (CAM_G[g] = d); }));
const camG = () => CAM_G[GAME] && !CAM_G[GAME].then ? CAM_G[GAME] : null;
function camGSet(id) {
  const C = camG(), list = (C && C.d[id]) || [];
  const set = new Set(C && C.by === 'name' ? list.map(nameKey) : list); set.byName = !!(C && C.by === 'name'); return set;
}
// Nom affiché : celui de la carte dans la langue de l'appli quand on l'a (« Magicien Sombre »), sinon le nom de la liste
const camGNom = new Map();
const camGName = id => {
  const C = camG(), en = (C && C.names[id]) || id, k = GAME + '|' + id + '|' + UI;
  if (!camGNom.has(k)) { const ek = nameKey(en), c = CARDS.find(x => nameKey(x.n.en) === ek); camGNom.set(k, c ? cardName(c) : en); }
  return camGNom.get(k);
};
const camGN = new Map(); // nombre de cartes par personnage, compté une fois par base chargée
const camGCount = id => {
  const k = GAME + '|' + id + '|' + CARDS.length; if (camGN.has(k)) return camGN.get(k);
  const set = camGSet(id); let n = 0; for (const c of CARDS) if (set.has(set.byName ? nameKey(c.n.en) : c.key)) n++;
  camGN.set(k, n); return n;
};
// Le personnage que la recherche nomme (« Jace Beleren », « Dark Magician ») : seulement un nom exact de la liste
const querySubject = params => {
  const C = camG(); if (!C || params.get('set') || params.get('ill') || params.get('preset')) return '';
  if (C.idxN !== CARDS.length) { // les noms des cartes dans les autres langues mènent au même personnage (« Magicien Sombre »)
    for (const c of CARDS) { const id = C.idx.get(nameKey(c.n.en)); if (id) for (const n of Object.values(c.n)) { const k = nameKey(n); if (k && !C.idx.has(k)) C.idx.set(k, id); } }
    C.idxN = CARDS.length;
  }
  return C.idx.get(nameKey((params.get('q') || '').trim())) || '';
};
// Le Pokémon que la recherche nomme (« Psykokwak », « Psyduck », « Enton ») : celui des cartes qui portent exactement ce nom
function querySpecies(params, res) {
  if (!PKM || !res || !res.length || params.get('dex') || params.get('set') || params.get('ill') || params.get('preset')) return '';
  const qn = nameTight(norm((params.get('q') || '').trim())); if (!qn) return '';
  const found = new Set();
  for (const c of res) if (c.dex && Object.values(c.n || {}).concat(cardName(c)).some(n => nameTight(norm(n)) === qn)) { found.add(String(c.dex)); if (found.size > 1) return ''; }
  return found.size ? [...found][0] : '';
}

/* ---------- Fautes de frappe : « dracofeu » trouve Dracaufeu ----------
   Seulement quand la recherche normale ne trouve rien. On garde un dictionnaire des mots des noms de cartes
   (toutes les langues), des sets, des illustrateurs et des Pokémon, fait une fois à la première faute.
   Chaque mot introuvable est comparé aux mots du dictionnaire de deux façons :
   - à la lettre près (lettre en trop, en moins, changée ou inversée : « pikahcu », « charizrd ») ;
   - au son (« au » = « o », « ph » = « f », « c » = « k »… : « dracofeu », « pikachou », « ektoplasma »).
   Les débuts de mots comptent aussi, car la recherche se fait pendant la frappe (« dracof » → Dracaufeu). */
let FZ = null;
const fzSound = w => w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/sch/g, 'ch').replace(/qu/g, 'k').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's')
  .replace(/c/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/w/g, 'v').replace(/y/g, 'i').replace(/eau|au/g, 'o').replace(/ou|oo/g, 'u')
  .replace(/[ae]i/g, 'e').replace(/h/g, '').replace(/'/g, '').replace(/(.)\1+/g, '$1').replace(/(.{3,})e$/, '$1');
// Le dictionnaire se fait par petits morceaux (fzBuild s'arrête toutes les 2 000 lignes) : préparé pendant les temps morts,
// il ne bloque jamais l'écran ; si une faute arrive avant la fin, on finit d'un coup.
let fzJob = null;
function fzIndex() {
  if (FZ && FZ.n === CARDS.length && FZ.db === DB) return FZ;
  const job = fzJob && fzJob.n === CARDS.length && fzJob.db === DB ? fzJob : (fzJob = { n: CARDS.length, db: DB, it: fzBuild() });
  while (!job.it.next().done) { /* on finit */ }
  if (!FZ || FZ.n !== CARDS.length || FZ.db !== DB) { fzJob = { n: CARDS.length, db: DB, it: fzBuild() }; while (!fzJob.it.next().done) { /* dictionnaire effacé : on le refait */ } }
  return FZ;
}
function* fzBuild() {
  const n0 = CARDS.length, db = DB;
  const names = new Map(); // chaque nom n'est découpé qu'une fois, même s'il sert à des centaines de cartes
  const put = (str, cnt) => { if (str) names.set(str, (names.get(str) || 0) + cnt); };
  const att = new Set(); // cartes hors base : le texte qui les distingue
  for (let i = 0; i < n0; i++) { const c = CARDS[i], n = c.n || {}; for (const l in n) put(n[l], 1); if (c.att) att.add(c.att); if (i % 8000 === 7999) yield; }
  for (const s of db.sets) for (const n of new Set(Object.values(s.name || {}))) put(n, 3);
  for (const n of db.ills || []) put(n, 2);
  for (const n of Object.values(db.species || {})) put(n, 2);
  for (const [a, b] of Object.entries(NAME_ALIAS)) { put(a, 1); put(b, 1); }
  yield;
  const words = new Map(), RE = /[\s\-‐–—_,.:;()/!?«»"&+*]+/, keys = []; // mot sans accents → { w: mot affiché, n: nombre de cartes }
  let m = 0;
  for (const [str, cnt] of names) {
    const low = norm(str); keys.push(low);
    const raws = str.split(RE), ks = low.split(RE), same = raws.length === ks.length;
    for (let x = 0; x < ks.length; x++) {
      let k = ks[x]; if (k.length < 3) continue;
      if (!/^[a-z][a-z0-9']*$/.test(k)) { k = k.replace(/[^a-z0-9']/g, ''); if (k.length < 3 || !/^[a-z]/.test(k)) continue; }
      if (k.endsWith("'s")) k = k.slice(0, -2);
      const e = words.get(k);
      if (e) e.n += cnt; else words.set(k, { k, w: (same ? raws[x] : k).replace(/[^\p{L}\p{N}']/gu, '').replace(/['’]s$/, ''), n: cnt, _s: null });
    }
    if (++m % 2000 === 0) yield;
  }
  const by = new Map(); // rangés par première lettre : on ne compare qu'à ceux-là, avec le son de chaque mot
  m = 0; for (const e of words.values()) { const ch = e.k[0]; if (!by.has(ch)) by.set(ch, []); by.get(ch).push(e); e._s = fzSound(e.k); if (++m % 3000 === 0) yield; }
  yield;
  // Tous les textes cherchables bout à bout : savoir si un mot existe quelque part prend moins d'une milliseconde
  const tight = keys.map(nameTight).join('|'); yield;
  const blob = '|' + keys.join('|') + '|' + tight + '|' + db.sets.map(x => norm(x.id + ' ' + codesTapes(x).join(' ') + (x.reg === 'ja' && window.CallItSet && CallItSet.ANGLAIS[x.id] ? ' ' + CallItSet.ANGLAIS[x.id] : ''))).join('|') + '|' + norm([...att].join('|')) + '|';
  FZ = { n: n0, db, blob, by };
}
// Distance entre deux mots (lettre ajoutée, retirée, changée ou deux lettres inversées), on arrête dès que max est dépassé
const FZR = [new Int16Array(64), new Int16Array(64), new Int16Array(64)]; // trois lignes de calcul réutilisées (pas de mémoire à chaque mot)
function fzDist(a, b, max) {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la > 60 || lb > 60) return max + 1;
  let pp = FZR[0], p = FZR[1], r = FZR[2];
  for (let j = 0; j <= lb; j++) p[j] = j;
  for (let i = 1; i <= la; i++) {
    r[0] = i; let low = i; const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cb = b.charCodeAt(j - 1);
      let v = p[j - 1] + (ca === cb ? 0 : 1); const del = p[j] + 1, ins = r[j - 1] + 1;
      if (del < v) v = del; if (ins < v) v = ins;
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb && pp[j - 2] + 1 < v) v = pp[j - 2] + 1;
      r[j] = v; if (v < low) low = v;
    }
    if (low > max) return max + 1;
    const t = pp; pp = p; p = r; r = t;
  }
  return p[lb];
}
const fzMax = t => (t.length < 3 ? 0 : t.length < 6 ? 1 : t.length < 10 ? 2 : 3);
// Les mots les plus proches de t, du plus probable au moins probable
function fzWords(t, lim = 4) {
  const max = fzMax(t); if (!max) return [];
  const ts = fzSound(t), out = [], ix = fzIndex(), seen = new Set();
  // Première lettre du mot, ou une lettre qui se prononce pareil (c/k/q, f/p pour « ph », s/c/z, i/y, v/w)
  const SAME = { c: 'kqs', k: 'cq', q: 'kc', f: 'p', p: 'f', s: 'cz', z: 's', i: 'y', y: 'i', v: 'w', w: 'v' };
  for (const ch of new Set([t[0], ...(SAME[t[0]] || '')])) for (const e of ix.by.get(ch) || []) {
    if (e.k === t || seen.has(e)) continue; seen.add(e);
    const es = e._s;
    let dr = fzDist(t, e.k, max), d = dr;
    const ds = fzDist(ts, es, max) - 0.25; if (ds < d) d = ds; // même son : un peu mieux qu'une lettre près
    if (t.length >= 5 && e.k.length > t.length) { // mot pas fini (on tape encore)
      const pr = fzDist(t, e.k.slice(0, t.length), max); if (pr < dr) dr = pr;
      const dp = Math.min(pr, fzDist(ts, es.slice(0, ts.length), max)) + 0.5;
      if (dp < d) d = dp;
    }
    if (d > max || dr > max) continue; // le son seul ne suffit pas : il faut aussi rester à quelques lettres près
    if (e.k[0] !== t[0]) d += 0.5; // la première lettre est rarement fausse
    out.push([d, dr, e]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || b[2].n - a[2].n);
  const best = out.length ? out[0][0] : 0;
  return out.filter(x => x[0] <= best + 0.25).slice(0, lim).map(x => x[2]);
}
// Recherche sans résultat : on corrige les mots introuvables et on relance. Rend { q, res, alts, drop } ou null.
// Si tous les mots existent mais pas ensemble (« pikachu illustrator »), on propose la recherche sans le mot qui bloque.
function fuzzySearch(params, res) {
  if (res && res.length) return null;
  const raw = (params.get('q') || '').trim(); if (!raw) return null;
  const toks = raw.split(/\s+/).filter(Boolean), tn = toks.map(t => norm(t));
  const plain = t => /^0*\d+[a-z]?(\/\d+)?$/.test(t) || !/^[a-z0-9'.]+$/.test(t); // numéros, japonais… : jamais corrigés
  const known = t => fzIndex().blob.includes(t);
  const run = q => { const p = new URLSearchParams(params); p.set('q', q); return searchCards(p) || []; };
  let bad = tn.map((t, i) => (!plain(t) && !known(t) ? i : -1)).filter(i => i >= 0);
  if (!bad.length && toks.length === 1 && !plain(tn[0])) bad = [0];
  const opts = bad.map(i => fzWords(tn[i]));
  // Sans le mot qui bloque : d'abord celui qu'on ne sait pas corriger, sinon chaque mot en partant de la fin
  const dropOne = () => {
    if (toks.length < 2) return null;
    const first = bad.filter((i, j) => !opts[j].length), order = [...first, ...toks.map((_, i) => toks.length - 1 - i).filter(i => !first.includes(i))];
    for (const i of order) { const q = toks.filter((_, j) => j !== i).join(' '), r = run(q); if (r.length) return { q, res: r, alts: [], drop: toks[i] }; }
    return null;
  };
  if (!bad.length || opts.some(o => !o.length)) return dropOne();
  // Combinaisons des meilleures propositions, les plus probables d'abord ; on ne relance la recherche que si besoin
  let combos = [[]]; for (const o of opts) combos = combos.flatMap(c => o.map((_, k) => [...c, k])).slice(0, 64);
  combos.sort((a, b) => a.reduce((s, k) => s + k, 0) - b.reduce((s, k) => s + k, 0));
  const found = [], seen = new Set();
  for (const combo of combos.slice(0, 12)) {
    const words = toks.slice(); bad.forEach((i, j) => { words[i] = opts[j][combo[j]].w; });
    const q = words.join(' '), key = norm(q); if (seen.has(key)) continue; seen.add(key);
    if (found.length && toks.length === 1) { found.push({ q }); if (found.length >= 4) break; continue; } // un seul mot : il existe forcément
    const r = run(q); if (r.length) found.push({ q, res: r });
    if (found.length >= (toks.length === 1 ? 4 : 3)) break;
  }
  if (!found.length) return dropOne();
  return { q: found[0].q, res: found[0].res, alts: found.slice(1).map(x => x.q) };
}
// Le dictionnaire des fautes se prépare quand l'appli n'a rien d'autre à faire, pour qu'une faute ne fasse jamais attendre
function fzWarm() {
  const idle = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 200));
  const step = dl => {
    if (!DB || !CARDS.length || (FZ && FZ.n === CARDS.length && FZ.db === DB)) return;
    if (!fzJob || fzJob.n !== CARDS.length || fzJob.db !== DB) fzJob = { n: CARDS.length, db: DB, it: fzBuild() };
    const end = performance.now() + Math.min(12, Math.max(4, dl && dl.timeRemaining ? dl.timeRemaining() : 8));
    while (performance.now() < end) if (fzJob.it.next().done) return;
    idle(step, { timeout: 2000 });
  };
  idle(step, { timeout: 4000 });
}
