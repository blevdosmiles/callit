/* CallIt! · Offres eBay et Cardmarket : ce qu'on y cherche, annonces en cours, enchères. */
'use strict';

/* Annonces eBay en cours (fiche, onglet Prix) : lues par le serveur CallIt! (cloudflare/ebay.js, API Browse d'eBay,
   compte développeur accepté le 04/12/2026). Ce sont des PRIX DEMANDÉS, pas des ventes : eBay ne donne les ventes
   qu'avec Marketplace Insights, sur demande. Le bloc reste caché tant que le serveur ne répond pas.
   Promo d'événement sans fiche Cardmarket (Pikachu Illustrator…) : pas de résumé des prix, les moins chères sont des
   reproductions (« dès 3 € » vu le 04/12/2026) ; une phrase de prudence à la place (04/12/2026). */
const ebayQuery = (c, l) => PKM ? ebayNomPkm(c, l) : ebayNomJeu(c);
/* Autres jeux (31/12/2026, revue des parcours) : personne n'écrit sur eBay le repère de version de la base. « Luffy OP05-119 p2 » ne donnait aucune
   annonce, et « Luffy OP05-119 », la carte à 4 €, montrait ses versions à 80 et 3 600 €. La version ordinaire se cherche sans les mots des versions
   spéciales (« -manga »), une spéciale avec l'un d'eux (entre parenthèses), une rareté de Yu-Gi-Oh! par son nom. 100 caractères au plus pour eBay. */
const codeNu = c => String(c.num).split(/[ _]/)[0];
let CODES_N = null;
const versionsDe = c => { if (!CODES_N || CODES_N.c !== CARDS) { const n = new Map(); for (const x of CARDS) { const k = codeNu(x); if (/[a-z]/i.test(k)) n.set(k, (n.get(k) || 0) + 1); } CODES_N = { c: CARDS, n }; } return CODES_N.n.get(codeNu(c)) || 1; };
const MOTS_VERSION = ['alt', 'parallel', 'manga', 'alternate', 'SP', 'parallele', 'anniversary'], ART_FAB = { EA: 'Extended Art', FA: 'Full Art', AA: 'Alternate Art' };
const speciale = c => (GAME === 'op' || GAME === 'gun') && /[ _]p\d/.test(c.num);
// Les vendeurs n'écrivent pas toujours la version : une annonce non gradée à plus de 6 fois la cote (ou 25 € de plus), ou à moins du sixième, en montre une autre
const autreVersion = (c, cote, v) => !PKM && !!c && cote > 0 && v != null && versionsDe(c) > 1 && (v > Math.max(6 * cote, cote + 25) || v < cote / 6); // en euros
function ebayNomJeu(c) {
  const nom = c.n.en || cardName(c), v = String(c.num).slice(codeNu(c).length + 1), rar = (DB.rars || [])[c.r] || '', q = nom + ' ' + codeNu(c);
  if (GAME === 'mtg') return nom + ' ' + c.num + ' ' + c.set.name.en;
  if (GAME === 'ygo') return v && /rare|common|print|foil/i.test(rar) ? q + ' ' + rar : q;
  if (GAME === 'fab') return q.replace(/ \((Red|Yellow|Blue)\) /, ' ') + (ART_FAB[v.split(' ')[0]] ? ' ' + ART_FAB[v.split(' ')[0]] : ''); // la couleur est déjà dans le numéro
  if (GAME !== 'op' && GAME !== 'gun' && GAME !== 'dg') return nom + ' ' + c.num;
  if (speciale(c)) { const m = MOTS_VERSION.slice(); while (m.length > 1 && (q + ' (' + m.join(', ') + ')').length > 100) m.pop(); return q + ' (' + m.join(', ') + ')'; }
  return versionsDe(c) > 1 || GAME === 'dg' ? MOTS_VERSION.reduce((t, w) => (t.length + w.length > 97 ? t : t + ' -' + w), q) : q;
}
function ebayNomPkm(c, l) {
  const nom = nomVente(c, l), num = c.nn ? '' : numLabel(c);
  if (latin(nom)) return nom + (num ? ' ' + num : '');
  const o = nomsTraduits(c), t = o && (o[l] || o[UI] || o.en);
  if (t) return t + (num ? ' ' + num : '');
  const sc = setCode(c.set);
  return sc && num && !num.includes(sc) ? sc + ' ' + num : nom + (num ? ' ' + num : '');
}
// Pour le serveur : le nom dans toutes les langues de la carte, « (Charizard, Dracaufeu, Glurak) 199/165 » (eBay lit les
// parenthèses comme « l'un ou l'autre »), sans « ex », « GX »… : 5 annonces avec le seul nom anglais sur eBay.fr, 67 ainsi (04/12/2026).
/* Carte japonaise (ou asiatique) sans nom latin : les vendeurs européens écrivent le nom anglais (« Eevee & Snorlax GX
   297/SM-P »). Avec le nom japonais, 0 annonce ; avec « Eevee Snorlax 297/SM-P », 128 sur eBay.it (20/12/2026).
   Noms repris des cartes qui ont à la fois le nom japonais et des noms latins, ou de l'espèce (n° de Pokédex) ;
   les duos/trios (« イーブイ&カビゴンGX ») sont traduits morceau par morceau. */
