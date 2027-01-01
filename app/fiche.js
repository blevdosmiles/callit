/* CallIt! · Fiche d'une carte : onglets, prix, rang dans le set, erreurs connues. */
'use strict';

/* Prix sur la fiche : cote du jour + mini-courbe des moyennes (30 j, 7 j, hier, aujourd'hui) */
// Carte de récompense absente de Cardmarket (Pikachu Illustrator…) : pas de cote, et les annonces eBay bon marché sont
// des reproductions : pas de résumé des prix eBay, une seule mise en garde dans le bloc Prix (04/12/2026)
const evRare = c => PKM && !!c.pr && !c.cm; // pr : carte de récompense (tournoi, concours), outils/evenements_promos.py
function priceSection(c) {
  if (evRare(c)) return `<div class="sect"><h2 class="h2">Prix</h2></div><div class="pad"><div class="note"><b>${tr('Attention aux reproductions')}</b><br>${tr('Les annonces bon marché de cette carte sont presque toujours des copies. Achète-la gradée, ou vérifie-la avant de payer.')}</div></div>`;
  if (!c.p || (PKM && !quote(c))) return `<div class="sect"><h2 class="h2">Prix</h2></div><div class="pad"><div class="note">${F(!PKM ? 'Pas encore de cote {0} pour cette impression.' : c.set.reg === 'ja' ? 'Pas encore de cote {0} pour cette carte (les cartes asiatiques sont moins suivies).' : 'Pas encore de cote {0} pour cette carte.', esc(SRCc(c)))}${c.cml ? ' ' + F('Sur Cardmarket, la version la moins chère de cette carte est à {0}.', eur(c.cml)) : ''}</div></div>`;
  const low = pf(c, 'low'), trd = pf(c, 'trend'), a30 = moy30(c), a7 = pf(c, 'avg7'), a1 = pf(c, 'avg1'), holo = pf(c, 'trendHolo');
  const main = trd != null ? trd : low;
  const steps = [['Moy. 30 j', a30], ['Moy. 7 j', a7], ['Hier', a1], ['Aujourd’hui', trd]].filter(x => x[1] != null && x[1] > 0);
  const chart = steps.length >= 2 ? `<div class="steps">${steps.map(([l, v]) => `<div><div class="lab">${l}</div><div class="num">${eur(v)}</div></div>`).join('')}</div>` : '';
  return `<div class="sect between"><h2 class="h2">Prix</h2><span class="sub">${esc(SRCc(c))}${SRCc(c) === 'Cardmarket' ? ', ' + tr('toutes langues') : ' (' + tr('États-Unis') + ')'}</span></div>
  <div class="pad stack">
    <div class="prices">${trd != null ? `<div><div class="lab">Tendance</div><div class="val num">${eur(main)}</div></div>` : ''}<div><div class="lab">Prix bas</div><div class="val num">${eur(low)}</div></div></div>
    <div class="panel">${chart || `<div class="small">${trd == null ? 'Cardmarket ne calcule pas encore de tendance pour cette carte : seul le prix le plus bas en vente est connu.' : 'Pas assez de ventes récentes pour comparer.'}</div>`}
      ${holo ? `<div class="small" style="margin-top:6px">${F('Version reverse / holo : {0}', eur(holo))}</div>` : ''}
      ${eurNote(main) ? `<div class="small" style="margin-top:4px">${eurNote(main)} · taux ${RATES.approx ? 'approximatif' : 'BCE du ' + fdate(RATES.date)}</div>` : ''}
      ${(() => { const r = setRank(c); return r && r.of >= 5 ? `<div class="small" style="margin-top:6px">${F('Rang dans le set : {0} sur {1} cartes cotées · cote médiane du set {2}', `${r.rank}<sup>${ordSuffix(r.rank)}</sup>`, r.of, eur(r.median))}</div>` : ''; })()}
      <div class="small" style="margin-top:6px">${SRCc(c) === 'Cardmarket' ? `Guide de prix Cardmarket du ${fdate(priceDate())} : une seule cote, toutes langues et tous états confondus.` : F('Prix de cette impression sur {0} (marché américain), converti depuis le dollar.', esc(SRCc(c))) + (c.cml ? ' ' + F('Sur Cardmarket, la version la moins chère de cette carte (toutes impressions) est à {0}.', eur(c.cml)) : '')}</div></div>
  </div>`;
}

