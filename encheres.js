/* CallIt! · Mes enchères : préparer un « Call it jusqu'à X » sur une enchère eBay.
   Étape 1 (disponible) : l'utilisateur colle le lien d'une enchère, note sa fin et VALIDE lui-même un montant maximum.
   CallIt! le prévient avant la fin (notification tant que CallIt! est ouvert, ou rappel dans son agenda) et ouvre l'annonce.
   Étape 2 (préparée) : placer l'enchère de dernière seconde via l'API officielle d'eBay (Buy Offer, accès sur dossier).
   Règles : jamais d'enchère sans validation de l'utilisateur, une validation PAR annonce, montant validé figé ;
   rien ne se connecte au compte eBay de l'utilisateur, aucun mot de passe. Tout reste sur l'appareil.
   Réutilise les fonctions de app/ (load, save, esc, money, userCur, backBtn, toast, F…) et inscrit son écran (ecran, app/morceaux.js). */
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
  const oublier = l => l.forEach(x => markDeleted('e:' + (itemId(x.url) || x.id), 'suivi')); // retirée ici : retirée du compte aussi
  addEventListener('callit:recu', () => { items = load('encheres', []).map(n => { const o = items.find(x => x.id === n.id); return o ? Object.assign(o, n) : n; }); }); // les mêmes objets : une mesure en cours y écrit encore
  const st = { edit: null }; // 13/12/2026 : liste vide = présentation + bouton, plus le formulaire brut à l'arrivée
  const route = () => ADR.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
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
  const parseNum = s => { const v = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return isNaN(v) ? null : v; };
  const pad2 = n => String(n).padStart(2, '0');
  function left(ms) {
    if (ms <= 0) return F('Terminée');
    const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    if (d) return F('{0} j {1} h', d, h);
    if (h) return F('{0} h {1} min', h, pad2(m));
    return F('{0} min {1} s', m, pad2(sec));
  }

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
    relire();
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
  /* État écrit dans le titre : les mêmes mots que ETATS_ECRITS (cloudflare/ebay.js), du pire au meilleur (« NM/LP » : LP). 31/12/2026, revue des
     parcours : un « DMG » ou un « HP » (heavily played) passait pour NM, au prix d'une carte neuve. « 120 HP », ce sont les points de vie. */
  const MOTS = r => new RegExp('(?:^|[^a-z0-9])(?:' + r + ')(?![a-z0-9])');
  const COND_RE = [['NM', MOTS('never[ -]*played|jamais[ -]*jouee?|mai[ -]*giocat[ao]|nie[ -]*gespielt|nunca[ -]*jugad[ao]')], ['PO', MOTS('poor|pauvre|damaged|dmg|abimee?|mauvais[ -]*etat|danneggiat[ao]|beschadigt|schlechter?[ -]*zustand|danad[ao]|mal[ -]*estado')],
    ['LP', MOTS('lp|light(?:ly)?[ -]*play(?:ed)?|mp|moderate(?:ly)?[ -]*play(?:ed)?|etat[ -]*correct')], ['PL', MOTS('heav(?:y|ily)[ -]*play(?:ed)?|hp|played|pl|jouee?|etat[ -]*moyen|giocat[ao]|bespielt|jugad[ao]')], ['EX', MOTS('tbe|tres[ -]*bon[ -]*etat|ottim[eo][ -]*(?:stato|condizioni)|sehr[ -]*gute[rnm]?[ -]*zustand|muy[ -]*buen[ -]*estado')],
    ['GD', MOTS('good|gd|vg|bon[ -]*etat|buono|buone[ -]*condizioni|gut|gute[rnm]?[ -]*zustand|bueno|buen[ -]*estado')], ['EX', MOTS('excellent|eccellente|exzellent|excelente')], ['NM', MOTS('nm|near[ -]*mint|neu(?:f|ve)|come[ -]*nuova|neuwertig|casi[ -]*nueva')], ['MT', MOTS('mint|mt')]];
  const etatDuTitre = t => { const x = t.replace(/\d\s?hp(?![a-z])|\bhp\s?\d+/g, ' '); return (COND_RE.find(([, re]) => re.test(x)) || [])[0] || ''; };
  /* Carte gradée (31/12/2026, revue des parcours) : sa note est lue dans le titre et son prix se compare aux annonces de la même note, jamais
     à la cote d'une carte sans note. Avant, une PSA 8 1re édition à 3 199 €, la moins chère d'eBay, s'affichait « 982 % au-dessus de la cote ». */
  const SOC_NOTE = '(psa|bgs|beckett|cgc|pca|sgc|ace|ccc|graad|(?:collect ?)?aura|tag)[\\s:#.-]*(?:(?:grading|gem|near|mint|mt|nm|ex|vg|good|pristine|perfect|grade|note)[\\s:#.-]+)*';
  const GRADED_RE = new RegExp('\\b' + SOC_NOTE + '\\d'), NOTE_RE = new RegExp('\\b' + SOC_NOTE + '(10|[1-9](?:[.,]5)?)(?!\\d|[.,]\\d|\\s*/)', 'g');
  /* Sans nom de société (« Note 9 », « gradée 9 », 02/01/2027) : elle passait pour une carte non gradée. Les mots seuls (note, nota, voto) à partir
     de 7 seulement : en allemand, « Note 2 » est un état donné par le vendeur. */
  const SEULE_RE = /\b(?:(?:gradee?s?|graded|gradat[ao]|gegradet|graduad[ao]|gradead[ao]|gradet)[\s:#.-]*(?:note[\s:#.-]*)?(10|[1-9](?:[.,]5)?)|(?:note|nota|voto)[\s:#.-]*(10|[7-9](?:[.,]5)?))(?!\d|[.,]\d|\s*\/(?!\s*10\b))/;
  const ditGradee = t => GRADED_RE.test(t) || SEULE_RE.test(t);
  const PAS_NOTEE = /\?|\b(possible|estime\w*|ready|candida\w*|potenti\w*|worthy|a grader|to grade|gradab\w*|da gradare)\b/; // « PSA 10 ? » : une carte sans note, le vendeur espère
  const PREM_RE = /\b(1st|first)[\s-]*ed|\b1[.°ªº]*\s*(re|ere|a|e)?\s*ed|edition[\s-]*1\b|\b1\.?\s*auflage|prima\s*edizione|primera\s*edici/; // comme PREMIERE (cloudflare/ebay.js)
  const SANS_RE = /shadow[\s-]*less|sans\s*ombre/; // comme SHADOWLESS (cloudflare/ebay.js)
  const premiere = (c, ref) => !!(c && (c.f & 2) && ref.un), edition = (un, sans) => un ? 1 : sans ? 2 : 0;
  // 1re édition ou Shadowless : Cardmarket range toutes les éditions ensemble, sa cote ne dit donc pas leur prix. Elles valent plus : l'alerte
  // « Prix très bas » vient dès 70 % de cette cote, au lieu de 40 %
  const aPart = (c, ref) => premiere(c, ref) || !!(c && ref.sans), seuilBas = (c, ref) => aPart(c, ref) ? 0.7 : 0.4;
  function noteDuTitre(t) { // { s: société, n: note } ; null si le titre en donne plusieurs, ou aucune
    const v = new Map(); for (const m of t.matchAll(NOTE_RE)) { const s = m[1] === 'beckett' ? 'BGS' : /aura/.test(m[1]) ? 'Collect Aura' : m[1].toUpperCase(), n = +m[2].replace(',', '.'); v.set(s + n, { s, n }); }
    if (!v.size) { const m = SEULE_RE.exec(t); return m ? { s: '', n: +(m[1] || m[2]).replace(',', '.') } : null; } // s vide : la société n'est pas dite
    return v.size === 1 ? [...v.values()][0] : null;
  }
  const pctMax = () => CallItMax.pct(); // null tant que la personne n'a rien choisi (mon-max.js)
  /* ---------- La carte dite par le titre (refait le 31/12/2026, revue des parcours, sur 577 vrais titres d'eBay) ----------
     Le numéro écrit passe d'abord, puis le nom, l'édition et la langue. Trois erreurs revenaient : un Pikachu japonais commun (024/098) pris pour
     une promo à 87 €, « Dracaufeu 4/102 30 ans » compté 296 €, le prix de l'original, et « Pikachu » sans numéro pris pour le plus cher de tous.
     ref.doute dit pourquoi une seule carte n'est pas sûre : la photo du vendeur tranche (charger), sinon l'utilisateur, et aucun verdict d'ici là. */
  const ASIE = /[\u0e00-\u0e7f\u1100-\u11ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; // « リザードンex » : lu en lettres latines, il n'en restait que « ex »
  const SUFFIXE = /^(?:vmax|vstar|v-union|break|lv x|legend|prime)$/, BANAL = /^(?:carte|carta|karte|map|foil|wizards(?: of the)?|of the coast|the collector)$/; // « Carte » est aussi le nom d'une carte (Impulsion Turbo 150/162), « Foil » celui d'une carte Magic à 34 €
  const QUALIF = [/\bmega\b/, /\b(?:dark|obscur|dunkle\w*|oscur[oa])\b/, /\b(?:shining|brillant\w*|schimmernd\w*)\b/, /\b(?:radiant|radieu\w*|strahlend\w*|lucente|resplandeciente)\b/]; // « Mega Absol ex » n'est pas « Absol ex »
  const LOT_RE = /\b([a-z]{4,})(?: [a-z]{1,5})? (?:&|\+|et|and|und|e|y) \1\b|\b(?:lots?|lotto|bundle|konvolut|triplette|playset|komplett|kompletes?)\b|\b[2-9]\d* ?packs?\b|(?:\b\d{3}\s+){2,}\d{3}\b|\b(?:complete|master|full) set\b|\bset complet\b|\b[2-9]x\b|\b(?:cartes|cards|karten|carte) \+ \d/;
  const HORS_JCC = /\b(?:topps|carddass|meiji|bandai|jumbo|oversized?|grand format|sticker|autocollant|panini|lorcana|yu ?gi ?oh|one piece|magic the gathering|mtg|dragon ball|digimon|naruto|star wars|riftbound|flesh and blood|gundam|weiss schwarz|union arena)\b/; // pour Pokémon : une « Elsa 207/204 » de Lorcana devenait un Archéomire à 1 €
  const ASIAT_RE = /\b(?:japan\w*|japon\w*|jap|jpn?|giapp\w*|korea\w*|coree\w*|coreana?|kor|chin(?:a|ese|ois|oise|esisch|o)|cinese|thai\w*|indones\w*|taiw\w*)\b|[\u{1f1ef}][\u{1f1f5}]/u;
  // Promos japonaises : « 020/M-P », « #272/S-P », « XY-P PROMO #68 »
  const PROMO_JA = /(?:^|\D)0*(\d{1,3})\s*\/\s*(s8a|[a-z]{1,3}t?)-?\s?p\b/, SERIE_JA = /\b(m|sv|sm|s|xy|bw|l|dpt|dp|pcg|adv)-p\b/;
  /* Rééditions d'une vieille carte, avec son ancien numéro : [les mots du titre, tous les sets de l'anniversaire, ceux des rééditions, l'année] */
  const ANNIV = [[/\b30[\s°º.ᵉ]*(?:e|eme|th|ans|jahre?|anni|anos|an+iv\w*|c)\b|\bme ?5[.,]5\b/, ['30th', '30th-c', 'M6a', 'MF'], ['30th-c'], '2026'],
    [/celebra|gran festa|\b25[\s°º.ᵉ]*(?:e|eme|th|ans|jahre?|anni|anos|an+iv\w*)\b/, ['cel25', 'cel25cc', 'S8a', 'S8a-P'], ['cel25cc', 'S8a-P'], '2021']];
  const REIMPR = /classic collection|collection classique|klassische (?:sammlung|kollektion)|coleccion clasica|collezione classica|\breprint|\breedition|\breimpres/;
  const nomEn = c => norm((c.n && (c.n.en || c.n.fr)) || '').replace(/[^a-z0-9]+/g, ' ').trim();
  const promoDe = c => /promo/i.test((c.set.name && c.set.name.en) || '') || /-P$/.test(c.set.id);
  const chiffre = c => String(c.numN).replace(/^\D+0*/, '');
  const loin = (a, b) => { const x = price(a), y = price(b); return x == null || y == null || Math.abs(x - y) > Math.max(2, 0.5 * Math.min(x, y)); }; // deux cartes possibles : le choix ne compte que si leurs cotes s'écartent, ou si l'une n'en a pas
  const nombres = t => new Set([...t.replace(/\b(?:hp|pv|kp|ps|no\.?|n°|psa|pca|cgc|bgs|sgc|sgs|sfg|ccc|ca|mint|gem|grade?o?|aura)\s*#?\d+(?:[.,]\d)?|\d+(?:[.,]\d)?\s*(?:hp|pv|kp|ps|ans|th|jahre|cards?|cartes?|karten|mint)\b|\bed\w*\.? ?\d\b|\b\d(?:\.|re|ere|st|er|a|ª)? ?(?:ed\w*|auflage)\b/g, ' ').matchAll(/(?:^|[^\d.,/])0*(\d{1,3})(?![\d.,/])/g)].map(x => x[1])); // écrits seuls dans le titre : ni PV, ni note, ni année, ni « No.146 »
  const TITRES = new WeakMap(); // ce que le titre dit de chaque carte possible : la photo s'en sert (parPhoto)
  function carteDuTitre(ref, title, t, m, mots) {
    const lus = typeof nomsLus === 'function' ? nomsLus(title).filter(x => !x.k && !SUFFIXE.test(x.n)) : [], dexs = new Set(lus.flatMap(x => x.dex).filter(Boolean));
    const hautT = ' ' + title.toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ', codeJa = c => c.set.reg === 'ja' && /\d/.test(c.set.id) && hautT.includes(' ' + c.set.id.toUpperCase() + ' '); // SV2a, S12a, M2…
    // Le nom : complet dans le titre (4, le plus long d'abord), le bon Pokémon (3), nom inconnu de la base (1, -6 si le titre nomme un Pokémon sans écrire le code du set), pas lu (0), un autre Pokémon (-8)
    const vus = new Map(), nom = c => {
      if (vus.has(c)) return vus.get(c);
      const n = c.n || {}, plat = k => norm(k).replace(/[^a-z0-9]+/g, ' ').trim(), lu = k => k.length >= 3 && mots.includes(' ' + k + ' '), lat = ['en', 'fr', 'de', 'es', 'it', 'pt', 'es-mx'].map(k => n[k]).filter(k => k && plat(k).length >= 3 && !BANAL.test(plat(k)));
      const duo = k => { const p = norm(k).split(/ ?& ?| (?:et|and|und|y|e) /); return p.length > 1 && p.every(x => lu(plat(x).replace(/ gx$/, ''))); }; // « Giratina et Carchacrok GX » : les deux noms, dans un ordre ou dans l'autre
      const l = Math.max(0, ...(lat.length ? lat : [cardName(c), !c.dex && nomLocal(c, 'en') || '', n.id || '']).map(k => (lu(plat(k)) || duo(k) ? plat(k).length : 0)));
      const v = l ? 4 + l / 100 : dexs.has(c.dex) || Object.values(n).some(k => k.length > 1 && ASIE.test(k) && t.includes(norm(k))) ? 3 : dexs.size ? (c.dex || lat.length ? -8 : codeJa(c) ? 1 : -6) : c.dex || lat.length ? 0 : 1;
      vus.set(c, v); return v;
    };
    // Le numéro : « 4/102 » (pas « 10/10 », une note), « 020/M-P », « SWSH262 » ; sans total, « #4 » ne sert qu'avec le nom du set
    const nums = m.nums.filter(([a, b]) => !(b === '10' && +a <= 10)), pj = PROMO_JA.exec(t), sj = !pj && SERIE_JA.exec(t), nj = pj || (sj && /(?:#|n°\s?)0*(\d{1,3})\b/.exec(t)) || (sj && /-p\s0*(\d{1,3})\b/.exec(t));
    const serie = nj ? ((pj ? pj[2] : sj[1]) + '-p') : '', aNum = nums.length > 0 || !!serie || !!CODE_RE.exec(title) || !!m.promo;
    const num = c => nums.some(([a, b]) => a === c.numN && b.replace(/\D/g, '') === totN(c)) || !!serie && c.set.id.toLowerCase() === serie && c.numN === nj[1] || (!nums.length && !serie && (memeNumero(title, c) || m.promo && c === m.results[0]));
    const diese = (/#\s?0*(\d{1,3})(?![\d/])/.exec(t) || [])[1], dits = new Set(m.dits || []);
    const set = c => (codeJa(c) ? 4 : dits.has(c.key) ? 3 : 0);
    const asie = ASIAT_RE.test(t) || DB.sets.some(x => codeJa({ set: x })), ouest = !asie && LANG_RE.some(([l, re]) => l !== 'ja' && l !== 'ko' && re.test(t)), prem = PREM_RE.test(t);
    const langue = c => (c.set.reg === 'ja' ? (asie ? 1 : ouest ? -3 : -0.5) : asie ? -1 : 0); // sans aucun mot d'Asie, l'occidentale d'abord
    const an4 = (/\b(?:199[6-9]|20[0-3]\d)\b/.exec(t) || [])[0], pts = c => (num(c) ? 8 : 0) + nom(c) + set(c) + langue(c) + (prem && c.f & 2 ? 1 : 0) + (an4 && String(c.set.date || '').startsWith(an4) ? 0.5 : 0);
    const rang = l => { const g = new Map(l.map(c => [c, pts(c)])); return l.sort((a, b) => g.get(b) - g.get(a)); };
    const an = ANNIV.find(([re]) => re.test(t)) || (REIMPR.test(t) ? (/\b2026\b/.test(t) ? ANNIV[0] : /\b2021\b/.test(t) ? ANNIV[1] : [0, [...ANNIV[0][1], ...ANNIV[1][1]], [...ANNIV[0][2], ...ANNIV[1][2]]]) : null);
    let l = [...new Set([...(nums.length || serie ? CARDS.filter(num) : []), ...m.results])], doute = '', ecrit = diese ? [diese] : [], exact = false; // ecrit : les numéros écrits seuls, exact : l'un d'eux est celui de la carte
    if (!l.length && !dexs.size) doute = 'num';
    else if (aNum) {
      rang(l);
      if (!l[0] || !num(l[0]) || nom(l[0]) < 0) { doute = l[0] && num(l[0]) ? 'nom' : 'num'; l = rang([...new Set([...l, ...CARDS.filter(c => dexs.has(c.dex))])]); if (l[0] && num(l[0]) && nom(l[0]) > 0) doute = ''; }
      else if (l[1] && num(l[1]) && pts(l[1]) === pts(l[0]) && loin(l[0], l[1])) doute = 'multi';
      else if (nom(l[0]) < 1) ref.voir = true; // « Dracofeu 4/102 » : le numéro est bon, le nom ne se lit pas ; la photo le vérifie
    } else {
      // Sans « 4/102 » : le nom le plus complet, dans le set écrit, et une seule carte possible ; « Pikachu » tout court en a des centaines.
      // Un numéro seul compte avec le set, ou parmi les promos (« 204 SVP Promo ») ; ni les PV, ni une note, ni « No.146 » ou « Pikachu #25 », le n° du Pokédex
      l = rang([...new Set([...m.results, ...CARDS.filter(c => dexs.has(c.dex))])]);
      const seuls = nombres(t);
      seuls.delete('151'); // le set
      const promo = /\bpromo|black stars?\b/.test(t), n0 = l[0] ? nom(l[0]) : 0, p = l.filter(c => nom(c) === n0 && set(c) === set(l[0]) && langue(c) === langue(l[0]) && !(prem && !(c.f & 2) && l[0].f & 2));
      const d = (diese || seuls.size) && n0 >= 1 ? l.filter(c => nom(c) >= 3 && nom(c) >= n0 - 1.5 && (diese ? c.numN === diese : seuls.has(chiffre(c))) && (set(c) || promo && promoDe(c) && chiffre(c) !== String(c.dex)) && langue(c) > -1) : [];
      if (d.length) l = [...new Set([...d, ...l])];
      const q = d.length ? d : p;
      if (!diese) ecrit = [...seuls];
      exact = d.length > 0;
      const tous = Object.values(l[0] ? l[0].n || {} : {}).map(norm).join(' ');
      doute = n0 < 1 ? 'num' : (exact || (!ecrit.length || ecrit.includes(chiffre(l[0]))) && !QUALIF.some(re => re.test(t) && !re.test(tous))) && langue(l[0]) > -1 && !q.some(c => c !== q[0] && loin(c, q[0])) ? '' : 'multi';
    }
    // Réédition anniversaire : la même carte dans son set, jamais l'ancienne (« Pikachu 039/128 Celebrations », de 2026, n'est pas une ancienne)
    if (an && l[0] && !((num(l[0]) || exact) && (an[1].includes(l[0].set.id) || promoDe(l[0]))) && !(num(l[0]) && an[3] && String(l[0].set.date || '') >= an[3])) {
      const o = l[0], ou = aNum ? an[2] : an[1], r = CARDS.filter(c => ou.includes(c.set.id) && (c.dex ? c.dex === o.dex && nom(c) >= 3 && (nomEn(c) ? !aNum || nomEn(c) === nomEn(o) : true) : nomEn(c) && nomEn(c) === nomEn(o)));
      const v = r.filter(c => (c.set.reg === 'ja') === asie), w = rang(v.length ? v : r), d = aNum ? [] : w.filter(c => ecrit.includes(chiffre(c))), q = d.length ? d : w;
      doute = aNum && doute === 'num' ? 'num' : q.length && doute !== 'nom' && langue(q[0]) > -1 && (aNum || d.length || !ecrit.length) && !q.some(c => c !== q[0] && loin(c, q[0])) ? '' : 'multi'; l = [...new Set([...q, ...l])];
    }
    ref.doute = LOT_RE.test(t) ? 'lot' : HORS_JCC.test(mots) ? 'hors' : doute;
    if (ref.doute) l = l.filter(c => num(c) || nom(c) >= 1); // « Lot de 50 cartes » ne montre pas la carte « Carte »
    if (ref.doute && l[0]) { const n0 = nom(l[0]); l = l.filter((c, i) => !i || num(c) || nom(c) >= n0 - 0.005); } // « Ptéra GX » : pas les « Ptéra » tout court
    ref.egal = !!ref.doute && !!l[1] && pts(l[1]) === pts(l[0]); // plusieurs aussi probables : aucune n'est montrée d'avance
    TITRES.set(ref, { pts, num, nom, langue, aNum, nums: nums.map(x => x[0]), ecrit, set: c => set(c) || (API().setDit(c.set, mots) ? 3 : 0) });
    return l;
  }
  /* La photo du vendeur, reconnue sur l'appareil comme au Scanner, choisit quand le titre ne suffit pas. Elle ne donne que le dessin :
     le set, la langue et le numéro viennent du titre, et la carte reste « pas sûre » tant qu'ils ne désignent pas une seule de ses éditions. */
  function parPhoto(ref, m) {
    const T = TITRES.get(ref), xs = [...new Set([m.list[0].c, ...(m.group || [])])], dit = xs.some(c => T.set(c) >= 3);
    let l = xs.concat(scanSoeurs(xs).filter(c => T.num(c) || !dit && T.set(c) >= 3)); // un autre dessin du même artiste : seulement si le titre donne son numéro ou son set
    if (T.code && !l.some(T.num)) return; // autres jeux : le code écrit par le vendeur passe avant un dessin qui ressemble
    if (l.some(c => T.langue(c) > -1)) l = l.filter(c => T.langue(c) > -1);
    const pts = c => T.pts(c) + (T.set(c) >= 3 ? 1 : 0), g = new Map(l.map((c, i) => [c, pts(c) - i / 1e3])); l.sort((a, b) => g.get(b) - g.get(a));
    const c = l[0], bon = T.langue(c) > -1, ecrit = T.ecrit.filter(n => n !== String(c.dex));
    ref.photo = false; ref.doute = '';
    if (T.num(c)) ; // le numéro du titre est le sien
    else if (T.aNum) {
      if (bon && (T.set(c) >= 3 || T.nums.includes(c.numN))) ; // numéro mal recopié : même set, ou même numéro avec un autre total
      else if (bon && ref.voir) ref.photo = true; // vu le 31/12/2026 : « Dracofeu 4/102 Édition 1 » à 500 €, la photo montre une carte McDonald's à 2 €
      else ref.doute = 'num';
    } else if (!bon || ecrit.length && !ecrit.includes(chiffre(c)) || l.some(x => x !== c && pts(x) === pts(c) && loin(x, c))) ref.doute = 'multi';
    else ref.photo = T.nom(c) < 0;
    ref.voir = ref.egal = false; ref.card = c.key; ref.alts = [...new Set([...l.map(x => x.key), ...ref.alts])].slice(0, ref.doute ? 30 : 8);
    if (!ref.cl && c.set.reg === 'ja') ref.cl = 'ja';
  }
  /* Les autres jeux : le code imprimé (« OP05-119 »), écrit dans le titre, dit la carte à lui seul ; sinon il faut son nom, avec son numéro ou son
     set, et une seule carte possible. Vu le 31/12/2026 : « Luffy Leader 4e anniversaire » à 32 € compté 3 673 €, le plus cher des Luffy. */
  const ORDINAL = { 4: 'fourth', 5: 'fifth', 6: 'classic sixth', 7: 'seventh', 8: 'eighth', 9: 'ninth', 10: 'tenth' }; // Magic : « 4th Edition », « 7e édition »
  function carteAutreJeu(ref, title, t, m, mots) {
    const plat = n => norm(n).replace(/[^a-z0-9]+/g, ' ').trim(), code = (m.code || []).length > 0, dits = new Set(m.dits || []), hautT = mots.toUpperCase(), vus = new Map();
    const sets = GAME === 'mtg' || GAME === 'ygo' ? new Set(DB.sets.flatMap(x => Object.values(x.name || {}).map(plat))) : new Set(); // « Hour of Devastation » : un set avant d'être une carte
    const lu = k => k.length >= 3 && !BANAL.test(k) && mots.includes(' ' + k + ' ');
    // Nom complet (4), son début (3, « Elsa » pour « Elsa - Esprit de l'hiver »), nom d'un set (1), pas lu (0)
    const nom = c => { if (!vus.has(c)) vus.set(c, Math.max(0, ...Object.values(c.n || {}).map(n => { if (ASIE.test(n)) return 0; const k = plat(n); return lu(k) ? (sets.has(k) ? 1 : 4 + k.length / 100) : / (?:-|–|\/\/) /.test(n) && lu(plat(n.split(/ (?:-|–|\/\/) /)[0])) ? 3 : 0; }))); return vus.get(c); };
    const isoles = code || m.nums.length ? new Set() : nombres(t); // « Robin des Bois Enchanted 221 »
    const num = c => (code ? m.code.includes(c) : m.nums.some(([a]) => a === c.numN) || c.numN.length > 1 && isoles.has(c.numN)); // le total imprimé n'est pas dans la base de ces jeux
    const chap = GAME === 'lor' && (/(?:chapitre|chapter|kapitel|capitolo) 0*(\d{1,2})\b/.exec(t) || [])[1]; // Lorcana : « Chapitre 7 » dit le set
    const set = c => (dits.has(c.key) || chap && chap === c.set.id || /\d/.test(c.set.id) && c.set.id.length > 2 && hautT.includes(' ' + c.set.id.toUpperCase() + ' ') ? 3 : 0), pts = c => (num(c) ? 8 : 0) + nom(c) + set(c);
    let l = m.results.filter(c => nom(c) || num(c) && (code || set(c))), doute = '';
    if (!l.some(nom) && (m.nums.length || isoles.size)) l = CARDS.filter(c => num(c) && nom(c)).concat(l);
    if (!l.length && CARDS.length < 2e4) l = CARDS.filter(c => nom(c) >= 3); // le nom seul : ses cartes au choix
    if (!code) { const g = new Map(l.map(c => [c, pts(c)])); l.sort((a, b) => g.get(b) - g.get(a)); }
    const c = l[0];
    if (!c) doute = 'num';
    else if (code) { if (!nom(c)) { ref.voir = true; if (CARDS.some(x => nom(x) >= 4.05)) doute = 'nom'; } } // le titre nomme une autre carte que celle du code
    else if (!nom(c)) ref.voir = true; // son numéro et son set, le nom abrégé (« Mickey 182/204, chapitre 3 »)
    else if (!num(c) && (nom(c) < 4 || !set(c) && (l.length > 1 || GAME === 'mtg')) || l.some(x => x !== c && pts(x) === pts(c) && loin(x, c))) doute = 'multi'; // Magic : beaucoup d'éditions n'ont pas leur nom français dans la base, « une seule » n'y veut rien dire
    ref.doute = LOT_RE.test(t) ? 'lot' : doute;
    if (doute === 'multi' && c.n.en) { const e = CARDS.filter(x => x.n.en === c.n.en); l = [...new Set([...e.filter(x => API().setDit(x.set, mots)), ...l, ...e])]; } // toutes ses éditions au choix, celle du titre d'abord : un titre français ne trouvait que la seule traduite
    ref.egal = !!ref.doute && !!l[1] && pts(l[1]) === pts(l[0]);
    TITRES.set(ref, { pts, num, nom, langue: () => 0, set, code, aNum: code || m.nums.length > 0, nums: m.nums.map(x => x[0]), ecrit: [] });
    return l;
  }
  function matchCard(ref, title) {
    if (ref.card !== undefined) return;
    let t = norm(title || ''); ref.card = ''; ref.alts = [];
    if (!t || !API() || !API().liveMatch) return;
    if (typeof ensureHay === 'function') ensureHay(); // texte de recherche préparé après le premier affichage
    if (GAME === 'mtg') { const o = t.replace(/\b(10|[4-9]) ?(?:th|e|eme|a)? ?(?:edition|edizione|edicion|auflage|ed)\b/, (x, n, i) => (/(?:psa|bgs|cgc|pca|sgc|mint) $/.test(t.slice(0, i)) ? x : ORDINAL[n] + ' edition')); if (o !== t) title = t = o; }
    const m = API().liveMatch(title), mots = ' ' + t.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    let res = (PKM ? carteDuTitre : carteAutreJeu)(ref, title, t, m, mots);
    if (ref.nums && ref.nums.length && /num|nom|multi/.test(ref.doute)) { // numéro ajouté à la main au titre (« Modifier ») : la carte de ce nom qui le porte
      const T = TITRES.get(ref), n0 = res[0] ? Math.max(3, T.nom(res[0]) - 1.5) : 3, l = CARDS.filter(c => ref.nums.includes(chiffre(c)) && T.nom(c) >= n0 && T.langue(c) > -1).sort((a, b) => T.pts(b) - T.pts(a));
      if (l.length) { ref.doute = l.some(c => loin(c, l[0]) && c !== l[0]) ? 'multi' : ''; ref.egal = !!ref.doute && T.pts(l[1]) === T.pts(l[0]); ref.voir = false; res = [...new Set([...l, ...res])]; }
    }
    ref.alts = res.slice(0, ref.doute ? 30 : 8).map(c => c.key); ref.card = ref.alts[0] || '';
    const c = cardOf(ref.card);
    ref.cl = (LANG_RE.find(([, re]) => re.test(t)) || [])[0] || (c && c.set.reg === 'ja' ? 'ja' : '');
    ref.cd = etatDuTitre(t); ref.cc = ref.cd || 'NM'; // cd : écrit par le vendeur, cc : choisi à l'écran
    ref.gr = ditGradee(t) && !PAS_NOTEE.test(t); ref.gn = noteDuTitre(t); ref.un = PREM_RE.test(t); ref.sans = SANS_RE.test(t);
  }
  /* La carte est sûre quand le titre, la photo du vendeur ou l'utilisateur la désignent. Sinon ni cote, ni verdict, ni « Ailleurs sur eBay » :
     une ligne dit pourquoi, et l'utilisateur la confirme ou en choisit une autre. */
  const sure = ref => !!ref && (!!ref.main || !ref.doute), enLot = ref => ref.doute === 'lot' && !ref.main;
  const POURQUOI = { num: 'Le numéro du titre n’est pas celui de cette carte.', nom: 'Le nom du titre ne correspond pas au numéro : vérifie la carte ci-dessous.', multi: 'Plusieurs cartes portent ce nom : choisis la bonne ou ajoute son numéro au titre.',
    lot: 'Plusieurs cartes dans cette annonce : la cote d’une seule ne suffit pas.', hors: 'Topps, jumbo ou autre jeu : pas de cote ici.' };
  // La photo du vendeur peut encore trancher : l'écran l'attend sans montrer une carte qui changerait
  function photoVient() {
    const A = ANN(), E = window.CallItEmpreinte, a = chk.a, ref = chk.ref;
    return !!ref && !ref.main && (!cardOf(ref.card) || !!ref.voir || !!ref.doute) && ref.doute !== 'lot' && ref.doute !== 'hors' && chk.phE !== 'fini' && !!(E && E.on() && A && chk.url && A.numeroDe(chk.url))
      && (a === undefined || a === 'wait' || !!(a && a.photos && a.photos.length));
  }
  // Cote d'une carte sans note, dans l'état et la langue de l'annonce
  const coteDe = (c, ref) => c && API() && API().estimer(c, { cond: ref.cc || 'NM', lang: ref.cl || null });
  const refOf = id => id === 'check' ? chk.ref : items.find(x => x.id === id);
  const pasElle = (c, cote, v) => autreVersion(c, fromUserToEur(cote), fromUserToEur(v)); // One Piece, Gundam… : annonce d'une autre version de la même carte (app/offres.js), dans la devise de l'utilisateur

  /* ---------- Vérifier une annonce eBay (#/annonce) ----------
     L'utilisateur partage une annonce depuis l'appli eBay (ou colle son lien et son titre) : CallIt! retrouve la carte,
     donne sa cote, un prix maximum conseillé, compare au prix de l'annonce et ouvre Cardmarket pour comparer.
     Le bouton « Voir l'annonce » est un lien partenaire signalé, que l'utilisateur touche lui-même. */
  const chk = { url: '', title: '', price: '', ref: null };
  const isCheck = () => DB && S.face && route() === 'annonce';
  // Nouvelle annonce : on oublie tout ce qui venait de la précédente (photos, centrage, annonces eBay de la carte)
  const neuve = o => Object.assign(chk, { price: '', max: null, maxEd: false, maxT: '%', pAuto: false, prixVu: false, ref: null, editing: false, corrige: false, nums: null, a: undefined, ctr: undefined, ctrK: '', adj: null, phK: '', phE: '', face: 'recto', m: undefined, mK: '', g: undefined, gK: '', h: undefined, hK: '' }, o);
  function takeCheck() {
    const h = ADR.hash, i = h.indexOf('?'); if (i < 0) return;
    const q = new URLSearchParams(h.slice(i + 1)); if (!q.has('lien') && !q.has('texte')) return;
    history.replaceState(null, '', location.pathname + location.search + '#/annonce');
    const got = fromShare([q.get('lien'), q.get('texte')].filter(Boolean).join(' '), q.get('titre'));
    neuve({ url: got.url, title: got.title, err: got.url ? '' : F('Le lien partagé n’est pas une annonce eBay.') });
  }

  /* ---------- Ce que l'écran va chercher tout seul (12/12/2026 : « super vide et plat comme page ») ----------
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
        const sv = suivie(id);
        // Enchère suivie qu'eBay ne donne plus (terminée) : ses photos se redemandent par leur adresse, jusqu'à 48 h après la fin
        chk.a = a && !a.erreur ? a : sv && sv.ph ? { id, titre: sv.title, prix: null, enchere: true, fin: new Date(sv.end).toISOString(), photos: sv.ph, url: sv.url } : null;
        if (sv && a && !a.erreur) majEnchere(sv, a);
        if (chk.a) {
          if (!chk.title && a.titre) { chk.title = a.titre; chk.ref = null; chk.err = ''; }
          const p = prixUser(a.prix, a.devise);
          if (!chk.price && p != null) { chk.price = String(arrondi(p)).replace('.', ','); chk.pAuto = true; }
        } else if (!chk.title) chk.err = F('Écris le titre de l’annonce, par exemple {0}.', carteExemple());
        draw2();
      });
    }
    // Titre qui ne suffit pas : la carte est reconnue sur la photo du vendeur, sur l'appareil, comme au Scanner (parPhoto)
    if (photoVient() && chk.a && chk.a !== 'wait' && !chk.phK) {
      const k = chk.phK = chk.a.id, fini = () => { if (chk.phK === k && chk.phE !== 'fini') { chk.phE = 'fini'; draw2(); } };
      setTimeout(fini, 6000); // réseau lent : l'écran n'attend pas plus longtemps
      A.blobDe(chk.a.photos[0]).then(b => window.CallItEmpreinte.match(b)).catch(() => null).then(m => {
        const tard = chk.phE === 'fini'; if (chk.phK !== k || !chk.ref || chk.ref.main) return fini();
        if (m && m.sure && m.list && m.list.length) { parPhoto(chk.ref, m); if (tard) draw2(); }
        fini();
      });
    }
    if (!c || photoVient()) return;
    if (chk.a && chk.a.photos && chk.a.photos.length && chk.ctrK !== c.key && !enLot(chk.ref)) { // la photo d'un lot montre plusieurs cartes : rien à mesurer
      chk.ctrK = c.key; chk.ctr = 'wait'; chk.adj = null; suivre();
      A.centreAuto(chk.a, c.key).then(r => rouvrir(chk.a, c, r)).then(async r => { await Promise.all(['recto', 'verso'].map(k => r && r[k] && r[k].url && prete(r[k].url))); if (chk.ctrK !== c.key) return; chk.ctr = r || null; chk.face = r && !(r.recto && r.recto.ok) && r.verso && r.verso.ok ? 'verso' : 'recto'; draw2(); });
    }
    const ref = chk.ref, mk = c.key + '|' + (ref.cl || ''); if (!sure(ref)) return;
    if (chk.mK !== mk && typeof ebayApiQuery === 'function') {
      chk.mK = mk; chk.m = 'wait';
      const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, l = ref.cl === 'zh-tw' || ref.cl === 'zh-cn' ? 'zh' : ref.cl || '';
      fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: ebayApiQuery(c), m, l, v: PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', sport: typeof SPORT_ON !== 'undefined' && SPORT_ON ? '1' : '0' }))
        .then(r => r.ok ? r.json() : null).catch(() => null).then(d => { if (chk.mK === mk) { chk.m = d; draw2(); } });
    }
    // Carte notée par PSA, ou 1re édition dont l'état vient d'être lu : les prix demandés note par note (les mêmes que « À grader ? »)
    const AE = window.CallItAnnonceEtat, gk = (ref.gr ? ref.gn && ref.gn.s === 'PSA' : premiere(c, ref) && AE && chk.a && chk.a !== 'wait' && AE.fait(chk.a, c)) && typeof ebayApiQuery === 'function' ? c.key + '|' + premiere(c, ref) : '';
    if (gk && chk.gK !== gk) {
      chk.gK = gk; chk.g = 'wait';
      fetch(SHARE_API + '/api/ebay/gradees?' + new URLSearchParams({ q: ebayApiQuery(c), m: (COUNTRY[S.country] || COUNTRY.FR).ebay, sport: typeof SPORT_ON !== 'undefined' && SPORT_ON ? '1' : '0', v: PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', ed1: premiere(c, ref) ? '1' : '0' }))
        .then(r => r.ok ? r.json() : null).catch(() => null).then(d => { if (chk.gK === gk) { chk.g = d; draw2(); } });
    }
    // Évolution de la cote : relevé de chaque matin, la même courbe que le Live et la fiche (18/12/2026 : « on a plus l'évolution ? »)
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
  const pastille = (k, k2 = k) => `<span class="av-etat" style="--c:${COND_COL[k2] || '#888'}">${etatsH({ k, k2 })}</span>`;
  // Les deux rapports d'une face ; e-Card (Expedition…) : haut/droite et gauche/bas, les seuls côtés comparables
  const rapports = f => { const [x, y] = f.ec ? F('haut/droite · gauche/bas').split(' · ') : ['↔', '↕'];
    return `<div class="av-rat"><span class="av-pill ${ratioCls(Math.max(f.lr, 100 - f.lr))}"${f.ec ? '' : ` title="${F('Gauche / Droite')}"`}>${x} ${ratio(f.lr)}</span><span class="av-pill ${ratioCls(Math.max(f.tb, 100 - f.tb))}"${f.ec ? '' : ` title="${F('Haut / Bas')}"`}>${y} ${ratio(f.tb)}</span></div>`; };
  const traitsDe = (L, sel) => L.map((v, i) => `<i class="ctr-line ${i < 4 ? 'v' : 'h'} ${[0, 3, 4, 7].includes(i) ? 'out' : 'in'}${i === sel ? ' sel' : ''}" data-i="${i}" style="${i < 4 ? 'left' : 'top'}:${v.toFixed(2)}%"></i>`).join('');
  /* Le centrage dans la page (24/12/2026 : « comme le scanner », « pas de changement d'écran ») : la carte reconnue, puis la
     photo du vendeur qui se redresse, puis les traits. data-v : ce que la photo montre ; data-q : la carte sur la photo d'origine. */
  function blocCentrage(c, ref, lot) { // lot : ce qui s'écrit à côté de la photo d'un lot, à la place des mesures
    const a = chk.a;
    if (a === 'wait') return `<div class="av-ctr"><div class="av-ctr-img av-wait" data-v="carte">${c ? cimg(c, { lang: ref.cl || undefined }) : ''}</div><div class="av-ctr-info">${c ? `<span class="small">${F('Lecture de l’annonce…')}</span>` : ''}</div></div>`;
    if (!a || !a.photos || !a.photos.length) return '';
    if (chk.adj) return blocReglage(a);
    const R = chk.ctr && chk.ctr !== 'wait' ? chk.ctr : null, img = i => `<img src="${esc(ANN().moyenne(a.photos[i]))}" alt="">`;
    if (lot) return `<div class="av-ctr"><div class="av-ctr-img" data-v="p0">${img(0)}<span class="av-count">1/${a.photos.length}</span></div><div class="av-ctr-info">${lot}</div></div>`;
    if (!R) return `<div class="av-ctr"><div class="av-ctr-img av-wait" data-v="p0">${img(0)}</div><div class="av-ctr-info">${c ? `<span class="small">${F('Mesure du centrage sur la photo du vendeur…')}</span>` : ''}</div></div>`;
    const face = R[chk.face] ? chk.face : 'recto', f = R[face] || { ok: false, i: 0 };
    const faces = R.verso ? `<div class="av-faces" role="group" aria-label="${F('Face')}">${['recto', 'verso'].map(k => `<button type="button" class="av-face${k === face ? ' on' : ''}" data-av-face="${k}" aria-pressed="${k === face}">${F(k === 'recto' ? 'Avant' : 'Arrière')}${R[k] && R[k].ok ? '' : '<span class="av-dot" aria-hidden="true"></span>'}</button>`).join('')}</div>` : '';
    const tag = `<span class="av-count">${F(face === 'recto' ? 'Avant' : 'Arrière')} · ${f.i + 1}/${a.photos.length}</span>`;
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
    const g = Math.min(vu.psaHi, vu.v >= 9.5 ? 10 : Math.floor(vu.v)), un = premiere(c, ref), d = un ? chk.g : chk.m, m = d && d !== 'wait' ? d : null, n = m && ((un ? m.psa1 : m.notes && m.notes.PSA) || {})[g];
    const nom = un ? g + ' ' + F('1re édition') : g; // une 1re édition se compare aux 1res éditions
    const ligne = (v, cls, t) => `<div class="av-gr"><b>${F('À grader ?')}</b><span class="av-pill ${cls}">${F(v)}</span><span class="small">${t}</span></div>`;
    if (g <= 7) return ligne('Plutôt non', 'loss', F('PSA {0} au mieux.', g));
    const p = parseNum(chk.price), r = rate(userCur()) || 1, gv = n && n.med != null && n.n >= 3 ? enEur(+n.med, m.devise) : null, fr = gv != null ? gradeTier(GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], gv) : null;
    if (!p || gv == null || fr == null) return ligne('À voir', 'mid', d === 'wait' || un && d === undefined ? '' : F('Pas assez d’annonces PSA {0} pour comparer.', nom));
    const cout = p / r + fr, oui = gradeVaut(gv - cout, cout), e = v => prixEn(v * r), sur = !tropBas(c, ref); // « Prix très bas » à vérifier : pas de « Oui » juste au-dessus
    return ligne(!oui ? 'Plutôt non' : sur ? 'Oui, ça peut valoir le coup' : 'À voir', !oui ? 'loss' : sur ? 'ok' : 'mid', F('PSA {0} demandée {1} sur eBay. Achat et gradation : {2}, hors envoi.', nom, e(gv), e(cout)));
  }
  // La règle des prix : la photo de l'annonce posée là où tombe son prix, à côté du maximum conseillé, de la cote et des prix demandés sur eBay
  // Achat immédiat / Enchère (et sa fin), en tête du bloc prix
  function liveTag(a) {
    if (!a) return '';
    const fin = a.fin ? Date.parse(a.fin) - Date.now() : null;
    const reste = fin == null ? '' : fin <= 0 ? F('terminée') : fin < 3600e3 ? F('fin dans {0} min', Math.max(1, Math.round(fin / 60e3))) : fin < 86400e3 ? F('fin dans {0} h', Math.floor(fin / 3600e3)) : F('fin dans {0} j', Math.floor(fin / 86400e3));
    return `<span class="av-live${a.enchere && fin != null && fin < 3600e3 ? ' vite' : ''}">${a.enchere ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${esc(F('Enchère') + (reste ? ', ' + reste : ''))}` : esc(F('Achat immédiat'))}</span>`;
  }
  /* Le bloc prix (refait le 18/12/2026 : « rends ça le plus agréable possible ») :
     1. en tête, le verdict en toutes lettres (seule couleur du bloc) et Achat immédiat / Enchère ;
     2. une seule règle : chaque petite carte grise = une autre annonce eBay non gradée de la carte, la zone verte va jusqu'à ton max,
        le seul trait = la cote CallIt!, la grande carte posée dessus = cette annonce, son prix écrit une seule fois (le toucher le modifie) ;
        une fourchette de prix par état écrit par les vendeurs (traits de couleur sous la ligne, prix dessous) ;
     3. une phrase simple : plus chère (ou moins chère) que combien des autres annonces. */
  let largeurRegle = 0; // largeur de la règle des prix, mesurée après l'affichage (tranches des petites cartes)
  function gauge(ref) {
    const c = cardOf(ref && ref.card), est = coteDe(c, ref);
    const cote = est && est.mid ? toUser(est.mid) : null, p = parseNum(chk.price);
    const coteT = cote == null ? '' : (est.kind === 'estim' ? '≈ ' : '') + prixEn(cote);
    if (ref.gr) return prixGradee(c, ref, coteT, p);
    if (!cote) return '';
    const a = chk.a && chk.a !== 'wait' ? chk.a : null;
    if (aPart(c, ref)) return prixAPart(c, ref, coteT, p);
    const mx = chk.max || (pctMax() ? cote * pctMax() / 100 : null), m = chk.m && chk.m !== 'wait' ? chk.m : null, br = m && m.brutes && m.brutes.n >= 3 && !pasElle(c, cote, prixUser(m.brutes.med, m.devise)) ? m.brutes : null;
    const bHi = br ? prixUser(br.med, m.devise) : null;
    const S = Math.max(cote * 1.6, (mx || 0) * 1.15, p ? p * 1.15 : 0, bHi ? bHi * 1.05 : 0), pos = v => Math.max(0, Math.min(100, v / S * 100)).toFixed(1) + '%';
    const r = p ? p / cote : null, ench = a && a.enchere;
    const cls = r == null ? '' : prixSuspect(r, cote) ? 'mid' : (mx ? p <= mx : r < 0.95) ? 'gain' : r <= 1.05 ? '' : 'loss';
    const tag = r == null ? '' : r < 0.95 ? F('{0} % sous la cote', Math.round((1 - r) * 100)) : r <= 1.05 ? F('Proche de la cote') : r >= 10 ? F('{0} fois la cote', Math.round(r).toLocaleString(LOCALE)) : F('{0} % au-dessus de la cote', Math.round((r - 1) * 100));
    const phr = [ench ? F('Le prix d’une enchère peut encore monter.') : '', est.kind === 'estim' && ref.cl && LANG[ref.cl] ? F('Cote estimée en {0}.', tr(LANG[ref.cl].name).toLowerCase()) : ''].filter(Boolean).join(' ');
    const v = n => prixEn(n);
    // L'état d'abord (24/12/2026, sur les prix avant l'analyse : « j'ai un petit doute ») : une fois l'état vu, le prix tient en une ligne ; la toucher rouvre la règle
    const plie = prixPlie(c, p, cls, tag); if (plie) return plie;
    // Les autres annonces eBay non gradées de la carte (sans celle-ci), au prix de l'utilisateur
    const autres = (m && m.vendeurs || []).filter(x => !x.g && !x.hors && x.prix && !(a && x.id === a.id)).map(x => ({ v: prixUser(x.prix, m.devise), e: COND_COL[x.e] ? x.e : null })).filter(x => x.v != null && !pasElle(c, cote, x.v));
    // Rangées par tranche de prix et empilées : plus la pile est haute, plus il y a d'annonces à ce prix
    // Tranches d'au moins 16 px (l'étiquette d'un état en fait 15) : la largeur de la règle est mesurée à l'affichage (largeurRegle)
    const NB = Math.max(10, Math.min(44, Math.floor((largeurRegle || (innerWidth < 700 ? innerWidth - 100 : 460)) / 16))), pile = {};
    const points = autres.filter(x => x.v <= S).sort((x, y) => x.v - y.v).map(x => { const i = Math.min(NB - 1, Math.floor(x.v / S * NB)), h = pile[i] = (pile[i] || 0) + 1;
      return `<i class="av-pt" style="left:${((i + 0.5) / NB * 100).toFixed(1)}%;--h:${h - 1}"></i>`; }).join('');
    // Une fourchette par état écrit par les vendeurs (18/12/2026 : « une fourchette par état plutôt ? ») : de l'annonce la moins
    // chère à la plus chère de cet état. Sur la règle, un fin trait de la couleur de l'état sous la ligne ; dessous, les prix, l'état choisi
    // d'abord et en gras. Rien quand aucun vendeur n'écrit l'état.
    const TXT = (window.CallItPrix && window.CallItPrix.COND_TXT) || {}, choisi = ref.cc || 'NM';
    // 19/12/2026 (« pourquoi le NM en début de ligne ? ») : rangées par prix, de la moins chère à la plus chère, comme la règle ;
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
    /* La cote vient des ventes Cardmarket, eBay montre des prix demandés : « 83 % au-dessus de la cote » et, plus bas, « Moins chère que les
       16 annonces eBay » faisaient douter de la cote (02/01/2027). Quand les deux se contredisent, chaque ligne dit d'où vient son prix, et la seconde commence par « Mais ». */
    const contre = r > 1.05 && r < 10 && n >= 3 && moins === n, verdict = contre ? F('{0} % au-dessus de la cote Cardmarket', Math.round((r - 1) * 100)) : tag;
    // Les deux mentions sous la règle : celle de gauche finit à son repère, celle de droite part du sien (« ton max » ne sort plus de l'écran)
    const labMax = mx ? `<button type="button" class="av-max-b" data-av-max="1" aria-expanded="${chk.maxEd}">${F('ton max')} <b>${v(mx)}</b></button>` : '', labCote = `${logo(12)} <b>${eurC(est.mid)}</b>`;
    const mxG = mx <= cote;
    return `<div class="av-px">
      <div class="av-px-h">${tag ? `<span class="av-verd ${cls}">${verdict}</span>` : ''}${a || phr || !tag ? `<span class="small av-px-phr">${liveTag(a)}${a && phr ? ' · ' : ''}${phr || (tag || chk.a === 'wait' ? '' : F('Tape le prix de l’annonce pour le situer'))}</span>` : ''}</div>
      <div class="av-ruler-wrap${p ? (chk.pAuto ? '' : ' carte') : ' sans'}${hors ? ' plus' : ''}" style="--ph:${hPile}px"><div class="av-ruler" style="--st:${pas.toFixed(1)}px">
        ${points}${hors ? `<span class="av-plus">+${hors}</span>` : ''}
        ${mx ? `<span class="av-ok" style="width:${pos(mx)}"></span>` : ''}${traits}<span class="av-tick strong" style="left:${pos(cote)}"></span>
        ${p ? `<span class="av-pin ${cls}" style="--x:${pos(p)}">${chk.pAuto ? `<button type="button" class="av-pin-p" data-en-chk="prix" title="${esc(F('Modifier le prix'))}">${v(p)}</button>` : ''}<span class="av-pin-card">${cimg(c, { lang: ref.cl || undefined })}</span></span>` : ''}
      </div>
      <div class="av-labels"${dans.length ? ` style="margin-top:${12 + dans.length * 5}px"` : ''}>${(([g, d, pg, pd]) => `<span class="av-lab right" style="width:${pos(pg)}">${g}</span><span class="av-lab" style="margin-left:calc(${pos(pd)} - ${pos(pg)})">${d}</span>`)(!mx ? [labCote, '', cote, cote] : mxG ? [labMax, labCote, mx, cote] : [labCote, labMax, cote, mx])}</div></div>
      ${fourchettes}
      ${rang ? `<div class="small av-rang"><i class="av-pt-sw" aria-hidden="true"></i>${contre ? F('Mais la moins chère des {0} annonces eBay', n) : rang}</div>` : ''}
      ${evolution(c)}
      ${reglerMax(mx)}
    </div>`;
  }
  /* Ton max (31/12/2026) : demandé une seule fois, un pourcentage de la cote au choix ou un montant libre pour cette annonce. Rien n'est écrit d'avance.
     Ensuite, « ton max » sous la règle rouvre ces champs ; sans max, une ligne discrète les ouvre. */
  function reglerMax(mx) {
    const dem = !mx && CallItMax.demande(); if (!chk.maxEd && !dem) return mx ? '' : `<button type="button" class="linkbtn small av-max-plus" data-av-max="1">${F('Fixer ton max')}</button>`;
    const pc = chk.maxT === '%', val = pc ? (chk.max ? '' : pctMax() || '') : chk.max ? String(chk.max).replace('.', ',') : '';
    const t = (k, s) => `<button type="button" class="${pc === (k === '%') ? 'on' : ''}" data-av-maxt="${k}" aria-pressed="${pc === (k === '%')}">${s}</button>`;
    return `<form class="av-max" data-av-maxf="1" autocomplete="off"><div class="between"><b>${F('Ton max pour cette carte ?')}</b><button type="button" class="linkbtn small" data-av-maxno="1">${F(dem ? 'Passer' : 'Fermer')}</button></div>
      <div class="av-max-l"><input name="v" inputmode="decimal" value="${val}" aria-label="${F(pc ? 'Pourcentage de la cote' : 'Montant maximum')}"><span class="av-max-t" role="group">${t('%', F('% de la cote'))}${t('e', esc(userCur() === 'EUR' ? '€' : userCur()))}</span><button class="btn small primary" type="submit">${F('Valider')}</button></div></form>`;
  }
  // Les annonces eBay de la même note : la (cette note), sup (la première note au-dessus) quand il y a au moins 3 annonces, dans la devise de l'utilisateur
  function memeNote(c, ref) {
    const g = ref.gn, psa = g.s === 'PSA', un = premiere(c, ref), d = psa ? chk.g : chk.m, ok = d && d !== 'wait';
    if (!g.s) { // société pas dite : la même note chez toutes les sociétés, en repère seulement (une note 9 ne se vend pas pareil partout)
      const l = ok && !un && !ref.sans ? Object.values(d.notes || {}).map(o => o[g.n]).filter(x => x && x.moy) : [], n = l.reduce((s, x) => s + x.n, 0), v = n >= 3 ? prixUser(l.reduce((s, x) => s + x.moy * x.n, 0) / n, d.devise) : null;
      return { attend: d === undefined || d === 'wait', panne: d === null, la: null, sup: v == null ? null : { k: g.n, v, n } };
    }
    const P = !ok || ref.sans ? {} : psa ? // « Shadowless » : une autre carte, le serveur l'écarte des moyennes
      (un ? d.psa1 : REV_TITRE.test(chk.title || '') ? d.psaR : d.psa) || {} : un ? {} : (d.notes || {})[g.s] || {};
    const lis = k => { const x = P[k], v = x && x.n >= 3 ? prixUser(x.moy, d.devise) : null; return v == null ? null : { k, v, n: x.n }; };
    return { attend: d === undefined || d === 'wait', panne: d === null, la: lis(g.n), sup: Object.keys(P).map(Number).filter(k => k > g.n).sort((x, y) => x - y).map(lis).find(Boolean) || null };
  }
  const nomNote = (c, ref, n) => `${ref.gn.s || F('Note')} ${n.toLocaleString(LOCALE)}${premiere(c, ref) ? ' ' + F('1re édition') : ''}`;
  // Une fois l'état vu, le prix tient en une ligne ; la toucher rouvre le bloc
  const prixPlie = (c, p, cls, t) => p && chk.pAuto && !chk.prixVu && window.CallItAnnonceEtat && CallItAnnonceEtat.fait(chk.a !== 'wait' ? chk.a : null, c)
    ? `<button type="button" class="av-plie" data-av-prix="1" aria-expanded="false"><b class="num">${prixEn(p)}</b><span class="${cls}">${t}</span><i aria-hidden="true">›</i></button>` : '';
  // Le bloc prix en lignes, sans règle : cette annonce, puis de quoi comparer
  function prixEnLignes(c, p, cls, tag, phr, lignes, dessous) {
    const a = chk.a && chk.a !== 'wait' ? chk.a : null;
    const l = [p && chk.pAuto ? [F('Cette annonce'), `<button type="button" class="av-pin-p" data-en-chk="prix" title="${esc(F('Modifier le prix'))}">${prixEn(p)}</button>`] : null, ...lignes].filter(Boolean);
    return `<div class="av-px">
      ${tag || a || phr ? `<div class="av-px-h">${tag ? `<span class="av-verd ${cls}">${tag}</span>` : ''}${a || phr ? `<span class="small av-px-phr">${liveTag(a)}${a && phr ? ' · ' : ''}${phr}</span>` : ''}</div>` : ''}
      ${l.length ? `<div class="ctr-prix3">${l.map(([t, v]) => `<div><span>${esc(t)}</span><b class="num">${v}</b></div>`).join('')}</div>` : ''}
      ${dessous}
      ${c ? evolution(c) : ''}
    </div>`;
  }
  const monte = () => chk.a && chk.a !== 'wait' && chk.a.enchere ? F('Le prix d’une enchère peut encore monter.') : '';
  /* Quand rien ne permet de comparer : les ventes terminées d'eBay, la carte nommée dans la langue de l'annonce, avec son édition (les mots
     des vendeurs de cette langue : « edition 1 » trouve 5 fois plus de Dracaufeu que « 1st edition » sur eBay France) et sa note */
  const MOTS_ED = [['prima edizione', /edizion/], ['primera edicion', /edicion/], ['1. edition', /auflage|\b1\.\s?edition/], ['edition 1', /edition[\s-]*1\b|\b1\s?(re|ere|er|e)\s?ed/]];
  function ventes(c, ref) {
    const t = norm(chk.title || ''), l = ref.cl || ['en', ...Object.keys(c.n || {})].find(k => c.n[k] && t.includes(norm(c.n[k]))) || undefined;
    return CallItVentes.texte(c, { lang: l, cond: ref.cc, note: ref.gr && ref.gn && ref.gn.s ? ref.gn.s + ' ' + ref.gn.n : '', gradee: ref.gr, ed1: premiere(c, ref), mots: (MOTS_ED.find(([, re]) => re.test(t)) || [])[0], sans: ref.sans }, 'av-link');
  }
  /* Une carte gradée : la moyenne des annonces de la même note, la même carte sans note. Moins de 3 annonces de cette note : aucun verdict,
     la note au-dessus comme repère et les ventes terminées. */
  function prixGradee(c, ref, cote, p) {
    const g = ref.gn, M = g ? memeNote(c, ref) : null, la = M && M.la, x = la || (M && M.sup), r = p && la ? p / la.v : null;
    const cls = r == null ? '' : basPrix(r) ? 'mid' : r < 0.95 ? 'gain' : r <= 1.05 ? '' : 'loss', nom = g ? nomNote(c, ref, g.n) : '';
    const tag = r == null ? '' : r < 0.95 ? F('{0} % sous la moyenne des {1}', Math.round((1 - r) * 100), nom) : r <= 1.05 ? F('Au prix moyen des {0}', nom) : F('{0} % au-dessus de la moyenne des {1}', Math.round((r - 1) * 100), nom);
    const phr = [monte(), !g ? F('Note pas trouvée dans le titre.') : !g.s ? F('Société pas trouvée dans le titre.') : !M.attend && !M.panne && !la ? F('Pas assez d’annonces {0} pour comparer.', nom) : '', la && !p && chk.a !== 'wait' ? F('Tape le prix de l’annonce pour le situer') : ''].filter(Boolean).join(' ');
    return prixEnLignes(c, p, cls, tag || (M && M.attend ? F('Je compare avec les prix sur eBay…') : ''), phr,
      [x || M && M.attend ? [g.s ? F('Moyenne des {0}', nomNote(c, ref, x ? x.k : g.n)) : F('Moyenne des cartes notées {0}', g.n.toLocaleString(LOCALE)), x ? prixEn(x.v) : '…'] : null, cote && !aPart(c, ref) ? [F('La même carte sans note'), cote] : null],
      (x ? `<div class="small av-rang">${F('{0} annonces eBay, toutes langues, pas des ventes', x.n)}</div>` : '') + (g && !la && !M.attend ? `<div class="small">${ventes(c, ref)}</div>` : ''));
  }
  /* 1re édition ou Shadowless sans note (31/12/2026) : ni verdict, ni « ton max ». La cote multipliée par 2,5 disait 740 € pour un Dracaufeu du
     Set de Base 1re édition, qui se vend plusieurs milliers : 4 500 € semblait hors de prix, 900 € (à vérifier) un prix normal. */
  const prixAPart = (c, ref, cote, p) => prixPlie(c, p, '', `${F('Cote, toutes éditions')} ${cote}`)
    || prixEnLignes(c, p, '', '', monte(), [[F('Cote, toutes éditions'), cote]], `<div class="small">${F('Cette édition vaut plus cher.')} ${ventes(c, ref)}</div>`);
  // La petite courbe de la cote du Live (bulle.js) : dates du premier et du dernier jour, variation ; aucun prix écrit dessus
  // (elle suit la cote de la carte, toutes langues, la règle suit l'état et la langue choisis)
  function evolution(c) {
    const Px = window.CallItPrix, s = chk.h && chk.hK === c.key && typeof histPer === 'function' ? histPer(c, chk.h, 30) : null;
    const b = s && s.pts.length > 1 && s.pc != null && Px ? Px.sparkBloc(s, 'av' + c.key) : '';
    return b ? `<div class="av-evo"><span class="small">${F('Évolution de la cote')}</span>${b}</div>` : '';
  }
  /* Points à vérifier de l'annonce (17/12/2026, contrefaçons) : seulement des faits
     lus dans l'annonce, rien n'est affiché s'il n'y en a aucun. Jamais « fausse » : on dit quoi demander au vendeur. */
  // Prix à moins de 40 % de la cote, pour une carte d'au moins 20 € (une enchère peut encore monter : pas de signal)
  const basPrix = (r, seuil = 0.4) => r != null && r < seuil && !(chk.a && chk.a !== 'wait' && chk.a.enchere);
  const prixSuspect = (r, cote, seuil) => basPrix(r, seuil) && cote >= toUser(20);
  // À quoi se compare le prix : la moyenne de la même note pour une carte gradée, sinon la cote
  function repere(c, ref) {
    const la = ref.gr && ref.gn ? memeNote(c, ref).la : null, est = ref.gr ? null : coteDe(c, ref);
    return { la, v: la ? la.v : est && est.mid ? toUser(est.mid) : null };
  }
  function tropBas(c, ref) { // { la, pc } quand le prix est à vérifier
    const { la, v } = repere(c, ref), p = parseNum(chk.price), r = p && v ? p / v : null;
    return prixSuspect(r, v, la ? 0.4 : seuilBas(c, ref)) ? { la, pc: Math.max(1, Math.round(r * 100)) } : null;
  }
  // Mots des copies dans le titre (le mot trouvé est montré tel quel)
  const MOTS_COPIE = /(?:^|[^\p{L}])(proxy|proxies|replica|r[ée]plique|replika|custom|orica|fan[ -]?made|fan[ -]?art|fake|non[ -]officiel(?:le)?|unofficial|non ufficiale|inoffiziell|copie|copy card)(?=$|[^\p{L}])/iu;
  function signaux(ref) {
    const c = cardOf(ref && ref.card), bas = sure(ref) ? tropBas(c, ref) : null, L = [];
    if (bas) L.push([F('Prix très bas'), bas.la ? F('Une vraie {0} se vend rarement à {1} % du prix des autres.', nomNote(c, ref, ref.gn.n), bas.pc) : F('Une vraie se vend rarement à {0} % de sa cote.', bas.pc)]);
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
    const est = coteDe(c, ref), cote = est && est.mid ? toUser(est.mid) : null;
    // La même édition seulement, et jamais une annonce que cette page dirait « Prix très bas » ou « 10 fois la cote »
    const memeEd = t => !(c.f & 2) || edition(PREM_RE.test(t), SANS_RE.test(t)) === edition(ref.un, ref.sans),
      loin = v => cote >= toUser(20) && v < cote * seuilBas(c, ref) || cote && !aPart(c, ref) && v >= Math.max(10 * cote, toUser(20));
    const l = m && m.liste ? m.liste.map(x => ({ x, t: norm(x.titre), v: prixUser(x.prix, m.devise) })).filter(o => o.x.id !== id && !ditGradee(o.t) && memeEd(o.t) && !loin(o.v) && !pasElle(c, cote, o.v)).map(o => o.x).slice(0, 3) : [];
    const cmTxt = cm ? `<a class="av-link" href="${esc(cm)}" target="_blank" rel="noopener">${F('Comparer sur Cardmarket')}</a> <span class="small">${[lg ? langueH(lg) : esc(tr('Toutes langues')), premiere(c, ref) ? F('1re édition') : '', `<span style="white-space:nowrap">${condDot(ref.cc || 'NM')}${esc(F('{0} ou mieux', ref.cc || 'NM'))}</span>`].filter(Boolean).join(lg ? ' ' : ' · ')}, ${F('sans commission')}</span>` : '';
    if (!l.length) return cm ? `<div class="panel av-others"><div class="av-cm">${cmTxt}</div></div>` : '';
    return `<div class="panel av-others"><div class="between"><b>${F(ref.gr ? 'Sans note, sur eBay' : 'Ailleurs sur eBay')}</b><span class="small">${F('achat immédiat')}</span></div>
      ${l.map(x => { const q = prixUser(x.prix, m.devise), lk = partnerLink(x.url); return `<a class="av-rec" href="${esc(lk.url)}" target="_blank" rel="noopener${lk.partner ? ' sponsored' : ''}"><img src="${esc(x.image)}" alt="" loading="lazy"><span class="av-rec-t"><b class="num${p && q != null && q < p && !ref.gr ? ' av-moins' : ''}">${q != null ? prixEn(q) : '—'}</b><span class="small">${esc(x.titre)}</span></span><span class="btn small">${F('Voir')}</span></a>`; }).join('')}
      <div class="small">${F('Liens partenaires eBay.')} ${cmTxt}</div></div>`;
  }
  // Dernières vérifications (sur l'appareil seulement) : carte, écart à la cote, lien de l'annonce
  const RECENTS = 'annonceRecents';
  function retenir(c, ref) {
    const p = parseNum(chk.price), { la, v } = repere(c, ref), cote = la || !aPart(c, ref) ? v : null; // 1re édition sans note : pas d'écart à dire
    const k = chk.url || chk.title, l = load(RECENTS, []).filter(x => x.k !== k);
    l.unshift({ k, url: chk.url, title: chk.title, key: c.key, s: 1, cl: ref.cl || '', ecart: p && cote ? Math.round((p / cote - 1) * 100) : null, t: Date.now() });
    save(RECENTS, l.slice(0, 5));
  }
  const ilYa = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? F('à l’instant') : m < 60 ? F('il y a {0} min', m) : m < 1440 ? F('il y a {0} h', Math.round(m / 60)) : m < 2880 ? F('hier') : F('il y a {0} j', Math.round(m / 1440)); };
  function videView() {
    const l = load(RECENTS, []).filter(x => cardOf(x.key)), coller = navigator.clipboard && navigator.clipboard.readText;
    const demo = typeof videRiche === 'function' ? videRiche({ demo: 'annonce', cls: 'vr-dans', titre: F('Depuis l’appli eBay'), texte: F('Sur l’annonce, touche Partager puis CallIt! : centrage, cote et prix à ne pas dépasser.') }) : '';
    return `${demo}<form class="panel av-form" data-en-check="1" autocomplete="off">
        <label class="field">${F('Lien ou titre de l’annonce')}<input name="q" placeholder="${esc(F('Lien eBay ou titre, ex. {0}', carteExemple()))}" value="${esc(chk.title || chk.url)}"></label>
        <div class="av-form-act"><button class="btn primary" type="submit">${F('Vérifier')}</button>${coller ? `<button class="btn" type="button" data-av-coller="1">${F('Coller le lien')}</button>` : ''}</div>
        ${chk.err ? `<div class="note" role="alert">${esc(chk.err)}</div>` : '' /* sous les boutons : au-dessus, il les poussait sous le doigt (25/12/2026) */}
      </form>

      ${l.length ? `<div class="panel av-recent"><div class="between"><b>${F('Tes dernières vérifications')}</b><button class="linkbtn small" type="button" data-av-effacer="1">${F('Effacer')}</button></div>
        ${l.map((x, i) => { const c = cardOf(x.key); return `<button type="button" class="av-rec" data-av-recent="${i}"><span class="av-rec-img">${cimg(c, { lang: x.cl || undefined })}</span><span class="av-rec-t"><b>${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))} · ${ilYa(x.t)}</span></span>${x.ecart != null ? `<span class="av-tag ${x.ecart <= (pctMax() ? pctMax() - 100 : -5) ? 'gain' : x.ecart > 5 ? 'loss' : ''}">${x.ecart > 0 ? '+' : x.ecart < 0 ? '−' : ''}${Math.abs(x.ecart)} %</span>` : ''}</button>`; }).join('')}</div>` : ''}`;
  }
  function checkView() {
    if (!chk.ref && chk.title) {
      chk.ref = { nums: chk.nums }; matchCard(chk.ref, chk.title);
      const sv = !chk.corrige && ANN() && chk.url && suivie(ANN().numeroDe(chk.url)); if (sv && sv.doute === '' && cardOf(sv.card)) Object.assign(chk.ref, { card: sv.card, main: true }); // enchère suivie : la carte déjà choisie
    }
    const ref = chk.ref, c = ref && cardOf(ref.card), link = chk.url ? partnerLink(chk.url) : null;
    if (ref && chk.a && chk.a.gradee != null) ref.gr = chk.a.gradee; // dit par l'annonce, plus sûr que le titre
    if (ref && chk.a && chk.a.etat && !ref.dit) { ref.dit = 1; ref.cd = ref.cc = chk.a.etat; } // l'état déclaré par le vendeur, une seule fois : le menu reste libre
    const top = `<div class="top av-top">${backBtn()}<h1 class="title">${F('Vérifier une annonce')}</h1></div>${onglets('annonce')}`;
    const src = `<div class="en-src small av-src"><span>${esc(chk.title || chk.url.replace(/^https?:\/\/(www\.)?/, ''))}</span><button class="linkbtn small" type="button" data-en-chk="edit">${F('Modifier')}</button></div>`; // le lien, puis le titre à sa place : rien ne descend quand l'annonce arrive
    const lecture = () => `${top}<div class="pad av-grid">${src}<div class="panel av-hero"><div class="av-head"><div style="min-width:0"><span class="en-chk-name av-name">${F('Lecture de l’annonce…')}</span><div class="small">&nbsp;</div></div></div>${blocCentrage(null, {})}</div><div class="av-side"></div></div>`;
    if (!ref || chk.editing) {
      const attente = !chk.editing && chk.url && chk.a === 'wait';
      // Le lien seul : la page a déjà sa forme, elle se remplit au fur et à mesure
      if (attente) return lecture();
      return `${top}<div class="pad stack" style="gap:14px">${videView()}</div>`;
    }
    if (photoVient()) return lecture();
    if (!c && /lot|hors/.test(ref.doute)) return `${top}<div class="pad stack" style="gap:14px">${src}<div class="panel"><span class="small">${F(POURQUOI[ref.doute])}</span></div></div>`;
    const alts = (ref.alts || []).map(cardOf).filter(Boolean);
    const pick = alts.length > 1 || (!c && alts.length) ? `<label class="en-pick small">${F('Autre carte ?')}<select data-en-sel="card" data-v="check"><option value="">${F('Aucune de ces cartes')}</option>${alts.map(a => `<option value="${esc(a.key)}" ${a === c ? 'selected' : ''}>${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numCode(a))}</option>`).join('')}</select></label>` : '';
    if (!c) return `${top}<div class="pad stack" style="gap:14px">${src}<div class="panel stack" style="gap:10px"><span class="small">${alts.length ? F('Carte non choisie.') : esc(F('Carte pas reconnue dans le titre : ajoute son nom et son numéro (ex. {0}) pour voir sa cote.', carteExemple()))}</span>${pick}</div></div>`;
    const lg = ref.cl && CM_LANG[ref.cl] ? ref.cl : null;
    const cm = c.cm && typeof cmProductUrl === 'function' ? cmProductUrl(c, lg ? [lg] : [], ref.cc || 'NM') + (premiere(c, ref) ? '&isFirstEd=Y' : '') : null;
    const langOpts = ['', ...LANGS.map(l => l[0]).filter(l => !c.langs || c.langs.includes(l) || l === ref.cl)];
    const ok = sure(ref), flou = !ok && (!!ref.egal || ref.doute === 'lot' || ref.doute === 'hors'), nomAlt = a => `${esc(cardName(a))} · ${esc(setName(a.set))} · ${esc(numCode(a))}`, coupe = n => n.split(/(?<=\.)(?=[^\s.])|(?<=\w)(?="\w+"|\()|(?<="\w+")(?=\w)/).map(esc).join('<wbr>'); // « Monkey.D.Luffy », « Eustass"Captain"Kid » : où passer à la ligne
    const a = chk.a && chk.a !== 'wait' ? chk.a : null, live = liveTag(a), lit = chk.a === 'wait', prix = parseNum(chk.price), g = lit ? '' : ok ? gauge(ref) : a || prix ? prixEnLignes(null, prix, '', '', '', [], '') : '';
    const propose = !ok || !!chk.adj || !!(window.CallItAnnonceEtat && CallItAnnonceEtat.propose(a, c, ref, chk.ctr)); // l'analyse est l'étape suivante : un seul bouton vert à la fois
    const vu = ok && !chk.adj && !!(window.CallItAnnonceEtat && a && CallItAnnonceEtat.fait(a, c)); // ordinateur : la suite passe sous la photo (encheres.css)
    const doute = !ok ? `<div class="av-doute"><div class="small en-warn">${F(POURQUOI[ref.doute])}</div><div class="en-pick">${flou ? '' : `<button type="button" class="btn small av-elle" data-en-chk="elle">✓ ${F('C’est elle')}</button>`}${flou || alts.length > 1 ? `<select data-en-sel="card" data-v="check" aria-label="${F(flou ? 'Laquelle est-ce ?' : 'Autre carte ?')}"><option value="" selected disabled>${F(flou ? 'Laquelle est-ce ?' : 'Autre carte ?')}</option>${alts.filter(a => flou || a !== c).map(a => `<option value="${esc(a.key)}">${nomAlt(a)}</option>`).join('')}</select>` : ''}</div></div>` : ref.doute === 'lot' ? `<div class="small en-warn">${F(POURQUOI.lot)}</div>` : ref.photo && c === alts[0] ? `<div class="small en-warn">${F('La photo montre cette carte, pas celle du titre.')}</div>` : '', lot = !ok && ref.doute === 'lot' && a && a.photos && a.photos.length ? doute : '';
    return `${top}<div class="pad av-grid">${src}
      <div class="panel av-hero${vu ? ' vu' : ''}">
        <div class="av-head"><div style="min-width:0">${flou ? `<span class="en-chk-name av-name">${coupe(GAME === 'lor' ? cardName(c).split(' - ')[0] : cardName(c))}</span>` : `<a class="en-chk-name av-name" href="#/carte/${encodeURIComponent(c.key)}">${coupe(cardName(c))}</a><div class="small">${esc(setName(c.set))} · <span style="white-space:nowrap">${esc(numCode(c))}</span></div>`}</div>
          <div class="en-pills"><select data-en-sel="cl" data-v="check" aria-label="${F('Langue')}">${langOpts.map(l => `<option value="${l}" ${l === (ref.cl || '') ? 'selected' : ''}>${l ? esc(LANG[l].short) : F('Toutes')}</option>`).join('')}</select>
            ${ref.gr ? (ref.gn ? `<span class="en-note">${esc(ref.gn.s || F('Note'))} ${ref.gn.n.toLocaleString(LOCALE)}</span>` : '') : `<select data-en-sel="cc" data-v="check" aria-label="${F('État')}">${CONDS.map(([k]) => `<option value="${k}" ${k === (ref.cc || 'NM') ? 'selected' : ''}>${k}</option>`).join('')}</select>`}${ref.gr || vu ? '' : `<span class="small en-psa">${psaDe(ref.cc || 'NM')}</span>`}</div></div>
        ${lot ? '' : doute}
        ${blocCentrage(c, ref, lot)}${chk.adj || !ok ? '' : (window.CallItAnnonceEtat ? CallItAnnonceEtat.bloc(lit ? null : a, c, ref, chk.ctr, pastille, lit) : '')}
        <div class="av-bas">${chk.adj || !ok ? '' : aGrader(c, ref, a)}
        ${!ok || chk.a === 'wait' || chk.pAuto && chk.price && g ? '' : `<div class="av-prixrow">${g ? '' : live}<label class="av-prix"><span class="small">${F(a && a.enchere ? 'Prix actuel' : 'Prix')}</span><input name="chkprice" inputmode="decimal" placeholder="${F('à taper')}" value="${esc(chk.price)}" aria-label="${F('Prix de l’annonce')}"><span class="av-cur">${esc(curSym())}</span></label></div>`}
        <div data-en-verdict>${g}${signaux(ref)}</div>
        ${link && !lit ? `<div class="av-act"><a class="btn${propose ? '' : ' primary'}" href="${esc(link.url)}" target="_blank" rel="noopener${link.partner ? ' sponsored' : ''}" data-en-go="1">${F('Voir l’annonce sur eBay')}</a>${a && a.enchere ? (n => `<button type="button" class="btn" data-en-chk="suivre"${n ? ' disabled' : ''}>${F(n ? 'Suivie' : 'Suivre l’enchère')}</button>`)(items.some(x => itemId(x.url) === a.id)) : ''}<span class="small">${esc(linkTag(link))}</span></div>` : ''}
        ${wiseNote(a)}</div>
      </div>
      <div class="av-side">${ok ? ailleurs(c, ref, cm, lg) : ''}${ok && pick ? `<div class="panel">${pick}</div>` : ''}</div>
    </div>`;
  }

  // Annonce dans une autre devise (eBay UK, US…) : ce que coûte le prix avec Wise et au taux des banques du pays,
  // d'après le comparatif public de Wise (/api/wise/change, cloudflare/wise.js). idée du 18/12/2026. Lien partenaire signalé.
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
    // 19/12/2026 : sur eBay on paie par carte. Une ligne par banque du pays avec ses frais publiés de paiement par carte
    // hors de sa devise (gratuites comprises), + Wise et PayPal, du moins cher au plus cher (jamais selon la commission).
    // Banque régionale (une grille par caisse) : la fourchette. Pays sans grille vérifiée : Wise et PayPal seulement.
    const pct = n => n.toLocaleString(LOCALE, { maximumFractionDigits: 2 }) + ' %', fx = n => money(n, cur, n % 1 ? 2 : 0);
    const frais = r => r.wise ? F('carte Wise') : r.paypal ? F('taux PayPal') : !r.f ? F('selon ta caisse') : !r.f[1] && !r.f[0] ? F('sans frais')
      : [r.f[1] ? pct(r.f[1]) : '', r.f[0] ? fx(r.f[0]) : ''].filter(Boolean).join(' + ') + (r.f[3] ? ' · ' + F('max {0}', fx(r.f[3])) : '');
    const prix = r => r.coutMax && Math.round(r.coutMax) !== Math.round(r.cout) ? `${money(Math.round(r.cout), cur, 0)} – ${money(Math.round(r.coutMax), cur, 0)}` : money(r.cout, cur, 2);
    const mil = r => r.coutMax ? (r.cout + r.coutMax) / 2 : r.cout; // une fourchette est rangée par son milieu
    // 19/12/2026 (« Wise sans PayPal ») : Wise face aux banques classiques du pays ; ni PayPal, ni banques en ligne sans frais.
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
  /* ---------- Mes enchères, refait le 29/12/2026 ----------
     Des enchères de ses préférés proposées d'office, le centrage gardé avec l'enchère, tout effacé 48 h après la fin. */
  const GARDE = 48 * 36e5;
  const onglets = ici => `<div class="pad en-ong"><div class="face" role="group">${[['encheres', 'Mes enchères'], ['annonce', 'Vérifier une annonce']].map(([k, n]) => `<a href="#/${k}" class="${k === ici ? 'on' : ''}"${k === ici ? ' aria-current="page"' : ''}>${F(n)}</a>`).join('')}</div></div>`;
  const SLAB_RE = /\b(psa|bgs|cgc|beckett|pca|sgc|ace|ccc|graad|aura|collectaura|nova|tag \d|gradee?|graded|slab|gem mint|(9|10|8)[.,]5)\b/;
  // Le numéro écrit dans le titre doit être celui de la carte, total compris : une cote d'une autre carte ferait une fausse affaire
  const CODE_RE = /\b(?:sm|xy|swsh|svp?|bw|tg|gg)\s?0*(\d{2,3})\b/i, NUM_TOT = /(\d{1,3})\s*\/\s*(\d{2,3})/, memeNumero = (t, c) => { const m = NUM_TOT.exec(t); if (m) return +m[1] === parseInt(c.numN, 10) && +totN(c) === +m[2]; const k = CODE_RE.exec(t); return !!k && numCode(c).replace(/\s/g, '').toLowerCase().endsWith(k[0].replace(/\s/g, '').toLowerCase()); };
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
        const ref = {}; matchCard(ref, e.titre); const c = cardOf(ref.card); if (!c || ref.doute || ref.voir || !memeNumero(e.titre, c) || (REEDITION.test(norm(e.titre)) && String(c.set.date || '') < '2021')) return null;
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
    matchCard(it, it.title); const c = it.doute ? null : cardOf(it.card), ms = it.end - now, fini = ms <= 0, k = it.ctr;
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
    const est = pctMax() && c && API() && API().estimer(c, { cond: it.cc || 'NM', lang: it.cl || null }), sg = est && est.mid && !it.gr ? prixAff(est.mid * pctMax() / 100) : null;
    return `<form class="en-max2" data-en-max="${esc(it.id)}" autocomplete="off"><label class="small">${F('Ton maximum, port compris')}<input name="max" inputmode="decimal" value="${it.max != null ? esc(String(it.max).replace('.', ',')) : ''}" placeholder="${sg ? esc(F('{0} % : {1}', pctMax(), prixEn(sg))) : ''}"></label>
      <div class="en-rap small" role="group" aria-label="${F('Me prévenir')}"><span>${F('Me prévenir')}</span>${REMINDS.map(([m]) => `<label><input type="checkbox" name="r${m}" ${it.remind.includes(m) ? 'checked' : ''}>${m === 60 ? '1 h' : m + ' min'}</label>`).join('')}</div>
      <div class="en-max2-b"><button class="btn small primary" type="submit">${F('Valider')}</button><button class="btn small" type="button" data-en="ics" data-v="${esc(it.id)}">${F('Agenda')}</button><button class="linkbtn small" type="button" data-en="del" data-v="${esc(it.id)}">${F('Ne plus suivre')}</button></div></form>`;
  }
  const ligneProposee = x => { const ms = Date.parse(x.e.fin) - Date.now(); return ligne(versAnnonce(x.e.url, x.e.titre), vig(x.e.image), x.c, '', prixDe(x.p, x.e.encheres),
    `<span class="en-r"><span class="small">${F('Cote {0}', prixEn(x.cote))}<br><span class="en-l-r${ms < 36e5 ? ' vite' : ''}">${left(ms)}</span></span><button type="button" class="btn small" data-en="suivre" data-v="${esc(itemId(x.e.url))}">${F('Suivre')}</button></span>`); };
  function view() {
    const now = Date.now();
    if (items.some(x => x.end + GARDE < now)) { oublier(items.filter(x => x.end + GARDE < now)); items = items.filter(x => x.end + GARDE >= now); saveItems(); }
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
  async function suivreEnchere(url, titre, nb, ref) { // ref : la carte vérifiée sur la page de l'annonce
    const A = ANN(), id = itemId(url); if (!A || !id) { toast(F('Colle le lien d’une annonce eBay (il commence par https://www.ebay.).')); return; }
    if (items.some(x => itemId(x.url) === id)) { toast(F('Cette enchère est déjà dans ta liste')); return; }
    const a = await A.lire(id, A.domaineDe(url));
    if (!a || a.erreur || !a.enchere || !a.fin) { toast(F('Ce lien n’est pas une enchère en cours.')); return; }
    const it = { id: Date.now().toString(36), url: a.url || url, title: a.titre || titre || '', end: Date.parse(a.fin), max: null, cur: userCur(), okAt: null, remind: [10], done: {}, img: (a.photos || [])[0], p: prixUser(a.prix, a.devise), nb: a.encheres != null ? a.encheres : nb, ph: a.photos };
    LU.set(it.id, Date.now());
    items = [it, ...items]; saveItems(); draw();
    matchCard(it, it.title); if (sure(ref) && cardOf(ref.card)) Object.assign(it, { card: ref.card, doute: '', cl: ref.cl || it.cl }); garderCentrage(it, it.card ? await A.centreAuto(a, it.card).catch(() => null) : null); draw();
  }
  const suivie = id => items.find(x => itemId(x.url) === id);
  function garderCentrage(it, r) {
    const ok = r ? ['recto', 'verso'].map(f => r[f]).filter(x => x && x.ok) : [];
    it.ctr = ok.length ? { w: Math.max(...ok.map(x => x.worst)), psa: Math.min(...ok.map(x => x.psa)), main: ok.every(x => x.main) } : it.ctr || 0; saveItems();
  }
  /* La fiche d'une enchère suivie (30/12/2026) : traits réglés à la main et analyse restent avec elle, et s'effacent avec elle 48 h après la fin.
     Des chiffres et l'adresse des photos seulement, jamais les photos (licence eBay). it.fi : { k: carte, tr: { recto, verso }, et: analyse } */
  function garderFiche(it, a, c, R) {
    const AE = window.CallItAnnonceEtat, av = JSON.stringify([it.ctr, it.ana, it.fi, it.ph]);
    const n = AE && AE.fait(a, c) ? AE.note(a, c, R, 10, '') : null, l = ['recto', 'verso'].filter(f => R[f] && R[f].ok && R[f].q);
    if (n) it.ana = { n: n.v, s: AE.quatre(a, c, R) }; else if (it.fi && it.fi.k !== c.key) delete it.ana;
    if (n || l.some(f => R[f].main)) it.fi = { k: c.key, tr: Object.fromEntries(l.map(f => [f, { i: R[f].i, q: R[f].q, L: R[f].L, main: !!R[f].main }])), et: n ? AE.garde(a, c) : null };
    else if (it.fi && it.fi.k !== c.key) delete it.fi;
    it.ph = a.photos; garderCentrage(it, R);
    if (JSON.stringify([it.ctr, it.ana, it.fi, it.ph]) !== av) saveItems();
  }
  // L'annonce d'une enchère suivie rouverte : mêmes photos, mêmes traits, même analyse, sans rien relancer
  async function rouvrir(a, c, R) {
    const it = suivie(a.id), fi = it && it.fi; if (!fi || fi.k !== c.key) return R;
    const N = Object.assign({}, R);
    await Promise.all(Object.entries(fi.tr).map(async ([face, t]) => {
      const deja = R && R[face], m = deja && deja.ok && deja.i === t.i && JSON.stringify(deja.q) === JSON.stringify(t.q) ? deja : a.photos[t.i] ? await ANN().mesureFace(a.photos[t.i], face, c.key, t.q) : null;
      const x = m && m.ok && ANN().chiffres(t.L, face, m.ec, m.w / m.h); if (x) N[face] = Object.assign({}, m, { i: t.i, L: t.L, main: t.main }, x);
    }));
    if (fi.et && window.CallItAnnonceEtat) CallItAnnonceEtat.remet(a, c, N, fi.et);
    return N;
  }
  // Prix, nombre d'offres et fin : relus sur eBay toutes les 10 minutes, toutes les 2 minutes dans la dernière heure, l'écran ouvert
  const LU = new Map();
  function majEnchere(it, a) {
    const p = prixUser(a.prix, a.devise), fin = Date.parse(a.fin), v = [it.p, it.nb, it.end].join();
    LU.set(it.id, Date.now()); if (p != null) it.p = p; if (a.encheres != null) it.nb = a.encheres; if (fin) it.end = fin;
    const ch = [it.p, it.nb, it.end].join() !== v; if (ch) saveItems(); return ch;
  }
  let relit = false;
  async function relire() {
    if (relit || !isHere() || document.hidden || !ANN()) return;
    const now = Date.now(), l = items.filter(it => it.end > now && now - (LU.get(it.id) || 0) > (it.end - now < 36e5 ? 12e4 : 6e5)); if (!l.length) return;
    relit = true; let ch = false;
    try { for (const it of l) { LU.set(it.id, Date.now()); const a = await ANN().lire(itemId(it.url), ANN().domaineDe(it.url), true); if (a && !a.erreur && items.includes(it) && majEnchere(it, a)) ch = true; } } finally { relit = false; }
    if (ch && !st.edit) draw(); // un maximum en train d'être écrit n'est pas effacé
  }
  const draw = () => { if (isHere()) render(); };
  const draw2 = () => { if (isCheck()) render(); };

  /* ---------- Actions ---------- */
  document.addEventListener('click', ev => {
    const k = ev.target.closest && ev.target.closest('[data-en-chk]');
    if (k && isCheck()) { if (k.dataset.enChk === 'suivre') { suivreEnchere(chk.url, chk.title, undefined, chk.ref).then(draw2); return; } if (k.dataset.enChk === 'elle') { chk.ref.main = true; draw2(); return; } if (k.dataset.enChk === 'prix') { chk.pAuto = false; draw2(); const i = app.querySelector('input[name="chkprice"]'); if (i) i.focus(); return; } chk.editing = true; draw2(); return; }
    const b = ev.target.closest && ev.target.closest('[data-en]'); if (!b || !isHere()) return;
    const a = b.dataset.en, it = items.find(x => x.id === b.dataset.v);
    if (a === 'edit' && it) { st.edit = st.edit === it.id ? null : it.id; draw(); }
    else if (a === 'del' && it) { items = items.filter(x => x !== it); oublier([it]); saveItems(); toast(F('Enchère retirée')); draw(); }
    else if (a === 'suivre') { const x = (PROP.l || []).find(y => itemId(y.e.url) === b.dataset.v); if (x) { b.disabled = true; suivreEnchere(x.e.url, x.e.titre, x.e.encheres); } }
    else if (a === 'analyser' && it) ADR.hash = versAnnonce(it.url, it.title);
    else if (a === 'ics' && it) downloadIcs(it);
  });
  // Langue, état ou autre carte choisis ; titre modifié dans le formulaire : on recherche la carte à nouveau
  document.addEventListener('change', ev => {
    const el = ev.target; if (!(isHere() || isCheck()) || !el) return;
    if (el.dataset && el.dataset.enSel) {
      const id = el.dataset.v, ref = refOf(id); if (!ref) return;
      ref[el.dataset.enSel] = el.value; if (el.dataset.enSel === 'cc') ref.dit = 1;
      if (el.dataset.enSel === 'card') { ref.main = true; // choisie à la main : la photo ne la change plus
        const c = cardOf(el.value); if (c && !ref.cl && c.set.reg === 'ja') ref.cl = 'ja'; }
      if (id === 'check') draw2(); else saveItems();
    }
  });
  document.addEventListener('input', ev => {
    const el = ev.target; if (!isCheck() || !el || el.name !== 'chkprice') return;
    chk.price = el.value; chk.pAuto = false; draw2();
  });
  function verifier(texte) {
    const got = fromShare(texte, '');
    if (got.url && got.url === chk.url && !chk.editing) return;
    // Le titre de l'annonce corrigé (« ajoute son numéro ») ou écrit quand eBay ne l'a pas donné : même annonce, avec sa photo et son prix. Avant le
    // 31/12/2026, « Modifier » montrait le lien, ce qu'on écrivait après était ignoré, et sans le lien on perdait l'annonce.
    const mots = t => [...new Set(norm(t).split(/[^a-z0-9]+/).filter(Boolean))], av = mots(chk.title), ap = mots(got.title);
    if (!got.url && got.title && chk.url && (av.length ? chk.editing && av.filter(w => ap.includes(w)).length * 2 >= av.length : chk.a === null)) {
      const { url, a, price, pAuto } = chk, dejaLus = nombres(norm(chk.title)), nums = [...nombres(norm(got.title))].filter(n => !dejaLus.has(n));
      if (norm(got.title) !== norm(chk.title)) neuve({ url, a, price, pAuto, title: got.title, corrige: true, nums: av.length ? nums : null, err: '' }); else chk.editing = false;
      draw2(); return;
    }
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
    const t = ev.target.closest && ev.target.closest('[data-ae-go], [data-ae-zoom], [data-ae-oeil], [data-av-face], [data-av-ajuster], [data-av-coller], [data-av-effacer], [data-av-recent], [data-av-ok], [data-av-non], [data-av-caler], [data-av-pas], [data-av-photo], [data-av-prix], [data-av-max], [data-av-maxt], [data-av-maxno]'); if (!t || !isCheck()) return;
    ev.preventDefault();
    if (t.dataset.aeOeil) { CallItAnnonceEtat.oeil(); draw2(); return; }
    if (t.dataset.aeGo || t.dataset.aeZoom) {
      const c = chk.ref && cardOf(chk.ref.card), AE = window.CallItAnnonceEtat; if (!c || !chk.a || chk.a === 'wait' || !AE) return;
      if (t.dataset.aeZoom) AE.zoom(chk.a, c, t.dataset.aeZoom, +t.dataset.i); else AE.lancer(chk.a, c, chk.ctr, '#/annonce?' + new URLSearchParams({ lien: chk.url, titre: chk.title }), draw2);
      return;
    }
    if (t.dataset.avMax) { chk.maxEd = !chk.maxEd; chk.maxT = chk.max ? 'e' : '%'; draw2(); if (chk.maxEd) champMax(); return; }
    if (t.dataset.avMaxt) { chk.maxEd = true; chk.maxT = t.dataset.avMaxt; draw2(); champMax(); return; }
    if (t.dataset.avMaxno) { chk.maxEd = false; CallItMax.vu(); draw2(); return; }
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
    neuve({ url: x.url || '', title: x.title || '', err: '' }); if (x.cl || x.s) { chk.ref = {}; matchCard(chk.ref, chk.title); if (x.cl) chk.ref.cl = x.cl; if (x.s) Object.assign(chk.ref, { card: x.key, main: true }); } draw2(); // la carte déjà choisie ne se redemande pas
  });
  const champMax = () => { const i = app.querySelector('[data-av-maxf] input'); if (i) { i.focus(); i.select(); } };
  document.addEventListener('submit', ev => {
    if (!ev.target.dataset || !ev.target.dataset.avMaxf || !isCheck()) return; ev.preventDefault();
    const n = parseNum(String(new FormData(ev.target).get('v') || ''));
    if (chk.maxT === '%') { if (!CallItMax.garder(n)) { toast(F('Le pourcentage va de 5 à 200.')); return; } chk.max = null; }
    else { if (!(n > 0)) { toast(F('Le montant maximum doit être un nombre, par exemple 42,50.')); return; } chk.max = n; CallItMax.vu(); }
    chk.maxEd = false; draw2();
  });
  document.addEventListener('submit', ev => {
    const id = ev.target.dataset && ev.target.dataset.enMax, it = id && isHere() && items.find(x => x.id === id); if (!it) return;
    ev.preventDefault(); const fd = new FormData(ev.target), t = String(fd.get('max') || '').trim(), v = t ? parseNum(t) : null;
    if (t && !(v > 0)) { toast(F('Le montant maximum doit être un nombre, par exemple 42,50.')); return; }
    Object.assign(it, { max: v, cur: userCur(), okAt: v ? Date.now() : null, remind: REMINDS.map(r => r[0]).filter(m => fd.get('r' + m)) }); st.edit = null; saveItems(); draw();
    if (it.remind.length) toast(F('Le rappel sonne si l’appli est ouverte')); // appli fermée : « Agenda » (02/01/2027)
    if (it.remind.length && canNotify() && Notification.permission === 'default') Promise.resolve(Notification.requestPermission()).catch(() => {}); // « Me prévenir » coché : le navigateur doit être d'accord
  });
  document.addEventListener('submit', ev => { if (ev.target.dataset && ev.target.dataset.enLien && isHere()) { ev.preventDefault(); const g = fromShare(String(new FormData(ev.target).get('q') || ''), ''); suivreEnchere(g.url, g.title); } });

  /* ---------- Branchement dans l'appli ---------- */
  ecran(function () {
    // Un lien partagé arrive dans « Vérifier une annonce » (ancienne adresse #/encheres?texte=… comprise)
    if (DB && S.face && route() === 'encheres' && /[?&](lien|texte)=/.test(ADR.hash)) history.replaceState(null, '', location.pathname + location.search + ADR.hash.replace('#/encheres', '#/annonce'));
    if (isCheck()) {
      if (/[?&](lien|texte)=/.test(ADR.hash)) { takeCheck(); window.scrollTo(0, 0); }
      charger(null); // l'annonce se lit avant le premier dessin : la page arrive tout de suite dans sa forme
      CallItPage.poser(app, checkView() + tabs('')); document.title = tr('Vérifier une annonce eBay') + ' · CallIt!';
      // Les petites cartes de la règle vont par tranches de 16 px : sa vraie largeur n'est connue qu'une fois affichée
      const rg = app.querySelector('.av-px .av-ruler'); if (rg && rg.clientWidth && Math.abs(rg.clientWidth - largeurRegle) > 8) { largeurRegle = rg.clientWidth; CallItPage.poser(app, checkView() + tabs(''), true); }
      const c = chk.ref && cardOf(chk.ref.card); charger(c && !chk.editing ? c : null);
      const sv = c && !photoVient() && chk.a && chk.a.id && suivie(chk.a.id), ok = sure(chk.ref);
      if (sv && ok && (sv.doute !== '' || (chk.ref.main || chk.corrige) && sv.card !== c.key)) { Object.assign(sv, { card: c.key, doute: '' }); saveItems(); } // reconnue ou choisie ici : l'enchère suivie la garde
      if (sv && chk.ctr && chk.ctr !== 'wait') garderFiche(sv, chk.a, c, chk.ctr);
      if (c && ok && !photoVient() && !chk.editing) retenir(c, chk.ref);
      return true;
    }
    if (isHere()) {
      app.innerHTML = view() + tabs(''); document.title = tr('Mes enchères') + ' · CallIt!';
      return true;
    }
  });
  if (isHere() || isCheck()) render();
})();