const EB_LANGS = ['en', 'fr', 'de', 'it', 'es'];
const ebSuffixe = n => n.replace(/(?:[-\s]+|(?<=[^\x00-\x7f]))(ex|EX|GX|V|VMAX|VSTAR|V-UNION|δ|☆|LV\.X|BREAK|LEGEND|◇|プリズムスター)$/u, '').trim();
let EB_TRAD = null;
function ebTrad() {
  if (EB_TRAD && EB_TRAD.c === CARDS) return EB_TRAD;
  const parJa = new Map(), parDex = new Map(), jaDex = new Map();
  const compte = (m, k, l, v) => { const a = m.get(k) || m.set(k, {}).get(k); const b = a[l] || (a[l] = new Map()); b.set(v, (b.get(v) || 0) + 1); };
  for (const c of CARDS) {
    const n = c.n || {}, ja = n.ja && ebSuffixe(n.ja);
    if (ja && c.dex && !jaDex.has(ja)) jaDex.set(ja, c.dex);
    for (const l of EB_LANGS) { const v = n[l] && ebSuffixe(n[l]); if (!v || !latin(v)) continue; if (ja) compte(parJa, ja, l, v); if (c.dex) compte(parDex, String(c.dex), l, v); }
  }
  const meilleur = m => { const r = new Map(); for (const [k, a] of m) { const o = {}; for (const l in a) { let b = '', x = 0; for (const [v, k2] of a[l]) if (k2 > x) { b = v; x = k2; } o[l] = b; } r.set(k, o); } return r; };
  return (EB_TRAD = { c: CARDS, parJa: meilleur(parJa), parDex: meilleur(parDex), jaDex });
}
function nomsTraduits(c) {
  const n = c.n || {}, ja = n.ja || Object.values(n).find(v => v && !latin(v));
  if (!ja) return null;
  const t = ebTrad(), cle = ebSuffixe(ja);
  const part = p => t.parJa.get(p) || (t.jaDex.get(p) && t.parDex.get(String(t.jaDex.get(p)))) || null;
  let o = t.parJa.get(cle) || null;
  if (!o && /[&＆]/.test(cle)) { const ps = cle.split(/\s*[&＆]\s*/).map(p => part(ebSuffixe(p))); if (ps.every(Boolean)) { o = {}; for (const l of EB_LANGS) if (ps.every(x => x[l] || x.en)) o[l] = ps.map(x => x[l] || x.en).join(' '); } }
  if (!o && c.dex) o = t.parDex.get(String(c.dex)) || null;
  return o && Object.keys(o).length ? o : null;
}
const ebayApiQuery = (c, rev) => {
  if (rev) { const q = ebayApiQuery(c) + ' reverse'; return q.length <= 96 ? q : ebayQuery(c, 'en') + ' reverse'; } // eBay lit 100 caractères, « PSA » s'y ajoute
  if (!PKM) return speciale(c) ? (c.n.en || cardName(c)) + ' ' + c.num : ebayQuery(c); // version spéciale : aucun prix affiché, on ne sait pas de laquelle parle l'annonce
  let latins = EB_LANGS.map(l => c.n && c.n[l]).filter(Boolean);
  if (!latins.length) {
    const o = nomsTraduits(c); if (o) latins = EB_LANGS.map(l => o[l]).filter(Boolean);
    // Dresseur/Énergie sans traduction : le code du set + numéro (« SV4a 350/190 » : 207 annonces, « ナンジャモ 350/190 » : 3)
    else { const sc = setCode(c.set), nl = numLabel(c); if (sc && !c.nn && !nl.includes(sc)) return sc + ' ' + nl; }
  }
  const noms = [...new Set(latins.map(n => n.replace(/[-\s]+(ex|EX|GX|V|VMAX|VSTAR|V-UNION|δ|☆|LV\.X)$/u, '').replace(/[(),&]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
  // Promo à numéro en lettres (XY178, SWSH050, SM60) : le numéro seul, les vendeurs n'écrivent pas « XY178/211 » (0 annonce, 05/12/2026)
  const num = /[a-z]/i.test(c.num || '') && !c.np && !c.x ? (c.imp || c.num).split('/')[0] : numLabel(c);
  const q = n => (n.length > 1 ? '(' + n.join(', ') + ')' : n[0] || cardName(c)) + (c.nn ? '' : ' ' + num);
  while (noms.length > 1 && q(noms).length > 100) noms.pop(); // eBay lit au plus 100 caractères
  return q(noms);
};
const EBAY_ANN = new Map();
let EBAY_DERNIERE = ''; // clé de la dernière réponse eBay de la fiche (pour redessiner « Gradées » sans refaire la demande)
let gradEd1 = false; // bloc « Gradées » : 1re édition (true) ou illimitée, pour les cartes qui ont les deux
let ebayLang = load('ebayLang', ''); // langue choisie pour les annonces eBay (« » = toutes), gardée sur l'appareil
// Pays dont l'eBay est en Europe : on y regarde aussi eBay.fr, .it, .de, .es et .co.uk (« Moins cher ailleurs en Europe »)
const EBAY_EU = new Set(['fr', 'it', 'de', 'es', 'co.uk', 'befr', 'nl', 'at', 'ch', 'ie', 'pl']);
const enEur = (v, cur) => cur === 'EUR' ? v : (rate(cur) ? v / rate(cur) : null);
const ebayRel = l => `target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}"`;
// Avis du vendeur : « ★ 99,8 % » (part d'avis positifs), le nombre d'avis au survol (demande du 05/12/2026)
const ebayAvis = v => v && v.pc > 0 ? '★\u00a0' + (Math.round(v.pc * 10) / 10).toLocaleString(LOCALE) + '\u00a0%' : '';
const ebayAvisT = v => v ? ' · ' + F('{0} % d’avis positifs ({1} avis)', (Math.round(v.pc * 10) / 10).toLocaleString(LOCALE), v.n) : '';
// Les enchères qui finissent le plus tôt (3 au plus) : photo, titre, prix actuel et temps restant bien visible,
// en rouge sous 6 h (demande du 05/12/2026), et le prix d'achat direct si l'annonce en a un.
const ebayEnchere = en => { const l = ebayLink(en.url); return `<a class="fc-ench-l" href="${esc(l.url)}" ${ebayRel(l)} title="${esc(en.titre + ebayAvisT(en.vendeur))}">
      ${en.image ? `<img src="${esc(en.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="fc-ebay-noimg"></span>'}
      <span class="fc-ench-t"><span class="fc-ench-titre">${esc(en.titre)}</span><span class="small">${esc(F(en.encheres > 1 || (!en.encheres && UI !== 'fr') ? '{0} enchères' : '{0} enchère', en.encheres))}${en.vendeur ? ' · ' + esc(ebayAvis(en.vendeur)) : ''}</span></span>
      <span class="fc-ench-p"><b>${esc(prixEn(en.prix, en.devise))}</b><span class="fc-ebay-reste" data-fin="${esc(en.fin)}">${esc(ebayReste(en.fin))}</span>${en.direct ? `<span class="small">${esc(F('ou {0} direct', prixEn(en.direct, en.devise)))}</span>` : ''}</span></a>`; };
// Une enchère finie n'est plus proposée (02/01/2027) : la réponse est gardée 10 minutes, et la carte revue plus tard la montrait encore
const ebayEncheres = l0 => { const l = l0.filter(en => !(Date.parse(en.fin) <= Date.now())); return l.length ? `<div class="fc-ench"><div class="between"><b>${esc(tr(l.length > 1 ? 'Enchères' : 'Enchère'))}</b><span class="sub">${esc(tr(l.length > 1 ? 'finissent bientôt' : 'finit bientôt'))}</span></div>${l.map(ebayEnchere).join('')}</div>` : ''; };
async function loadEbay() {
  const box = document.getElementById('fc-ebay'); if (!box || !box.dataset.q) return;
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, k = box.dataset.q + '|' + m + (SPORT_ON ? '|s' : '') + '|' + ebayLang + '|' + box.dataset.v;
  let d = EBAY_ANN.get(k);
  if (d === undefined) {
    try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: box.dataset.q, m, sport: SPORT_ON ? '1' : '0', eu: EBAY_EU.has(m) ? '1' : '0', am: EBAY_EU.has(m) ? '0' : '1', l: ebayLang, v: box.dataset.v || '0' })); d = r.ok ? await r.json() : null; } catch (e) { d = null; }
    EBAY_ANN.set(k, d);
  }
  EBAY_DERNIERE = k;
  if (!document.body.contains(box) || !d || (!d.total && !ebayLang && !(d.enchere && d.enchere.url))) return;
  // Boutons de langue : celles qu'on trouve dans les annonces de ce site, avec leur nombre (eBay range la langue à part)
  const lg = (d.langues || []).filter(x => LANG[x.code] || x.code === 'zh');
  const nomL = c => tr(LANG[c] ? LANG[c].name : 'Chinois');
  const puces = lg.length > 1 || ebayLang ? `<div class="fc-ebay-langs">${[['', tr('Toutes')], ...lg.map(x => [x.code, (LANG[x.code] ? langueH(x.code) : `<i class="lg-pic" aria-hidden="true">${LANG_FLAG['zh-cn'].replace('简', '中')}</i>`) + ' ' + x.n, nomL(x.code)])].map(([c, t, nom]) => `<button class="chip${c === ebayLang ? ' on' : ''}" data-act="ebaylang" data-v="${c}"${nom ? ` title="${esc(nom)}" aria-label="${esc(nom)}"` : ''}>${c ? t : esc(t)}</button>`).join('')}</div>` : '';
  const b = d.brutes || {}, g = d.gradees || {}, cur = d.devise;
  const c0 = BYKEY.get(box.dataset.key), pasElle = (v, dev) => autreVersion(c0, c0 && price(c0), enEur(v, dev));
  if (c0 && !PKM) d = { ...d, exemple: d.exemple && !pasElle(d.exemple.prix, cur) ? d.exemple : null, liste: (d.liste || []).filter(x => !pasElle(x.prix, cur)), ailleurs: (d.ailleurs || []).filter(x => !pasElle(x.prix, x.devise)) };
  const ex = (d.exemple || d.exempleGradee) && ebayLink((d.exemple || d.exempleGradee).url);
  // Moins cher sur un autre eBay d'Europe (comparé en euros, au taux BCE du jour) : la meilleure, si elle bat celle d'ici
  const ici = d.exemple ? enEur(d.exemple.prix, cur) : null;
  const loin = (d.ailleurs || []).map(a => ({ ...a, e: enEur(a.prix, a.devise) })).filter(a => a.e != null && (ici == null || a.e < ici * 0.97)).sort((a, b) => a.e - b.e)[0];
  // Petits dessins : carte nue (non gradée) et carte dans son boîtier de gradation (gradée)
  const PIC_NUE = '<svg class="fc-ebay-pic" viewBox="0 0 20 26" aria-hidden="true"><rect x="3" y="3" width="14" height="20" rx="1.6"/><rect x="5.5" y="6" width="9" height="7" rx=".6" class="f"/></svg>';
  const PIC_SLAB = '<svg class="fc-ebay-pic" viewBox="0 0 20 26" aria-hidden="true"><rect x="1.5" y="1" width="17" height="24" rx="1.8"/><rect x="3.5" y="3" width="13" height="4" rx=".5" class="f"/><rect x="4.5" y="9" width="11" height="14" rx="1"/></svg>';
  // Trois offres côte à côte (demande du 04/12/2026) : la moins chère non gradée, gradée, et ailleurs ;
  // chaque tuile ouvre l'annonce. Photo de l'annonce, prix, puis un repère discret (prix du milieu ou site).
  const tuile = (lib, pic, o, devise, sous) => { if (!o) return ''; const l = ebayLink(o.url); return `<a class="fc-ebay-tuile" href="${esc(l.url)}" ${ebayRel(l)} title="${esc((o.titre || '') + ebayAvisT(o.vendeur))}">
      <span class="small fc-ebay-lib">${pic || ''}<span>${esc(lib)}</span></span>
      <span class="fc-ebay-ph">${o.image ? `<img src="${esc(o.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="fc-ebay-noimg"></span>'}${o.vendeur ? `<span class="fc-ebay-avis">${esc(ebayAvis(o.vendeur))}</span>` : ''}</span>
      <b>${esc(prixEn(o.prix, devise))}</b><span class="small fc-ebay-sous">${esc(sous)}</span></a>`; };
  const tuiles = [tuile(tr('Non gradée'), PIC_NUE, d.exemple, cur, b.n > 1 && !pasElle(b.med, cur) ? F('en général {0}', prixEn(b.med, cur)) : ''),
    tuile(tr('Gradée'), PIC_SLAB, d.exempleGradee, cur, g.n > 1 ? F('en général {0}', prixEn(g.med, cur)) : ''),
    loin ? tuile(tr(EBAY_EU.has(m) ? 'En Europe' : 'Ailleurs'), '', loin, loin.devise, 'eBay.' + loin.site + ' ↗') : ''].filter(Boolean).join('');
  const offre = tuiles ? `<div class="fc-ebay-tuiles">${tuiles}</div>` : '';
  const enchere = ebayEncheres(d.enchere && d.enchere.url ? d.enchere.liste || [d.enchere] : []);
  box.innerHTML = `<div class="between"><b>${esc(tr('Sur eBay'))}</b><span class="sub">${d.total} ${esc(tr(d.total > 1 ? 'annonces' : 'annonce'))}</span></div>
    ${puces}${d.total || enchere ? offre + enchere + (window.CallItAnnonce ? CallItAnnonce.lignes(d.liste, cur, box.dataset.key, b.med) : '') : `<div class="sub">${esc(F('Aucune annonce en {0} pour l’instant.', nomL(ebayLang)))}</div>`}
    <div class="small">${esc(tr('Prix actuels, pas des ventes.'))}${ex ? ' ' + esc(linkTag(ex).replace(/^./, x => x.toUpperCase())) + '.' : ''}</div>`;
  box.hidden = false;
  ebayCompte();
  gradeesBloc(d);
}

// Temps restant d'une enchère, mis à jour en direct (demande du 05/12/2026) : à la seconde sous 1 h, en rouge sous 10 min
function ebayReste(t) {
  const s = Math.floor((Date.parse(t) - Date.now()) / 1000);
  if (!(s > 0)) return tr('terminée');
  const j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mn = Math.floor(s % 3600 / 60), sec = s % 60;
  return j ? F('{0} j {1} h', j, h) : h ? F('{0} h {1} min', h, String(mn).padStart(2, '0')) : F('{0} min {1} s', mn, String(sec).padStart(2, '0'));
}
let ebayTic = null;
function ebayCompte() {
  clearInterval(ebayTic);
  const maj = () => {
    const els = document.querySelectorAll('.fc-ebay-reste');
    if (!els.length) { clearInterval(ebayTic); return; }
    // Terminée sous les yeux : elle quitte la liste, et le bloc part avec la dernière
    const finies = [...els].filter(el => el.closest('.fc-ench') && Date.parse(el.dataset.fin) <= Date.now());
    if (finies.length) enDouceur('#fc-ebay > *, .fc-ench > *', () => finies.forEach(el => { const b = el.closest('.fc-ench'); el.closest('.fc-ench-l').remove(); if (!b.querySelector('.fc-ench-l')) b.remove(); }));
    for (const el of els) { el.textContent = ebayReste(el.dataset.fin); el.classList.toggle('vite', Date.parse(el.dataset.fin) - Date.now() < (+el.dataset.vite || 6) * 3600000); }
  };
  maj(); ebayTic = setInterval(maj, 1000);
}

/* Bloc « Gradées » sous « Sur eBay » (demande du 05/12/2026) : pour Black Label (Beckett 10), PSA 10, 9 et 8, l'annonce gradée la moins
   chère sur l'eBay du pays (note lue dans le titre par le serveur) et le nombre d'annonces. Prix demandés, pas des ventes.
   La population PSA n'est pas recopiée : leur contrat l'interdit sans accord écrit, d'où un simple lien vers PSA. */
function gradeesBloc(d) {
  const box = document.getElementById('fc-grad'); if (!box) return;
  // Cartes avec 1re édition : boutons Illimitée / 1re édition, les annonces des deux ne sont jamais mélangées (05/12/2026)
  const p1 = (d && d.psa1) || {}, aEd1 = box.dataset.ed1 === '1' && ['bl', 10, 9, 8].some(n => p1[n]);
  const ed1 = aEd1 && gradEd1;
  const p = (ed1 ? p1 : d && d.psa) || {}, notes = ['bl', 10, 9, 8].filter(n => p[n]); // bl : Black Label (Beckett 10)
  const puces = aEd1 ? `<div class="fc-ebay-langs">${[[0, tr('Illimitée')], [1, tr('1re édition')]].map(([v, t]) => `<button class="chip${!!v === ed1 ? ' on' : ''}" data-act="graded1" data-v="${v}" aria-pressed="${!!v === ed1}">${esc(t)}</button>`).join('')}</div>` : '';
  if (!notes.length && !aEd1) { box.hidden = true; return; }
  // Prix arrondis pour la clarté (demande du 12/12/2026) : à 10 € sous 1 000, à 100 € sous 10 000, puis au millier
  const mR = v => v > 0 && v < 1 ? money(v, d.devise) : moneyR(v == null ? v : v < 100 ? v : v < 1000 ? Math.round(v / 10) * 10 : v < 10000 ? Math.round(v / 100) * 100 : Math.round(v / 1000) * 1000, d.devise);
  const rel = l => `target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}"`;
  // Demande du 09/12/2026 : prix moyen DEMANDÉ par note et fourchette des annonces ; une seule échelle
  // de la cote non gradée jusqu'au Black Label (un point par note, échelle logarithmique) pour voir le saut de prix d'une note à
  // l'autre ; l'annonce la moins chère est signalée quand elle est à 15 % ou plus sous la moyenne de sa note. Jamais des ventes.
  const riche = notes.some(n => p[n].moy != null);
  const kc = riche && document.getElementById('fc-ebay'), cc = kc && BYKEY.get(kc.dataset.key), melange = !!cc && !PKM && versionsDe(cc) > 1, cote = cc && !melange ? price(cc) : null; // cote en euros ; One Piece… : des notes de toutes les versions, rien à comparer à la cote de celle-ci (« ×187 »)
  const coteD = cote ? (d.devise === 'EUR' ? cote : rate(d.devise) ? cote * rate(d.devise) : null) : null; // dans la devise de l'eBay
  const nomN = n => n === 'bl' ? 'Black Label' : 'PSA ' + n, moyN = n => p[n].moy != null ? p[n].moy : p[n].min;
  const pts = riche ? [...(coteD ? [[tr('Cote'), coteD, 0]] : []), ...[8, 9, 10, 'bl'].filter(n => p[n]).map(n => [n === 'bl' ? 'BL' : String(n), moyN(n), 1])] : [];
  const lo = pts.length ? Math.log(Math.min(...pts.map(x => x[1]))) : 0, hi = pts.length ? Math.log(Math.max(...pts.map(x => x[1]))) : 1;
  // Prix au-dessus de chaque point (demande du 12/12/2026) ; points écartés d'au moins 25 % (ou à égale distance s'il y en a 5) pour que les prix ne se chevauchent pas
  const xs = pts.map(([, v]) => (Math.log(v) - lo) / (hi - lo || 1) * 100);
  const ecart = Math.min(25, 100 / Math.max(1, xs.length - 1)); for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + ecart);
  const fin = xs.length ? xs[xs.length - 1] : 100; if (fin > 100) for (let i = 0; i < xs.length; i++) xs[i] = xs[i] * 100 / fin;
  const echelle = pts.length > 1 && hi > lo ? `<div class="fc-grad-ech" aria-hidden="true"><span class="fc-grad-ech-l"></span>${pts.map(([t, v, g], i) =>
    `<span class="fc-grad-pt${g ? '' : ' brut'}" style="left:${Math.round(xs[i])}%"><span class="fc-grad-pv">${esc(mR(v))}</span><i></i><span>${esc(t)}</span></span>`).join('')}</div>` : '';
  const ligneRiche = n => { const o = p[n], l = ebayLink(o.url), moy = moyN(n), max = o.max != null ? o.max : o.min;
    const fois = cote && moy ? (enEur(moy, d.devise) || 0) / cote : null;
    const sous = o.n > 1 && moy > 0 ? Math.round((1 - o.min / moy) * 100) : 0;
    return `<a class="fc-grad-l fc-grad-r" href="${esc(l.url)}" ${rel(l)} title="${esc(F('Voir la moins chère : {0}', mR(o.min)))}">
      <span class="fc-grad-n"><b>${nomN(n)}</b><span class="small">${esc(F(o.n > 1 ? '{0} annonces' : '{0} annonce', o.n))}</span></span>
      <span class="fc-grad-p"><span><b>${esc(mR(moy))}</b>${fois && fois >= 1.5 ? ` <span class="fc-grad-x">×${esc((fois >= 10 ? Math.round(fois) : Math.round(fois * 10) / 10).toLocaleString(LOCALE))}</span>` : ''}</span><span class="small">${esc(o.n > 1 && max > o.min ? F('{0} à {1}', mR(o.min), mR(max)) : F('dès {0}', mR(o.min)))}</span></span>
      ${sous >= 15 ? `<span class="fc-grad-bas">${esc(F('Une annonce à {0}, {1} % sous la moyenne', mR(o.min), sous))} ↗</span>` : ''}</a>`; };
  const lignes = riche ? notes.map(ligneRiche).join('') : notes.map(n => { const o = p[n], l = ebayLink(o.url);
    return `<a class="fc-grad-l" href="${esc(l.url)}" ${rel(l)}><b>${n === 'bl' ? 'Black Label' : 'PSA ' + n}</b><span class="fc-grad-p"><span>${esc(F('dès {0}', mR(o.min)))}</span><span class="small">${esc(F(o.n > 1 ? '{0} annonces' : '{0} annonce', o.n))}</span></span></a>`; }).join('');
  const lk = notes.length ? ebayLink(p[notes[0]].url) : { partner: false };
  // Vraies ventes : lien vers les ventes terminées PSA sur eBay (demande du 12/12/2026) ; on ne les lit pas, on y renvoie
  const qv = (document.getElementById('fc-ebay') || {}).dataset; const venduC = qv && BYKEY.get(qv.key), venduL = notes.length && venduC ? CallItVentes.lien(venduC, { note: 'PSA' }) : null;
  // Boutons d'édition sur la ligne du titre, à la place de « Sur eBay » (callit design : pas de ligne en plus)
  box.innerHTML = `<div class="between"><b>${esc(tr('Gradées'))}</b>${puces || `<span class="sub">${esc(tr(!riche ? 'Sur eBay' : melange ? 'Toutes versions, prix demandé' : 'Prix moyen demandé'))}</span>`}</div>
    ${echelle}${notes.length ? `<div class="fc-grad-t">${lignes}</div>` : `<div class="sub">${esc(tr('Aucune annonce PSA 8, 9 ou 10 pour l’instant.'))}</div>`}
    <div class="fc-grad-pied"><span class="small">${esc(tr(riche ? 'Prix moyens demandés, pas des ventes.' : 'Prix actuels, pas des ventes.'))}${riche && cote ? ' ' + esc(tr('×10 = dix fois la cote.')) : ''}${lk.partner ? ' ' + esc(linkTag(lk).replace(/^./, x => x.toUpperCase())) + '.' : ''}</span><span class="fc-grad-liens">${venduL ? `<a class="fc-grad-psa" href="${esc(venduL.url)}" ${rel(venduL)}>${esc(tr('Ventes PSA sur eBay'))} ↗</a>` : ''}<a class="fc-grad-psa" href="https://www.psacard.com/pop" target="_blank" rel="noopener">${esc(tr('Population chez PSA'))} ↗</a></span></div>`;
  box.hidden = false;
}

/* Mes envies : le prix eBay le plus bas (non gradée) sous chaque carte, en vert s'il est sous le prix max choisi.
   12 cartes au plus par affichage, une à la fois (le serveur limite les demandes par minute). La place de la ligne est gardée dès
   l'affichage : les prix arrivent l'un après l'autre, et chacun faisait descendre les cartes du dessous (25/12/2026). */
function enviesEbay(garde, max = 12) {
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, l = [];
  for (const x of garde ? wish.items : enviesVues()) { // l'alerte des prix regarde celles de tout le monde
    if (garde && !garde(x)) continue;
    const c = BYKEY.get(x.key), y = !c && SEALED && x.key.startsWith('sealed:') ? SEALED.byId.get(+x.key.slice(7)) : null; if (!c && !y) continue;
    const q = c ? ebayApiQuery(c) : sealQ(y), v = c && PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0';
    if (l.push({ x, c, q, k: q + '|' + m + (SPORT_ON ? '|s' : '') + (y ? '|scelle' : '') + '|', params: { q, m, sport: SPORT_ON ? '1' : '0', v, ...(y ? { scelle: '1' } : {}) } }) === max) break;
  }
  return l;
}
function ligneEbay({ x, k }) {
  const d = EBAY_ANN.get(k), c = BYKEY.get(x.key), o0 = d && d.exemple, o = o0 && !autreVersion(c, c && price(c), enEur(o0.prix, d.devise)) ? o0 : null, pe = o ? enEur(o.prix, d.devise) : null, ok = pe != null && x.max != null && toUser(pe) <= wishMax(x);
  return `<span class="wish-ebay${ok ? ' ok' : ''}" data-id="${esc(x.id)}">${o ? esc(F('eBay dès {0}', prixEn(o.prix, d.devise))) : '&nbsp;'}</span>`;
}
let enviesRun = null; // la dernière lecture lancée : un nouvel affichage la reprend, sans demander deux fois la même chose
async function loadEbayEnvies() {
  const run = enviesRun = {}, lues = [];
  for (const e of enviesEbay()) {
    let d = EBAY_ANN.get(e.k);
    if (d === undefined) {
      try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams(e.params)); d = r.ok ? await r.json() : null; } catch (err) { d = null; }
      if (d === null && !document.querySelector('.tile, .line')) return;
      EBAY_ANN.set(e.k, d);
    }
    if (run !== enviesRun || ADR.hash.split('?')[0] !== '#/envies') return;
    if (e.c && d) lues.push([e.c, d]);
    const t = document.querySelector(`.wish-ebay[data-id="${CSS.escape(e.x.id)}"]`); if (t) t.outerHTML = ligneEbay(e);
  }
  // « Chez un même vendeur » (lots-vendeurs.js) : les vendeurs qui ont plusieurs de ces cartes
  if (window.CallItLots) window.CallItLots.remplir(lues);
}

/* Offres Cardmarket filtrées par langue et par état. CallIt! ne lit pas les offres : le lien ouvre la page
   produit de Cardmarket avec ses propres filtres (language = numéro de langue Cardmarket,
   minCondition = 1 Mint … 7 Poor) ; les offres y sont classées de la moins chère à la plus chère. */
let cmCond = null; // état choisi sur la fiche (sinon l'état minimum des réglages)
const cmProductUrl = (c, langs, cond, rev) => {
  const ids = langs.map(l => CM_LANG[l]).filter(Boolean);
  return `https://www.cardmarket.com/fr/${GI.cm}/Products?idProduct=${c.cm}${ids.length ? '&language=' + ids.join(',') : ''}&minCondition=${COND_RANK[cond] + 1}${rev ? '&isReverseHolo=Y' : ''}`;
};
/* Accès direct à Cardmarket depuis le haut de la fiche et les résultats de recherche (28/11/2026), comme le bouton du
   Mode Live : même page que « Premier prix par langue » (cmProductUrl), filtrée sur l'état minimum choisi et sur la langue
   (celle de l'exemplaire ou du lien, sinon les langues affichées, sinon toutes). CallIt! ne lit rien sur Cardmarket et ce
   n'est pas un lien partenaire : s'il le devient, l'écrire à côté du bouton. Sans produit connu : recherche par nom. */
// Bouton de la fiche : ouvre la fenêtre « Voir les offres » (langue + état minimum, puis eBay ou Cardmarket ; eBay toujours avant Cardmarket, demande du 30/11/2026)
/* « Voir les offres » (choix du 04/12/2026) : les annonces eBay (brute, gradée, Europe) et les offres Cardmarket sont
   déjà dans l'onglet Prix ; le bouton y descend au lieu d'ouvrir une fenêtre. « dès … » = l'offre la moins chère sur Cardmarket. */
/* Logo eBay officiel (demande du 14/12/2026) : partenaire eBay Partner Network depuis le 26/11. Règles EPN lues le 14/12 :
   logo actuel, jamais déformé, recadré, recoloré, ni ombré ni entouré, jamais au milieu d'une phrase. Tracé repris tel quel du logo de
   ebay.fr (les 4 couleurs officielles) ; posé sur un fond blanc (.ebay-marque) pour rester lisible en thème sombre. */
const EBAY_LOGO = '<svg class="ebay-logo" viewBox="0 0 122 48.592" role="img" aria-label="eBay"><path fill="#F02D2D" d="M24.355 22.759c-.269-5.738-4.412-7.838-8.826-7.813-4.756.026-8.544 2.459-9.183 7.915zM6.234 26.93c.364 5.553 4.208 8.814 9.476 8.785 3.648-.021 6.885-1.524 7.952-4.763l6.306-.035c-1.187 6.568-8.151 8.834-14.145 8.866C4.911 39.844.043 33.865-.002 25.759c-.05-8.927 4.917-14.822 15.765-14.884 8.628-.048 14.978 4.433 15.033 14.291l.01 1.625z"/><path fill="#0968F6" d="M46.544 35.429c5.688-.032 9.543-4.148 9.508-10.32s-3.947-10.246-9.622-10.214-9.543 4.148-9.509 10.32 3.974 10.245 9.623 10.214zM30.652.029l6.116-.034.085 15.369c2.978-3.588 7.1-4.65 11.167-4.674 6.817-.037 14.412 4.518 14.468 14.454.045 8.29-5.941 14.407-14.422 14.454-4.463.026-8.624-1.545-11.218-4.681a33.237 33.237 0 01-.19 3.731l-5.994.034c.09-1.915.185-4.364.174-6.322z"/><path fill="#FFBD14" d="M77.282 25.724c-5.548.216-8.985 1.229-8.965 4.883.013 2.365 1.94 4.919 6.7 4.891 6.415-.035 9.826-3.556 9.794-9.289v-.637c-2.252.02-5.039.054-7.529.152zm13.683 7.506c.01 1.778.071 3.538.232 5.1l-5.688.032a33.381 33.381 0 01-.225-3.825c-3.052 3.8-6.708 4.909-11.783 4.938-7.532.042-11.585-3.915-11.611-8.518-.037-6.665 5.434-9.049 14.954-9.318 2.6-.072 5.529-.1 7.945-.116v-.637c-.026-4.463-2.9-6.285-7.854-6.257-3.68.021-6.368 1.561-6.653 4.2l-6.434.035c.645-6.566 7.53-8.269 13.595-8.3 7.263-.04 13.406 2.508 13.448 10.192z"/><path fill="#92C821" d="M91.939 19.852l-4.5-8.362 7.154-.04 10.589 20.922 10.328-21.02 6.486-.048-18.707 37.251-6.85.039 5.382-10.348-9.887-18.393"/></svg>';
const ebayMarque = () => `<span class="ebay-marque">${EBAY_LOGO}</span>`;
window.EBAY_LOGO = EBAY_LOGO;
function offresBtn(c, bas) { // bas : offre la moins chère de la version montrée (reverse choisie sur la carte 3D)
  const low = bas !== undefined ? bas : pf(c, 'low');
  return `<button type="button" class="fc-offres" data-act="offres"><span>${tr('Voir les offres')}<small class="fc-marques">${ebayMarque()}<span>· Cardmarket</span></small></span><span class="p">${low > 0 ? F('dès {0}', eur(low)) : ''}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button>`;
}
function allerAuxOffres() {
  const e = document.getElementById('fc-ebay'), cible = e && !e.hidden ? e : app.querySelector('.fc-suite .extlink');
  if (cible) cible.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function cmQuick(c, lang) {
  return `<button class="btn small soft fc-cm" data-act="cmgo" data-key="${esc(c.key)}"${lang ? ` data-lang="${esc(lang)}"` : ''} aria-label="${esc(F('Voir les offres de {0} sur eBay ou Cardmarket', cardName(c)))}"><span class="fc-cm-t fc-marques">${ebayMarque()}<span>· Cardmarket</span></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></button>`;
}
/* Fenêtre « Voir les offres » (demande du 28/11/2026) : on choisit la langue parmi ses langues (Réglages > Langues)
   et l'état minimum, puis on part sur Cardmarket (page déjà filtrée langue + état) ou sur eBay (recherche avec le nom de la
   carte dans la langue choisie ; eBay n'a pas de filtre d'état fiable pour les cartes, les vendeurs l'écrivent librement).
   Les choix restent pour la session (l'état est le même que les puces de l'onglet Prix). */
let cmLangSel = null; // null = toutes mes langues
// opts.cond : état de départ (lots du Mode Live : l'état choisi pour la carte) ; opts.keep : ne pas redessiner l'écran à la fermeture
function openCmSheet(key, lang0, opts) {
  const c = BYKEY.get(key); if (!c) return; opts = opts || {};
  const mine = (visibleLangs(c).length ? visibleLangs(c) : c.langs).filter(l => !(c.inf || []).includes(l));
  let lang = mine.length === 1 ? mine[0] : [lang0, cmLangSel].find(l => l && mine.includes(l)) || null;
  let cond = COND_RANK[opts.cond] != null ? opts.cond : COND_RANK[cmCond] != null ? cmCond : S.minCond;
  // opts.doc : document où ouvrir la fenêtre (la fenêtre flottante du Mode Live a le sien, sinon la fenêtre s'ouvrait cachée derrière, 14/12/2026)
  const doc = opts.doc || document;
  const d = doc.createElement('dialog'); d.className = 'sheet cm-sheet';
  const draw = () => {
    const ls = lang ? [lang] : mine;
    const cmUrl = !c.cm ? `https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}` : cmProductUrl(c, ls.filter(l => CM_LANG[l]).length === c.langs.filter(l => CM_LANG[l]).length ? [] : ls.filter(l => CM_LANG[l]), cond);
    const ql = lang || ls[0];
    const eb = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(PKM ? cardName(c, ql) + ' ' + numLabel(c) + (lang && EBAY_WORD[lang] ? ' ' + EBAY_WORD[lang] : '') : ebayNomJeu(c))}`);
    const chip = (on, act, v, l) => `<button type="button" class="chip${on ? ' on' : ''}" data-${act}="${v}" aria-pressed="${on}">${l}</button>`;
    d.innerHTML = `<form class="sheet-in" method="dialog"><div class="between"><b style="font-size:var(--t-l)">${esc(cardName(c))}</b><span class="sub">${esc(numLabel(c))}</span></div>
    <div class="stack" style="gap:8px"><div class="small" style="font-weight:600">${tr('Langue')}</div><div class="chips wrap">${mine.length > 1 ? chip(!lang, 'l', '', esc(tr('Toutes mes langues'))) : ''}${mine.map(l => chip(lang === l || mine.length === 1, 'l', l, langFlag(l) + esc(tr(LANG[l].name)))).join('')}</div>
    ${S.excluded.length ? '' : `<a class="small" href="#/langues">${tr('Choisir mes langues dans les réglages')}</a>`}</div>
    <div class="stack" style="gap:8px"><div class="small" style="font-weight:600">${tr('État minimum')}</div><div class="chips wrap">${CONDS.slice(0, 6).map(([k, n]) => chip(k === cond, 'c', k, `${condDot(k)}${k}<span class="cnd-n">${esc(tr(n))}</span>`)).join('')}</div></div>
    <div class="cm-go-row"><a class="btn ebay-btn" href="${esc(eb.url)}" target="_blank" rel="noopener${eb.partner ? ' sponsored' : ''}" aria-label="${esc(tr('Voir sur eBay'))}">${EBAY_LOGO}<span aria-hidden="true">↗</span></a><span class="small">${esc(lang ? F('Annonces en {0}', langNames([lang])[0]) : tr('Toutes les annonces'))} · ${tr('état non filtré')}<br>${esc(linkTag(eb))}</span></div>
    ${PKM ? (l => `<div class="cm-go-row"><a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${tr('Vendues')} ↗</a><span class="small">${['eBay', (lang ? langueH(lang) + ' ' : '') + etatH(cond), esc(tr('non gradée'))].join(' · ')}<br>${esc(linkTag(l))}</span></div>`)(CallItVentes.lien(c, { lang, cond })) : ''}
    <div class="cm-go-row"><a class="btn" href="${esc(cmUrl)}" target="_blank" rel="noopener">Cardmarket ↗</a><span class="small">${c.cm ? filtreH(lang, cond, tr('Toutes mes langues')) : tr('recherche par nom')}<br>${tr('lien externe, sans commission')}</span></div>
    <div class="btns"><button class="btn" value="close">${tr('Fermer')}</button></div></form>`;
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-l],[data-c]');
    if (b) { if (b.dataset.c != null) { cond = b.dataset.c; cmCond = cond; } else { lang = b.dataset.l || null; cmLangSel = lang; } draw(); return; }
    if (e.target === d) d.close();
  });
  d.addEventListener('close', () => { d.remove(); if (!opts.keep) render(); });
  draw(); doc.body.appendChild(d); d.showModal();
}
function cmOffers(c, langsSel) {
  if (!c.cm) return `<div class="pad stack" style="margin-top:16px"><a class="extlink" href="https://www.cardmarket.com/fr/${GI.cm}/Products/Search?searchString=${encodeURIComponent(c.n.en || cardName(c))}" target="_blank" rel="noopener"><b>Chercher sur Cardmarket</b><span class="small">lien externe, sans commission</span></a></div>`;
  const cond = COND_RANK[cmCond] != null ? cmCond : S.minCond;
  const langs = langsSel.filter(l => CM_LANG[l]);
  const condLabel = cond === 'MT' ? 'Mint' : F('{0} ou mieux', cond);
  // L'état est déjà choisi juste au-dessus (pastilles) : pas besoin de le répéter sur chaque ligne (04/12/2026)
  const row = (label, ls) => `<a class="extlink" href="${cmProductUrl(c, ls, cond)}" target="_blank" rel="noopener" aria-label="${esc(label.replace(/<[^>]+>/g, '') + ' · ' + condLabel)}"><b>${label}</b><span class="small" aria-hidden="true">↗</span></a>`;
  return `<div class="sect between"><h2 class="h2">Premier prix par langue</h2><span class="sub">Cardmarket</span></div>
  <div class="pad"><div class="small" style="font-weight:600;margin-bottom:6px">État minimum</div></div>
  <div class="pad chips scroll">${CONDS.slice(0, 6).map(([k, n]) => `<button class="chip${k === cond ? ' on' : ''}" data-act="cmcond" data-v="${k}" aria-pressed="${k === cond}" title="${esc(tr(n))}">${condDot(k)}${k}<span class="cnd-n">${esc(tr(n))}</span></button>`).join('')}</div>
  <div class="pad stack" style="margin-top:10px">
    <div class="cm-langs">${langs.map(l => row(langFlag(l) + esc(tr(LANG[l].name)), [l])).join('')}</div>
    ${langs.length > 1 ? row(esc(tr('Toutes mes langues')), langs) : ''}
    ${langs.length ? '' : row('Toutes les langues', [])}
    <div class="small">Liens externes, sans commission. CallIt! ne lit pas les offres à ta place.</div>
  </div>`;
}
