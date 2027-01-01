/* CallIt! · Prix et cote : devises, une seule règle de cote pour tout l'écran, et la phrase qui l'explique. */
'use strict';

/* ---------- Prix et devise ---------- */
// Sans son taux (fichier des taux pas arrivé), on compte en euros : jamais un montant en euros avec le signe d'une autre monnaie (24/12/2026)
const userCur = () => { const c = S.currency !== 'auto' ? S.currency : (COUNTRY[S.country] || COUNTRY.FR).cur; return rate(c) ? c : 'EUR'; };
const sansCent = cur => cur === 'JPY' || cur === 'HUF' || cur === 'ISK'; // monnaies sans centimes
const fmtCache = {};
function money(v, cur, dec) {
  cur = cur || userCur();
  if (v == null || isNaN(v)) return '—';
  if (sansCent(cur)) dec = 0;
  else if (dec == null) dec = Math.abs(v) >= 1000 ? 0 : 2;
  const k = cur + dec;
  if (!fmtCache[k]) fmtCache[k] = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, minimumFractionDigits: dec, maximumFractionDigits: dec, currencyDisplay: 'narrowSymbol' });
  const t = fmtCache[k].format(v);
  return cur === 'RON' ? t.replace(/L$/, 'lei') : t; // le leu s'écrivait « 5 L » en français, en allemand et en espagnol
}
// Un total (valeur d'une collection) : arrondi à l'unité, 610 € et pas 610,28 € (modèle d'écran du 27/11/2026) ; sous 10 €, les centimes restent,
// comme pour un prix (« 2 € » en tête d'un set, « 1,76 € » sur sa seule carte, 25/12/2026)
// money, moneyR et prixEn écrivent un montant déjà dans la monnaie donnée ; un prix en euros passe d'abord par toUser() (ou par eur() et eurR())
const moneyR = (v, cur) => (v == null || isNaN(v) ? '—' : Math.abs(v) < 10 && Math.abs(v - Math.round(v)) >= 0.005 ? money(v, cur, 2) : money(Math.round(v), cur, 0));
const curSym = () => money(0, null, 0).replace(/[\d\s.,-]/g, ''); // €, $, £, kr… à côté d'une case
const rate = cur => (RATES.rates || {})[cur];

// À partir de 10 (€, $…), sans centimes et arrondi à l'unité supérieure : 388 € et pas 387,93 € (28/11/2026 :
// « illisible, on dirait que ça a été vendu pour 4k »). En dessous, les centimes restent : 2,49 € n'est pas 3 €.
// Un seul arrondi pour tous les prix, dans tous les jeux (25/12/2026) : la cote Pokémon avait le sien, de 5 en 5 puis de 50 en 50,
// et la même carte était à 345 € en haut de sa fiche, à 344 € dans sa courbe.
const arrondi = v => (Math.abs(v) >= 10 ? Math.sign(v) * Math.ceil(Math.abs(v) - 1e-9) : Math.round(v * 100) / 100);
const prixEn = (v, cur) => { if (v == null || isNaN(v)) return '—'; const x = arrondi(v); return money(x, cur, Math.abs(x) >= 10 ? 0 : undefined); };
// Convertit des euros (cote Cardmarket) dans la devise de l'utilisateur
function eur(v) { const cur = userCur(), r = rate(cur); return prixEn(r && v != null ? v * r : v, r ? cur : 'EUR'); }
const toUser = v => { const r = rate(userCur()); return v == null ? null : (r ? v * r : v); };
// Un prix en euros, dans la monnaie de l'utilisateur et tel qu'on le lit : un total, un écart ou une plus-value part de là
const prixAff = v => (v == null ? null : arrondi(toUser(v)));
const fromUserToEur = v => { const r = rate(userCur()); return r ? v / r : v; };
// Un montant tapé garde sa monnaie (cur) : montré dans celle d'aujourd'hui, au centime près. Sans monnaie notée : celle du moment.
const saisi = (v, cur) => {
  if (v == null || !cur || cur === userCur()) return v;
  const k = sansCent(userCur()) ? 1 : 100; return Math.round(toUser(curToEur(v, cur)) * k) / k;
};
const wishMax = x => saisi(x.max, x.cur); // prix max d'une envie
// Montants ronds écrits en euros (5, 20, 50…) : × 1 en dollars, livres et francs suisses, × 10 en couronnes suédoises, × 500 en forints
// (« IR et SIR à moins de 5 Ft » ne trouvait aucune carte, 24/12/2026)
let ECH = [0, 1];
const echDevise = () => {
  const r = rate(userCur()) || 1; if (ECH[0] === r) return ECH[1];
  const x = Math.log10(r), n = 10 ** Math.floor(x), loin = k => Math.abs(Math.log10(k) - x);
  ECH = [r, +[n, 2 * n, 5 * n, 10 * n].reduce((a, b) => (loin(b) < loin(a) ? b : a)).toPrecision(1)]; return ECH[1];
};
const eurNote = v => userCur() === 'EUR' || !rate(userCur()) ? '' : prixEn(v, 'EUR') + ' sur Cardmarket';
const pf = (c, f) => (c.p ? c.p[DB.priceFields.indexOf(f)] : null);

