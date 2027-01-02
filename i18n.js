'use strict';
/* Traduction de l'interface.
   Le texte de l'appli est écrit en français dans app/ et les autres fichiers. Ce fichier le traduit à l'affichage, avec les
   dictionnaires i18n/<langue>.json (clé = texte français, valeur = traduction).
   Les nombres et les prix sont remplacés par {#} dans les clés, puis remis à leur place dans la traduction. */
// Appli du téléphone, si adresses.js n'est pas arrivé (réseau coupé au mauvais moment) : les adresses restent en français, l'appli marche
window.ADR = window.ADR || { get hash() { return location.hash; }, set hash(h) { location.hash = h; }, fr: String, en: String };
const UI_LANGS = { en: 'English', fr: 'Français', de: 'Deutsch', es: 'Español', it: 'Italiano' };
const LOCALES = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE', es: 'es-ES', it: 'it-IT' };
function pickUiLang() {
  try { const s = JSON.parse(localStorage.getItem('callit.v1.settings') || '{}'); if (s.ui && UI_LANGS[s.ui]) return s.ui; } catch (e) { /* stockage indisponible */ }
  const lien = /^#\/(?:centrage|defauts)\?lien=.*&lang=([a-z]{2})/.exec(ADR.hash); if (lien && UI_LANGS[lien[1]]) return lien[1]; // venu de la page d'un lien : la même langue
  const pref = (navigator.languages || [navigator.language || 'en']).map(x => String(x).slice(0, 2).toLowerCase()).find(x => UI_LANGS[x]);
  return pref || 'en';
}
const UI = pickUiLang();
const LOCALE = LOCALES[UI];
// Lien de l'appli à partager : « ?l= » met l'aperçu (Facebook, WhatsApp…) dans la langue de celui qui partage ; sans lui, il est
// en anglais. Celui qui l'ouvre garde l'appli dans sa langue à lui (APERCU dans cloudflare/worker.js).
const lienLangue = url => { try { const u = new URL(url); u.searchParams.set('l', UI); return ADR.en(u.href); } catch (e) { return url; } };
const DEUXP = UI === 'fr' ? ' : ' : ': '; // l'espace avant les deux-points n'existe qu'en français
document.documentElement.lang = UI;
// « 1er décembre » : le navigateur écrit « 1 décembre » (31/12/2026). Une seule règle, pour toutes les dates en toutes lettres de l'appli
if (UI === 'fr') { const dit = Date.prototype.toLocaleDateString; Date.prototype.toLocaleDateString = function (l, o) { const t = dit.call(this, l, o); return o && o.month === 'long' && /^fr/.test(l) ? t.replace(/(^|\s)1 (?=\D)/, (_, a) => a + '1er ') : t; }; }
let I18N = null, I18N_SUB = [], I18N_SUB_PT = [];
const i18nCache = new Map();
// Montants avec leur monnaie : € $ £ ¥, et depuis le 24/12/2026 les francs suisses, couronnes, zlotys, forints et lei (« 9 envies · environ 1 270 CHF »
// restait en français dans les autres langues)
const NUM_RE = /[-+−]?(?:(?:[€$£¥]|CHF|N?[Kk]r|zł|Kč|Ft|lei)\s?)?\d(?:[\d   .,']*\d)?(?:\s?(?:[€$£¥%]|(?:CHF|N?[Kk]r|zł|Kč|Ft|lei)(?![A-Za-zÀ-ÿ])))?/g;
const i18nKey = t => t.replace(NUM_RE, '{#}');
const WORD_CH = /[0-9A-Za-zÀ-ÿ]/;
const I18N_PT = /(^·\s+|\s+·\s+|\s+·$)/; // « · » avec une espace : jamais le point collé dans un mot
// Noms de cartes qui sont aussi des mots de l'appli : jamais traduits à l'affichage, sinon la carte changeait de nom (« Blanche »
// devenait « White », « Rose » « Pink », Violet de One Piece « Purple »). L'écran qui s'en sert comme étiquette passe par F() (24/12/2026)
const I18N_NOMS = new Set(['Blanche', 'Rose', 'Violet', 'Gris', 'Belle', 'Matière', 'Terracotta']);
// Zéro : au singulier en français (« 0 carte »), au pluriel dans les quatre autres langues (« 0 cards », « 0 Karten »)
const cleZero = (k, n) => { if (String(n) !== '0') return k; const p = k.replace(/^(\{[0#]\} [a-zà-ÿ]+)(?=[ ,.:]|$)/, '$1s'); return I18N[p] != null ? p : k; };

// Dictionnaire déjà demandé par demarrage.js (dès le début du chargement de la page) : on reprend ce téléchargement
const i18nPre = window.CALLIT_PRE && window.CALLIT_PRE.ui === UI && window.CALLIT_PRE.i18n;
const i18nReady = UI === 'fr' ? Promise.resolve() : (i18nPre || fetch('i18n/' + UI + '.json').then(r => r.ok ? r.json() : {})).then(d => {
  I18N = d || {};
  // Remplacement de morceaux de phrase (pour les textes qui contiennent un nom de carte ou de set)
  I18N_SUB = Object.keys(d).filter(k => k.length >= 8 && / /.test(k) && !k.includes('{#}')).sort((a, b) => b.length - a.length);
  I18N_SUB_PT = I18N_SUB.filter(k => k.includes(' · '));
  i18nCache.clear();
}).catch(() => { I18N = {}; });

function tr(text) {
  if (!I18N || !text) return text;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text); const core = m[2];
  if (!core || !/[A-Za-zÀ-ÿ]/.test(core) || I18N_NOMS.has(core)) return text;
  if (i18nCache.has(core)) return m[1] + i18nCache.get(core) + m[3];
  // Déjà traduit (24/12/2026) : en italien « 43 cartes » donne « 43 carte », qui est aussi du français au singulier et repassait
  // en « 43 carta ». Un nombre au-dessus de 1 devant « carte » ne peut pas être du français : on n'y touche plus, seule la suite
  // de la phrase se traduit (« 3556 carte. CallIt! n'est affilié… »).
  if (UI === 'it') { const m2 = /^([\d.\s   ]+) carte(?![a-zà-ÿ])/.exec(core); if (m2 && +m2[1].replace(/\D/g, '') > 1) return m[1] + m2[0] + tr(core.slice(m2[0].length)) + m[3]; }
  let out = I18N[core];
  if (out == null) {
    const nums = core.match(NUM_RE);
    if (nums) { const v = I18N[cleZero(i18nKey(core), nums[0])]; if (v != null) { let k = 0; out = v.replace(/\{#\}/g, () => nums[k++] || ''); } }
  }
  // Morceaux collés par « · » (« Coffrets · 2026 », « 053 · Commune », « sans cote · Jungle ») : chacun se traduit seul. Avant le
  // 24/12/2026, un mot seul (« Coffrets », « Commune ») y restait en français : seuls les groupes de mots étaient remplacés
  if (out == null && I18N_PT.test(core) && !I18N_SUB_PT.some(k => core.includes(k))) {
    const v = core.split(I18N_PT).map((x, i) => (i % 2 ? x : tr(x))).join('');
    if (v !== core) out = v;
  }
  if (out == null) {
    let s = core, hit = false;
    // Morceau de phrase remplacé seulement s'il forme des mots entiers (« sur 30 j » ne doit pas toucher « sur 30 jours »)
    for (const k of I18N_SUB) {
      if (!s.includes(k)) continue;
      let i = 0, o = '';
      for (let j = s.indexOf(k); j >= 0; j = s.indexOf(k, i)) {
        const ok = !(WORD_CH.test(s[j - 1] || '') && WORD_CH.test(k[0])) && !(WORD_CH.test(s[j + k.length] || '') && WORD_CH.test(k[k.length - 1]));
        o += s.slice(i, j) + (ok ? I18N[k] : k); i = j + k.length; if (ok) hit = true;
      }
      s = o + s.slice(i);
    }
    out = hit ? s : core;
  }
  if (i18nCache.size > 5000) i18nCache.clear();
  i18nCache.set(core, out);
  return m[1] + out + m[3];
}

// Phrase avec des morceaux variables : F('Sortie le {0} dans {1}.', date, set). La clé du dictionnaire garde les {0}, {1}…
function F(key, ...args) {
  const v = (I18N && I18N[cleZero(key, args[0])]) || key;
  return v.replace(/\{(\d)\}/g, (m, i) => args[+i] == null ? '' : args[+i]);
}
// Un nom écrit par la personne (classeur, dossier, deck, proche) ne se traduit jamais : « Le classeur de Léo » devenait « The binder de Léo »
// (02/01/2027). Un nom seul : data-noi18n sur son élément. Une phrase déjà traduite qui en contient un : sansTr(F('… {0}', nom)).
const sansTr = t => { const s = String(t == null ? '' : t).trim(); if (I18N && s) i18nCache.set(s, s); return t; };
// « Annuler » qui défait le dernier geste : « Undo », « Rückgängig »… et non « Cancel » (en français, le même mot sert aux deux)
const motDefaire = () => (UI === 'fr' ? 'Annuler' : F('Annuler l’ajout'));
// Liste lisible dans la langue de l'appli : « a, b et c » / « a, b and c »
function andList(xs) {
  try { return new Intl.ListFormat(LOCALE, { style: 'long', type: 'conjunction' }).format(xs.map(String)); } catch (e) { return xs.join(', '); }
}

const I18N_ATTRS = ['placeholder', 'aria-label', 'title'];
function i18nApply(root) {
  if (!I18N || !root) return;
  if (root.nodeType === 3) { const v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => { const p = n.parentNode; return p && (p.closest('script,style,textarea,[data-noi18n]')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const n of nodes) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
  const els = root.querySelectorAll ? [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')] : [];
  for (const el of els) for (const a of I18N_ATTRS) { const v0 = el.getAttribute && el.getAttribute(a); if (v0) { const v = tr(v0); if (v !== v0) el.setAttribute(a, v); } }
}
/* Marque (règle du 29/11/2026) : dans « CallIt! », le « It! » est toujours en vert CallIt!, partout où le nom
   s'affiche en texte. Plutôt que de retoucher chaque phrase (et de casser les traductions, qui cherchent la phrase entière),
   on habille le texte affiché, après la traduction : « Call » + <span class="it">It!</span>.
   Pas touché : champs de saisie, listes déroulantes, dessins (svg, canvas, images partagées) et textes posés sur un fond vert
   (bouton principal), où le vert disparaîtrait. Sur un bloc inversé (texte clair en mode clair, foncé en mode sombre),
   le vert de l'autre mode est pris (.it-inv) pour rester lisible. */
const BRAND_RE = /CallIt!/;
const lum = c => { const m = String(c).match(/[\d.]+/g); if (!m || m.length < 3) return null; const [r, g, b] = m.map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
function brandGreenBg(el) {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    const bg = getComputedStyle(e).backgroundColor, m = String(bg).match(/[\d.]+/g);
    if (!m || (m.length > 3 && +m[3] < 0.5)) continue;
    const [r, g, b] = m.map(Number); return g > r + 40 && g > b + 20;
  }
  return false;
}
function brandApply(root) {
  if (!root) return;
  const el = root.nodeType === 3 ? root.parentElement : root;
  if (!el || el.nodeType !== 1 || !BRAND_RE.test(el.textContent || '')) return;
  const nodes = [];
  if (root.nodeType === 3) { if (BRAND_RE.test(root.nodeValue)) nodes.push(root); }
  else { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => BRAND_RE.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }); while (w.nextNode()) nodes.push(w.currentNode); }
  const bodyL = lum(getComputedStyle(document.body).color);
  for (const n of nodes) {
    const p = n.parentElement;
    if (!p || p.closest('script,style,textarea,title,option,select,svg,noscript,.it,.call,[contenteditable]') || brandGreenBg(p)) continue;
    const L = lum(getComputedStyle(p).color), inv = L != null && bodyL != null && (L > 0.5) !== (bodyL > 0.5);
    // « Call » en noir gras (blanc en mode sombre), jamais gris, même dans une petite phrase grise (30/11/2026)
    const parts = n.nodeValue.split(/(Call)(?=It!)|(?<=Call)(It!)/).filter(t => t != null), frag = document.createDocumentFragment();
    // « Call » et « It! » dans une même enveloppe : dans un bouton (flex + gap), les deux moitiés restent collées
    let marque = null;
    for (const t of parts) {
      if (t === 'Call') { marque = document.createElement('span'); marque.className = 'marque'; const s = document.createElement('span'); s.className = inv ? 'call call-inv' : 'call'; s.textContent = t; marque.appendChild(s); frag.appendChild(marque); }
      else if (t === 'It!') { const s = document.createElement('span'); s.className = inv ? 'it it-inv' : 'it'; s.textContent = t; (marque || frag).appendChild(s); marque = null; }
      else if (t) { frag.appendChild(document.createTextNode(t)); marque = null; }
    }
    n.parentNode.replaceChild(frag, n);
  }
}
i18nReady.then(() => {
  const go = () => {
    const apply = n => { if (UI !== 'fr') i18nApply(n); brandApply(n); };
    apply(document.body);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.isConnected) apply(n); }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
});