/* ---------- Rang dans le set, voisines, phrase-résumé, « À savoir » ---------- */
const numKey = c => { const m = String(c.num).match(/^(\D*)(\d+)(.*)$/); return m ? [m[1], +m[2], m[3]] : [String(c.num), 0, '']; };
const cmpNum = (a, b) => { const x = numKey(a), y = numKey(b); return x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]); };
let SETC = new Map();
function setCards(c) {
  let v = SETC.get(c.s); if (v) return v;
  const all = CARDS.filter(x => x.s === c.s).sort(cmpNum);
  const priced = all.filter(x => price(x) > 0).sort((a, b) => price(b) - price(a));
  const mid = priced.length ? price(priced[Math.floor(priced.length / 2)]) : null;
  v = { all, priced, median: mid }; SETC.set(c.s, v); return v;
}
function setRank(c) {
  const sc = setCards(c), pr = price(c); if (!(pr > 0)) return null;
  return { rank: sc.priced.indexOf(c) + 1, of: sc.priced.length, median: sc.median, ratio: sc.median ? pr / sc.median : null };
}
// Le numéro passe par F() (24/12/2026) : « Précédente · n° TG12 » ou « n° OP01-001 » restait en français dans les autres langues,
// la traduction à l'affichage ne reconnaissait que les numéros faits de chiffres
function neighbours(c) {
  // Venue d'une liste (carte-suivante.js) : ses voisines dans l'ordre choisi, sans leur numéro ; sinon celles du set
  const suite = window.CallItSuite && CallItSuite.voisines(c), all = suite ? [] : setCards(c).all, i = all.indexOf(c), { prev, next } = suite || { prev: all[i - 1], next: all[i + 1] };
  if (!prev && !next) return '';
  const b = (x, dir) => x ? `<a class="nb ${dir}" href="#/carte/${encodeURIComponent(x.key)}">${dir === 'prev' ? icon('back', 16) : ''}<span><span class="small">${suite || x.nn ? F(dir === 'prev' ? 'Précédente' : 'Suivante') : F(dir === 'prev' ? 'Précédente · n° {0}' : 'Suivante · n° {0}', `<span class="nb-n">${esc(x.np || x.num)}</span>`)}</span><b>${esc(cardName(x))}</b></span>${dir === 'next' ? `<span style="transform:scaleX(-1);display:flex">${icon('back', 16)}</span>` : ''}</a>` : '<span></span>';
  queueMicrotask(preparerVoisines);
  return `<div class="pad nbs">${b(prev, 'prev')}${b(next, 'next')}</div>`;
}
// Quand « Précédente / Suivante » arrive à l'écran, leur image se prépare : la carte suivante s'ouvrait sur une place vide (25/12/2026)
let nbsIo = null;
function preparerVoisines() {
  const n = document.querySelector('#app .nbs'); if (nbsIo) nbsIo.disconnect(); if (!n || !window.IntersectionObserver) return;
  nbsIo = new IntersectionObserver(l => {
    if (!l.some(e => e.isIntersecting)) return; nbsIo.disconnect();
    for (const a of n.querySelectorAll('a.nb')) { const c = BYKEY.get(decodeURIComponent(a.hash.slice(8))), t = document.createElement('template'); if (!c) continue; t.innerHTML = cimg(c, { big: true }); const im = t.content.querySelector('img'); if (im) new Image().src = im.src; }
  });
  nbsIo.observe(n);
}
const RAR_INFO = {
  'Common': 'Carte commune, repérable au rond noir en bas de la carte.',
  'Uncommon': 'Carte peu commune, repérable au losange noir en bas de la carte.',
  'Rare': 'Carte rare, repérable à l’étoile noire en bas de la carte.',
  'Holo Rare': 'Rare holo : seule l’illustration brille (effet holographique), le reste de la carte est normal.',
  'Rare Holo': 'Rare holo : seule l’illustration brille (effet holographique), le reste de la carte est normal.',
  'Double rare': 'Double rare : une carte ex à l’illustration classique, avec deux étoiles noires. Facile à trouver dans les boosters.',
  'Ultra Rare': 'Ultra rare : une des raretés hautes du set, en général une carte pleine illustration à la surface texturée.',
  'Illustration rare': 'Illustration rare (AR) : le dessin occupe toute la carte, sans cadre, et montre souvent le Pokémon dans son milieu. Rareté créée avec Écarlate et Violet (2023).',
  'Special illustration rare': 'Illustration spéciale rare (SIR) : la version la plus travaillée d’une carte ex ou Dresseur, avec une scène pleine carte et une surface en relief. C’est la rareté la plus recherchée des sets récents.',
  'Hyper rare': 'Hyper rare : la version dorée de la carte, la plus difficile à tirer du set.',
  'Mega Hyper Rare': 'Méga hyper rare : la rareté la plus haute des sets Méga Évolution.',
  'Secret Rare': 'Rare secrète : son numéro dépasse le nombre officiel de cartes du set (par exemple 105/102).',
  'Shiny rare': 'Rare chromatique : le Pokémon a ses couleurs « shiny », plus rares que ses couleurs habituelles.',
  'Shiny Ultra Rare': 'Ultra rare chromatique : une carte pleine illustration d’un Pokémon aux couleurs « shiny ».',
  'Character Rare': 'Character rare : le Pokémon est mis en scène avec son Dresseur ou dans un décor, en pleine carte.',
  'Character Super Rare': 'Character super rare : une carte V ou VMAX mise en scène avec son Dresseur, en pleine carte.',
  'Radiant Rare': 'Radieuse : un Pokémon chromatique au dessin stylisé, une seule carte Radieuse autorisée par deck.',
  'Amazing Rare': 'Magnifique rare : le Pokémon sort d’un fond arc-en-ciel scintillant.',
  'Promo': 'Carte promo : distribuée hors des boosters (coffrets, événements, magazines).',
  'Classic Collection': 'Classic Collection : réédition d’une carte célèbre pour les 25 ans de Pokémon (Célébrations, 2021).',
  'ACE SPEC Rare': 'ACE SPEC : une carte Dresseur très puissante, limitée à un exemplaire par deck.'
};
/* Erreurs d'impression et variantes connues (Pokémon, de 1999 à aujourd'hui), lues sur Bulbapedia et Poképédia : data/erreurs.json,
   construit par outils/erreurs_vintage.py, chargé à la première fiche ou au premier scan. Les textes sont en français :
   le bloc ne s'affiche que si l'appli est en français. */
