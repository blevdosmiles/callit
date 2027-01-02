/* CallIt! · Scan, 1 : lire le texte d'une photo (attaques, langue, nom). */
'use strict';

/* ---------- Scanner une carte : photo → lecture du texte (OCR, dans le téléphone) → cartes candidates ---------- */
let scanState = null; // { status: 'lecture'|'fini'|'erreur', progress, text, results, nums, sure, langs }
const scanInput = () => `<input type="file" accept="image/*" capture="environment" id="scanfile" hidden>`;
// Avec un mot (« Scanner ») là où l'icône seule ne dit pas à quoi elle sert
const scanBtn = (cls = 'iconbtn', label = '') => `<label class="${cls}" for="scanfile" role="button" aria-label="Scanner une carte avec l’appareil photo" title="Scanner une carte">${icon('camera', label ? 18 : 20)}${label ? ' <span>' + esc(label) + '</span>' : ''}</label>${scanInput()}`;
let ocrWorker = null;
function loadScript(src) { return new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
// Android déplie les fichiers .gz en fabriquant l'appli : eng.traineddata.gz y devient eng.traineddata. Le lecteur de texte cherchait le .gz et n'y démarrait jamais (02/01/2027)
const OCR_GZ = !(NATIF && window.Capacitor.getPlatform() === 'android');
async function getOcr() {
  if (ocrWorker) return ocrWorker;
  if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
  const base = new URL('vendor/ocr/', location.href).href;
  ocrWorker = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: OCR_GZ });
  return ocrWorker;
}
/* Plusieurs lecteurs de texte à la fois (31/12/2026 : « comment c'est possible que le nom, l'image et le numéro ne soient
   pas vérifiés en 3 secondes ? »). Une carte demande souvent 5 à 10 petites lectures ; à la file sur un seul lecteur, elles
   prenaient 5 à 10 s sur téléphone. Deux ou trois lecteurs se les partagent, selon l'appareil ; les suivants ne sont utilisés
   qu'une fois prêts. */
const LECTEURS = [], ATTENTE = [];
const lecteursMax = () => { const n = navigator.hardwareConcurrency || 2, m = navigator.deviceMemory; return n < 4 || (m && m < 3) ? 1 : n >= 6 && m >= 4 ? 3 : 2; };
let lecteursP = null;
function lecteurs() {
  return lecteursP || (lecteursP = getOcr().then(w => {
    LECTEURS.push({ w });
    const base = new URL('vendor/ocr/', location.href).href;
    (async () => { while (LECTEURS.length < lecteursMax()) { LECTEURS.push({ w: await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: OCR_GZ }) }); lireSuivant(); } })().catch(() => { /* un seul lecteur suffit */ });
  }).catch(e => { lecteursP = null; throw e; }));
}
// Une lecture à la fois par lecteur : réglage, lecture, réglage remis (le réglage et l'image n'arrivent au lecteur que l'un après l'autre)
const LIT = new WeakMap();
const litUne = (w, img, psm, wl) => {
  const p = (LIT.get(w) || Promise.resolve()).catch(() => {}).then(async () => {
    await w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: wl || '' });
    try { return (await w.recognize(img)).data.text || ''; } finally { await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' }).catch(() => {}); }
  });
  LIT.set(w, p); return p;
};
function lireSuivant() {
  while (ATTENTE.length) {
    const l = LECTEURS.find(x => !x.pris); if (!l) return;
    const t = ATTENTE.shift(); if (!t.utile()) { t.ok(''); continue; }
    l.pris = true; litUne(l.w, t.img, t.psm, t.wl).then(t.ok, t.ko).finally(() => { l.pris = false; lireSuivant(); });
  }
}
/* lire(image, réglage, signes permis, utile) → le texte. worker : un lecteur à part (« Scanner mon album »), une lecture à la
   fois. utile() faux quand son tour vient (carte déjà trouvée, scan fermé) : la lecture n'est pas faite. */
