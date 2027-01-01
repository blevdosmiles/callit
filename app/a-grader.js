/* CallIt! · « À grader ? » : tarifs des sociétés, frais, seuils et calcul. */
'use strict';

/* « À grader ? » : après les contours validés. Le centrage donne la note la plus haute possible ; on la met en face
   de la cote de la carte et du coût d'une note. Les prix des cartes notées et la population viendront plus tard :
   en attendant, liens vers les ventes terminées sur eBay et le rapport de population de PSA. */
/* Où faire grader : sociétés conseillées selon le pays (dossier, « Où faire grader, selon son pays » ; maquette Gradation).
   tiers : [prix d'une carte, valeur déclarée maximale ou null], dans la devise cur, TTC, sans l'envoi. Au-delà du dernier
   plafond, le prix n'a pas été relevé : l'appli renvoie au site. days : délai moyen annoncé ; d : le même en jours ouvrés, pour le tri
   (null : pas relevé). Une formule plus chère peut avoir son propre délai : [prix, plafond, days, d]. info : faits utiles seulement, sans avis ni comparaison (les sociétés sont des partenaires possibles).
   Relevé du 28/12/2026 sur les sites des sociétés (Beckett Europe : site bloqué ce jour-là, prix repris d'un extrait de recherche ; Beckett US : pas relevé).
   À revoir tous les trois mois. Aucun lien partenaire : si une société devient partenaire, le signaler ici (partner: true). */
const GRADE_CO = {
  psa: { cc: 'DE', name: 'PSA', where: 'Francfort, Allemagne', url: 'https://www.psacard.com/en-DE/services/tradingcardgrading', cur: 'EUR', tiers: [[34.99, 450], [49.99, 900, '70 à 80 jours ouvrés', 75], [69.99, 1300, '50 à 60 jours ouvrés', 55], [199, 2200, '25 à 30 jours ouvrés', 27], [349, 4500, '25 à 30 jours ouvrés', 27], [599, 9000, '25 à 30 jours ouvrés', 27]], days: '90 à 100 jours ouvrés', d: 95, info: 'Prix selon la valeur de la carte, retour facturé en plus' },
  cgc: { cc: 'DE', name: 'CGC Cards', where: 'Munich, Allemagne', url: 'https://www.cgccards.com/', cur: 'EUR', tiers: [[22.61, 1000], [61.88, 3000], [113.05, 10000], [321.3, 100000]], days: '50 jours ouvrés', d: 50, info: 'Prix selon la valeur de la carte, retour à partir de 33 €, adhésion annuelle' },
  beckett: { cc: 'DE', name: 'Beckett (BGS)', where: 'Lage, Allemagne', url: 'https://beckett.com/eu', cur: 'EUR', tiers: [[22.95, null]], days: '75 jours ouvrés ou plus', d: 75, info: 'Sous-notes incluses' },
  aura: { cc: 'FR', name: 'Collect Aura', where: 'près de Paris, France', url: 'https://www.collectaura.com/pages/pricing-turnaround', cur: 'EUR', tiers: [[9.9, null]], days: '20 jours ouvrés', d: 20, info: 'Même prix pour toutes les cartes' },
  pca: { cc: 'FR', name: 'PCA', where: 'Paris, France', url: 'https://pcagrade.com/fr/prices', cur: 'EUR', tiers: [[12.9, 249]], days: '6 mois', d: 130 },
  ccc: { cc: 'FR', name: 'CCC', where: 'près de Paris, France', url: 'https://www.cccgrading.com/en/prices', cur: 'EUR', tiers: [[20, 50], [23, 100], [27, 500], [31, null]], days: '25 jours ouvrés', d: 25, info: 'Prix selon la valeur de la carte, 10 jours ouvrés pour 5 € de plus' },
  graad: { cc: 'IT', name: 'GRAAD', where: 'Milan, Italie', url: 'https://graad.eu/en/services-and-prices/graad-standard/', cur: 'EUR', tiers: [[24.4, 200]], days: '15 jours ouvrés', d: 15 },
  ap: { cc: 'DE', name: 'AP Grading', where: 'Schüttorf, Allemagne', url: 'https://www.apgrading.net/', cur: 'EUR', tiers: [[19.9, null]], days: '5 jours ouvrés', d: 5, info: 'Même prix pour toutes les cartes' },
  aog: { cc: 'DE', name: 'AOG', where: 'près de Nuremberg, Allemagne', url: 'https://ao-grading.com/', cur: 'EUR', tiers: [[23.9, 100], [26.9, 250], [36.9, 500]], days: '35 jours ouvrés', d: 35, info: 'Sous-notes incluses, prix selon la valeur de la carte' },
  cgcuk: { cc: 'GB', name: 'CGC Cards', where: 'Londres, Royaume-Uni', url: 'https://www.cgccards.uk/submit/services-fees/cgc', cur: 'GBP', tiers: [[19, 800], [54, 2500], [96, 8000], [288, 80000]], days: '80 jours ouvrés', d: 80, info: 'Prix selon la valeur de la carte' },
  ace: { cc: 'GB', name: 'ACE Grading', where: 'Banbury, Royaume-Uni', url: 'https://acegrading.com/pricing', cur: 'GBP', tiers: [[18, null]], days: '30 jours ouvrés', d: 30, info: 'Plus rapide à partir de 22 £, tarifs à 12 £ et 14 £ pour les membres' },
  psaus: { cc: 'US', name: 'PSA', where: 'États-Unis', url: 'https://www.psacard.com/services', cur: 'USD', tiers: [[39.99, 500], [59.99, 1000, '60 à 70 jours ouvrés', 65], [79.99, 1500, '40 à 50 jours ouvrés', 45], [199, 2500, '20 à 30 jours ouvrés', 25], [349, 5000, '10 à 15 jours ouvrés', 12], [599, 10000, '7 à 10 jours ouvrés', 8]], days: '75 à 85 jours ouvrés', d: 80, info: 'Prix selon la valeur de la carte' },
  cgcus: { cc: 'US', name: 'CGC Cards', where: 'États-Unis', url: 'https://cgccards.com/fees', cur: 'USD', tiers: [[20, 1000], [55, 3000, '10 jours ouvrés', 10], [100, 10000, '5 jours ouvrés', 5], [300, 100000, '2 jours ouvrés', 2]], days: '90 jours ouvrés', d: 90, info: 'Prix selon la valeur de la carte' },
  beckettus: { cc: 'US', name: 'Beckett (BGS)', where: 'Texas, États-Unis', url: 'https://www.beckett.com/grading', cur: 'USD', tiers: [], days: 'délai sur le site', d: null, info: 'Sous-notes incluses' }
};
// Sociétés du pays d'abord, puis les références PSA, CGC et Beckett (dans tous les pays). Sans société locale : la liste GRADE_EU.
const GRADE_EU = ['psa', 'cgc', 'beckett', 'ap'];
const GRADE_FR = ['aura', 'pca', 'ccc', 'psa', 'cgc', 'beckett'], GRADE_DE = ['ap', 'aog', 'psa', 'cgc', 'beckett'], GRADE_US = ['psaus', 'cgcus', 'beckettus'];
const GRADE_BY_COUNTRY = { FR: GRADE_FR, MC: GRADE_FR, BE: GRADE_FR, LU: GRADE_FR, IT: ['graad', 'aura', 'psa', 'cgc', 'beckett', 'ap'], DE: GRADE_DE, AT: GRADE_DE,
  GB: ['ace', 'cgcuk', 'beckettus'], US: GRADE_US, CA: GRADE_US, JP: GRADE_US, AU: GRADE_US };
