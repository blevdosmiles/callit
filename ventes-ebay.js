/* CallIt! · les ventes réussies d'eBay, réglées comme les offres Cardmarket (31/12/2026) : la langue, l'état ou la gradation, sans les
   réimpressions qui portent le même numéro. Aucune vente n'est lue ici : c'est un lien, eBay montre la suite. Les noms des filtres ont été
   relevés sur chaque eBay ; un filtre inconnu d'un pays est ignoré par eBay, il ne vide pas la page. */
(function () {
  'use strict';
  const FR = {
    langue: ['Langue', { fr: 'Français', en: 'Anglais', it: 'Italien', de: 'Allemand', es: 'Espagnol', pt: 'Portugais', ja: 'Japonais' }],
    grade: ['Gradée', 'Non', 'Oui'], etat: ['État de la carte', 'Near Mint or Better (Quasi neuf ou mieux)', 'Lightly Played/Excellent (légers défauts)', 'Moderately Played/Very Good (état moyen)', 'Heavily Played/Poor (très abîmée)'],
    base: ['Set', 'Set De Base']
  }, DE = {
    langue: ['Sprache', { fr: 'Französisch', en: 'Englisch', it: 'Italienisch', de: 'Deutsch', pt: 'Portugiesisch', ja: 'Japanisch' }],
    grade: ['Bewertet', 'Nein', 'Ja'], etat: ['Kartenzustand', 'Nahezu neuwertig oder besser (Near Mint or Better)', 'Leicht bespielt (Exzellent/Excellent)', 'Gebraucht (Sehr gut/Very Good)', 'Stark bespielt (Minderwertig/Poor)'],
    base: ['Edition', 'Basis-Set']
  }, EN = {
    langue: ['Language', { fr: 'French', en: 'English', it: 'Italian', de: 'German', es: 'Spanish', pt: 'Portuguese', ja: 'Japanese' }],
    grade: ['Graded', 'No', 'Yes'], etat: ['Card Condition', 'Near Mint or Better', 'Lightly Played (Excellent)', 'Moderately Played (Very Good)', 'Heavily Played (Poor)'],
    base: ['Set', 'Base Set']
  }, FILTRES = {
    fr: FR, befr: FR, de: DE, ch: DE, at: DE, 'co.uk': EN, com: EN, ie: EN, ca: EN, 'com.au': EN,
    it: { langue: ['Lingua', { fr: 'Francese', en: 'Inglese', it: 'Italiano', de: 'Tedesco', es: 'Spagnolo', pt: 'Portoghese', ja: 'Giapponese' }], grade: ['Valutata', 'No', 'Sì'],
      etat: ['Condizione della carta', 'Near Mint o migliore', 'Lightly Played (Excellent)', 'Moderately Played (Very Good)', 'Heavily Played (Poor)'], base: ['Set', 'Set base'] },
    es: { langue: ['Idioma', { en: 'Inglés' }], grade: ['Clasificada', 'No', 'Sí'], base: ['Set', 'Set básico'] }
  };
  const RANG = { MT: 1, NM: 1, EX: 2, GD: 3, LP: 3, PL: 4, PO: 4 };
  const ED1 = { fr: 'edition 1', it: 'prima edizione', es: 'primera edicion', de: '1. edition' };
  // eBay veut le nom et la valeur d'un filtre encodés deux fois, parenthèses et tirets compris (sinon le filtre est ignoré)
  const deux = s => encodeURIComponent(encodeURIComponent(s).replace(/[!'()*~.\-]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase()));

  // Les cartes rééditées à l'identique pour les 25 et 30 ans (Dracaufeu 4/102…) : même nom, même numéro
  // (« -30 » seulement pour une holo : une petite carte de 30 PV l'écrit dans son titre)
  const SANS = ['-30', '-30th', '-ans', '-anniversaire', '-celebration', '-celebrations', '-reprint'];
  let OR = null;
  const cle = c => c.set.reg + '|' + c.i + '|' + norm(c.n && c.n.en || '');
  function reeditee(c) {
    if (!OR || OR.c !== CARDS) OR = { c: CARDS, s: new Set(CARDS.filter(x => x.set && TAMPON_SETS.has(x.set.id)).map(cle)) };
    return !!c.set && !TAMPON_SETS.has(c.set.id) && (c.set.date || '') < '2021' && OR.s.has(cle(c));
  }
  /* o : { lang, cond, note (« PSA 9 », ou « PSA » pour toutes), gradee (sans société connue), ed1, mots (l'édition comme le vendeur l'écrit), sans (Shadowless), rev (reverse) } */
  function lien(c, o) {
    o = o || {};
    const l = o.lang || null, ed = o.sans ? 'shadowless' : o.ed1 ? o.mots || ED1[l] || '1st edition' : '';
    let q = [ebayQuery(c, l || undefined) + (l === 'ja' && PKM && !c.n.ja ? ' japanese' : ''), ed, o.rev ? 'reverse' : '', o.note || ''].filter(Boolean).join(' ');
    if (!PKM) return ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(q)}&LH_Sold=1&LH_Complete=1`);
    if (reeditee(c)) for (const m of SANS) if ((m !== '-30' || c.f & 1) && (q + ' ' + m).length <= 100) q += ' ' + m; // 100 caractères au plus pour eBay
    const f = FILTRES[(COUNTRY[S.country] || COUNTRY.FR).ebay], p = [];
    const met = (nom, v) => { if (nom && v) p.push('&' + deux(nom) + '=' + deux(v)); };
    if (f) {
      met(f.langue[0], f.langue[1][l]); met(f.grade[0], f.grade[o.note || o.gradee ? 2 : 1]);
      if (!o.note && !o.gradee && f.etat) met(f.etat[0], f.etat[RANG[o.cond]]);
      if (c.set.id === 'base1') met(f.base[0], f.base[1]);
    }
    return ebayLink(`${ebayHome()}/sch/183454/i.html?_nkw=${encodeURIComponent(q)}&_dcat=183454&LH_Sold=1&LH_Complete=1${p.join('')}`);
  }
  /* 1re édition du Set de Base : Cardmarket mélange toutes les éditions, et le rapport entre les deux va de 2 à plus de 10 selon la carte.
     Aucun prix calculé pour elle : ses ventes réussies à la place. */
  const sansCote = (c, ed1) => !!(PKM && c && ed1 && (c.f & 2) && c.set && c.set.id === 'base1');
  // « Ventes réussies sur eBay (lien partenaire) »
  const texte = (c, o, cls) => { const l = lien(c, o); return `<a${cls ? ` class="${cls}"` : ''} href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}">${F('Ventes réussies sur eBay')}</a> <span class="small ve-part">(${esc(linkTag(l))})</span>`; };
  window.CallItVentes = { lien, texte, sansCote };
})();