/* <cote> Cote CallIt! : une seule règle pour toute l'appli, la même que cote_mesures() dans outils/releve_prix.py
   (outils/test_cote.py vérifie que les deux donnent les mêmes résultats, et mesure la règle sur les archives).
   Prix retenu : la plus basse des moyennes de vente sur 7 et 30 jours, jamais sous l'offre la moins chère.
   Mesuré le 25/11/2026 sur 4 369 cartes vendues entre le 23 et le 25/11 : elle tombe plus près de la vente suivante
   que la « tendance » de Cardmarket (erreur médiane 21 % contre 25 %), parce qu'une vente isolée très chère ne la fait pas monter. */
const COTE = { ARTEFACT: 0.02, ACCORD: 1.25, ECART: 2, TOLERANCE: 0.5, BAS: [5, 10], BAS_10: [3, 5], FOURCHETTE: [[0.5, 1.75], [0.65, 1.4], [0.75, 1.25]], RANG: { moy: 3, tendance: 2, bas: 1 } };
// Cote d'un jeu de mesures : { v, lo, hi, conf (0 faible, 1 moyenne, 2 bonne), src } ou null
function coteDe(low, trend, a1, a7, a30) {
  const P = v => (typeof v === 'number' && v > 0 ? v : null);
  low = P(low); trend = P(trend); a1 = P(a1); a7 = P(a7); a30 = P(a30);
  const moy = [a1, a7, a30].filter(x => x);
  let v, src;
  if (a7 && a30) { v = Math.min(a7, a30); src = 'moy'; if (low && low > v) v = Math.min(low, Math.max(a7, a30)); } // jamais sous l'offre la moins chère, tant que les ventes récentes vont jusque-là
  else if (a7 || a30) { v = a7 || a30; src = 'moy'; }
  else if (a1) { v = a1; src = 'moy'; }
  else if (trend && trend > COTE.ARTEFACT) { v = trend; src = 'tendance'; } // 0,02 : ce que Cardmarket affiche quand il ne calcule pas de tendance
  else if (low) { v = low; src = 'bas'; }
  else return null;
  // Trois doutes, notés 0 (aucun), 1 ou 2 : la confiance suit le plus fort
  let ventes = 2, offres = 0, cher = 0;
  if (moy.length >= 2) { const mx = Math.max(...moy), mn = Math.min(...moy), e = mx / mn; ventes = e < COTE.ACCORD || mx - mn < COTE.TOLERANCE ? 0 : e < COTE.ECART ? 1 : 2; } // les dernières ventes ne sont pas au même prix
  if (low && v >= 1) { // des offres nettement en dessous de la cote (cartes abîmées, autres langues)
    const r = v / low, [moyen, faible] = v >= 10 ? COTE.BAS_10 : COTE.BAS;
    offres = r < moyen ? 0 : r < faible ? 1 : 2;
    if (ventes === 1 && r < COTE.ECART) ventes = 0; // ventes un peu dispersées, mais rien en vente à moitié prix : la cote tient
  }
  if (low && low - v >= COTE.TOLERANCE) { const r = low / v; cher = r < COTE.ACCORD ? 0 : r < COTE.ECART ? 1 : 2; } // plus rien en vente à ce prix : les offres commencent au-dessus
  const conf = 2 - Math.max(ventes, offres, cher), [bas, haut] = COTE.FOURCHETTE[conf]; // fourchette : la vente suivante y tombe 3 fois sur 4
  return { v, lo: Math.min(v * bas, ...moy), hi: Math.max(v * haut, ...moy), conf, src };
}
// Cote d'un produit : ses mesures normales, sauf si seules les mesures holo ou reverse disent mieux
function coteProduit(normal, holo) {
  const n = coteDe(...normal), h = coteDe(...holo);
  if (n && (!h || COTE.RANG[n.src] >= COTE.RANG[h.src])) return n;
  if (h) { h.holo = true; return h; }
  return n;
}
/* </cote> */
// Mesures holo ou reverse d'une carte : elles sont dans le relevé du jour (la base ne garde que la tendance)
function holoM(c) {
  const src = c.x ? PRIX_PLUS : PRIX, g = f => (src && c.cm ? src.get(c.cm, f) : null);
  return [g('lowHolo'), pf(c, 'trendHolo'), g('avg1Holo'), g('avg7Holo'), g('avg30Holo')];
}
let DUP_CM = new Set(); // liens Cardmarket qui servent à plusieurs cartes : leur prix est à confirmer
// Cote d'une carte Pokémon : { v, lo, hi, conf, src, holo, m (mesures retenues : bas, tendance, hier, 7 j, 30 j),
// d (moyenne 7 j contre moyenne 30 j : seulement pour les phrases qui parlent des ventes), dup } ou null. L'évolution sur 30 jours : evolDe()
function quoteFill(q, m, c) {
  q.m = m; q.d = m[3] > 0 && m[4] > 0 ? m[3] / m[4] - 1 : null;
  if (c.cm && DUP_CM.has(c.cm)) { q.dup = true; q.conf = 0; q.lo = Math.min(q.lo, q.v * COTE.FOURCHETTE[0][0]); q.hi = Math.max(q.hi, q.v * COTE.FOURCHETTE[0][1]); }
  return q;
}
function quote(c) {
  if (c._q !== undefined) return c._q;
  let q = null;
  if (c.p && PKM) {
    const n = [pf(c, 'low'), pf(c, 'trend'), pf(c, 'avg1'), pf(c, 'avg7'), pf(c, 'avg30')], h = holoM(c);
    q = coteProduit(n, h);
    if (q) quoteFill(q, q.holo ? h : n, c);
  }
  return (c._q = q);
}
// Cote de la version holo ou reverse, quand la carte a aussi une version normale
function quoteHolo(c) {
  if (c._qh !== undefined) return c._qh;
  // Les reverses n'existent pas avant la Legendary Collection (mai 2002) : sur ces cartes, les mesures « holo »
  // de Cardmarket sont des annonces mal rangées (ex. Raichu Fossile holo : 17 € « reverse » contre 41 € normal). On ne les montre pas.
  if (PKM && c.set && c.set.reg === 'en' && (c.set.date || '9') < '2002-05-24') return (c._qh = null);
  const q = PKM && c.p ? quote(c) : null, h = q && !q.holo ? holoM(c) : null, x = h ? coteDe(...h) : null;
  if (x) x.holo = true;
  return (c._qh = x ? quoteFill(x, h, c) : null);
}
/* La carte se choisit-elle « Normale / Reverse » (fiche, Scanner, Analyse) ? Il faut une cote reverse, et une carte qui existe ainsi :
   commune, peu commune, rare ou holo rare. Sur les ex, V, étoiles, secrètes et promos, Cardmarket range parfois quelques annonces
   sous « reverse » : ce n'est pas une version (Gobou ☆ : 280 € « reverse » contre 5 682 €, 02/01/2027). */