// Pays sans société sur place : celles de l'Union européenne (ou des États-Unis) restent proposées, avec un rappel sur la douane
const GRADE_ABROAD = new Set(['CH', 'NO', 'IS', 'CA', 'JP', 'AU']);
// Union européenne (et Monaco, dans son territoire douanier) : pas de douane entre ces pays
const GRADE_EU_CC = new Set(['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MC', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK']);
const gradeCustoms = g => g.cc !== S.country && !(GRADE_EU_CC.has(g.cc) && GRADE_EU_CC.has(S.country));
// Formule la moins chère qui accepte une carte de cette valeur (valeur inconnue : la première). null : prix non relevé.
function gradeFormule(g, val) {
  const r = g.cur === 'EUR' ? 1 : rate(g.cur); if (!r) return null;
  return (val == null ? g.tiers[0] : g.tiers.find(([, cap]) => cap == null || val * r <= cap)) || null;
}
function gradeTier(g, val) { const t = gradeFormule(g, val); return t ? t[0] / (g.cur === 'EUR' ? 1 : rate(g.cur)) : null; }
// Délai de cette formule, sinon celui de la société
function gradeDelai(g, val) { const t = gradeFormule(g, val); return t && t[2] ? { days: t[2], d: t[3] } : { days: g.days, d: g.d }; }
// Prix d'une note dans la devise de l'utilisateur, au centime près : 9,90 €, 39,99 €, 32 € (un tarif ne s'arrondit pas comme une cote)
function gradeTxt(v) {
  const cur = rate(userCur()) ? userCur() : 'EUR', x = cur === 'EUR' ? v : v * rate(cur);
  return money(x, cur, Math.abs(x - Math.round(x)) < 0.005 ? 0 : 2);
}
const gradersFor = () => (GRADE_BY_COUNTRY[S.country] || GRADE_EU).map(id => ({ id, ...GRADE_CO[id] }));
// Note la moins chère parmi les sociétés conseillées pour le pays de l'utilisateur, sans l'envoi. null : aucun prix relevé pour cette valeur.
function gradeFee(val) { const xs = gradersFor().map(g => ({ g, fee: gradeTier(g, val) })).filter(x => x.fee != null).sort((a, b) => a.fee - b.fee); return xs[0] || null; }
/* Gain minimum avant de conseiller une gradation (31/12/2026 : « on recommande de grader pour gagner 5 € ? », « au moins 50 € de
   bénef », puis 500 € pour une carte à 5 000 €, « fais une courbe logique »). Selon ce qu'on engage (carte + gradation) : 50 € jusqu'à 100 €,
   puis 86 € à 250, 129 € à 500, 194 € à 1 000, 500 € à 5 000. Il couvre aussi l'envoi, pas compté, et les prix eBay, demandés et pas vendus.
   Tout se règle sur ces deux points [engagé, gain], en euros. */
const GRADE_GAIN = [[100, 50], [5000, 500]];
const gradeGainMin = engage => {
  const [[x0, y0], [x1, y1]] = GRADE_GAIN, base = fromUserToEur(y0 * echDevise()); // « 50 » rond dans la monnaie de la personne
  return base * Math.max(1, engage / x0) ** (Math.log(y1 / y0) / Math.log(x1 / x0));
};
const gradeVaut = (gain, engage) => gain != null && gain >= gradeGainMin(engage);
// Prix de vente à partir duquel la gradation PSA vaut le coup, gain minimum compris (les frais suivent ce prix). null : pas de tarif relevé.
function gradePrixMin(brut) {
  const g = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa']; let v = brut;
  for (let i = 0; i < 9; i++) { const f = gradeTier(g, v); if (f == null) return null; const n = brut + f + gradeGainMin(brut + f); if (n <= v) break; v = n; }
  return v;
}
/* PSA ne rapporte pas assez, mais on peut vouloir la grader pour soi (29/12/2026 : « si c'est pour la protéger et l'embellir, les sociétés qui font payer moins cher » ;
   31/12/2026 : « conseille des petites sociétés comme Collect Aura ») : la moins chère du pays, hors envoi, sans promettre de gain.
   Rien si c'est PSA ou s'il faut passer la douane. */
function gradePourSoi(val) {
  const x = gradeFee(val);
  return x && x.g.name !== 'PSA' && !gradeCustoms(x.g) ? F('Pour la protéger et l’embellir, c’est dès {0} chez {1}, hors envoi.', gradeTxt(x.fee), x.g.name) : '';
}
// Tri choisi par l'utilisateur : prix (par défaut) ou délai ; à égalité, l'ordre du pays. Sans prix ou sans délai relevé : à la fin.
function agSorted(p) {
  const by = S.agSort === 'delai' ? g => gradeDelai(g, p).d : g => gradeTier(g, p), k = g => { const v = by(g); return v == null ? Infinity : v; };
  return gradersFor().map((g, i) => ({ g, i })).sort((a, b) => k(a.g) - k(b.g) || a.i - b.i).map(x => x.g);
}
function agWhere(p) {
  const list = agSorted(p), country = COUNTRY[S.country] || COUNTRY.FR, srt = S.agSort === 'delai' ? 'delai' : 'prix';
  // Replié sur une ligne (16/12/2026 : « super long ») : la liste complète s'ouvre au toucher, ordre neutre inchangé
  return ctrPli('agwhere', F('Où faire grader'), F('{0} sociétés', list.length), `<div class="small">${F('Ton pays : {0}.', `<b>${esc(tr(country.name))}</b>`)} <a href="#/reglages">${F('Changer')}</a><br>${p != null ? F('Prix pour une carte de cette valeur, sans l’envoi.') : F('Prix pour une carte, sans l’envoi.')}</div>
  <div class="chips" role="group" aria-label="${F('Trier par')}"><span class="small" style="align-self:center">${F('Trier par')}</span>${[['prix', 'Prix'], ['delai', 'Délai']].map(([k, l]) => `<button class="chip${srt === k ? ' on' : ''}" data-act="agsort" data-v="${k}" aria-pressed="${srt === k}">${F(l)}</button>`).join('')}</div>
  ${list.map(g => { const fee = gradeTier(g, p), dl = gradeDelai(g, p); return `<a class="panel ag-co" href="${g.url}" target="_blank" rel="noopener">
    <span class="ag-co-top"><b>${esc(g.name)}</b><b class="num">${fee != null ? gradeTxt(fee) : F('voir le site')}</b></span>
    <span class="small">${esc(F(g.where))} · ${dl.d != null ? F('Délai moyen : {0}', esc(F(dl.days))) : esc(F(dl.days))}${gradeCustoms(g) ? ' · ' + F('douane à prévoir') : ''}</span>
    ${g.info ? `<span class="ag-info">${esc(F(g.info))}</span>` : ''}
    <span class="small"><u>${F('Voir le site')}</u> · ${F(g.partner ? 'lien partenaire' : 'lien externe, sans commission')}</span></a>`; }).join('')}
  ${p != null && p < 50 && list.some(g => g.id === 'psa') ? `<div class="note">${F('Sous {0} de valeur, PSA rapporte rarement plus qu’il ne coûte : regarde les sociétés moins chères, ou regroupe plusieurs cartes dans un envoi.', eurR(50))}</div>` : ''}
  ${GRADE_ABROAD.has(S.country) ? `<div class="note">${F('Ces sociétés sont dans un autre pays : vérifie qu’elles acceptent le tien, et compte la douane à l’aller et au retour.')}</div>` : ''}
  ${list.some(g => g.cur && g.cur !== country.cur) ? `<a class="note" href="https://wise.prf.hn/click/camref:1100l6A6Lk" target="_blank" rel="noopener sponsored">${F('Payer dans une autre devise : Wise')} · <u>${F('lien partenaire')}</u></a>` : ''}
  <div class="small">${F('Ce n’est qu’un repère : choisis la société que tu préfères. Tarifs relevés le 28/12/2026 : vérifie le prix sur le site avant d’envoyer tes cartes, et assure le colis.')}</div>`);
}
function agFace(side) {
  const f = side === CTR.side ? { img: CTR.img, L: CTR.L } : CTR.faces[side] || {};
  if (!f.img || !f.L || !CTR.okd.has(f.img)) return null;
  const r = ctrResult(f.L, side); return r && !r.bad ? r : null;
}
// Bordures pas symétriques par design (cartes cristal, certaines holo) : la comparaison avec l'image officielle corrige la mesure
function agRef(c) {
  if (!c) return '';
  const R = CTR.ref && CTR.ref.key === CTR.key ? CTR.ref : null;
  if (R && R.on && R.sh) return `<div class="small">${F('L’avant est comparé à l’image officielle de la carte.')}</div>`;
  if (R && R.wait) return `<div class="small">${F('Mesure de l’image officielle…')}</div>`;
  if (R && R.err) return `<div class="small">${F('Image officielle indisponible pour cette carte.')}</div>`;
  return ''; // bouton « Comparer à l'image officielle » retiré le 28/12/2026, comme sur « Mesurer le centrage »
}
// Choix de la carte sur « À grader ? » : nom (toutes langues) et numéro
function agSearch(v) {
  const box = document.getElementById('agres'); if (!box) return;
  const w = numTape(v.trim()).toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) { box.innerHTML = ''; return; }
  const hits = CARDS.filter(c => !isHidden(c) && w.every(x => Object.values(c.n).some(n => n && n.toLowerCase().includes(x)) || String(c.num).toLowerCase() === x || c.numN === x || numLabel(c).toLowerCase().startsWith(x) || numImprime(c).toLowerCase() === x || (w.length > 1 && codesTapes(c.set).includes(x))))
    .sort((a, b) => (b.set.date || '').localeCompare(a.set.date || '')).slice(0, 12);
  box.innerHTML = hits.length ? hits.map(c => `<button class="line" data-act="agcard" data-key="${esc(c.key)}" style="width:100%;text-align:left;background:none;border:0;font:inherit;color:inherit"><span class="thumb">${cimg(c)}</span><span class="mid"><b>${esc(cardName(c))}</b><span>${esc(setName(c.set))} · ${esc(numCode(c))}${year(c.set) ? ' · ' + year(c.set) : ''}</span></span></button>`).join('') : `<div class="small">${F('Aucune carte trouvée.')}</div>`;
}
/* Verdict « À grader ? » (aussi sur « Ma carte », ma-carte.js). Depuis le 29/11/2026 (parcours carte unique validé) :
   il tient compte de l'état lu par l'Analyse complète (note maximale espérée, ctrNote). Sans état, un bon centrage ne suffit
   plus pour dire « Oui » : « À confirmer », car les coins, les bords et la surface pèsent plus que le centrage. */
// Cote de TON exemplaire (langue et 1re édition choisies au Scanner), comme ctrCote : sans ça, « À grader ? » comparait
// la cote anglaise (ex. Salamèche Team Rocket 50/82 : 2,30 € au lieu de 1,30 € en italien, 16/12/2026)
function agPrix(c) {
  if (CallItVentes.sansCote(c, CTR.first)) return null;
  const v = ctrRev(c) ? quoteHolo(c).v : price(c); if (v == null || !PKM) return v;
  return v * ownLangK(c, CTR.lang) * (CTR.first && (c.f & 2) ? CTR_FIRST_K : 1);
}
/* Prix moyens des cartes notées PSA sur eBay, de PSA 1 à PSA 10 (28/12/2026 : « si tu prends la Rayquaza Star, même en PSA 3
   ça vaut la peine »). Prix DEMANDÉS, pas des ventes, c'est écrit. undefined : pas de carte ; null : en cours ; false : indisponible. */
function agEbay(c) {
  if (!c) return undefined;
  if (!PKM && versionsDe(c) > 1) return false; // One Piece, Yu-Gi-Oh!… : les annonces PSA mélangent les versions d'un même code
  const m = (COUNTRY[S.country] || COUNTRY.FR).ebay, v = PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '0', ed1 = CTR.first && (c.f & 2) ? '1' : '0', k = 'notes|' + c.key + '|' + m + '|' + v + ed1 + (ctrRev(c) ? 'r' : '');
  if (!CTR_PRIX.has(k)) {
    CTR_PRIX.set(k, null);
    fetch(SHARE_API + '/api/ebay/gradees?' + new URLSearchParams({ q: ebayApiQuery(c, ctrRev(c)), m, sport: SPORT_ON ? '1' : '0', v, ed1, ...(ctrRev(c) ? { rev: '1' } : {}) }))
      .then(r => r.ok ? r.json() : false).catch(() => false).then(x => { CTR_PRIX.set(k, x || false); if (document.querySelector('.ag-verdict, .ctr-grader, .ag-att')) render(); });
  }
  return CTR_PRIX.get(k);
}
// Prix demandé (en euros) d'une note PSA pour chiffrer un gain : au moins 3 annonces, au prix du milieu
// (17/12/2026 : une seule annonce à 499 € donnait « +422 € »). null : pas assez d'annonces.
function agPsaPrix(d, g, ed1, c) {
  const x = d && d.devise ? agListe(d, ed1, c)[g] : null;
  return x && x.n >= 3 ? enEur(+x.med, d.devise) : null;
}
// Prix moyen demandé de chaque note en vente (« À grader ? » et sa tuile sous le centrage) : une seule annonce suffit, comme sur la fiche.
// Le tri des annonces est fait par le serveur (cloudflare/ebay.js, prixParNote). Rien d'estimé : pas d'annonce, pas de note.
// 28/12/2026 : les petites notes, « c'est surtout pour les anciennes » ; les récentes (depuis 2017) ont souvent un 10, et
// « si t'as pas 9 ou 10 ça sert à rien » : pour elles, PSA 9 et 10 seulement.
const agRecente = c => !!(c && c.set && c.set.date && c.set.date >= '2017');
// Les prix de la version à l'écran : 1re édition (psa1), reverse (psaR), sinon les autres
const agListe = (d, ed1, c) => (!d ? null : ed1 ? d.psa1 : ctrRev(c) ? d.psaR : d.psa) || {};
function agPrixNotes(d, ed1, c) {
  const P = d && d.devise ? agListe(d, ed1, c) : {}, o = {};
  for (let g = agRecente(c) ? 9 : 1; g <= 10; g++) { const v = P[g] ? enEur(+P[g].moy, d.devise) : null; if (v != null) o[g] = v; }
  return o;
}
// La plus petite note à partir de laquelle la gradation rapporte assez (gradeGainMin), frais compris, hors envoi (3 annonces au moins en tout).
// Au-dessus du dernier palier relevé, on compte 10 % de la valeur : plus que ce que PSA demande pour ces cartes (4 à 10 %).
function agSeuil(d, ed1, p, c) {
  const psaCo = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], P = agListe(d, ed1, c), aff = agPrixNotes(d, ed1, c);
  let s = null, n = 0; if (p == null || !psaCo) return null;
  for (let g = 10; g >= 1; g--) { if (aff[g] == null) continue; const f = gradeTier(psaCo, aff[g]) ?? aff[g] * 0.1; if (!gradeVaut(aff[g] - f - p, p + f)) break; s = g; n += P[g].n; }
  return n >= 3 ? s : null;
}
// Tuile « À grader ? » sous le centrage : le prix moyen de chaque note PSA, l'une après l'autre (28/12/2026). Pas de fondu ni de
// ligne qui glisse : la même ligne reste en place et le prix compte jusqu'au suivant.
function agTuile() {
  const c = CTR.key && BYKEY.get(CTR.key), d = c ? agEbay(c) : false, gp = agPrixNotes(d, !!(c && CTR.first && (c.f & 2)), c);
  const l = Object.keys(gp).map(g => [+g, gp[g]]);
  const prix = l.length ? `<span class="ag-def" role="img" aria-label="${esc(l.map(([g, v]) => `PSA ${g} ${eur(v)}`).join(', '))}" data-ag-def="${esc(JSON.stringify(l))}">PSA ${l[0][0]} · <b class="num">${eur(l[0][1])}</b></span>` : '';
  if (l.length > 1) requestAnimationFrame(agDefile);
  return `<a class="ctr-choix${d === null ? ' ag-att' : ''}" href="#/a-grader"><b>${F('À grader ?')}</b>${prix}<span class="small">${F(l.length ? 'Prix moyen demandé' : 'Note possible et prix')}</span><span class="ctr-choix-go" aria-hidden="true">›</span></a>`;
}
// 0,7 s de passage d'un prix au suivant ; chaque prix reste 3 s en tout, 2 s quand il y a plus de 3 notes. Tout dépend de l'heure : un écran redessiné reprend là où il en était.
let agDefT = 0;
function agDefile() {
  const el = document.querySelector('[data-ag-def]'); clearTimeout(agDefT); if (!el) return;
  const l = JSON.parse(el.dataset.agDef), n = l.length; if (n < 2) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.innerHTML = l.map(([g, v]) => `PSA ${g} · <b class="num">${eur(v)}</b>`).join('<br>'); return; }
  const D = n > 3 ? 2000 : 3000, t = Date.now() % (D * n), i = Math.floor(t / D), q = Math.max(0, t % D - D + 700) / 700, k = q * q * (3 - 2 * q);
  const a = l[i], b = l[(i + 1) % n], h = `PSA ${k < 0.5 ? a[0] : b[0]} · <b class="num">${eur(a[1] + (b[1] - a[1]) * k)}</b>`;
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
  if (q > 0) requestAnimationFrame(agDefile); else agDefT = setTimeout(agDefile, Math.max(16, D - 699 - t % D));
}
function agCalc() {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, rr = agFace('recto'), rv = agFace('verso');
  // Bordure holo ou sans bordure : recto pas symétrique par design. Sans comparaison à l'image officielle, sa mesure
  // n'est qu'une indication et ne limite pas la note ; le verso fait foi.
  const uneven = CTR.type === 'full', rrOk = rr && (!uneven || rr.ref) ? rr : null;
  const psaCtr = Math.min(rrOk ? rrOk.psa : 10, rv ? rv.psa : 10), p = c ? agPrix(c) : sc ? sc.p : null;
  const lu = ctrIaFaces().length > 0, N = lu ? ctrNote() : null, psa = N ? Math.min(psaCtr, N.hi) : psaCtr;
  const fee = gradeFee(p), ed1 = !!(c && CTR.first && (c.f & 2)), d = agEbay(c);
  const aff = agPrixNotes(d, ed1, c), seuil = agSeuil(d, ed1, p, c);
  // Gain une fois notée : prix PSA visé − frais PSA (selon la valeur déclarée) − prix brut, hors envoi (groupé, il se partage entre les cartes)
  const psaCo = GRADE_CO[S.country === 'US' ? 'psaus' : 'psa'], gv = agPsaPrix(d, Math.min(10, psa), ed1, c);
  const frais = gv != null && psaCo ? gradeTier(psaCo, gv) : null, gain = gv != null && frais != null && p != null ? gv - frais - arrondi(p) : null; // la cote telle qu'elle est affichée
  // Moins de 3 annonces à cette note : leur prix moyen suffit pour dire non (un prix demandé est plutôt trop haut), jamais pour dire oui
  const g0 = Math.min(10, psa), f0 = gain == null && aff[g0] != null && p != null && psaCo ? gradeTier(psaCo, aff[g0]) : null;
  const gainN = gain != null ? gain : f0 != null ? aff[g0] - f0 - arrondi(p) : null, trop = gainN != null && gainN > 0 && !gradeVaut(gainN, arrondi(p) + (gain != null ? frais : f0));
  const pMin = p != null ? gradePrixMin(p) : null;
  let verdict, why, cls;
  if (!rr && !rv && !N) return { c, sc, rr, rv, uneven, rrOk, psa, psaCtr, p, fee, N, vide: true };
  if (!rrOk && !rv && !N) { verdict = 'À confirmer'; why = F('Les bordures de l’avant de cette carte ne sont pas égales : mesure l’arrière pour une note fiable.'); cls = 'mid'; }
  else if (gainN != null && gainN <= 0) { verdict = 'Plutôt non'; why = F('En PSA {0}, elle se vend environ {1} sur eBay : moins que sa cote ({2}) plus la gradation ({3}).', psa, eur(gv ?? aff[g0]), eurC(p), eurR(frais ?? f0)); cls = 'no'; }
  else if (trop) { verdict = 'Plutôt non'; why = F('En PSA {0}, tu gagnerais seulement environ {1}, frais compris.', psa, eur(gainN)); cls = 'no'; }
  else if (gain != null && !N) { verdict = 'À confirmer'; why = F('En PSA {0}, elle rapporterait environ {1} de plus que sans note, frais compris. Il reste à voir les coins, les bords et la surface avant de payer une gradation.', psa, eur(gain)); cls = 'mid'; }
  else if (gain != null) { verdict = 'Oui, ça peut valoir le coup'; why = F('Note maximale espérée : PSA {0}. Elle rapporterait environ {1} de plus que sans note, frais compris.', psa, eur(gain)); cls = 'yes'; }
  else if (seuil != null && psa >= seuil) { verdict = N ? 'Oui, ça peut valoir le coup' : 'À confirmer'; why = F('D’après les prix demandés, la faire noter rapporte dès PSA {0}, frais compris.', seuil) + (N ? '' : ' ' + F('Il reste à voir les coins, les bords et la surface avant de payer une gradation.')); cls = N ? 'yes' : 'mid'; }
  else if ((c || sc) && p != null && fee && p < fee.fee) { verdict = 'Plutôt non'; why = F('La carte vaut environ {0} : moins que la gradation (environ {1}).', eurC(p), eurR(fee.fee)); cls = 'no'; }
  else if (agRecente(c) && psa <= 8) { verdict = 'Plutôt non'; why = (N && N.hi < psaCtr ? F('L’état limite la note à PSA {0} au mieux.', psa) : F('Le centrage limite la note à PSA {0} au mieux.', psa)) + ' ' + F('Pour une carte récente, sans PSA 9 ou 10, ça vaut rarement le coup.'); cls = 'no'; }
  else if (psa <= 7) { // une vieille carte chère peut valoir le coup même avec une petite note : sans prix pour le dire, pas de « non » (28/12/2026)
    const chere = p != null && fee && p >= 4 * fee.fee;
    verdict = chere ? 'À voir' : 'Plutôt non'; cls = chere ? 'mid' : 'no';
    why = (N && N.hi < psaCtr ? F('L’état limite la note à PSA {0} au mieux.', psa) : F('Le centrage limite la note à PSA {0} au mieux.', psa)) + (chere ? ' ' + F('Pas assez d’annonces PSA {0} pour chiffrer le gain.', psa) : ''); }
  else if (!N) { verdict = 'À confirmer'; why = F('Le centrage permet un PSA {0}. Il reste à voir les coins, les bords et la surface avant de payer une gradation.', psa); cls = 'mid';
    // Trop peu d'annonces pour chiffrer : on le dit, avec le lien vers celles qui existent
    const pg = d && agListe(d, ed1, c)[Math.min(10, psa)];
    if (pg && pg.n < 3) why += ' ' + F('Pas assez d’annonces PSA {0} pour chiffrer le gain.', psa) + (pg.url ? ` <a href="${esc(ebayLink(pg.url).url)}" target="_blank" rel="noopener sponsored">${F('Voir sur eBay')}</a> <span class="small">(${esc(linkTag(ebayLink(pg.url)))})</span>` : ''); }
  else if (psa >= 9) { // sans prix PSA, pas de « oui » : le prix de vente qu'il faudrait (31/12/2026)
    verdict = 'À voir'; cls = 'mid'; why = F('Note maximale espérée : PSA {0}, centrage et état compris.', psa) + (pMin != null ? ' ' + F('À faire grader si tu peux la vendre plus de {0} en PSA {1}.', eur(pMin), psa) : ''); }
  else { verdict = 'À voir'; why = F('PSA 8 au mieux : la note rapporte moins.'); cls = 'mid'; }
  if (cls === 'no') { const x = gradePourSoi(p); if (x) why += ' ' + esc(x); }
  // Palier PSA appliqué (valeur maximale en euros), pour expliquer les frais
  const tr0 = gv != null && psaCo ? psaCo.tiers.find(([, m]) => m == null || gv * (psaCo.cur === 'EUR' ? 1 : rate(psaCo.cur) || 1) <= m) : null;
  const cap = tr0 && tr0[1] != null ? tr0[1] / (psaCo.cur === 'EUR' ? 1 : rate(psaCo.cur) || 1) : null;
  return { c, sc, rr, rv, uneven, rrOk, psa, psaCtr, p, fee, N, verdict, why, cls, aff, seuil, d, gain, gv, frais, cap };
}
function viewAGrader() {
  const c = CTR.key && BYKEY.get(CTR.key), sc = !c && window.CallItSport ? CallItSport.agInfo(CTR.key) : null, rr = agFace('recto'), rv = agFace('verso');
  const top = `<div class="top top-start">${backBtn()}<h1 class="title">${F('À grader ?')}</h1></div>`;
  if (!rr && !rv) return `${top}${videRiche({ demo: 'grader', titre: F('Ta carte vaut-elle le grading ?'), points: [F('Note la plus probable'), F('Ce que ça peut te rapporter, frais compris')], actions: [['#/scanner', F('Scanner ma carte'), true]] })}${tabs('')}`; // un seul chemin de mesure (17/12/2026)
  const A = agCalc(), { uneven, rrOk, psa, p, verdict, why, cls } = A;
  const fr = r => r ? `${r.lr}/${100 - r.lr} · ${r.tb}/${100 - r.tb}` : '—', frLab = r => r && r.ecard ? ` <span class="ag-sub">${F('haut/droite · gauche/bas')}</span>` : '';
  const q = c ? (PKM ? (cardName(c, 'en') || cardName(c)) + ' ' + numLabel(c) : ebayNomJeu(c)) : sc ? sc.q : '';
  const soldL = g => c ? CallItVentes.lien(c, { lang: CTR.lang, note: 'PSA ' + g, ed1: CTR.first && !!(c.f & 2), rev: ctrRev(c) }) : ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q + ' PSA ' + g)}&LH_Sold=1&LH_Complete=1`);
  const sold = g => soldL(g).url;
  const row = (lab, val, on) => `<div class="ag-row${on ? ' on' : ''}"><span>${lab}</span><b class="num">${val}</b></div>`;
  const prix = Object.values(A.aff); // « Prix selon la note » : replié sur une ligne, du plus bas au plus haut (29/12/2026)
  // Ce qui manque se fait depuis sa ligne, à la place des trois gros boutons sous le verdict (29/12/2026 : « pas très beau »)
  const ligne = (lab, val, faire, lien) => val ? `<div class="ag-line"><span>${lab}</span><b class="num">${val}</b></div>` : `<a class="ag-line" ${lien}><span>${lab}</span><b>${F(faire)}<i aria-hidden="true">›</i></b></a>`;
  return `${top}<div class="pad stack" style="gap:14px">
  ${c && !CTR.pick ? `<div class="panel row ag-card" style="gap:14px;align-items:center"><span class="ag-thumb">${cimg(c)}</span><span class="stack" style="gap:4px;align-items:flex-start"><b style="font-size:var(--t-l)">${esc(cardName(c))}</b><span class="small">${esc(setName(c.set))} · ${esc(numCode(c))}</span><button class="linkbtn small" data-act="agpick">${F('Ce n’est pas la bonne carte ?')}</button></span></div>`
    : sc && !CTR.pick ? `<div class="panel row ag-card" style="gap:14px;align-items:center"><a class="ag-thumb" href="${sc.href}">${sc.thumb}</a><span class="stack" style="gap:4px;align-items:flex-start"><b style="font-size:var(--t-l)">${esc(sc.name)}</b><span class="small">${esc(sc.sub)}</span><button class="linkbtn small" data-act="agpick">${F('Ce n’est pas la bonne carte ?')}</button></span></div>`
    : SPORT_ON && window.CallItSport ? CallItSport.agPick() : `<div class="panel stack" style="gap:8px"><b style="font-size:var(--t-m)">${F('Quelle carte ?')}</b><input class="fld" id="agq" placeholder="${esc(F('Nom ou numéro, ex. {0}', carteExemple('Lugia 149')))}" autocomplete="off"><div class="list" id="agres"></div></div>`}
  <div class="ag-verdict ${cls}" data-reveal="ag"><div class="small">${F('À grader ?')}</div><b class="ag-big">${F(verdict)}</b>
    ${rrOk || rv ? `<span class="ag-pill">${F('Note visée : PSA {0} au mieux', psa)}</span>` : ''}
    <div class="ag-lines">${ligne(F('Avant') + (rr && !rrOk ? ' · ' + F('indication') : '') + frLab(rr), rr && fr(rr), 'Mesurer', 'href="#/centrage" data-act="ctrside" data-v="recto"')}
    ${ligne(F('Arrière'), rv && fr(rv), 'Mesurer', 'href="#/centrage" data-act="ctrside" data-v="verso"')}
    ${ligne(F('Coins, bords et surface'), A.N && F('PSA {0} au mieux', A.N.hi), 'Vérifier', `href="#/scanner${CTR.key ? '?carte=' + encodeURIComponent(CTR.key) : ''}"`)}</div>
    <div class="ag-why">${why}</div></div>
  ${(uneven || CTR.type === 'ecard') && rr ? `<div class="panel stack" style="gap:8px"><b style="font-size:var(--t-m)">${F('L’arrière compte beaucoup ici')}</b><div class="small">${F('Sur ce type de carte, les bordures de l’avant ne sont pas égales par design. L’arrière, avec sa bordure bleue identique sur toutes les cartes, donne la mesure la plus fiable du centrage.')}</div>${uneven ? agRef(c) : ''}</div>` : ''}
  <div class="stack" style="gap:8px">${c || sc ? ctrPli('agprix', F('Prix selon la note'), prix.length ? eur(Math.min(...prix)) + (prix.length > 1 ? ' – ' + eur(Math.max(...prix)) : '') : '', `<div>
    ${sc ? row(F(sc.how === 'moi' ? 'Sans note (ma valeur)' : 'Sans note (prix payé)'), p != null ? eur(p) : '—', false) : row(F('Sans note (cote Cardmarket)'), eurC(p), false)}
    ${[...new Set([...Object.keys(A.aff).map(Number), ...(agRecente(c) ? [] : [8]), 9, 10, Math.min(10, psa)])].sort((a, b) => a - b).map(g => row(`PSA ${g}${g === psa && (rrOk || rv) ? ' · ' + F('ta note visée') : ''}`, `<a href="${esc(sold(g))}" target="_blank" rel="${soldL(g).partner ? 'sponsored ' : ''}noopener">${A.aff[g] != null ? eur(A.aff[g]) : A.d === null ? '…' : F('Ventes eBay')}</a>`, g === psa && (rrOk || rv))).join('')}
    ${A.gain != null ? `<div class="ag-calc"><div class="ag-row"><span>${F('Gain avec PSA {0}', psa)}</span><b class="num ${A.gain > 0 ? 'gain' : 'loss'}">${A.gain > 0 ? '+' : '−'}${eur(Math.abs(A.gain))}</b></div><div class="small">${F('{0} en PSA {1} − {2} de frais PSA − {3} sans note, hors envoi', eur(A.gv), psa, eur(A.frais), eurC(p))}</div>${A.cap != null ? `<div class="small">${F('Frais PSA : {0} pour une valeur jusqu’à {1}, soit {2} % du prix en PSA {3}.', eur(A.frais), eurR(A.cap), Math.max(1, Math.round(A.frais / A.gv * 100)), psa)}</div>` : ''}</div>` : ''}
    <div class="small" style="margin-top:8px">${Object.keys(A.aff).length ? F(A.d.site === 'com' ? 'Prix PSA moyens demandés sur eBay.com, pas des ventes.' : 'Prix PSA moyens demandés sur eBay, pas des ventes.') + ' ' : ''}${ebayLink(ebayHome() + '/').partner ? F('Liens partenaires eBay.') : ''}</div></div>`) : ''}
  ${agWhere(p)}</div>
  ${sc ? `<div class="panel stack" style="gap:6px"><h2 class="h2">${F('Population PSA')}</h2><div class="small">${F('Combien d’exemplaires ont été notés, et combien en 10 : plus une note est rare, plus l’écart de prix est grand.')}</div><a class="extlink" href="https://www.psacard.com/pop" target="_blank" rel="noopener"><b>${F('Rapport de population PSA')}</b><span class="small">${F('lien externe')}</span></a></div>` : ''}
  ${c ? `<div class="stack" style="gap:8px"><h2 class="h2">${F('Tendance')}</h2><div class="panel stack" style="gap:6px" id="hist" data-cm="${c.cm || ''}" data-key="${esc(c.key)}">${c.cm ? `<div class="small">${F('Chargement de l’historique…')}</div>` : `<div class="small">${F('Pas d’historique : cette carte n’est pas sur Cardmarket.')}</div>`}</div></div>
  <div class="panel stack" style="gap:6px"><h2 class="h2">${F('Population PSA')}</h2><div class="small">${F('Combien d’exemplaires ont été notés, et combien en 10 : plus une note est rare, plus l’écart de prix est grand.')}</div><a class="extlink" href="https://www.psacard.com/pop" target="_blank" rel="noopener"><b>${F('Rapport de population PSA')}</b><span class="small">${F('lien externe')}</span></a></div>` : ''}
  ${A.N ? '' : `<div class="small">${F('Le centrage n’est qu’un critère : les coins, les bords et la surface comptent aussi.')}</div>`}
  ${guideLinks([['gradation', 'Faire grader ses cartes'], ['estimer-note-psa', 'Estimer la note PSA']])}
  </div>${tabs('')}`;
}
