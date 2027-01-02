/* CallIt! · Raretés et finitions : leurs noms, leurs symboles, les tampons et les étoiles. */
'use strict';

const RAR_FR = { Common: 'Commune', Uncommon: 'Peu commune', Rare: 'Rare', 'Rare Holo': 'Rare holo', 'Holo Rare': 'Rare holo', 'Secret Rare': 'Rare secrète', 'Ultra Rare': 'Ultra rare', 'Double rare': 'Double rare', 'Triple Rare': 'Triple rare', 'Illustration rare': 'Illustration rare', 'Special illustration rare': 'Illustration spéciale rare', 'Hyper rare': 'Hyper rare', 'Shiny rare': 'Rare chromatique', 'Shiny Ultra Rare': 'Ultra rare chromatique', 'Full Art Trainer': 'Dresseur pleine illustration', 'Amazing Rare': 'Magnifique rare', 'Radiant Rare': 'Radieuse', 'Prism Rare': 'Prisme rare', Vitrine: 'Showcase', None: '' };
const rar = c => (c.r != null ? DB.rars[c.r] : '');
// Finition d'une carte reconnue, que l'Analyse complète doit connaître sans qu'on ait à la dire (30/11/2026, Lugia Aquapolis
// cristal) : e-Card (bordures inégales par design), « Cristal » (numéros au-delà du set dans Aquapolis et Skyridge), holo,
// foils texturés des raretés récentes. Renvoie null si la carte n'est pas reconnue.
const RAR_TEXTURE = /illustration rare|special illustration|ultra rare|hyper rare|secret rare|rgb|shiny|full art|amazing|radiant|gold|rainbow/i;
// Réimpression anniversaire (25 ans, 30 ans) : la carte d'origine, imprimée avant avec le même nom et le même illustrateur
// (Lugia Cristal 30ᵉ Anniversaire → Lugia Aquapolis 149/147). Elle garde la mise en page de l'origine (bordures e-Card).
function origineTampon(c) {
  if (!c || !c.set || typeof TAMPON_SETS === 'undefined' || c.i == null) return null;
  // Version japonaise du 30ᵉ (Lugia 30th C 142/103, 28/12/2026) : l'origine de sa jumelle occidentale, même mise en page
  if (!TAMPON_SETS.has(c.set.id)) { const j = rar(c) === 'Classic Collection' && c.set.reg === 'ja' && CARDS.find(x => x.set && x.set.id === '30th-c' && memeCarte(x, c)); return j ? origineTampon(j) : null; }
  const nom = norm(c.n && c.n.en || ''), num = String(c.num).replace(/^0+/, '');
  const l = CARDS.filter(x => x !== c && x.i === c.i && x.set && !TAMPON_SETS.has(x.set.id) && x.set.reg === c.set.reg && norm(x.n && x.n.en || '') === nom && (!c.set.date || !x.set.date || x.set.date < c.set.date));
  return l.find(x => String(x.num).replace(/^0+/, '') === num) || l[0] || null;
}
function finitionCarte(c) {
  if (!c || !PKM || !c.set) return null;
  const o = origineTampon(c), base = o || c; // e-Card et cristal : d'après la carte d'origine (même mise en page)
  const serie = base.set.serie || '', ecard = serie === 'ecard' || (base.set.reg === 'ja' && serie === 'e'), n = parseInt(base.num, 10), r = rar(c) || '';
  const cristal = (base.set.id === 'ecard2' || base.set.id === 'ecard3') && n > base.set.count;
  /* Full arts d'Épée et Bouclier (V, VMAX, Dresseurs en pleine carte ; 20/12/2026, Feunard V 177/192) : une fine bande
     argentée fait le tour, l'illustration passe par-dessus par endroits et la bande du bas, qui porte la ligne du copyright,
     est plus large par dessin (mesuré sur l'image officielle : 2,4 mm en haut, 3,9 mm en bas, 2,6 mm sur les côtés). */
  const bande = (serie === 'swsh' || (base.set.reg === 'ja' && serie === 'S')) && /^(ultra rare|secret rare)$/i.test(r) && !/(tg|gg)$/.test(base.set.id);
  return { ecard, cristal, bande, rgb: estRGB(c), holo: !!(c.f & 1), texture: RAR_TEXTURE.test(r), nom: cardName(c, 'en'), set: setName(c.set), annee: (c.set.date || '').slice(0, 4), num: numLabel(c), rarete: r };
}
// Phrase donnée à l'IA de l'Analyse complète (recto seulement) : la carte reconnue et ce qui, sur elle, n'est pas un défaut
// Image officielle de la carte reconnue (recto seulement : pas encore d'image du dos de référence), que l'Analyse compare à la
// photo pour trouver les plis et les rayures (traits.js). null si la carte n'a pas d'image sur un site qui permet la comparaison.
function refIA(c, side) {
  try {
    if (!c || side !== 'recto') return null;
    const l = imgOrder(c, PKM ? prefLang(c) : 'x')[0]; if (!l) return null;
    const u = imgUrl(c, l, 'high');
    return typeof u === 'string' && /^https:\/\/(assets\.tcgdex\.net|images\.pokemontcg\.io|cards\.scryfall\.io|(www\.)?callitcards\.com\/img\/)[^?#]*$/.test(u) ? u : null;
  } catch (e) { return null; }
}
function finitionIA(c, side) {
  const f = side === 'recto' && finitionCarte(c); if (!f || !(f.cristal || f.holo || f.texture || f.ecard)) return ''; // carte simple : rien à préciser, la lecture reste la même
  const t = [`Carte reconnue par l'appli : ${f.nom}, ${f.set}${f.annee ? ' (' + f.annee + ')' : ''}, n° ${f.num}${f.rarete && f.rarete !== 'None' ? ', rareté ' + f.rarete : ''}.`];
  if (f.cristal) t.push("C'est une carte « Cristal » de l'époque e-Card : tout le recto, cadre et bordures compris, est recouvert d'un holo cristal en relief, avec des paillettes, des reflets en éclats et un motif régulier qui scintille. Ce motif et ses reflets sont l'impression normale de la carte : ce ne sont ni des rayures, ni des points blancs, ni des plis, ni des taches. Un défaut doit casser ce motif (trait isolé qui le coupe, creux, bosse, blanc sur l'arête).");
  // Les 30 réimpressions du 30ᵉ : paillettes et étoiles jusque dans la bordure dorée (02/01/2027), que l'image officielle montre unie.
  else if (c.set.id === '30th-c') t.push("Tout le recto, cadre et bordure dorée compris, est recouvert de paillettes et d'étoiles brillantes imprimées, de toutes les couleurs. Leurs éclats, clairs ou colorés, ne sont pas des défauts.");
  else if (f.holo) t.push("L'illustration est holographique : ses reflets et son motif brillant ne sont pas des défauts.");
  if (f.texture && !f.cristal) t.push('Cette rareté a souvent une surface texturée en relief : voir la règle des foils texturés.');
  if (f.ecard) t.push("Carte de l'époque e-Card : la bordure gauche et la bordure du bas sont plus larges par design (ce n'est ni un défaut ni un décentrage).");
  return t.join(' ');
}
/* Les dix séries « Black Star Promos » d'Occident portent toutes l'étoile noire PROMO, quelle que soit la rareté que donne la base
   (« Commune » pour les promos Wizards, Nintendo, DP et BW) : elles se disent donc « Promo » (29/12/2026 : « promo aussi c'est dedans ? »). */
const PROMO_ETOILE = new Set(['basep', 'np', 'dpp', 'hgssp', 'bwp', 'xyp', 'smp', 'swshp', 'svp', 'mep']);
const estPromoEtoile = c => !!(PKM && c && c.set && c.set.reg !== 'ja' && PROMO_ETOILE.has(c.set.id));
const rarFr = c => { if (estPromoEtoile(c)) return 'Promo'; const r = rar(c); return r in RAR_FR ? RAR_FR[r] : r; };
/* Le symbole de rareté imprimé sur la carte, à la place du mot (26/12/2026 : « plutôt que écrit SIR, mettre les logos de rareté » ;
   29/12/2026 : « sur commune, je mettrais le rond, peu commune le losange… ça serait plus stylé », donc partout et plus seulement sous les
   cartes d'un set). Rond, losange et étoile depuis toujours ; étoiles de couleur depuis Écarlate et Violet (2023) ; lettres imprimées sur les
   cartes japonaises modernes. Une rareté dont le symbole n'est pas certain reste écrite. Couleurs : cartes-set.css (.rs-…). */
const RS_ETOILE = 'M8 1.2l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12.2l-4.3 2.4.9-4.9L1 6.3l4.9-.6z';
const rsEtoiles = (...l) => `<svg viewBox="0 0 ${l.length * 14 + 2} 16" width="${(l.length * 14 + 2) * .8}" height="12.8" aria-hidden="true">${l.map((k, i) => `<path class="rs-${k}" transform="translate(${i * 14} 0)" d="${RS_ETOILE}"/>`).join('')}</svg>`;
const rsForme = d => `<svg viewBox="0 0 16 16" width="12.8" height="12.8" aria-hidden="true">${d}</svg>`;
const RS_BASES = { Common: rsForme('<circle class="rs-n" cx="8" cy="8.5" r="4.6"/>'), Uncommon: rsForme('<path class="rs-n" d="M8 2.6l5.6 5.9L8 14.4 2.4 8.5z"/>'), Rare: rsEtoiles('n') };
const RS_SYMB = { 'Double rare': rsEtoiles('n', 'n'), 'Ultra Rare': rsEtoiles('a', 'a'), 'Illustration rare': rsEtoiles('o'), 'Special illustration rare': rsEtoiles('o', 'o'), 'Hyper rare': rsEtoiles('o', 'o', 'o'), 'Mega Hyper Rare': rsEtoiles('m'), 'Mega Attack Rare': rsEtoiles('r', 'v'), 'ACE SPEC Rare': rsEtoiles('r') };
/* 29/12/2026 (« t'as mis la rareté futuristique aussi comme les Mew des 30 ans ? promo aussi ? ») : symboles relevés sur les cartes.
   Étoile dorée en contour : chromatiques de Destinées de Paldea (une, deux pour les ultra rares). Étoile pleine + étoile en contour :
   Foudre Noire et Flamme Blanche. Anneau rouge, vert, bleu : les trois Mew du 30e anniversaire. Étoile noire traversée par le mot PROMO : les Black Star Promos
   (RS_PROMO, plus bas). Rare futuriste : une étoile de la couleur de la carte (verte sur Mew-ex 158,
   violette sur Mewtwo-ex 157), donc carte par carte. « Pikachu Rare » (tête de Pikachu et n/30) et « Collection Classique » restent écrites. */
Object.assign(RS_SYMB, { 'Shiny rare': rsEtoiles('oc'), 'Shiny Ultra Rare': rsEtoiles('oc', 'oc'), 'Black White Rare': rsEtoiles('n', 'nc'),
  'RGB Rare': rsForme('<g fill="none" stroke-width="3"><path class="rs-rgb-r" d="M3.7 8.5A4.3 4.3 0 0 1 10.15 4.78"/><path class="rs-rgb-b" d="M10.15 4.78A4.3 4.3 0 0 1 10.15 12.22"/><path class="rs-rgb-v" d="M10.15 12.22A4.3 4.3 0 0 1 3.7 8.5"/></g>') });
/* L'étoile noire avec « PROMO » écrit dessus, comme sur les cartes (29/12/2026 : « on peut pas mettre l'étoile avec écrit promo dessus ? »).
   Le mot traverse l'étoile, plus large qu'elle : on voit sa pointe au-dessus et ses deux branches du bas en dessous. Lettres dessinées (pas de police),
   une seule forme pleine, donc lisible sur tous les fonds, en clair comme en sombre. 28 × 16 : plus large que haut, comme les symboles à deux étoiles ;
   dessinée à 14 px de haut (12,8 pour les autres) : ses lettres font 5 px, le minimum pour les lire sur un écran d'ordinateur. */
const RS_PROMO = '<svg viewBox="0 0 28 16" width="24.5" height="14" aria-hidden="true"><path class="rs-n" d="M14 0.13L16.02 4.45L11.98 4.45zM18.3 11.95L18.99 15.67L14 12.89L9.01 15.67L9.7 11.95zM1.00 5.20h2.50q1.50 0 1.50 1.85q0 1.85 -1.50 1.85h-1.25v2.30h-1.25zM2.25 6.25v1.60h1.20q0.45 0 0.45 -0.80q0 -0.80 -0.45 -0.80zM5.85 5.20h2.50q1.50 0 1.50 1.85q0 1.85 -1.50 1.85h-1.25v2.30h-1.25zM7.10 6.25v1.60h1.20q0.45 0 0.45 -0.80q0 -0.80 -0.45 -0.80zM7.75 8.50h1.35l1.05 2.70h-1.40zM12.80 5.20h0.60a1.90 1.90 0 0 1 1.90 1.90v2.20a1.90 1.90 0 0 1 -1.90 1.90h-0.60a1.90 1.90 0 0 1 -1.90 -1.90v-2.20a1.90 1.90 0 0 1 1.90 -1.90zM12.15 7.10v2.20a0.65 0.65 0 0 0 0.65 0.65h0.60a0.65 0.65 0 0 0 0.65 -0.65v-2.20a0.65 0.65 0 0 0 -0.65 -0.65h-0.60a0.65 0.65 0 0 0 -0.65 0.65zM16.15 11.20v-6.00h1.50l1.30 3.30l1.30 -3.30h1.50v6.00h-1.25v-3.60l-1.10 3.00h-0.90l-1.10 -3.00v3.60zM24.50 5.20h0.60a1.90 1.90 0 0 1 1.90 1.90v2.20a1.90 1.90 0 0 1 -1.90 1.90h-0.60a1.90 1.90 0 0 1 -1.90 -1.90v-2.20a1.90 1.90 0 0 1 1.90 -1.90zM23.85 7.10v2.20a0.65 0.65 0 0 0 0.65 0.65h0.60a0.65 0.65 0 0 0 0.65 -0.65v-2.20a0.65 0.65 0 0 0 -0.65 -0.65h-0.60a0.65 0.65 0 0 0 -0.65 0.65z"/></svg>';
const RS_FUTUR = { '30th:157': rsEtoiles('fp'), '30th:158': rsEtoiles('fv') };
const RS_LETTRES = { 'Double rare': 'RR', 'Triple Rare': 'RRR', 'Ultra Rare': 'SR', 'Illustration rare': 'AR', 'Special illustration rare': 'SAR', 'Character Rare': 'CHR', 'Character Super Rare': 'CSR' };
function rarSymbole(c) { // le dessin seul, ou rien
  const r = c && rar(c), s = c && c.set; if (!PKM || !s || (!r && !estPromoEtoile(c))) return '';
  if (s.reg === 'ja') return RS_LETTRES[r] && (c.langs || []).includes('ja') ? `<b class="rs-l">${RS_LETTRES[r]}</b>` : '';
  if (estPromoEtoile(c)) return RS_PROMO;
  if (r === 'Futuristic Rare') return RS_FUTUR[s.id + ':' + c.num] || '';
  return RS_BASES[r] || ((s.date || '') >= '2023-03' && RS_SYMB[r]) || '';
}
/* Page d'un set (01/01/2027 : « je préfère le logo que le texte pour les filtres ») : un signe aussi là où la carte n'en imprime pas un à elle.
   De 1999 à 2022, holo, V, ultra rare et rare secrète portent toutes une simple étoile : ici étoile irisée pour l'holo, blanche pour
   l'ultra rare, dorée pour la secrète, et les lettres du logo (V, VMAX, LV.X…). Japon et Chine depuis Soleil et Lune : les lettres
   imprimées, relevées sur les cartes ; avant, rond, losange, étoile. Ne sert qu'à la page d'un set (cartes-set.js) : ailleurs, rarSymbole. */
const RS_HOLO = `<svg viewBox="0 0 16 16" width="12.8" height="12.8" aria-hidden="true"><defs><linearGradient id="rsHolo" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="#6fc3e8"/><stop offset=".5" stop-color="#e58fc4"/><stop offset=".9" stop-color="#f0c03c"/></linearGradient></defs><path class="rs-h" d="${RS_ETOILE}"/></svg>`;
const rsMot = t => `<b class="rs-l">${t}</b>`;
const RS_AVANT = { 'Rare Holo': RS_HOLO, 'Holo Rare': RS_HOLO, 'Ultra Rare': rsEtoiles('nc'), 'Full Art Trainer': rsEtoiles('nc'), 'Secret Rare': rsEtoiles('o'), 'Shiny rare': rsEtoiles('oc'),
  'Holo Rare V': rsMot('V'), 'Holo Rare VMAX': rsMot('VMAX'), 'Holo Rare VSTAR': rsMot('VSTAR'), 'Shiny rare V': rsMot('V'), 'Shiny rare VMAX': rsMot('VMAX'), 'Rare Holo LV.X': rsMot('LV.X'), 'Rare PRIME': rsMot('PRIME'), 'Amazing Rare': rsMot('A'), LEGEND: rsMot('LEGEND') };
const RS_JAPON = { Common: 'C', Uncommon: 'U', Rare: 'R', 'Rare Holo': 'PR', 'Holo Rare': 'HR', 'Hyper rare': 'HR', 'Secret Rare': 'UR', 'Mega Hyper Rare': 'UR', 'Shiny rare': 'S', 'Shiny Ultra Rare': 'SSR', 'ACE SPEC Rare': 'ACE', 'Black White Rare': 'BWR', 'Radiant Rare': 'K', 'Prism Rare': 'PR', 'Amazing Rare': 'A' };
function rarLogo(c) {
  const d = rarSymbole(c), r = c && rar(c), s = c && c.set; if (d || !PKM || !s || !r) return d;
  if (s.reg !== 'ja') return RS_AVANT[r] || '';
  if (!/^(SM|S|SV|M)$/.test(s.serie || '')) return RS_BASES[r] || (/^(Holo Rare|Rare Holo)$/.test(r) ? RS_HOLO : '');
  if (/^CBB/.test(s.id)) return r === 'Triple Rare' ? rsEtoiles('n', 'n', 'n') : RS_BASES[r] || ''; // Gem Pack chinois : des étoiles, pas des lettres
  const l = s.serie === 'M' && r === 'Mega Hyper Rare' ? 'MUR' : s.serie === 'M' && r === 'Secret Rare' ? 'SR' : RS_JAPON[r];
  return l || RS_LETTRES[r] ? rsMot(l || RS_LETTRES[r]) : '';
}
// Le symbole, avec son nom pour qui ne le voit pas ou le survole ; sinon le nom écrit. avecNom : les deux, là où la rareté est détaillée (Infos)
function rarH(c, avecNom) {
  const f = rarFr(c), n = f ? tr(f) : '', s = rarSymbole(c);
  if (!s) return esc(n);
  return avecNom ? `<span class="rs rs-nom"><span class="rs-s" aria-hidden="true">${s}</span>${esc(n)}</span>` : `<span class="rs-s" role="img" title="${esc(n)}" aria-label="${esc(n)}">${s}</span>`;
}