const REV_RAR = /^(common|uncommon|rare|holo rare|rare holo)$/i;
function enReverse(c) {
  const r = c ? (rar(c) || '').trim() : ''; // rareté inconnue : seulement les sets d'Asie, où elle manque souvent
  if (!PKM || !c || c.x || !c.set || /P$|^pop/.test(c.set.id) || /promo|McDonald/i.test(c.set.name.en || '') || /[☆★]| Star$| ex( δ)?$/.test(c.n && c.n.en || '') || !(REV_RAR.test(r) || c.set.reg === 'ja' && /^(none)?$/i.test(r))) return false;
  if (c.set.reg !== 'ja' && /^[a-z]/i.test(c.num) || c.set.count && parseInt(c.num, 10) > c.set.count) return false; // H30, RC12, au-delà du set : une série à part
  const f = finitionCarte(c); return !(f && f.cristal) && !!quoteHolo(c);
}
// Pourquoi la confiance n'est pas bonne (clé de COTE_POURQUOI), '' si elle l'est : le doute le plus fort de coteDe()
function coteWhy(q) {
  if (q.dup) return 'dup';
  if (q.src !== 'moy') return q.src;
  if (q.conf === 2) return '';
  const [low, , a1, a7, a30] = q.m, moy = [a1, a7, a30].filter(x => x > 0), doute = 2 - q.conf;
  if (moy.length < 2) return 'peu';
  if (low > 0 && low - q.v >= COTE.TOLERANCE && low / q.v >= (doute === 2 ? COTE.ECART : COTE.ACCORD)) return 'cher';
  const mx = Math.max(...moy), mn = Math.min(...moy), e = mx - mn < COTE.TOLERANCE ? 1 : mx / mn;
  let ventes = e < COTE.ACCORD ? 0 : e < COTE.ECART ? 1 : 2;
  if (ventes === 1 && low > 0 && q.v >= 1 && q.v / low < COTE.ECART) ventes = 0;
  return ventes === doute ? (doute === 2 ? 'ecart' : 'varie') : 'offres';
}
const COTE_POURQUOI = {
  dup: 'Prix à confirmer : cette cote est peut-être celle d’une autre version de la carte.',
  bas: 'Pas de vente récente : c’est le prix de l’offre la moins chère.',
  tendance: 'Pas de vente récente : c’est la tendance donnée par Cardmarket.',
  peu: 'Très peu de ventes récentes.',
  ecart: 'Les dernières ventes vont du simple au double, ou plus : l’état et la langue comptent beaucoup.',
  varie: 'Les dernières ventes ne sont pas toutes au même prix : l’état et la langue comptent.',
  offres: 'Des cartes sont en vente bien moins cher, souvent abîmées ou dans une autre langue.',
  cher: 'Les cartes en vente sont plus chères que les dernières ventes.'
};
// Toutes les raisons d'une confiance moyenne ou faible, avec les chiffres (fiche carte) : les mêmes doutes que coteDe(),
// du plus fort au plus faible. Chaque phrase dit ce qui a été comparé.
function coteWhyAll(q) {
  const one = coteWhy(q); if (!one) return [];
  if (q.dup || q.src !== 'moy') return [COTE_POURQUOI[one]];
  const [low, , a1, a7, a30] = q.m, moy = [['hier', a1], ['moyenne 7 jours', a7], ['moyenne 30 jours', a30]].filter(x => x[1] > 0);
  if (moy.length < 2) return [COTE_POURQUOI.peu];
  const out = [], mx = moy.reduce((a, b) => (b[1] > a[1] ? b : a)), mn = moy.reduce((a, b) => (b[1] < a[1] ? b : a));
  const e = mx[1] - mn[1] < COTE.TOLERANCE ? 1 : mx[1] / mn[1];
  let ventes = e < COTE.ACCORD ? 0 : e < COTE.ECART ? 1 : 2, offres = 0, cher = 0;
  if (low > 0 && q.v >= 1) { const r = q.v / low, [moyen, faible] = q.v >= 10 ? COTE.BAS_10 : COTE.BAS; offres = r < moyen ? 0 : r < faible ? 1 : 2; if (ventes === 1 && r < COTE.ECART) ventes = 0; }
  if (low > 0 && low - q.v >= COTE.TOLERANCE) { const r = low / q.v; cher = r < COTE.ACCORD ? 0 : r < COTE.ECART ? 1 : 2; }
  if (cher) out.push([cher, F('Les vendeurs demandent au moins {0}, soit {1} fois ce que les acheteurs ont payé ces derniers jours : la cote suit les ventes, pas les prix demandés.', eur(low), (Math.floor(low / q.v * 10) / 10).toLocaleString(LOCALE))]);
  if (ventes) out.push([ventes, F(ventes === 2 ? 'Les ventes récentes vont de {0} ({1}) à {2} ({3}) : du simple au double ou plus, l’état et la langue comptent beaucoup.' : 'Les ventes récentes vont de {0} ({1}) à {2} ({3}) : l’état et la langue comptent.', eur(mn[1]), tr(mn[0]), eur(mx[1]), tr(mx[0]))]);
  if (offres) out.push([offres, F('Des cartes sont en vente dès {0}, bien sous la cote : souvent abîmées ou dans une autre langue.', eur(low))]);
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
// La cote est-elle la moyenne des ventes des 7 derniers jours ? (sinon elle garde la moyenne du mois, ou l'offre la moins chère)
const coteSuit7j = q => !!(q && q.m && q.m[3] > 0 && Math.abs(q.v - q.m[3]) < 0.005);
// Pourquoi la cote ne suit pas les ventes de la semaine : une phrase avec les chiffres, '' quand elle les suit
function coteFixe(q) {
  if (!q || q.src !== 'moy' || coteSuit7j(q)) return '';
  const [low, , , a7, a30] = q.m;
  if (low > 0 && Math.abs(q.v - low) < 0.005 && a30 > 0 && low > Math.min(a7 || a30, a30))
    return F('La cote reste à {0} : c’est l’offre la moins chère sur {1}, et les acheteurs ont payé moins en moyenne sur le mois ({2}). Elle bougera quand cette offre changera, ou quand les ventes du mois passeront au-dessus.', eurC(q.v), SRC(), eur(a30));
  if (a30 > 0 && a7 > a30 && Math.abs(q.v - a30) < 0.005)
    return F('La cote garde la moyenne des ventes du mois ({0}) : les ventes des 7 derniers jours sont plus hautes ({1}), elle ne suit une hausse qu’une fois installée.', eur(a30), eur(a7));
  return '';
}
// Prix d'une carte : la cote CallIt! pour Pokémon ; pour les autres jeux, la tendance, sinon le prix bas
// Autres jeux : la tendance (celle de la version brillante pour une carte qui n'existe qu'ainsi : mesures() dans outils/jeux_commun.py),
// sinon l'offre la moins chère. C'est aussi la règle du relevé du matin (outils/releve_jeux.py) : le prix et sa courbe se suivent.
const price = c => (!c.p ? null : PKM ? (quote(c) ? quote(c).v : null) : (c.p[1] != null ? c.p[1] : c.p[0] != null ? c.p[0] : c.p[3]));
// Prix tiré de ventes (pas une simple offre) : seul compté pour classer les illustrateurs, une offre isolée peut être à 1 000 000 €
const venteP = c => (!c.p ? 0 : PKM ? price(c) || 0 : c.p[1] || 0);
// Une fourchette ou des frais sont des ordres de grandeur : « 290 à 400 € », « environ 45 € ». Jamais pour un prix : c'est eur()
const roundP = v => { const a = Math.abs(v), st = a < 1 ? 0.01 : a < 10 ? 0.1 : a < 100 ? 1 : a < 1000 ? 5 : a < 10000 ? 50 : 500; return Math.round(v / st) * st; };
function eurR(v) { if (v == null) return '—'; const cur = userCur(), r = rate(cur), x = roundP(r ? v * r : v); return money(x, r ? cur : 'EUR', Math.abs(x) >= 10 ? 0 : 2); }
const eurC = v => eur(v); // la cote d'une carte s'écrit comme tous les prix
const CONF_MOT = ['Faible', 'Moyenne', 'Bonne'];
// 1re, 2e… / 1st, 2nd… / 1., 2. / 1.º : suffixe de rang dans la langue de l'appli
const ordSuffix = n => UI === 'fr' ? (n === 1 ? 're' : 'e') : UI === 'en' ? ([, 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10] || 'th') : UI === 'de' ? '.' : 'º';
const confDot = q => `<i class="cdot c${q.conf}"></i>`;
/* Prix sur la fiche d'une carte Pokémon : cote arrondie, fourchette, confiance, puis les mesures du guide Cardmarket */
function coteSection(c) {
  const q = quote(c), low = q.m[0], why = coteWhy(q), qh = quoteHolo(c), r = setRank(c);
  const ventes = q.src === 'moy', gros = ventes && q.v >= 1; // sans vente récente, ou en dessous d'un euro (on parle de centimes) : pas de fourchette
  const line = (lab, val) => `<div class="cs-line"><span>${lab}</span><b class="num">${val}</b></div>`;
  return `<div class="sect"><h2 class="h2">${tr('Détail de la cote')}</h2></div>
  <div class="pad"><div class="panel cs-bloc">
    <div class="cs-tete">${gros ? `<div><div class="sub">${tr('La plupart des ventes')}</div><div class="cs-four num">${F('{0} à {1}', eurR(q.lo), eurR(q.hi))}</div></div>` : `<div><div class="sub">${tr('Cote')}</div><div class="cs-four num">${eurC(q.v)}</div></div>`}<span class="cs-pill c${q.conf}">${confDot(q)}${F('Confiance {0}', tr(CONF_MOT[q.conf]).toLowerCase())}</span></div>
    ${why ? (w => `<div class="cs-why c${q.conf}"><b>${F('Pourquoi une confiance {0} :', tr(CONF_MOT[q.conf]).toLowerCase())}</b>${w.length > 1 ? `<ul>${w.map(x => `<li>${x}</li>`).join('')}</ul>` : ' ' + w[0]}</div>`)(coteWhyAll(q)) : ''}
    <div class="cs-lines">
      ${low > 0 ? line('Offre la moins chère', eur(low)) : ''}
      ${q.holo ? '' : qh ? line('Version reverse / holo', eurC(qh.v)) : ''}
      ${r && r.of >= 5 ? line(`${tr('Rang dans le set')} <span class="sub">${F('sur {0}', r.of)}</span>`, `${r.rank}<sup>${ordSuffix(r.rank)}</sup>`) : ''}
    </div>
    <p class="hist-note">${q.holo ? tr('Cote de la version holo ou reverse, la seule vendue.') + ' ' : ''}${eurNote(q.v) ? `${eurNote(q.v)} · ${RATES.approx ? tr('taux approximatif') : F('taux BCE du {0}', fdate(RATES.date))}. ` : ''}${ventes ? tr('Cote calculée sur les ventes Cardmarket des 7 et 30 derniers jours, toutes langues et tous états.') + ' ' : ''}${F('Guide de prix Cardmarket du {0}.', fdate(priceDate()))}</p>
  </div></div>`;
}
// Autres jeux : la moyenne 30 jours du guide, seulement si elle va avec nos relevés (à 50 % près) ; fausse pour les cartes rares (24/12/2026)
function moy30(c) {
  const a = pf(c, 'avg30'); if (PKM || !(a > 0)) return a;
  const ch = evolDe(c); if (ch == null) return pf(c, 'trend') >= 1 && !c.pu ? null : a;
  const avant = pf(c, 'trend') / (1 + ch); return Math.max(a, avant) / Math.min(a, avant) <= 1.5 ? a : null;
}