let ERREURS = null, erreursLoading = null;
const loadErreurs = () => erreursLoading || (erreursLoading = fetch('data/erreurs.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => (ERREURS = d || { e: [], cartes: {} })));
const ERR_JEU = () => PKM || GAME === 'ygo' || GAME === 'op' || GAME === 'mtg'; // jeux qui ont une liste d'erreurs (data/erreurs.json)
const ERR_SOURCES = { pkm: 'Bulbapedia et Poképédia', ygo: 'Yugipedia', op: 'le site officiel du jeu One Piece et ses communiqués', mtg: 'MTG Wiki' };
const ERR_SORTE = {
  corrigee: ['Erreur corrigée', 'existe avec et sans l’erreur, la version rare est recherchée'],
  non_corrigee: ['Erreur jamais corrigée', 'tous les exemplaires de ce tirage l’ont, sans valeur en plus'],
  encre: ['Défaut d’encre connu', 'seulement quelques exemplaires, à vérifier à l’endroit exact'],
  variante: ['Variante', 'version voulue, souvent prise pour une erreur'],
  texte_fr: ['Faute de la version française', 'toutes les cartes françaises l’ont, sans valeur en plus'],
  errata: ['Errata', 'la règle de la carte a été changée après sa sortie, la carte imprimée reste la même, sans valeur en plus']
};
function knownErrors(c) {
  if (!ERR_JEU() || UI !== 'fr') return '';
  if (!ERREURS) {
    loadErreurs().then(() => { const el = document.querySelector(`[data-errs="${CSS.escape(c.key)}"]`); if (el) el.outerHTML = knownErrors(c); });
    return `<div data-errs="${esc(c.key)}"></div>`;
  }
  const list = (ERREURS.cartes[c.key] || []).map(i => ERREURS.e[i]).filter(Boolean);
  if (!list.length) return '';
  const lang = { FR: 'Version française', DE: 'Version allemande', JP: 'Version japonaise', EN: 'Version anglaise', toutes: 'Toutes les langues' };
  return `<div class="sect fc-err"><h2 class="h2">Erreurs et variantes connues</h2></div><div class="pad"><div class="panel"><ul class="asavoir">${list.map(([t, ti, l, d]) => { const so = ERR_SORTE[t] || [t, '']; return `<li><b>${esc(so[0])}</b> · ${esc(lang[l] || l)}${/^toutes/.test(ti) ? '' : ' · ' + esc(ti)}<br>${esc(d)}<br><span class="small">${esc(so[1][0].toUpperCase() + so[1].slice(1))}.</span></li>`; }).join('')}</ul>
  <div class="small">Sources : ${ERR_SOURCES[GAME] || ERR_SOURCES.pkm}. Une tache ou une faute absente de cette liste n’est pas une erreur rare : c’est un défaut, qui fait baisser la note.</div></div></div>`;
}
/* Points à vérifier au scan (contrefaçon possible). Seulement quand le NOM de la carte et un numéro complet (« 58/102 ») sont
   lus tous les deux, et qu'aucune vraie carte de ce nom ne porte ce numéro avec ce total. Jamais « fausse carte » : le numéro
   a pu être mal lu, on demande de le vérifier sur la carte. */
const scanPlain = x => norm(x).replace(/[^a-z0-9'-]+/g, ' ').trim();
function scanCheck(text, nums, c) {
  if (!PKM || !c || !text || !nums || !nums.length) return '';
  const pairs = nums.filter(([a, b]) => /^\d+$/.test(a) && /^\d+$/.test(b));
  if (!pairs.length) return '';
  const t = ' ' + scanPlain(text) + ' ';
  const nm = Object.values(c.n).map(scanPlain).find(n => n.length >= 4 && t.includes(' ' + n + ' '));
  if (!nm) return '';
  const same = CARDS.filter(x => Object.values(x.n).some(n => scanPlain(n) === nm));
  const cnt = x => totN(x);
  if (pairs.some(([a, b]) => same.some(x => x.numN === a && cnt(x) === b))) return ''; // une vraie carte a ce nom, ce numéro et ce total
  const name = cardName(c);
  const known = pairs.find(([a]) => same.some(x => x.numN === a));
  const why = known
    ? F('Le total « /{1} » ne correspond à aucun set où {2} porte le n° {0}.', known[0], known[1], esc(name))
    : F('Aucune carte {0} ne porte le n° {1}/{2}.', esc(name), pairs[0][0], pairs[0][1]);
  return `<div class="small lv-bel scan-warn"><span class="pastille">${tr('Point à vérifier')}</span> ${why} ${tr('Si c’est bien le numéro imprimé, vérifie l’authenticité dans la fiche.')}</div>`;
}
// Une ligne pour le scan : une version de la carte peut valoir plus (erreur corrigée, variante, défaut d'encre connu),
// ou l'erreur est sur toutes les cartes et ne change rien au prix
function errBrief(c) {
  if (!ERR_JEU() || UI !== 'fr' || !c) return '';
  if (!ERREURS) {
    loadErreurs().then(() => document.querySelectorAll('[data-errb]').forEach(el => { const x = BYKEY.get(el.dataset.errb); el.outerHTML = x ? errBrief(x) : ''; }));
    return `<span data-errb="${esc(c.key)}"></span>`;
  }
  const list = (ERREURS.cartes[c.key] || []).map(i => ERREURS.e[i]).filter(x => x && x[0] !== 'errata');
  if (!list.length) return '';
  const plus = list.filter(x => x[0] === 'corrigee' || x[0] === 'variante' || x[0] === 'encre');
  const autres = n => n > 2 ? ' ' + F('(et {0} autres, voir la fiche)', n - 1) : n === 2 ? ' ' + tr('(et 1 autre, voir la fiche)') : '';
  if (!plus.length) return `<div class="small lv-bel lv-err"><b>Erreur connue, sans effet sur le prix</b> : ${esc(list[0][3])}${autres(list.length)} Toutes les cartes de ce tirage l’ont.</div>`;
  // Version courte (demande du 05/12/2026 : trop long, Oui / Non pas beaux) : le nom de l'erreur, « peut valoir plus »,
  // le détail replié derrière « C'est quoi ? », puis la question avec un choix Oui | Non en un seul bouton à deux cases
  const m = /^«\s*([^»]+?)\s*»\s*:?\s*(.*)$/.exec(plus[0][3]);
  const nom = m ? m[1] : '', det = (m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : plus[0][3]) + (/^toutes/.test(plus[0][1]) ? '' : ' (' + plus[0][1] + ')');
  return `<div class="small lv-bel lv-err lv-err2" data-errq="${esc(c.key)}"><details><summary><b>${nom ? esc(F('Erreur « {0} »', nom)) : tr('Erreur connue')}</b> · ${tr('peut valoir plus')} <span class="err-info" role="button" aria-label="${esc(tr('C’est quoi ?'))}" title="${esc(tr('C’est quoi ?'))}">?</span></summary><div class="err-det">${esc(det)}${autres(plus.length)}</div></details>${errAnswer(c)}</div>`;
}
/* « Ta carte l'a ? » : c'est la personne qui regarde et répond (pas de devinette sur photo). Oui → les ventes eBay de cette
   version (lien partenaire signalé) ; non → la cote affichée vaut pour sa carte. Réponse gardée le temps de la visite. */
const ERR_REP = new Map();
function errAnswer(c) {
  const r = ERR_REP.get(c.key);
  if (r === 'non') return '<span class="err-rep">' + tr('Version normale : la cote vaut pour la carte.') + '</span>';
  if (r === 'oui') {
    const q = `${cardName(c, 'fr')} ${numLabel(c)} (erreur,error,misprint,variante,variant)`;
    const l = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`);
    return `<span class="err-rep">${tr('Compare avec les photos des ventes.')}</span>
<span class="err-row"><a class="btn small" href="${esc(l.url)}" target="_blank" rel="noopener sponsored">Ventes sur eBay</a><span class="small">${esc(linkTag(l))}</span></span>`;
  }
  return `<span class="err-row"><span class="err-q">${tr('Sur la carte ?')}</span><span class="err-seg" role="group"><button type="button" data-err-rep="oui">${tr('Oui')}</button><button type="button" data-err-rep="non">${tr('Non')}</button></span></span>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-err-rep]'); if (!b) return;
  const box = b.closest('[data-errq]'); const c = box && BYKEY.get(box.dataset.errq); if (!c) return;
  e.preventDefault(); e.stopPropagation();
  ERR_REP.set(c.key, b.dataset.errRep);
  box.outerHTML = errBrief(c);
});
function aSavoir(c) {
  const items = [];
  const r = rar(c); if (RAR_INFO[r]) items.push(RAR_INFO[r]);
  if (isVintage(c)) items.push('Carte de l’époque Wizards of the Coast (1999 à 2003), les premières années du jeu en Occident. L’état compte énormément : les bords blanchis font vite baisser le prix.');
  if (c.f & 2) items.push('Existe aussi en 1re édition, avec le tampon « Edition 1 » à gauche sous l’illustration. Ces exemplaires sont nettement plus recherchés.');
  if (c.set.reg === 'ja') items.push('Version asiatique : souvent sortie avant la version anglaise, avec une impression et des couleurs légèrement différentes.');
  if (c.i != null) { const n = nbSignees(c.i); if (n > 1) items.push(F('{0} a signé {1} cartes dans CallIt!.', esc(ill(c)), n) + ` <a href="${artistHref(ill(c))}">${F('Voir son style')}</a>.`); }
  if (c.set.date) items.push(c.set.count ? F('Sortie le {0} dans {1}, un set de {2} cartes officielles.', fdate(c.set.date), esc(setName(c.set)), c.set.count) : F('Sortie le {0} dans {1}.', fdate(c.set.date), esc(setName(c.set))));
  if (c.langs.length > 1) items.push(F('Imprimée en {0} langues : {1}.', c.langs.length, esc(I18N ? andList(langList(c.langs).map(x => tr(x[0].toUpperCase() + x.slice(1)))) : joinFr(langList(c.langs)))));
  if (!items.length) return '';
  return `<div class="sect"><h2 class="h2">À savoir</h2></div><div class="pad"><div class="panel"><ul class="asavoir">${items.map(t => `<li>${t}</li>`).join('')}</ul></div></div>`;
}

/* Fiche carte : en haut, l'image, le prix et la décision (Ajouter, Envie) ; le reste dans des onglets.
   Une seule variation s'affiche (celle du bloc prix, la même règle que la cote). */
let ficheTab = 'prix';
/* Ouvrir la fiche sur ce que le bouton annonçait (01/01/2027) : `data-vise="erreur"` (onglet Infos, « À savoir » déplié) ou
   `data-vise="suite"` (les cartes qui se suivent). La page descend jusque-là dès que le bloc est prêt ; un geste de la personne l'arrête. */
let ficheSavoir = '';
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[data-vise]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const key = decodeURIComponent(a.hash.replace('#/carte/', '').split('?')[0]), erreur = a.dataset.vise === 'erreur';
  if (erreur) { ficheTab = 'infos'; ficheSavoir = key; }
  const fin = Date.now() + 6000; let stop = false, t;
  const arret = () => { stop = true; clearTimeout(t); ['wheel', 'touchmove', 'keydown'].forEach(n => removeEventListener(n, arret)); };
  const cherche = () => {
    if (stop) return;
    const ici = parseHash(), el = ici.parts[0] === 'carte' && ici.parts[1] === key && document.querySelector(erreur ? '.fc-err' : '.ens-w');
    if (el && !document.documentElement.matches('[class*="vt-"]')) { arret(); const h = document.querySelector('#app .top'); scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - (h ? h.offsetHeight : 0) - 48), behavior: calmMotion() ? 'auto' : 'smooth' }); return; }
    if (Date.now() < fin) t = setTimeout(cherche, 120); else arret();
  };
  ['wheel', 'touchmove', 'keydown'].forEach(n => addEventListener(n, arret, { passive: true }));
  t = setTimeout(cherche, 500);
});
// Variation affichée en haut de la fiche (ficheDelta) : la même que la courbe « 1 mois » dessous et que « Ça bouge » (evolDe).
// Version montrée par la carte 3D (choix « Normale / Reverse », fiche-reflets.js) : la cote du haut de la fiche et du dos
// suit cette version (15/12/2026 : « ça ne change pas le prix si je le passe en reverse »)
let FICHE_REV = '';
function ficheCote(c) {
  const qh = PKM && FICHE_REV === c.key ? quoteHolo(c) : null;
  return qh ? { pr: qh.v, q: qh, rev: true } : { pr: price(c), q: PKM ? quote(c) : null, rev: false };
}
window.CallItFicheRev = (c, on) => {
  const avant = FICHE_REV; FICHE_REV = on ? c.key : FICHE_REV === c.key ? '' : FICHE_REV;
  if (avant === FICHE_REV) return;
  const fp = document.querySelector('.fc-top .fc-price'), S = window.CallItSuite, a = S && S.releve(); if (fp) { fp.outerHTML = fichePrice(c); if (S) S.changer(a, on ? 1 : -1); } // les chiffres roulent d'une version à l'autre
  if (window.CallItFiche3DCote) window.CallItFiche3DCote(c);
};
function ficheDelta(c) {
  const e = ficheCote(c).rev ? null : evolDe(c); // version reverse : pas de relevés à part, donc pas de variation
  return e == null ? null : { d: Math.round(e * 100), weak: evolDoute(c) };
}
function fichePrice(c) {
  const fc = ficheCote(c), pr = fc.pr;
  if (!(pr > 0)) return `<div class="panel fc-price"><div class="fc-tete"><div><div class="fc-lab">${tr(evRare(c) ? 'Pas de cote' : 'Pas encore de cote')}</div><div class="fc-vide" aria-hidden="true">–</div></div>${FICHE_PC.matches ? '' : ficheBtns(c)}</div><div class="fc-sous"><div class="small">${c.cml ? F('La version la moins chère de cette carte (toutes impressions) est à {0} sur Cardmarket.', `<b>${eur(c.cml)}</b>`) : evRare(c) ? tr('Carte de récompense très rare, absente de Cardmarket.') : c.set.reg === 'ja' ? tr('Les cartes asiatiques sont peu vendues en Europe.') : ''}</div></div>${offresBtn(c)}</div>`;
  const q = fc.q, bas = q && q.src === 'bas', dl = ficheDelta(c); // sans évolution, la pastille reste à sa place et le dit : même hauteur d'une carte à l'autre
  // « sur 30 jours » se raccourcit (« en 30 j », data-c) quand « La tienne » ne lui laisse pas la place, sur les petits téléphones
  const pill = !dl ? `<span class="fc-pill vide">${tr('Pas encore d’évolution')}</span>` : `<span class="fc-pill ${dl.weak ? 'doux' : !dl.d ? '' : dl.d > 0 ? 'up' : 'down'}" data-c=" ${F('en {0} j', moversJours())}">${dl.d > 0 ? '+' : ''}${dl.d} %<span class="fc-j"> ${F('sur {0} jours', moversJours())}</span>${dl.weak ? `<span class="fc-ac"> · ${tr('à confirmer')}</span>` : ''}</span>`;
  const src = PKM ? F(fc.rev ? 'Cote Cardmarket du {0}, version reverse' : c.f & 2 ? 'Cote Cardmarket, toutes éditions et langues' : 'Cote Cardmarket du {0}, toutes langues', new Date((priceDate() || '').slice(0, 10) + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })) : c.pu ? 'TCGplayer (' + tr('États-Unis') + ')' : F('{0}, toutes langues', esc(SRC()));
  return `<div class="panel fc-price"><div class="fc-tete"><div><div class="fc-lab">${bas ? tr('Offre la moins chère') : tr('Vaut environ')}</div><div class="fc-v num" style="--nb:${eurC(pr).replace(/<[^>]*>/g, '').replace(/&[#\w]+;/g, ' ').length}">${eurC(pr)}</div></div>${FICHE_PC.matches ? '' : ficheBtns(c)}</div><div class="fc-sous"><div class="small">${src}</div><div class="fc-evo">${laTienne(c)}<div class="fc-ev">${pill}</div></div></div>${offresBtn(c, fc.rev ? fc.q.m[0] : undefined)}</div>`;
}
/* « La tienne 🇫🇷 NM : 133 € » : la cote mélange toutes les langues ; la mienne tient compte de sa langue et de son état, comme dans Ma collection.
   Les deux sont écrits, sinon on ne comprend pas pourquoi les valeurs diffèrent (31/12/2026). Rien si c'est la même valeur. */
