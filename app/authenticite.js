/* CallIt! · Vérifier l'authenticité : les conseils par jeu et le signal lu sur la photo. */
'use strict';

/* ---------- Vérifier l'authenticité : guide repliable sur chaque fiche carte (textes écrits par nous) ---------- */
const AUTH_TIPS = {
  common: [
    ['Le prix et le vendeur', 'Une carte chère vendue très en dessous de sa cote, des photos de catalogue au lieu de vraies photos, un vendeur sans historique : prudence. Demande une photo de l’avant, de l’arrière et de la tranche.'],
    ['La taille', 'Mesure avec une règle : la carte doit faire {size}. Un écart d’un millimètre ou plus est un mauvais signe.'],
    ['Le test de la lumière', 'Place la lampe de ton téléphone derrière la carte, dans le noir. Une vraie carte laisse passer peu de lumière, de façon régulière. Beaucoup de contrefaçons laissent passer presque toute la lumière, ou pas du tout.'],
    ['L’impression à la loupe', 'Avec une loupe (×10) ou le zoom de l’appareil photo : sur une vraie carte, les couleurs sont faites de petits points nets en rosace et le texte est bien net. Texte baveux, pixels visibles ou couleurs en aplat flou : suspect.'],
    ['Le texte et les symboles', 'Compare avec l’image de cette fiche : police, place des symboles, fautes d’orthographe, numéro de carte. Les contrefaçons se trompent souvent sur ces détails.'],
    ['Le toucher', 'Une contrefaçon est souvent trop brillante, trop lisse, trop souple ou au contraire cartonnée. Compare avec une carte commune du même jeu que tu sais authentique.']
  ],
  pkmVintage: [
    ['Le tampon et l’ombre', 'Set de Base anglais : l’Édition 1 et le tirage « sans ombre » n’ont pas d’ombre à droite de l’illustration. Une carte anglaise avec le tampon Édition 1 et l’ombre a un tampon rajouté. Dans les autres langues, dont le français, l’Édition 1 a déjà l’ombre : le « sans ombre » n’existe qu’en anglais.'],
    ['Le copyright et l’édition', 'La ligne en bas de la carte doit correspondre au tirage : © 1995, 96, 98, 99 sur l’Édition 1 et le « sans ombre » anglais, sans le 99 sur l’illimitée. Base Set 2, Legendary Collection et les sets suivants n’ont jamais eu d’Édition 1.'],
    ['Les fautes d’origine', 'Une faute de texte n’est pas forcément un signe de faux : certaines vraies cartes ont toutes la même faute (par exemple Électhor écrit « Élector » dans Fossile en français). Une faute que les vraies cartes n’ont pas est, elle, suspecte.']
  ],
  pkm: [
    ['La tranche', 'Regarde la tranche de près : la plupart des vraies cartes Pokémon ont une fine couche sombre au milieu de l’épaisseur. Beaucoup de contrefaçons sont blanches de part en part.'],
    ['Le dos', 'Le bleu du dos est nuancé, avec une Poké Ball nette. Un dos trop violet, trop foncé, délavé ou flou est un signe classique de contrefaçon.'],
    ['Le holo', 'Sur une vraie holo, l’effet brillant suit un motif précis à un endroit précis de la carte. Un holo partout, sans relief ou d’un motif inhabituel est suspect.']
  ],
  mtg: [
    ['La loupe, test n° 1 de Magic', 'Les vraies cartes Magic sont imprimées en petits points formant des rosaces, très visibles à la loupe, en particulier sur le dos (le cercle de couleurs). La plupart des contrefaçons ont une impression différente.'],
    ['Le sceau holo', 'Depuis 2014 (Magic 2015), les rares et les mythiques ont un petit sceau holographique ovale en bas de la carte. Il doit être bien brillant et changer avec la lumière.'],
    ['La tranche', 'Une vraie carte Magic a une fine couche sombre au cœur de l’épaisseur, visible sur la tranche.'],
    ['Les cartes anciennes', 'Pour les cartes très chères (Alpha, Beta, Unlimited…) : achète-les de préférence gradées, ou fais-les authentifier par une société de gradation avant de payer le prix fort.']
  ],
  ygo: [
    ['L’œil d’Anubis', 'Les vraies cartes Yu-Gi-Oh! (édition TCG) ont un petit sceau holographique en bas à droite, l’« œil d’Anubis ». Il doit être net, brillant et changer avec la lumière. Absent, plat ou terne : suspect.'],
    ['Le code de set', 'Sous l’illustration, le code (ex. LOB-EN001) doit correspondre au set et à la langue de la carte. Une mention « 1st Edition » mal placée ou dans la mauvaise police est un signe classique.'],
    ['La rareté', 'Compare le nom et la bordure avec la rareté annoncée : une « Ultra Rare » a le nom en lettres dorées, une « Secret Rare » un nom et une illustration scintillants en diagonale.']
  ],
  op: [
    ['Le code de la carte', 'En bas à droite, le code (ex. OP01-001) et la rareté doivent correspondre à cette fiche. Vérifie aussi le nom du set.'],
    ['Les versions parallèles', 'Les versions « parallèles » et « manga » sont les plus contrefaites. Compare l’illustration, le cadre et les reliefs avec l’image officielle de cette fiche.'],
    ['La finition', 'Les cartes rares ont une finition brillante ou texturée précise. Une carte rare toute lisse, ou brillante là où l’originale ne l’est pas, est suspecte.']
  ],
  graded: ['Carte gradée ?', 'Vérifie le numéro du certificat sur le site de la société (PSA, CGC, BGS) : la note, la carte et la photo doivent correspondre. Regarde aussi le boîtier : étiquette nette, pas de traces d’ouverture.']
};
/* Authenticité dans l'Analyse (17/12/2026, demande de Jérémie, maquette v2 validée) : une ligne « Vérifier l'authenticité »
   parmi les actions sous « Partager », qui ouvre 3 contrôles courts choisis pour la carte. La pastille « À vérifier » ne vient
   que d'un fait sûr (jamais d'une comparaison de la photo par l'IA, refusée le 27/11) : le dos reconnu par dos.js ne va pas
   avec la carte. Ne change jamais la note. Jamais « fausse ». */
