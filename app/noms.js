/* CallIt! · Noms des cartes et des sets dans chaque langue, numéros et codes imprimés. */
'use strict';

/* ---------- Noms et libellés ---------- */
// Pokémon que la base nomme par une de leurs formes ou par un duo
const ESP_FORMES = { 892: ['Urshifu', 'Wulaosu'], 898: ['Calyrex', 'Coronospa'], 901: ['Ursaluna', 'Ursaluna'], 903: ['Sneasler', 'Snieboss'], 980: ['Clodsire', 'Suelord'], 1017: ['Ogerpon', 'Ogerpon'] }; // anglais (aussi italien, espagnol), allemand
const ESP_FR = { 799: 'Engloutyran', 800: 'Necrozma', 892: 'Shifours', 898: 'Sylveroy', 901: 'Ursaking', 903: 'Farfurex', 980: 'Terraiste', 1017: 'Ogerpon' };
const NL_FORME_REG = /^(?:Alolan|Galarian|Hisuian|Paldean) /; // une forme régionale ne donne le nom de l'espèce que faute de mieux
const espNet = t => t.replace(/(?:[-\s](?:ex|EX|GX|V|VMAX|V-ASTRO|VSTAR|V ASTRO))$/, '');
// Carte asiatique : le nom de l'espèce dans la langue l, avec son suffixe (ex, V, VMAX, GX…)
function nomEspece(c, l) {
  const n = c.n, nom = n.ja || Object.values(n)[0] || '';
  // Seulement les vrais suffixes : un nom anglais collé (« Psyduck ») ne doit pas donner « Psykokwak Psyduck »
  const m = nom.match(/(?:^|[^A-Za-z])([XY]?(?:ex|Ex)|EX|GX|V|VMAX|VSTAR|V-UNION|LEGEND|BREAK|LV\.X|Prime)$/);
  const sfx = !m ? '' : /^[XY]?(ex|Ex)$/.test(m[1]) ? (m[1].length > 2 ? ' ' + m[1][0] : '') + '-ex' : ' ' + m[1]; // « Dracaufeu X-ex »
  return nlRegional(c.dex, nom, sfx, l) || speciesName(c.dex, l) + sfx;
}
function cardName(c, lang) {
  const n = c.n;
  // Carte asiatique sans nom dans ta langue : nom français de l'espèce + suffixe (ex, V, VMAX, GX…)
  if (!lang && c.set.reg === 'ja' && !n[S.nameLang] && !n.fr && !n.en && c.dex && DB.species[c.dex]) {
    return nomEspece(c, S.nameLang);
  }
  if (!lang) { const t = nomLocal(c); if (t) return t; }
  const order = [lang || S.nameLang, ...(UI === 'fr' ? ['fr', 'en'] : ['en', 'fr']), 'ja', ...Object.keys(n)];
  for (const l of order) if (n[l]) return n[l];
  return '?';
}
/* Nom et set dans la langue de celui à qui on envoie l'image ou le lien de l'analyse (Jérémie, 30/12/2026 : « Ectoplasma obscur »
   sur l'image italienne d'une Dark Gengar). Carte sans nom dans cette langue : celui des cartes du même nom anglais, puis l'anglais,
   jamais le français par défaut. */