function laTienne(c) {
  const l = collection.filter(it => it.key === c.key), v = l.map(it => ownValue(it, c)); if (!l.length || !v.every(Boolean)) return '';
  const n = l.reduce((t, it) => t + (it.qty || 1), 0), tot = `<b class="num">${ownMoney(v.reduce((t, x, i) => t + x.u * (l[i].qty || 1), 0))}</b>`, it = l[0];
  if (n > 1) return `<button type="button" class="fc-tienne" data-act="fcmiens">${F('Tes {0} cartes : {1}', n, tot)}</button>`;
  return v[0].how === 'cote' ? '' : `<button type="button" class="fc-tienne" data-act="edit" data-id="${esc(it.id)}">${F('La tienne {0} : {1}', exH(it), tot)}</button>`;
}
// Mes exemplaires de la carte : une ligne de l'onglet Infos, toujours là (« Non » tant que la carte n'est pas ajoutée), donc rien ne bouge au clic.
// Le bloc « Dans ma collection » sous le bouton est retiré (24/12/2026 : « moi je mettrais juste Ajoutée »).
function mesExemplaires(c) {
  const l = collection.filter(it => it.key === c.key);
  return l.map(it => `<button type="button" class="fc-ex" data-act="edit" data-id="${esc(it.id)}"><b>${it.qty > 1 ? it.qty + ' × ' : ''}${langueH(it.lang)} ${it.grader ? esc(it.grader + ' ' + (it.grade || '')) : COND_COL[it.cond] ? etatH(it.cond, true) : '—'}${it.paid != null ? ' · ' + money(it.paid, it.cur) : ''}</b><u>${tr('Modifier')}</u></button>`).join('') || `<b>${tr('Non')}</b>`;
}
// Bouton de la fiche : « Ajouter à ma collection » et « Ajoutée » sont posés l'un sur l'autre, le bouton garde donc toujours la même taille.
// Un second clic retire la carte ; si on y a noté quelque chose (prix payé, photo, note…), on demande d'abord.
const ajoutTitre = on => on ? tr('Retirer de ma collection') : tr('Ajouter à ma collection');
const ajoutBtn = (c, on) => `<button class="btn fc-ajout${on ? ' on' : ''}" data-act="ficheajout" data-key="${esc(c.key)}" aria-pressed="${on}" title="${esc(ajoutTitre(on))}" aria-label="${esc(ajoutTitre(on))}"><span><i class="fc-long">${tr('Ajouter à ma collection')}</i><i class="fc-court">${tr('Ajouter')}</i></span><span>${icon('check', 18)}${tr('Ajoutée')}</span></button>`;
// Les deux boutons sont dans le bloc du prix, à droite (demande du 24/12/2026 : gagner une ligne). Sur téléphone : « Ajouter » et le cœur seul.
// Sur ordinateur (demande du 29/12/2026 : combler le creux sous la carte), ils passent sous la nébuleuse, et « Premier prix par langue » dessous.
const FICHE_PC = window.matchMedia ? matchMedia('(min-width: 900px)') : { matches: false };
if (FICHE_PC.addEventListener) FICHE_PC.addEventListener('change', () => { if (/^#\/carte\//.test(location.hash)) render(); });
// Hauteur de la colonne de gauche, pour qu'elle s'arrête sur son bas quand la page défile (.fiche-g, styles.css) : pas de creux à côté des offres
const ficheCol = window.ResizeObserver ? new ResizeObserver(l => l.forEach(x => x.target.style.setProperty('--hg', Math.ceil(x.target.offsetHeight) + 'px'))) : null;
function ficheColonne() { const g = app.querySelector('.fiche-g'); if (ficheCol) { ficheCol.disconnect(); if (g && FICHE_PC.matches) ficheCol.observe(g); } }
const ficheBtns = c => { const w = !!wished(c.key); return `<div class="fc-btns">${ajoutBtn(c, collection.some(it => it.key === c.key))}<button class="btn fc-envie${w ? ' on' : ''}" data-act="envie" data-key="${esc(c.key)}" aria-pressed="${w}" aria-label="${esc(tr('Envie'))}"><span class="fc-coeur">${icon('heart', 18)}</span><i class="fc-long">${tr('Envie')}</i></button></div>`; };
const exVierge = it => (it.qty || 1) === 1 && !Object.entries(it).some(([k, v]) => !['id', 'key', 'lang', 'cond', 'cur', 'qty', 'date'].includes(k) && v != null && v !== '' && v !== false);
function ficheAjoutMaj(c) {
  const b = app.querySelector('.fc-ajout'), m = app.querySelector('.fc-miens'); if (!b || b.dataset.key !== c.key) return render();
  const on = collection.some(it => it.key === c.key);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = ajoutTitre(on); b.setAttribute('aria-label', ajoutTitre(on));
  if (m) m.innerHTML = mesExemplaires(c);
  const evo = app.querySelector('.fc-top .fc-evo'), mien = evo && evo.querySelector('.fc-tienne'); if (mien) mien.remove(); if (evo) evo.insertAdjacentHTML('afterbegin', laTienne(c));
  if (window.CallItFiche3DCote) window.CallItFiche3DCote(c);
}
function ficheAjout(key) {
  const c = BYKEY.get(key); if (!c) return;
  const miens = collection.filter(it => it.key === key);
  if (!miens.length) { const it = quickAdd(key, true); ficheAjoutMaj(c); return toastAction(tr('Ajoutée à ta collection'), tr('Modifier'), () => openItemSheet(key, it.id), 5000); }
  const retire = () => {
    collection = collection.filter(it => it.key !== key); miens.forEach(it => markDeleted(it.id, 'card'));
    saveCol(); recordHistory(); ficheAjoutMaj(c);
  };
  if (miens.length > 1 || !exVierge(miens[0])) return ask(F('Retirer cette carte de ta collection ? Ce que tu as noté dessus sera effacé.'), tr('Retirer'), () => { retire(); miens.forEach(it => ctrDbDel(it.id).catch(() => {})); toast('Retirée de ta collection'); });
  retire();
  toastAction(tr('Retirée de ta collection'), motDefaire(), () => {
    if (collection.some(it => it.id === miens[0].id)) return;
    collection.push(miens[0]); deletedIds = deletedIds.filter(x => x.id !== miens[0].id); save('deletedIds', deletedIds);
    saveCol(); recordHistory(); ficheAjoutMaj(c);
  }, 5000);
}
// Titre de la fiche toujours à la même hauteur : un nom long s'écrit plus petit (--nb : sa longueur, un caractère asiatique compte double),
// un nom très long sur deux petites lignes (téléphone), pour que rien ne bouge d'une carte à la suivante (25/12/2026)
// Dessous, son nom d'origine et en anglais ; à défaut, sa rareté (son symbole quand il est sûr, rarH).
const ficheTitre = c => { const nom = cardName(c), n = [...nom].reduce((k, x) => k + (/[\u2e80-\uffef]/.test(x) ? 1.9 : 1), 0), a = autresNoms(c, nom);
  const autre = a.map(x => `<span data-noi18n${latin(x) ? '' : ' lang="' + (c.set.reg === 'ja' && /[\u3040-\u30ff]/.test(x) ? 'ja' : 'und') + '"'}>${esc(x)}</span>`).join(' · ') || rarH(c);
  return `<div class="fc-nom"><h1 class="title fc-titre${n > 26 ? ' fc-t2' : ''}" title="${esc(nom)}"><span style="--nb:${n.toFixed(1)}">${esc(nom)}</span></h1><div class="fc-autre">${autre}</div></div>`; };
function viewCard(key, params) {
  const c = BYKEY.get(key);
  if (!c) return `<div class="top top-start">${backBtn()}</div>${impasse('Carte introuvable. Elle a peut-être changé de numéro.')}${tabs('')}`;
  const owned = collection.filter(it => it.key === key);
  const pick = c.langs.includes(params.get('lang')) ? params.get('lang') : null; // langue touchée dans l'onglet Infos
  const wantLang = pick || (owned[0] && owned[0].lang) || undefined;
  const nomLang = PKM ? wantLang || prefLang(c) : undefined; // langue du nom du set affiché sur la fiche
  const imgForce = params.get('img') || (pick && isVintage(c) ? pick : undefined);
  const ex = excluded();
  const names = c.langs.filter(l => c.n[l] && !(c.inf || []).includes(l)).map(l => `<div class="setrow" style="min-height:40px"><span class="${ex.has(l) ? 'sub' : ''}" style="font-weight:600;font-size:var(--t-m)">${esc(LANG[l].name)}</span><span style="font-size:var(--t-m)" data-noi18n>${esc(c.n[l])}</span></div>`).join(''); // le nom dans chaque langue, jamais traduit (« Bulbizarre » y devenait « Bulbasaur »)
  // Les plus récentes, celles de la même région d'abord (31/12/2026 : sur une carte française, les 12 étaient japonaises)
  const reg = x => +(x.set.reg === c.set.reg), sameIll = c.i != null ? CARDS.filter(x => x.i === c.i && x !== c && !isHidden(x) && hasImg(x)).sort((a, b) => reg(b) - reg(a) || (b.set.date || '').localeCompare(a.set.date || '')).slice(0, 12) : [];
  const VS = { 'prix-': (a, b) => (price(b) || 0) - (price(a) || 0), 'prix+': (a, b) => (price(a) || 1e9) - (price(b) || 1e9), recent: (a, b) => (b.set.date || '').localeCompare(a.set.date || ''), ancien: (a, b) => (a.set.date || '9').localeCompare(b.set.date || '9') };
  const samePoke = c.dex ? CARDS.filter(x => x.dex === c.dex && x !== c && !isHidden(x) && hasImg(x)).sort(VS[verSort]).slice(0, 16) : [];
  const langsSel = visibleLangs(c).length ? visibleLangs(c) : c.langs;
  const ebayDom = ebayDomain();
  const ebay = ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(ebayQuery(c, langsSel[0]))}`);
  const imgLangs = isVintage(c) && !frBelle(c, wantLang || prefLang(c)) && c.langs.length > 1 ? `<div class="small fc-imgl">${imgForce && imgForce !== 'en' ? `<a href="#/carte/${encodeURIComponent(c.key)}">${tr('Revenir à l\'image nette (anglaise)')}</a>` : `${tr('Image anglaise, plus nette.')} ${tr('Autres langues :')} ${c.langs.filter(l => l !== 'en').slice(0, 3).map(l => `<a href="#/carte/${encodeURIComponent(c.key)}?img=${l}">${LANG[l].short}</a>`).join(' · ')}`}</div>` : '';
  const T = [['prix', tr('Prix')], ['infos', tr('Infos')], ['vendre', tr('Vendre')]];
  // Onglet « Objets » seulement quand des objets à l'image du Pokémon existent (liste dans revenus.js)
  const objetsTab = revExtra('objets', c);
  if (objetsTab) T.push(['objets', tr('Objets')]);
  if (!T.some(t => t[0] === ficheTab)) ficheTab = 'prix';
  const panel = (k, html) => `<div class="fc-panel fp-${k}" role="tabpanel" id="fp-${k}" aria-labelledby="ft-${k}"${ficheTab === k ? '' : ' hidden'}>${html}</div>`;
  // Offres eBay juste sous la cote et la courbe, avant « Détail de la cote » (demande du 05/12/2026 : elles arrivaient au 3e écran)
  const ebayBloc = `  <div class="pad stack" style="margin-top:16px">
    ${evRare(c) ? '' : `<div class="panel fc-ebay" id="fc-ebay" data-q="${esc(ebayApiQuery(c))}" data-key="${esc(c.key)}" data-v="${PKM && c.set && c.set.date && c.set.date < '2021' ? 1 : 0}" hidden></div><div class="panel fc-grad" id="fc-grad"${c.f & 2 ? ' data-ed1="1"' : ''} hidden></div>`}
    <a class="extlink" href="${esc(ebay.url)}" target="_blank" rel="noopener sponsored"><b>${F('Chercher sur eBay.{0}', esc(ebayDom))}</b><span class="small">${esc(linkTag(ebay))}</span></a>
  </div>`;
  // Un seul bloc change d'un onglet à l'autre (24/12/2026) : même place, même hauteur ; les offres et les autres cartes restent dessous.
  const pli = (titre, html, ouvert) => html ? `<details class="fc-pli"${ouvert ? ' open' : ''}><summary><b>${titre}</b></summary><div class="fc-pli-c">${html}</div></details>` : '';
  const cote = c.p && (!PKM || quote(c));
  const prixTab = cote ? `<div class="fc-lignes fc-hist" id="hist" data-cm="${c.cm || ''}" data-key="${esc(c.key)}">${c.cm ? '<div class="small">Chargement de l’historique…</div>' : '<div class="small">Pas d’historique : cette carte n’est pas sur Cardmarket.</div>'}</div>
    ${pli(tr('Détail de la cote'), (PKM ? coteSection(c) : priceSection(c)) + '<div id="hist-notes"></div>' + (PKM ? guideLinks([['valeur-carte', 'Combien vaut ta carte ?']]) : ''))}` : priceSection(c);
  const infosTab = `<div class="fc-lignes fc-facts">
    ${c.set.reg === 'ja' && c.n.ja && c.n.ja !== cardName(c) && !(c.n.en && c.n.ja === c.n.en) ? `<div class="setrow"><span>${tr('Nom japonais')}</span><b>${esc(c.n.ja)}</b></div>` : ''}
    <div class="setrow"><span>${tr('Set')}</span><span class="fc-set"><a href="#/recherche?set=${c.s}"><b>${esc(setName(c.set, nomLang))}</b></a>${(k => k ? ` <span class="sub" data-noi18n>${esc(k)}</span>` : '')(codesSet(c.set))}</span></div>
    <div class="setrow"><span>${tr('Numéro')}</span><b>${esc(numCode(c))}</b></div>
    ${c.ev ? `<div class="setrow"><span>${tr('Distribuée lors de')}</span><b>${esc(c.ev)}</b></div>` : ''}
    ${year(c.set) ? `<div class="setrow"><span>${tr('Année')}</span><b>${year(c.set)}</b></div>` : ''}
    ${c.f & 2 ? `<div class="setrow"><span>${tr('1re édition')}</span><b>${tr('Existe aussi')}</b></div>` : ''}
    ${rarFr(c) ? `<div class="setrow"><span>${tr('Rareté')}</span><b>${rarH(c, true)}</b></div>` : ''}
    ${ill(c) ? `<div class="setrow"><span>${tr('Illustrateur')}</span><span class="row" style="gap:8px"><a href="${artistHref(ill(c))}"><b>${esc(ill(c))}</b></a>${followBtn(ill(c), true)}</span></div>` : ''}
    ${window.CallItStyle ? CallItStyle.fiche(c) : ''}
    <div class="setrow" style="border-bottom:0"><span>${tr('Langues')}</span>${PKM ? ficheLangChips(c, nomLang) : langChips(c)}</div>
    <div class="setrow"><span>${tr('Ma collection')}</span><span class="fc-miens">${mesExemplaires(c)}</span></div>
    ${imgLangs}
    <div class="setrow fc-rangee" data-key="${esc(c.key)}">${rangeeEnvie(c.key)}</div>
  </div>
  ${pli(tr('À savoir'), aSavoir(c) + knownErrors(c), ficheSavoir === c.key)}
  ${c.x || !names ? '' : pli(tr('Noms selon la langue'), names)}
  ${authGuide(c)}`;
  const q0 = PKM ? quote(c) : null, basV = pf(c, 'low'), sites = window.CallItVendre ? CallItVendre.sites() : [];
  const vendreTab = `<div class="fc-lignes fc-facts">
    ${price(c) > 0 ? `<div class="setrow"><span>${tr('Cote')}</span><b class="num">${eurC(price(c))}</b></div>` : ''}
    ${q0 && q0.src === 'moy' && q0.v >= 1 ? `<div class="setrow"><span>${tr('La plupart des ventes')}</span><b class="num">${F('{0} à {1}', eurR(q0.lo), eurR(q0.hi))}</b></div>` : ''}
    ${basV > 0 ? `<div class="setrow"><span>${tr('Offre la moins chère')}</span><b class="num">${eur(basV)}</b></div>` : ''}
    ${sites.map(([k, n]) => `<a class="setrow fc-site vd-entry" href="#/vendre/${encodeURIComponent(c.key)}?sur=${k}"><span>${F('Créer l’annonce {0}', esc(n))}</span><b>›</b></a>`).join('')}
  </div>`;
  const prixLangues = cmOffers(c, langsSel), pc = FICHE_PC.matches;
  const offres = ebayBloc + (pc ? '' : prixLangues) + `
  <div class="pad stack" style="margin-top:16px">
    <label class="panel fc-anylang"><span><b>${tr('Toutes les langues me vont')}</b><span class="small">${tr('Cette carte s\'affichera dans toutes les langues')}</span></span><span class="sw"><input type="checkbox" data-act="anylang" data-key="${esc(c.key)}" ${anyLang.has(c.key) ? 'checked' : ''}><i></i></span></label>
  </div>`;
  const grande = cimg(c, { big: true, eager: true, lang: wantLang, force: imgForce }), scene = !/^<div class="cimg noimg/.test(grande); // carte 3D à venir (fiche-3d.js) : sa place est déjà prise
  return `<div class="top top-start">${backBtn()}${ficheTitre(c)}<button class="iconbtn" data-act="fshare" data-key="${esc(c.key)}" aria-label="${esc(tr('Partager'))}">${icon('share')}</button></div>
  <div class="fiche"><div class="fiche-g"><div class="fiche-a pad"><div class="fiche-img${scene ? ' f3d-att' : ' fc-sansimg'}">${grande}</div>
  <div class="fc-id"><a href="#/recherche?set=${c.s}"><span>${tr('Set')} <i aria-hidden="true">›</i></span><b class="fc-set">${esc(setName(c.set, nomLang))}</b></a>${numLabel(c) ? `<div><span>${tr(c.x ? 'Attaque' : 'Numéro')}</span><b class="fc-num num">${esc(numCode(c))}</b></div>` : ''}${year(c.set) ? `<div><span>${tr('Année')}</span><b class="fc-an num">${year(c.set)}</b></div>` : ''}</div>${pc ? ficheBtns(c) : ''}</div>${pc ? `<div class="fc-langues">${prixLangues}</div>` : ''}</div>
  <div class="fiche-b"><div class="pad fc-top">${fichePrice(c)}</div>
  <div class="fc-tabs${T.length > 4 ? ' fc-tabs-5' : ''}" role="tablist" aria-label="${esc(tr('Sections de la fiche'))}">${T.map(([k, l]) => `<button role="tab" id="ft-${k}" aria-controls="fp-${k}" aria-selected="${ficheTab === k}" data-act="ftab" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="pad"><div class="panel fc-bloc${cote ? ' fc-egal' : ''}">${panel('prix', prixTab)}${panel('infos', infosTab)}${panel('vendre', vendreTab)}${objetsTab ? panel('objets', objetsTab) : ''}</div></div>
  <div class="fc-suite">${offres}</div>
  </div></div>
  ${c.x ? `<div class="pad" style="margin-top:12px"><div class="note">${tr(c.cc ? 'Pas encore de détails pour cette carte.' : 'Pas encore d’image ni de détails pour cette carte.')}</div></div>` : neighbours(c)}
  ${window.CallItEnsembles ? CallItEnsembles.bloc(c) : ''}
  ${samePoke.length ? `<div class="sect between"><h2 class="h2">${F('Autres versions de {0}', esc(speciesName(c.dex) || cardName(c)))}</h2><a class="sub" href="#/recherche?dex=${c.dex}">tout voir</a></div><div class="pad chips scroll" style="padding-bottom:10px">${[['prix-', 'Prix ↓'], ['prix+', 'Prix ↑'], ['recent', 'Plus récentes'], ['ancien', 'Plus anciennes']].map(([k, l]) => `<button class="chip${verSort === k ? ' on' : ''}" data-act="vsort" data-v="${k}">${l}</button>`).join('')}</div><div class="hrow versions">${samePoke.map(x => tile(x, { meta: (verSort.startsWith('prix') ? (price(x) ? eurC(price(x)) : 'sans cote') : year(x.set)) + ' · ' + setName(x.set) })).join('')}</div>` : ''}
  ${sameIll.length ? `<div class="sect between"><h2 class="h2">Du même illustrateur</h2><a class="sub" href="${artistHref(ill(c))}">tout voir</a></div><div class="hrow">${sameIll.map(x => tile(x)).join('')}</div>` : ''}
  <div style="height:20px"></div>${tabs('')}`;
}

let verSort = 'prix-';
// Nombre de cartes d'un set : celles de la base, qui compte aussi les cartes secrètes, numérotées au-delà du total officiel
let setSizes = null;
function setSize(si) {
  if (!setSizes || setSizes.n !== CARDS.length) { setSizes = { n: CARDS.length, m: new Map() }; for (const c of CARDS) setSizes.m.set(c.s, (setSizes.m.get(c.s) || 0) + 1); }
  return Math.max(setSizes.m.get(si) || 0, DB.sets[si].count || 0);
}