async function lecteurDe(worker) {
  if (worker) { const w = await worker(), f = (img, psm, wl) => litUne(w, img, psm, wl); f.n = 1; return f; }
  await lecteurs();
  // L'image est mise en octets avant : sinon le lecteur attend, pour l'avoir, que l'écran ait fini ses autres calculs
  const f = async (img, psm, wl, utile, devant) => { // devant : passe avant les lectures qui attendent
    const b = img && img.toBlob ? await new Promise(ok => img.toBlob(ok, 'image/png')) : null, x = b ? new Uint8Array(await b.arrayBuffer()) : img;
    return new Promise((ok, ko) => { ATTENTE[devant ? 'unshift' : 'push']({ img: x, psm, wl, ok, ko, utile: utile || (() => true) }); lireSuivant(); });
  };
  f.n = LECTEURS.length; return f;
}
/* desQuePrete : voir() est appelé dès qu'une lecture finit, sans attendre les précédentes. Sinon : lectures prises dans l'ordre du tableau, mais les suivantes partent d'avance sur les lecteurs libres : même
   résultat qu'à la file, plus vite. faire(i) lance la lecture i ; voir(texte, i) rend vrai pour s'arrêter ; encore(i) faux : fin. */
async function lireEnOrdre(nb, avance, faire, voir, encore, desQuePrete) {
  if (desQuePrete) {
    let n = 0, fini = false; const utile = () => !fini;
    const file = async () => { while (!fini && n < nb && (!encore || encore(n))) { const i = n++, t = await faire(i, utile); if (!fini && await voir(t, i)) fini = true; } };
    const arret = new Promise(ok => { const xs = Array.from({ length: Math.min(avance, nb) }, async () => { await file(); if (fini) ok(); }); Promise.all(xs).then(ok, ok); });
    return arret;
  }
  const P = [], st = { fini: false }; let i = 0;
  try {
    for (; i < nb; i++) {
      while (P.length < nb && P.length < i + avance && (!encore || encore(P.length))) { const p = Promise.resolve(faire(P.length, () => !st.fini)); p.catch(() => {}); P.push(p); }
      if (i >= P.length) return;
      if (await voir(await P[i], i)) return;
    }
  } finally { st.fini = true; }
}
// Le scan en cours quand cette lecture commence : fini ou fermé, il n'y a plus rien à lire
const scanVivant = () => { const r = scanState; return !r || r.status !== 'lecture' ? () => true : () => scanState === r; };
/* Cartes japonaises. Le premier lecteur ne connaît que l'alphabet latin : sur une carte japonaise il lit le numéro (025/165),
   parfois le code du set (SV2a), jamais le nom. Un 2e lecteur, japonais (données jpn 4.0.0_best_int, 2 Mo), lit le nom ; il n'est
   chargé que si la 1re lecture ne suffit pas, puis il reste sur l'appareil. Il lit aussi les noms des cartes chinoises en kanji. */