const AUTH_COURT = {
  common: [['La lumière', 'Lampe du téléphone derrière la carte : peu de lumière, régulière.'], ['La loupe', 'Petits points nets en rosace, texte bien net.']],
  pkm: [['La tranche', 'Une fine couche sombre au milieu de l’épaisseur.'], ['Le dos', 'Bleu nuancé, Poké Ball nette, pas violet.']],
  pkmVintage: [['Le dos', 'Bleu nuancé, Poké Ball nette, pas violet.'], ['Le copyright', 'La ligne du bas doit aller avec le tirage (Édition 1 ou non).']],
  mtg: [['La loupe', 'Petits points en rosace, surtout sur le dos.'], ['Le sceau holo', 'Rares et mythiques depuis 2014 : brillant, il change avec la lumière.']],
  ygo: [['L’œil d’Anubis', 'Petit sceau holo en bas à droite, net et brillant.'], ['Le code de set', 'Sous l’illustration, il va avec le set et la langue.']],
  op: [['Le code', 'En bas à droite, code et rareté comme sur la fiche.'], ['La finition', 'Brillante ou texturée là où l’originale l’est.']]
};
function authCourt(c) {
  let two = (PKM && c && isVintage(c) ? AUTH_COURT.pkmVintage : AUTH_COURT[GAME]) || AUTH_COURT.common;
  if (PKM && c && c.set && c.set.reg === 'ja') two = two.map(x => x[0] === 'Le dos' ? ['Le dos', 'Net et aux couleurs franches, ni pâle ni flou.'] : x); // le dos japonais n'est pas le dos bleu habituel
  return [...two, ['Le texte', c ? F('Police, symboles et n° {0} comme sur la fiche.', numLabel(c)) : F('Police, symboles et numéro comme sur la fiche.')]];
}
// Dos lu sur la photo du verso (dos.js) : 'jp', 'en' ou null. Écart de 0,18 au moins entre les deux dos de référence : sur 31 dos
// d'annonces eBay (14 japonais, 17 français), les japonais ont tous 0,24 d'écart ou plus et aucun dos n'a été pris pour l'autre.
const CTR_DOS = new Map();
const ctrDosSorte = d => !d ? null : d.jp - d.en >= 0.18 ? 'jp' : d.en - d.jp >= 0.18 ? 'en' : null;
function ctrAuthSignal() {
  if (!PKM || !window.CallItDos || !CallItDos.parDos) return null;
  const c = CTR.key && BYKEY.get(CTR.key); if (!c || !c.set) return null;
  const img = CTR.side === 'verso' ? CTR.img : (CTR.faces.verso || {}).img; if (!img) return null;
  const r = CTR_DOS.get(img);
  if (r === undefined) {
    CTR_DOS.set(img, 'wait');
    const im = new Image();
    im.onload = () => { let d = null; try { if (CallItDos.score(im) >= CallItDos.SEUIL) d = CallItDos.parDos(im); } catch (e) { d = null; } CTR_DOS.set(img, d); if (ctrDosSorte(d) && document.querySelector('.ctr-actions')) render(); };
    im.onerror = () => CTR_DOS.set(img, null);
    im.src = ctrSrc(img);
    return null;
  }
  const k = ctrDosSorte(r === 'wait' ? null : r); if (!k) return null;
  const own = collection.find(it => it.key === c.key), lang = CTR.lang || (own && own.lang) || '';
  // Carte d'un set international : son dos est toujours le dos bleu habituel, quelle que soit la langue
  if (k === 'jp' && c.set.reg === 'en') return { t: 'Dos japonais sur une carte non japonaise', d: 'Cette carte n’existe pas en japonais : son dos devrait être le dos bleu habituel.' };
  // Carte japonaise récente (le vieux dos japonais n'est pas connu de dos.js) : seulement si l'exemplaire est dit japonais
  if (k === 'en' && c.set.reg === 'ja' && lang === 'ja' && (c.set.date || '0') >= '2002') return { t: 'Dos international sur une carte japonaise', d: 'Les cartes japonaises récentes ont leur propre dos.' };
  return null;
}
function ctrAuth() {
  const c = CTR.key && BYKEY.get(CTR.key), sig = ctrAuthSignal(), d = document.createElement('dialog'); d.className = 'sheet';
  const lien = PKM ? `<a href="${guideHref('fausse-carte')}">${F('Comment vérifier')} ›</a>` : c ? `<a href="#/carte/${encodeURIComponent(c.key)}">${F('Comment vérifier')} ›</a>` : '';
  d.innerHTML = `<form class="sheet-in au-sheet" method="dialog"><b style="font-size:var(--t-l)">${F('Vérifier l’authenticité')}</b>
    ${sig ? `<div class="au-sig"><b>${F(sig.t)}</b><span class="small">${F(sig.d)}</span></div>` : ''}
    <ul class="au-l">${authCourt(c).map(([t, x]) => `<li><b>${F(t)}</b><span class="small">${F(x)}</span></li>`).join('')}</ul>
    <div class="au-f"><span class="small">${F('Des indices, pas une preuve.')}</span>${lien}</div>
    <div class="btns"><button class="btn" value="ok">${F('Fermer')}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
}
function authGuide(c) {
  const tips = [...AUTH_TIPS.common, ...(AUTH_TIPS[GAME] || []), ...(isVintage(c) ? AUTH_TIPS.pkmVintage : []), AUTH_TIPS.graded];
  const size = GI.size || '63 × 88 mm';
  return `<div class="pad" style="margin-top:12px"><details class="panel authguide"><summary>${icon('ruler', 20)}<span><b>Vérifier l’authenticité</b><span class="small">Les premiers contrôles à faire soi-même</span></span></summary>
  <ol>${tips.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d.replace('{size}', size))}</span></li>`).join('')}</ol>
  <div class="small">Ces contrôles éliminent la plupart des contrefaçons, mais aucun n’est une garantie. Pour une carte de valeur, la gradation par une société reconnue reste la meilleure preuve.</div>${guideLinks([['fausse-carte', 'Reconnaître une fausse carte']])}</details></div>`;
}