const nomPartage = (c, l) => c.n[l] || nomLocal(c, l) || c.n.en || (PKM && c.set.reg === 'ja' && c.dex && nomEspece(c, l)) || cardName(c, l);
const setPartage = (s, l) => s.name[l] || s.name.en || setName(s);
const speciesFr = c => (c.dex && DB.species[c.dex]) || '';
// Nom de l'espèce dans la langue des noms de cartes (DB.species est en français) : le nom le plus fréquent
// des cartes de ce n° de Pokédex dans cette langue (« Mudkip » et pas « Gobou » en anglais)
const SPL = new Map(); // une liste par langue
function speciesName(dex, l = S.nameLang || 'fr') {
  if (!dex) return '';
  if (l === 'fr' || !PKM) return DB.species[dex] || '';
  if (ESP_FORMES[dex] && NL_LANGS.has(l)) return ESP_FORMES[dex][l === 'de' ? 1 : 0];
  if (!SPL.has(l)) {
    const cnt = new Map();
    for (const c of CARDS) { const v = c.dex && c.n && c.n[l]; if (!v) continue; const m = cnt.get(c.dex) || cnt.set(c.dex, new Map()).get(c.dex); const w = espNet(v); m.set(w, (m.get(w) || 0) + (NL_FORME_REG.test(c.n.en || '') ? 0.01 : 1)); }
    const best = new Map();
    for (const [d, m] of cnt) { let b = '', n = 0; for (const [v, k] of m) if (k > n || (k === n && v.length < b.length)) { b = v; n = k; } best.set(d, b); }
    SPL.set(l, best);
  }
  return SPL.get(l).get(+dex) || SPL.get(l).get(String(dex)) || DB.species[dex] || '';
}
/* Carte sans nom dans ta langue (23/12/2026). Dans l'ordre :
   - nom anglais (promos japonaises « Dragonite » 018/T, fiches Cardmarket) : le nom que les autres cartes du même nom anglais ont
     dans ta langue (« Dracolosse »), sinon l'espèce dans la même tournure (« Dark Ivysaur » → « Herbizarre obscur ») ;
   - nom japonais, chinois, thaï ou indonésien seulement (« 伊布 », « ハイパーボール ») : le nom des autres cartes qui portent ce même
     nom, sinon le Pokémon et son suffixe (« 皮卡丘V » → « Pikachu V »).
   Rien de sûr : null, le nom d'origine reste. */