let ocrJaP = null;
const getOcrJa = () => ocrJaP || (ocrJaP = (async () => {
  if (!window.Tesseract) await loadScript('vendor/ocr/tesseract.min.js');
  const base = new URL('vendor/ocr/', location.href).href;
  return Tesseract.createWorker('jpn', 1, { workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang', gzip: OCR_GZ });
})().catch(e => { ocrJaP = null; throw e; }));
// Nom japonais réduit à ce que la lecture distingue bien : sans espaces ni lettres latines (ex, V, VMAX), hiragana écrits en katakana,
// sans ゛ ni ゜ (バ, パ et ハ comptent pareil), petits signes en grand (ィ = イ), et les signes que la lecture confond (ー/一, ロ/口, カ/力…).
const JA_MAP = { 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ', 'ヵ': 'カ', 'ヶ': 'ケ',
  '一': 'ー', '-': 'ー', '‐': 'ー', '−': 'ー', '─': 'ー', '━': 'ー', '~': 'ー', '〜': 'ー', '口': 'ロ', '力': 'カ', '工': 'エ', '夕': 'タ', '二': 'ニ', '八': 'ハ', '卜': 'ト', '千': 'チ', '才': 'オ', '三': 'ミ', '匕': 'ヒ' };
function jaSkel(s) {
  let o = '';
  for (let ch of String(s || '').normalize('NFKC').normalize('NFD')) {
    const u = ch.charCodeAt(0);
    if (u === 0x3099 || u === 0x309a) continue;
    if (u >= 0x3041 && u <= 0x3096) ch = String.fromCharCode(u + 0x60);
    ch = JA_MAP[ch] || ch;
    if (/[\u30a1-\u30fa\u30fc\u3400-\u9fff\uf900-\ufaff]/.test(ch)) o += ch;
  }
  return o;
}
// Noms d'une carte en japonais ou en chinois, réduits ; aussi sans la précision entre parenthèses (« 博士の研究（オーリム博士） »)
const JA_NAMES = new Map();
function jaNames(c) {
  let v = JA_NAMES.get(c); if (v) return v; v = [];
  for (const l of ['ja', 'zh-tw', 'zh-cn']) {
    const n = c.n && c.n[l]; if (!n) continue;
    for (const k of new Set([jaSkel(n), jaSkel(n.split(/[（(]/)[0])])) if (k.length >= 3) v.push([l, k]);
  }
  JA_NAMES.set(c, v); return v;
}
// Plus petit nombre de signes à changer pour retrouver p quelque part dans t (0 : p est lu tel quel)
function subDist(p, t) {
  const m = p.length; let prev = new Array(m + 1), cur = new Array(m + 1), best = m;
  for (let i = 0; i <= m; i++) prev[i] = i;
  for (let j = 1; j <= t.length; j++) {
    cur[0] = 0; const tj = t[j - 1];
    for (let i = 1; i <= m; i++) cur[i] = Math.min(prev[i] + 1, cur[i - 1] + 1, prev[i - 1] + (p[i - 1] === tj ? 0 : 1));
    if (cur[m] < best) { best = cur[m]; if (!best) return 0; }
    const x = prev; prev = cur; cur = x;
  }
  return best;
}
// Nom de la carte lu dans T (texte japonais réduit) : { l: langue, k: nom réduit, d: signes mal lus }. Quand le numéro de la carte
// a été lu (withNum), un signe mal lu est toléré à partir de 4 signes, deux à partir de 7 ; sans numéro, à partir de 5 et de 8.
// Un nom de 3 signes doit toujours être lu exactement.
function jaHit(c, T, TS, withNum) {
  let best = null;
  for (const [l, k] of jaNames(c)) {
    const max = withNum ? (k.length >= 7 ? 2 : k.length >= 4 ? 1 : 0) : (k.length >= 8 ? 2 : k.length >= 5 ? 1 : 0);
    let d = T.includes(k) ? 0 : 99;
    if (d && max) { let miss = 0; for (const ch of k) if (!TS.has(ch)) miss++; if (miss <= max) d = subDist(k, T); }
    if (d <= max && (!best || d < best.d || (d === best.d && k.length > best.k.length))) best = { l, k, d };
  }
  return best;
}
function prepImage(file) {
  return new Promise((ok, ko) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
      g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(img.src); ok(cv);
    }; img.onerror = ko; img.src = URL.createObjectURL(file);
  });
}
// Associe le texte lu aux cartes : numéro « 65/82 » d'abord, puis le nom (toutes langues).
// ja : ce que le lecteur japonais a lu (2e lecture), pour les noms en japonais ou en chinois.
/* Noms des attaques et des talents des cartes Pokémon, dans toutes les langues (data/attaques-pkm.json, fait par
   outils/attaques_pkm.py) : chargés à l'ouverture d'un écran de scan Pokémon. Sur une photo floue, le nom d'une attaque lu
   désigne souvent la carte même quand son nom est mal lu (Sabrina's Gengar tenue en main, 4/12/2026). */
let ATTAQUES = null, attaquesP = null;
function chargerAttaques() {
  if (GAME !== 'pkm') return Promise.resolve(null);
  if (!attaquesP) attaquesP = fetch('data/attaques-pkm.json').then(r => r.ok ? r.json() : null).then(d => {
    // « @fr,it » en tête : les langues où ce nom est imprimé (voir langueAttaques)
    if (d) ATTAQUES = Object.entries(d).map(([n, k]) => { const ks = k.split(' '), lg = ks[0] && ks[0][0] === '@' ? ks.shift().slice(1).split(',') : []; return [' ' + n.replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ', [...new Set(ks)].map(x => BYKEY.get(x)).filter(Boolean), lg]; }).filter(x => x[1].length && x[0].length >= 7); // 5 lettres au moins (noms japonais écartés)
    return ATTAQUES;
  }).catch(() => { attaquesP = null; return null; });
  return attaquesP;
}
// Un nom d'attaque ou de talent de cette carte lu sur la photo (« Psychic », « Steam Blast » : noms imprimés en lettres latines)
function attaqueLue(c, text) {
  if (!ATTAQUES || !c) return false;
  const tw = ' ' + norm(text || '').replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ';
  return ATTAQUES.some(([n, cs]) => cs.includes(c) && tw.includes(n));
}
/* Langue de la carte d'après ses attaques et talents lus sur la photo (07/12/2026 : « tu dois lire les attaques pour
   identifier la langue »). cs : la carte et ses éditions au même dessin. Rend les langues des noms lus qui sont ceux de ces cartes
   (ex. ['it'] pour « Annulla ») ; plusieurs langues quand le nom s'écrit pareil (« Psychic » en anglais et en allemand). */
function langueAttaques(cs, text) {
  if (!ATTAQUES || !cs || !cs.length || !text) return [];
  const tw = ' ' + norm(text).replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ', vus = [];
  // Nom lu à une lettre près (18/12/2026 : « Pistoia ad Acqua » pour « Pistola ad Acqua » sur une carte brillante) : seulement
  // pour les noms d'au moins 9 signes de CETTE carte, donc sans risque de tomber sur le nom d'une autre.
  const presque = n => { if (n.length < 11) return false; for (let i = 0; i + n.length <= tw.length; i++) { let e = 0; for (let j = 0; j < n.length && e < 2; j++) if (tw[i + j] !== n[j]) e++; if (e < 2) return true; } return false; };
  for (const [n, xs, lg] of ATTAQUES) if (lg.length && cs.some(c => xs.includes(c)) && (tw.includes(n) || presque(n))) vus.push(lg);
  if (!vus.length) return [];
  // la langue que le plus de noms lus désignent (un nom commun à deux langues compte pour les deux)
  const n = {}; for (const lg of vus) for (const l of lg) n[l] = (n[l] || 0) + 1;
  const max = Math.max(...Object.values(n));
  return Object.keys(n).filter(l => n[l] === max);
}
// Mots imprimés sur toutes les cartes d'une langue (faiblesse, retraite…), lus sans accents
const LANG_MOTS = { en: /\b(weakness|retreat)\b/, fr: /\b(faiblesse|retraite|pouvoir pokemon)\b/, de: /(schwache|ruckzug|riickzug)/, it: /\b(debolezza|ritirata|potere pokemon)\b/, es: /\b(debilidad|retirada)\b/, pt: /\b(fraqueza|recuo)\b/ };
/* Langue de cet exemplaire d'après le texte lu : ses attaques et talents d'abord (« Destructive Roar » → anglais, « Annulla » →
   italien), puis les mots de toutes les cartes. '' si le texte ne permet pas de trancher (07/12/2026). */
// Mots courants du texte des attaques, propres à chaque langue (lus sans accents) : ils départagent quand un nom d'attaque
// s'écrit pareil dans deux langues (« Attacco Rapido » en italien et en portugais) ou qu'aucun nom n'est lu (18/12/2026).
const LANG_COURANTS = { en: /\b(damage|this attack|flip a coin|your opponent|heads|tails|pokemon power|asleep|bench)\b/g, fr: /\b(degats|cette attaque|lancez|votre adversaire|face|pile|pouvoir pokemon|endormi|banc)\b/g, de: /\b(schaden|diese attacke|wirf eine|dein gegner|kopf|zahl|schlaft|bank)\b/g,
  it: /\b(danni|questo attacco|infligge|lancia una|il tuo|lunghezza|croce|potere pokemon|essere usato|avversario|addormentato|panchina)\b/g, es: /\b(puntos de dano|este ataque|lanza una|tu rival|longitud|cruz|poder pokemon|dormido|banca)\b/g, pt: /\b(pontos de dano|este ataque causa|jogue uma|seu oponente|comprimento|coroa|poder pokemon|adormecido|banco)\b/g };
function langueCourante(t, langs) {
  const n = langs.map(l => [l, LANG_COURANTS[l] ? new Set(t.match(LANG_COURANTS[l]) || []).size : 0]).sort((a, b) => b[1] - a[1]);
  return n[0] && n[0][1] >= 2 && (!n[1] || n[0][1] >= n[1][1] + 2) ? n[0][0] : '';
}
/* Langue du texte lui-même, sans regarder la base (22/12/2026 : « tu peux juste reconnaître la langue du texte non ? ») :
   mots propres à une langue, reconnus même collés (« questolattacco ») ; deux au moins, et deux de plus que toute autre langue. */
const MOTS_TEXTE = {
  en: /(opponent|damage|attached|shuffle|benched|weakness|retreat|discard|this attack|flip a coin|pokemon power|evolves from)/g,
  fr: /(adversaire|attaque|degats|attachee|melange|cette carte|faiblesse|retraite|defausse|lancez|pouvoir pokemon|endormi)/g,
  de: /(gegner|schaden|angelegt|attacke|dieses|mische|fahigkeit|deines|schwache|ruckzug|munze)/g,
  it: /(assegnat|questo|avversari|panchina|infligge|attacco|rimischia|mazzo|moneta|difensore|debolezza|ritirata|lunghezza|potere pokemon|addormentat)/g,
  es: /(puntos de|tu rival|lanza una|moneda|este ataque|descarta|debilidad|longitud|tu turno|tus pokemon)/g,
  pt: /(pontos de|oponente|esse ataque|este ataque causa|jogue uma|habilidade|fraqueza|recuo|comprimento|voce|seus pokemon)/g };
/* Tournures des cartes Dresseur (26/12/2026) : elles n'ont ni faiblesse, ni retraite, ni attaque, donc aucun des mots ci-dessus.
   Un « Tarragon » italien, au même nom en anglais, passait pour anglais. Seulement des tournures propres à une langue. */
const MOTS_DRESSEUR = {
  en: /(your (?:hand|turn|deck|bench|opponent)|you may (?:play|use)|\bdraw (?:a|\d|cards)|\breveal|\bsearch your|put (?:it|them) into|supporter card|\bchoose)/g,
  fr: /(votre (?:main|tour|deck|banc|adversaire|pile)|vous (?:pouvez|ne pouvez)|\bpiochez|\bcherchez|\bchoisissez|\bmontrez|\bajoutez|une seule carte|carte supporter)/g,
  de: /(deine[rnm]? (?:hand|deck|bank|zug)|du (?:darfst|kannst)|\bziehe?\b|\bdurchsuche|\bwahle|\bzeige|deinem zug|auf die hand|unterstutzerkarte|ablagestapel)/g,
  it: /(carte che hai|hai in mano|\bprendi\b|\bpesca (?:una|due|tre|\d|carte|fino)|\bfino a\b|una sola carta|(?:il )?tuo turno|\bscegli|\bmostra(?:lo|la|le|li|te)|alle carte|carta aiuto|\bscarta(?:re|ne)?\b|pila degli scarti|\bcerca nel)/g,
  es: /(\btu (?:mano|baraja|banca|pila)|solo puedes|\bpuedes (?:jugar|usar)|\bbaraja|\broba (?:una|\d|cartas|hasta)|\bbusca en|\bensena(?:lo|la|los|las)|\belige|carta de partidario|\bhasta \d)/g,
  pt: /(\bsua mao|\bseu (?:baralho|turno|banco)|voce (?:pode|so)|\bbaralho|\bcompre\b|\bprocure|\brevele|\bescolha|carta de apoiador|pilha de descarte|\bcoloque)/g };
function langueTexte(text) {
  const t = norm(text || '').replace(/\s+/g, ' '), n = Object.keys(MOTS_TEXTE).map(l => [l, new Set([...(t.match(MOTS_TEXTE[l]) || []), ...(t.match(MOTS_DRESSEUR[l]) || [])]).size]).sort((a, b) => b[1] - a[1]);
  return n[0][1] >= 2 && n[0][1] >= n[1][1] + 2 ? n[0][0] : '';
}
// Part des lettres de n retrouvées dans le meilleur passage de t (distance d'édition, début et fin libres dans t)
function ressemble(n, t) {
  let av = new Array(t.length + 1).fill(0);
  for (let i = 1; i <= n.length; i++) { const l = [i]; for (let j = 1; j <= t.length; j++) l[j] = Math.min(av[j] + 1, l[j - 1] + 1, av[j - 1] + (n[i - 1] === t[j - 1] ? 0 : 1)); av = l; }
  return 1 - Math.min(...av) / n.length;
}
// Une attaque de cette carte occidentale, en entier ou presque, dans le texte lu (« wsquarciolsonico » pour « Squarcio Sonico »)
function attaqueOuest(c, text) {
  const net = x => norm(x || '').replace(/[^a-z0-9]+/g, ' ').trim(), t = net(text);
  return !!ATTAQUES && !!t && ATTAQUES.some(([n, cs, lg]) => lg.length && cs.includes(c) && net(n).length >= 10 && ressemble(net(n), t) >= 0.85);
}
/* Code du set et langue lus en bas à gauche des cartes internationales récentes : « CRI FR 040/086 », « SVP EN 134 » (
   25/12/2026 : « dans le scan surtout »). La langue doit suivre le code : « PAR », « MEW » ou « PRE » seuls sont aussi des mots. */
let CODES_RE = null;
function codesLus(text) {
  if (!PKM || !text) return [];
  if (!CODES_RE) CODES_RE = new RegExp('(?:^|[^A-Z0-9])(' + [...new Set(Object.values(CODES_INT))].join('|') + ')[ .]?(EN|FR|DE|IT|ES|PT)(?![A-Z])[^A-Z0-9/]*(\\d{3}(?!\\d))?', 'g');
  return [...String(text).toUpperCase().matchAll(CODES_RE)].map(m => ({ code: m[1], l: m[2].toLowerCase(), num: m[3] ? m[3].replace(/^0+(?=\d)/, '') : '' }));
}
function langueLue(c, text) {
  if (!c || !text) return '';
  const imprimee = [...new Set(codesLus(text).filter(x => c.set.reg === 'en' && x.code === codeImprime(c.set)).map(x => x.l))];
  if (imprimee.length === 1) return imprimee[0]; // écrite à côté du code du set
  // La base n'a pas toutes les langues (Team Rocket sans l'italien) : une langue occidentale lue sur la carte passe devant
  const ecrite = PKM && c.set.reg === 'en' ? langueTexte(text) : '';
  if (ecrite && !c.langs.includes(ecrite)) return ecrite;
  const langs = c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja'];
  if (langs.length === 1) return langs[0];
  const t = norm(text), mots = langs.filter(l => LANG_MOTS[l] && LANG_MOTS[l].test(t));
  const atk = langueAttaques([c], text).filter(l => langs.includes(l));
  if (atk.length === 1) return atk[0];
  if (atk.length > 1) { const deux = atk.filter(l => mots.includes(l)); return deux.length === 1 ? deux[0] : langueCourante(t, atk); }
  return (mots.length === 1 ? mots[0] : mots.length ? langueCourante(t, mots) : langueCourante(t, langs)) || ecrite;
}
/* Le nom lu est juge de paix (25/12/2026 : « Tu peux pas suggérer des cartes avec des noms différents ») : le ou les noms
   lus dans le TITRE de la carte. Un titre se reconnaît à ses PV sur la même ligne (« Tarragon », « Chikorita 70 »), ou à sa place
   en haut du texte. « Évolue de Lépidonille » et les Pokémon cités dans la description ne sont pas le titre.
   Nom de Pokémon de 6 lettres ou plus : une lettre fausse tolérée, deux à partir de 9 (« Aarrablast » pour « Karrablast »), et
   seulement avec les PV à côté (« durante » n'est pas Fermite, « Durant » en anglais).
   Renvoie [{ n, dex, k }] (k : lettres fausses), vide si aucun nom n'est lu. Jeu Pokémon seulement. */
let NOMS = null; // { cartes, tous : nom → Set(n° du Pokédex, 0 = Dresseur), esp : [nom, dex] des Pokémon }
const nomPlat = x => norm(x || '').replace(/[^a-z0-9'-]+/g, ' ').trim();
function nomsIndex() {
  if (NOMS && NOMS.cartes === CARDS) return NOMS;
  const tous = new Map(), esp = new Map();
  for (const c of CARDS) {
    if (c.x) continue;
    for (const n of new Set(Object.values(c.n || {}).map(nomPlat))) {
      if (n.length < (c.dex ? 3 : 6) || !/[a-z]/.test(n) || (!c.dex && /energ/.test(n))) continue;
      if (!tous.has(n)) tous.set(n, new Set()); tous.get(n).add(c.dex || 0);
      if (c.dex && n.length >= 6 && !n.includes(' ')) esp.set(n, c.dex);
    }
  }
  return (NOMS = { cartes: CARDS, tous, esp: [...esp] });
}
// Une carte sans nom en lettres latines ni n° du Pokédex : son nom ne peut pas être comparé
const nomConnu = c => !!c.dex || Object.values(c.n || {}).some(n => /[a-z]{3}/.test(nomPlat(n)));
// Distance d'édition, arrêtée dès qu'elle dépasse max
function ecartMot(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let av = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const l = [i]; let mn = i; for (let j = 1; j <= b.length; j++) { l[j] = Math.min(av[j] + 1, l[j - 1] + 1, av[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (l[j] < mn) mn = l[j]; } if (mn > max) return max + 1; av = l; }
  return av[b.length];
}
const NOM_CITE = /^(da|dal|de|du|from|aus|von|desde|di)$/; // « si evolve da Scatterbug »
function nomsLus(text) {
  if (GAME !== 'pkm' || !text) return [];
  const { tous, esp } = nomsIndex(), lignes = norm(text).split('\n'), long = norm(text).length, exact = new Map(), flou = [];
  let pos = 0;
  for (const l0 of lignes) {
    const haut = pos <= Math.max(120, long * 0.3); pos += l0.length + 1;
    const mots = nomPlat(l0).split(' ').map(w => w.replace(/^['-]+|['-]+$/g, '')).filter(Boolean);
    for (let i = 0; i < mots.length; i++) {
      if (i && NOM_CITE.test(mots[i - 1])) continue;
      const pv = mots.slice(i + 1, i + 7).some(w => /^\d{2,3}[a-z0]?$/.test(w));
      if (!haut && !(pv && i <= 3)) continue;
      for (let k = Math.min(5, mots.length - i); k >= 1; k--) {
        const n = mots.slice(i, i + k).join(' '), d = tous.get(n);
        if (d) { if (!exact.has(n)) exact.set(n, d); i += k - 1; break; }
      }
      const w = mots[i];
      if (pv && i <= 3 && w.length >= 5) {
        for (const [n, d] of esp) { const max = n.length >= 9 ? 2 : 1, e = ecartMot(w, n, max); if (e <= max) flou.push({ n, dex: [d], k: e }); }
      }
    }
  }
  if (exact.size) return [...exact].map(([n, d]) => ({ n, dex: [...d], k: 0 }));
  const mn = Math.min(...flou.map(x => x.k)); return flou.filter(x => x.k === mn);
}
// La carte porte-t-elle un des noms lus ? (même Pokémon : « Chikorita » lu garde toutes les Germignon). true si on ne peut pas le savoir.
function nomVa(c, noms) {
  if (!noms || !noms.length || !c) return true;
  if (c.dex && noms.some(x => x.dex.includes(c.dex))) return true;
  const ns = Object.values(c.n || {}).map(nomPlat).filter(n => /[a-z]{3}/.test(n));
  if (!ns.length) return !c.dex;
  return ns.some(n => noms.some(x => (' ' + n + ' ').includes(' ' + x.n + ' ')));
}