const NL_LANGS = new Set(['fr', 'en', 'de', 'it', 'es']), NL_ASIE = ['ja', 'zh-tw', 'zh-cn', 'th', 'id', 'ko'];
const NL_FORME = /^(?:Dark \{\}|[^{}]+'s \{\}(?: ex)?|\{\}(?:-EX| ex| ☆| δ| G| C| GL))$/;
// Tournures jamais sorties en français (promos des films, PokéPark, champions sans carte Dresseur) ; les autres viennent du nom du Dresseur
const NL_POSS = { "Brock": 'de Pierre', "Lt. Surge": 'de Major Bob', "Sabrina": 'de Morgane', "Koga": 'de Koga', "Blaine": "d'Auguste", "Giovanni": 'de Giovanni',
  "May": 'de Flora', "PokéPark": 'du PokéPark', "Rota": 'de Rota', "Samiya": 'de Samiya', "LaRousse": 'de LaRousse', "Bruno": "d'Aldo", "Falkner": "d'Albert", "Whitney": 'de Blanche',
  "Bugsy": "d'Hector", "Morty": 'de Mortimer', "Chuck": 'de Chuck', "Jasmine": 'de Jasmine', "Pryce": 'de Frédo', "Clair": 'de Sandra', "Janine": 'de Jeannine', "Will": 'de Clément', "Karen": 'de Marion' };
const NL_NIV = /\s+(?:Niv\.|LV\.)\s*(\d+)$/i;
const nlNet = t => { // passé sur 40 000 noms : les deux remplacements seulement quand ils peuvent servir
  if (t.includes('’')) t = t.replace(/’/g, "'");
  const f = t.charCodeAt(t.length - 1); if (f > 47 && f < 58) t = t.replace(NL_NIV, '');
  return t.trim();
};
const nlPlus = (m, k, v) => { const a = m.get(k) || m.set(k, new Map()).get(k); a.set(v, (a.get(v) || 0) + 1); };
const nlMeilleurs = m => { const r = new Map(); for (const [k, a] of m) { let b = '', n = 0; for (const [v, x] of a) if (x > n) { b = v; n = x; } r.set(k, b); } return r; };
const NLT = new Map(); // une table par langue
function nlTable(l) {
  const deja = NLT.get(l);
  if (deja && deja.db === DB) { // les cartes hors base ne changent pas ces tables, seulement les noms déjà cherchés
    if (deja.x !== cmExtraN) Object.assign(deja, { x: cmExtraN, vus: new Map(), asie: null });
    return deja;
  }
  const exact = new Map(), enDex = new Map(), formes = new Map();
  for (const c of DB.cards) {
    const e = c.n.en, t = c.n[l]; if (!e || !latin(e)) continue;
    if (t && latin(t)) nlPlus(exact, nlNet(e), nlNet(t)); if (c.dex) nlPlus(enDex, c.dex, espNet(nlNet(e)));
  }
  const noms = nlMeilleurs(exact), especes = nlMeilleurs(enDex); // nom anglais → nom local ; n° de Pokédex → nom anglais de l'espèce
  for (const c of DB.cards) {
    const a = c.dex && c.n.en && c.n[l] && especes.get(c.dex), b = a && noms.get(a); if (!b) continue;
    const e = nlNet(c.n.en), t = nlNet(c.n[l]); if (e === a || !e.includes(a) || !t.includes(b)) continue;
    const f = e.replace(a, '{}'); if (NL_FORME.test(f)) nlPlus(formes, f, t.replace(b, '{}'));
  }
  const T = { l, db: DB, x: cmExtraN, noms, especes, dexDe: new Map([...especes].map(([d, e]) => [e, d])), formes: nlMeilleurs(formes), vus: new Map(), asie: null };
  NLT.set(l, T); return T;
}
// Nom anglais → nom dans ta langue (null si rien de sûr)
function nlDepuisEn(T, nom) {
  let e = nlNet(nom), direct = T.noms.get(e); if (direct) return direct;
  // Écritures de Cardmarket : « MDiancie EX », « Reshiram EX », « Gloom δ Delta Species », « Regice Gold Star », « Heliolisk (Theme Deck) »
  const par = / \((?!Snap)[^()]+\)$/.exec(e); if (par) { const t = nlDepuisEn(T, e.slice(0, par.index)); return t ? t + par[0] : null; }
  e = e.replace(/^M(?=[A-Z][a-z])/, 'M '); direct = T.noms.get(e); if (direct) return direct;
  e = e.replace(' Gold Star', ' ☆').replace(' Delta Species', '').replace(/ EX$/, '-EX');
  direct = T.noms.get(e); if (direct) return direct;
  // Le Pokémon dans le nom : la plus longue suite de mots qui est un nom d'espèce
  const m = e.replace(/-EX$/, ' -EX').split(' ');
  for (let n = Math.min(3, m.length); n; n--) for (let i = 0; i + n <= m.length; i++) {
    const a = m.slice(i, i + n).join(' '); if (!T.dexDe.has(a)) continue;
    const b = T.noms.get(a), f = e.replace(a, '{}'); if (!b) return null;
    const t = T.formes.get(f); if (t && t !== '{}') return t.replace('{}', b);
    if (/^\{\} ex δ$/.test(f)) return b + ' ex δ';
    if (/^\{\} (?:LV\.X|\(Snap\))$/.test(f)) return f.replace('{}', b);
    const p = T.l === 'fr' && f.endsWith(' {}') && f.slice(-5, -3) === "'s" && NL_POSS[f.slice(0, -5)];
    return p ? b + ' ' + p : null;
  }
  return null;
}
// Forme régionale lue dans un nom asiatique (« ガラル ジグザグマ », « 伽勒爾 喵喵 ») : « Zigzaton de Galar », pas « Zigzaton »
const NL_REGIONS = [[/^(?:アローラ|阿羅拉|阿罗拉|อโลลา)\s*/, 'Alolan'], [/^(?:ガラル|伽勒爾|伽勒尔|กาลาร์)\s*/, 'Galarian'], [/^(?:ヒスイ|洗翠|ฮิซุย)\s*/, 'Hisuian'], [/^(?:パルデア|帕底亞|帕底亚|พัลเดีย)\s*/, 'Paldean']];
function nlRegional(dex, nom, sfx, l) {
  const reg = NL_REGIONS.find(x => x[0].test(nom || '')); if (!reg || !NL_LANGS.has(l)) return '';
  const T = nlTable(l), a = T.especes.get(dex); if (!a) return '';
  const e = reg[1] + ' ' + a.replace(/^(?:Alolan|Galarian|Hisuian|Paldean) /, ''); if (T.l === 'en') return e + sfx;
  const t = nlDepuisEn(T, e + sfx.replace('-ex', ' ex')); if (t) return t;
  const b = nlDepuisEn(T, e); return b ? b + sfx : '';
}
// Noms asiatiques → nom dans ta langue, fait seulement à la première carte qui en a besoin
function nlAsie(T) {
  if (T.asie) return T.asie;
  const m = new Map(), dex = new Map();
  const cles = c => NL_ASIE.filter(a => c.n[a]).map(a => a + ':' + c.n[a]);
  for (const c of DB.cards) {
    const k = cles(c); if (!k.length) continue;
    if (c.dex) for (const a of NL_ASIE) if (c.n[a]) nlPlus(dex, a + ':' + ebSuffixe(c.n[a]), c.dex);
    const e = c.n.en || c.nEn, v = c.n[T.l] || (e && (nlDepuisEn(T, e) || (latin(e) ? e : '')));
    if (v && latin(v)) k.forEach(x => nlPlus(m, x, v));
  }
  // Le nom chinois, thaï ou indonésien d'une ligne est parfois celui d'une autre carte (même numéro, autre tirage) : il faut
  // deux cartes d'accord et une nette majorité (« 卡蒂狗 », Caninos, donnait « Multi Exp »). Le nom japonais est toujours celui de la carte.
  const surs = (m, min) => { const r = new Map(); for (const [k, a] of m) { let b = '', n = 0, tot = 0; for (const [v, x] of a) { tot += x; if (x > n) { b = v; n = x; } } if (k.startsWith('ja:') || (n >= min && n / tot >= 0.6)) r.set(k, b); } return r; };
  return (T.asie = { noms: surs(m, 2), dex: surs(dex, 2) });
}
// En tâche de fond : la prochaine table de noms qui manque, une par tranche (24/12/2026, à la suite elles figeaient un téléphone lent) ; faux : tout est prêt
function nlEtape() {
  for (const l of [S.nameLang, 'en']) {
    if (!NL_LANGS.has(l)) continue;
    const T = NLT.get(l); if (!T || T.db !== DB) return nlTable(l);
    if (T.x !== cmExtraN || !T.asie) return nlAsie(nlTable(l));
  }
  return false;
}
function nlCherche(T, c) {
  const e = c.n.en || c.nEn;
  if (e) { // « (Lv.15) » des fiches Cardmarket gardé
    if (T.l === 'en') return c.n.en ? null : e;
    const t = nlDepuisEn(T, e), niv = c.x && NL_NIV.exec(e); if (t) return t + (niv ? (T.l === 'fr' ? ' Niv. ' + niv[1] : ' Lv.' + niv[1]) : '');
    return c.n.en ? null : e;
  }
  const A = nlAsie(T);
  for (const a of NL_ASIE) { const v = c.n[a] && A.noms.get(a + ':' + c.n[a]); if (v) return v; }
  for (const a of NL_ASIE) {
    const v = c.n[a]; if (!v) continue;
    if (latin(v)) { const t = T.l === 'en' ? (T.dexDe.has(ebSuffixe(v)) ? v : '') : nlDepuisEn(T, v); if (t) return t; } // l'indonésien garde les noms anglais
    const s = ebSuffixe(v), d = A.dex.get(a + ':' + s) || (latin(s) && T.dexDe.get(s)); if (!d) continue;
    const suf = v.slice(s.length).trim().replace(/^-/, ''), sfx = !suf ? '' : suf === 'ex' ? '-ex' : ' ' + suf, nom = speciesName(d, T.l); if (nom) return nlRegional(d, v, sfx, T.l) || nom + sfx;
  }
  return null;
}
function nomLocal(c, l = S.nameLang) {
  if (!PKM || !NL_LANGS.has(l) || c.n[l]) return null;
  const T = nlTable(l); let r = T.vus.get(c);
  if (r === undefined) T.vus.set(c, r = nlCherche(T, c));
  return r;
}
// Les autres noms de la carte, pour la retrouver ailleurs : celui écrit dessus (« カイリュー ») et l'anglais (« Dragonite »),
// sans répéter celui qui est déjà affiché (Jérémie, 24/12/2026)
function autresNoms(c, montre) {
  if (!PKM) return [];
  const e = c.n.en || c.nEn, asie = NL_ASIE.map(a => c.n[a]).filter(v => v && !latin(v));
  const en = e && latin(e) ? e : nomLocal(c, 'en') || (c.dex && c.set.reg === 'ja' ? nomEspece(c, 'en') : '');
  let orig = asie[0] || '';
  // Promo japonaise rangée sous son nom anglais : le nom japonais du Pokémon, si la carte ne porte que lui
  if (!orig && c.set.reg === 'ja' && c.dex && e && nlTable('en').especes.get(c.dex) === nlNet(e)) orig = nlJaponais(c.dex);
  const vus = new Set([norm(montre)]);
  return [orig, en].filter(v => { const k = v && norm(v); return k && !vus.has(k) && vus.add(k); });
}
let NLJ = null;
function nlJaponais(dex) {
  if (!NLJ || NLJ.db !== DB) {
    const m = new Map(); for (const c of DB.cards) if (c.dex && c.n.ja && !latin(c.n.ja) && !NL_REGIONS.some(x => x[0].test(c.n.ja))) nlPlus(m, c.dex, ebSuffixe(c.n.ja));
    NLJ = { db: DB, m: nlMeilleurs(m) };
  }
  return NLJ.m.get(dex) || '';
}
/* Un nom tapé en japonais, chinois, coréen ou thaï (« サワムラー », « 皮卡丘V ») : le même nom dans ta langue, pour trouver aussi les cartes
   qui ne le portent pas dans la base (Kicklee : 3 cartes au lieu de 43, 25/12/2026). mot : déjà passé par norm(). Rend ce nom comme il est
   écrit dans le texte de recherche (sans espaces, tel quel, et l'espèce en français, écrite sur chaque carte) ; null si on ne le connaît pas. */
function nlTape(mot) {
  const T = nlTable(NL_LANGS.has(S.nameLang) ? S.nameLang : 'en'), A = nlAsie(T), cle = s => nameTight(norm(s));
  if (!A.tape) {
    const m = A.tape = new Map(), noms = new Map(), regional = t => NL_REGIONS.some(x => x[0].test(t));
    const note = (t, v, d) => { if (v && !m.has(cle(t))) m.set(cle(t), [...new Set([cle(v), norm(v), ...(d ? [norm(DB.species[d])] : [])])].filter(Boolean)); };
    for (const c of DB.cards) if (c.dex) for (const l of NL_ASIE) { const t = c.n[l]; if (t && !latin(t) && !regional(t)) nlPlus(noms, l + ':' + c.dex, ebSuffixe(t)); }
    const espece = nlMeilleurs(noms); // le nom courant du Pokémon dans chaque langue : « わるいリザードン » (Dracaufeu obscur) n'est pas « Dracaufeu »
    for (const [k, d] of A.dex) {
      const i = k.indexOf(':'), t = k.slice(i + 1);
      if (regional(t)) note(t, nlRegional(d, t, '', T.l)); else if (espece.get(k.slice(0, i) + ':' + d) === t) note(t, speciesName(d, T.l), d);
    }
    for (const [k, v] of A.noms) note(k.slice(k.indexOf(':') + 1), v); // Dresseurs, objets et noms complets (« ハイパーボール »)
  }
  const t = nameTight(mot), f = /^(.+?)(ex|gx|v|vmax|vstar)$/.exec(t), b = f && A.tape.get(f[1]); // forme jamais sortie sous ce nom : le Pokémon, puis son suffixe
  return A.tape.get(t) || (b ? [b[0] + f[2], b[0] + ' ' + f[2]] : null);
}
// Pour chercher la carte chez les vendeurs : son nom imprimé (« Dragonite 018/T »), jamais le nom repris d'une autre carte
const nomVente = (c, l) => cardName(c, l || (nomLocal(c) ? S.nameLang : undefined));
const latin = t => t && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/.test(t);
/* Set japonais récent sans nom français ni anglais : le code imprimé en bas à gauche de la carte (« M2a », « SV2a », « S12a »)
   plutôt que le nom japonais (Jérémie, 11/12/2026 : « si c'est écrit M2a sur la carte, on suggère M2a » ; « MEGAドリームex » se
   lisait « 4ex »). Les sets d'avant Noir et Blanc n'ont pas de code imprimé : ils gardent leur nom. */
const SET_CODE_SERIES = new Set(['BW', 'XY', 'SM', 'S', 'SV', 'M']);
const setCode = s => (s && s.reg === 'ja' && SET_CODE_SERIES.has(s.serie) ? s.id : '');
/* Code imprimé en bas à gauche des cartes internationales depuis Écarlate et Violet (« CRI FR 040/086 » ; Jérémie, 25/12/2026 :
   « suggérer ce qu'il y a de noté en bas à gauche »). Relevé sur les images officielles, set par set. Avant, il n'y a qu'un
   symbole : pas de code (ne pas en inventer), ni pour My First Battle et les réimpressions 30 ans (30th-c). */
const CODES_INT = { sv01: 'SVI', sve: 'SVE', svp: 'SVP', sv02: 'PAL', '2023sv': 'M23', sv03: 'OBF', 'sv03.5': 'MEW', sv04: 'PAR', 'sv04.5': 'PAF', sv05: 'TEF', sv06: 'TWM', 'sv06.5': 'SFA', sv07: 'SCR', sv08: 'SSP', '2024sv': 'M24', 'sv08.5': 'PRE', sv09: 'JTG', sv10: 'DRI', 'sv10.5b': 'BLK', 'sv10.5w': 'WHT',
  mee: 'MEE', mep: 'MEP', me01: 'MEG', me02: 'PFL', 'me02.5': 'ASC', me03: 'POR', me04: 'CRI', me05: 'PBL', me06: 'DLR', '30th': '30C', '2026me': 'M26' };
// Sets d'Asie : l'identifiant est le code imprimé, sauf « SM1+ » (SM1p) et « 30th C » (M6a)
const codeImprime = s => !PKM || !s ? '' : s.reg === 'en' ? CODES_INT[s.id] || '' : s.id === 'M6a' ? '30th C' : setCode(s).replace(/^(SM\d)p$/, '$1+');
// L'autre code des sets internationaux récents, celui des listes de collectionneurs : « me4 », « sv3.5 »
const codeCourt = s => PKM && s && s.reg === 'en' && /^(sv|me)\d/.test(s.id) ? s.id.replace(/^(sv|me)0/, '$1') : '';
// Les deux, pour une page de set : « CRI · me4 »
const codesSet = s => [codeImprime(s), codeCourt(s)].filter((x, i, l) => x && x !== setName(s) && l.indexOf(x) === i).join(' · ');
// Tout ce qu'on peut taper pour désigner le set par son code, en minuscules et sans espace
const codesTapes = s => (PKM && s ? [codeImprime(s), codeCourt(s), s.id] : []).filter(Boolean).map(x => x.toLowerCase().replace(/\s+/g, ''));
let CODES_IDX = null; // code tapé → sets (« sv3 » : deux sets, un international et un japonais)
function setsParCode(code) {
  if (!CODES_IDX || CODES_IDX.db !== DB) { const m = new Map(); for (const s of DB.sets) for (const k of new Set(codesTapes(s))) m.set(k, (m.get(k) || new Set()).add(s)); CODES_IDX = { db: DB, m }; }
  return CODES_IDX.m.get(code) || null;
}
// Les zéros imprimés avec le code : « 040/086 ». Promos et énergies : pas de total sur la carte (« SVP 134 »)
const SANS_TOTAL = new Set(['svp', 'sve', 'mep', 'mee']);
const numImprime = c => PKM && !c.x && c.set.reg === 'en' && SANS_TOTAL.has(c.set.id) ? String(c.num) : (!c.x && !c.nn && codeImprime(c.set) ? numLabel(c).replace(/^(\d{1,3})\/(\d+)$/, (_, a, b) => a.padStart(3, '0') + '/' + b.padStart(3, '0')) : numLabel(c));
// Le numéro tel qu'on le lit sur la carte : « CRI 040/086 ». Pour l'affichage seulement (les recherches chez les vendeurs gardent numLabel)
function numCode(c) {
  const k = !c.x && !c.nn && codeImprime(c.set), n = numImprime(c);
  return !k || setName(c.set) === k || /-P$/.test(k) || /^(BW|XY)$/.test(c.set.serie) || n.includes(k) ? n : k + ' ' + n;
}
// Au scan : les deux codes, celui de la carte puis, plus discret, celui des listes (« CRI 040/086 me4 »). Rend du HTML.
const numScan = c => esc(numCode(c)) + (!c.x && codeCourt(c.set) ? ` <span class="code-c">${codeCourt(c.set)}</span>` : '');
function setName(s, lang) { const n = s.name, gem = PKM && /^CBB(\d)C$/.exec(s.id); if (gem) return 'Gem Pack Vol. ' + gem[1]; // « Volume 7 » passait à la ligne (Jérémie, 25/12/2026), et les scellés écrivent déjà « Vol. »
  return (lang && n[lang]) || n[S.nameLang] || (UI === 'fr' ? n.fr || n.en : n.en || n.fr) || codeImprime(s) || (latin(n.ja) ? n.ja : '') || n.id || n.ja || Object.values(n)[0] || s.id; }
const year = s => (s.date || '').slice(0, 4);
// np : numéro tel qu'imprimé (« 286/SM-P », « No. 025 ») ; nn : carte sans numéro imprimé (promos japonaises CardCorpus, 04/12/2026)
const numLabel = c => c.x ? (c.att || '').slice(0, 28) : c.nn ? tr('Sans numéro') : c.np ? c.np : c.imp ? c.imp : c.num + (PKM && (c.tot || c.set.count) ? '/' + (c.tot || c.set.count) : '');
// Total imprimé à côté du numéro : celui du set, ou celui de la carte quand il change d'une carte à l'autre (Gem Pack chinois, « 0101/07 »)
// (« H1/H32 » : 32 ; « SWSH148 » : aucun)
const totN = c => c.imp ? (/\/\D*0*(\d+)$/.exec(c.imp) || ['', ''])[1] : String(c.tot || c.set.count || '').replace(/^0+(?=\d)/, '');
const ill = c => (c.i != null ? DB.ills[c.i] : '');
const excluded = () => new Set(S.excluded);
function visibleLangs(c) { const ex = excluded(); return c.langs.filter(l => !ex.has(l)); }
function isHidden(c) { if (!S.exclSearch || anyLang.has(c.key) || !S.excluded.length) return false; return c.langs.length > 0 && visibleLangs(c).length === 0; }
function langList(codes) { return codes.map(l => (LANG[l] || { name: l }).name.toLowerCase()); }
// Noms de langues dans la langue de l'appli (minuscules en français, espagnol, italien ; majuscule en anglais et allemand)
function langNames(codes) { return codes.map(l => { const t = tr((LANG[l] || { name: l }).name); return /^(fr|es|it)$/.test(UI) ? t.toLowerCase() : t; }); }
function joinFr(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1]; }
