/* CallIt! · Écrans Réglages et Langues. */
'use strict';

/* Réglages (06/12/2026, Jérémie : « très fade », « un peu fouillis ») : rangés par usage, chaque ligne avec son picto en couleur
   (mêmes pastilles que « Mon profil » du menu). Plus de doublons : nombre de cartes et valeur (Mon profil), Mes préférés (Mon profil),
   Signaler, testeur et guides (menu ☰). On y vient par la roue de Mon profil : la flèche y ramène. */
const RG = {
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a3.2 3.2 0 1 0 0 5.6M8 11h5M8 13.2h5"/>',
  talk: '<path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z"/><path d="M8.5 10.5h7"/>',
  langs: '<rect x="3" y="4" width="11" height="14" rx="2"/><rect x="10" y="7" width="11" height="13" rx="2" fill="var(--surface)"/>',
  name: '<path d="M4 20l5.5-15h1L16 20M6.2 14.5h7.6"/><path d="M17.5 9.5h3M19 8v3"/>',
  star: '<path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  up: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>',
  bin: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'
};
const rgIc = (c, p) => `<span class="rg-ic" style="--c:${c}" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
const rgChev = `<svg class="rg-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
// Une ligne : picto, titre (+ petite ligne), et à droite le choix (liste, boutons, interrupteur ou flèche)
const rgRow = (ic, c, t, sub, right, tag = 'div', attrs = '') => `<${tag} class="setrow rg-row"${attrs}>${rgIc(c, ic)}<span class="rg-t"><b>${t}</b>${sub ? `<span class="small">${sub}</span>` : ''}</span>${right}</${tag}>`;
const rgSec = (t, body) => `<section class="rg-sec"><h2 class="rg-h">${t}</h2><div class="panel rg-panel">${body}</div></section>`;
const tauxLong = cur => (rate(cur) ? rate(cur).toLocaleString(LOCALE, { maximumFractionDigits: 4 }) : '?') + ' ' + cur;
function viewSettings() {
  const cur = userCur(), curs = [...new Set(COUNTRIES.map(c => c[2]))], ctry = COUNTRY[S.country] || COUNTRY.FR;
  const seg = (act, list, on) => `<div class="face" role="group">${list.map(([k, l]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${on(k)}">${l}</button>`).join('')}</div>`;
  const nbLangs = LANGS.length - S.excluded.length;
  // 11/12/2026 : un seul affichage (Jérémie : « Je comprends même plus c'est quoi la différence entre les deux vues »)
  const affichage = ''
    + rgRow(RG.moon, '#4b4f9e', 'Thème', '', seg('theme', [['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']], k => S.theme === k));
  const jeux = `<div class="rg-jeux">${myGamesPanel().replace(/^<div class="pad">|<\/div>$/g, '')}</div>`;
  const pays = rgRow(RG.talk, '#3a6ea5', 'Langue de l’appli', '', uiLangSel(), 'label')
    + rgRow(RG.pin, '#0a7a44', 'Pays', '', `<select data-act="set" data-k="country" aria-label="Pays">${COUNTRIES.slice().sort((a, b) => tr(a[1]).localeCompare(tr(b[1]), UI)).map(([c, n]) => `<option value="${c}" ${S.country === c ? 'selected' : ''}>${esc(tr(n))}</option>`).join('')}</select>`, 'label') /* déjà traduit : traduite après coup, la liste changeait de largeur au premier choix */
    + rgRow(RG.coin, '#a87412', 'Devise des prix', '', // le taux est en bas de page : la ligne garde sa hauteur quel que soit le pays
      `<select data-act="set" data-k="currency" aria-label="Devise des prix"><option value="auto" ${S.currency === 'auto' ? 'selected' : ''}>${F('Selon le pays ({0})', ctry.cur)}</option>${curs.map(c => `<option value="${c}" ${S.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select>`, 'label');
  const cartes = rgRow(RG.langs, '#7a3a44', 'Langues des cartes', S.excluded.length ? esc(andList(langNames(LANGS.map(l => l[0]).filter(c => !S.excluded.includes(c))))) : 'Toutes affichées', `<span class="rg-val">${nbLangs}</span>${rgChev}`, 'a', ' href="#/langues"')
    + rgRow(RG.name, '#3a6ea5', 'Noms des cartes en', '', `<select data-act="set" data-k="nameLang" aria-label="Noms des cartes en">${LANGS.map(([c, n]) => `<option value="${c}" ${S.nameLang === c ? 'selected' : ''}>${n}</option>`).join('')}</select>`, 'label')
    + rgRow(RG.star, '#0a7a44', 'État minimum', '', `<select data-act="set" data-k="minCond" aria-label="État minimum">${CONDS.map(([c, n]) => `<option value="${c}" ${S.minCond === c ? 'selected' : ''}>${n}</option>`).join('')}</select>`, 'label'); // « minimum » est déjà dans le titre : « et mieux » coupait le menu (29/12/2026)
  const donnees = (window.CallItImport ? rgRow(RG.up, '#a15c00', 'Importer depuis une autre appli', 'Collectr, Dex, PriceCharting, Excel…', rgChev, 'a', ' href="#/importer"') + rgRow(RG.dl, '#0a7a44', 'Exporter en Excel (CSV)', 'Pour une autre appli ou ton tableur', rgChev, 'button', ' data-act="export-csv"') : '')
    + rgRow(RG.dl, '#0a7a44', 'Exporter ma collection', 'Une copie dans un fichier', rgChev, 'button', ' data-act="export"')
    + rgRow(RG.up, '#3a6ea5', 'Importer une sauvegarde', 'Un fichier CallIt!', `${rgChev}<input type="file" accept="application/json,.json" data-act="import" class="sr">`, 'label')
    + rgRow(RG.bin, '#b4232a', '<span class="rg-red">Tout effacer</span>', 'Collection et réglages de cet appareil', rgChev, 'button', ' data-act="wipe"');
  return `<div class="top top-start">${backBtn('#/salles/moi')}<h1 class="title">Réglages</h1></div>
  <div class="rg">
  <section class="rg-sec"><h2 class="rg-h">Compte</h2></section>
  ${accountPanel()}
  ${window.CallItCredits ? CallItCredits.bloc() : ''}
  ${pushRow()}
  <div class="rg-cols"><div>${rgSec('Affichage', affichage)}<section class="rg-sec"><div class="rg-ht"><h2 class="rg-h">Mes jeux</h2>${myGamesPlus()}</div><div class="panel rg-panel">${jeux}</div></section></div>
  <div>${rgSec('Langue et pays', pays)}${rgSec('Cartes', cartes)}${rgSec('Mes données', donnees)}</div></div>
  <div class="pad small rg-pied">${PKM ? `Données des cartes : TCGdex (fiches et images) et guide de prix public Cardmarket du ${fdate(priceDate())}. ${CARDS.length.toLocaleString(LOCALE)} cartes. CallIt! n'est pas affilié à Nintendo, The Pokémon Company ni Cardmarket.` : `${esc(tr(DB.credits || ''))} ${DB.priceSource === 'Cardmarket' ? 'Prix : guide de prix public Cardmarket du ' + fdate(priceDate()) + '.' : ''} ${F('{0} cartes.', CARDS.length.toLocaleString(LOCALE))} CallIt! n'est affilié à aucun éditeur de jeu ni à Cardmarket.`}${cur === 'EUR' ? '' : `<span> ${esc(RATES.approx ? F('1 € = {0} : taux approximatif.', tauxLong(cur)) : F('1 € = {0} : taux de la Banque centrale européenne du {1}.', tauxLong(cur), fmtDate(RATES.date)))}</span>`}</div>
  </div>${tabs('reglages')}`;
}
function viewLangs() {
  const ex = excluded();
  const counts = {}; for (const c of CARDS) for (const l of c.langs) counts[l] = (counts[l] || 0) + 1;
  const L = PKM ? LANGS : LANGS.filter(([c]) => counts[c]); // autres jeux : pas de langue à 0 carte (24/12/2026)
  const langRow = ([c, n]) => { const off = ex.has(c); const note = c === S.nameLang ? 'Langue des noms' : c === 'it' && S.country === 'IT' ? 'Ton pays' : ASIA.has(c) ? ASIA_NOTE : ''; return `<div class="setrow"><div><div style="font-weight:600;font-size:var(--t-m)">${langFlag(c)}${n}</div><div class="small">${note ? note + ' · ' : ''}${(counts[c] || 0).toLocaleString(LOCALE)} ${counts[c] > 1 ? 'cartes' : 'carte'}</div></div><button class="pmbtn${off ? ' add' : ''}" data-act="lang" data-v="${c}" aria-label="${esc(F(off ? 'Ajouter {0}' : 'Retirer {0}', tr(n)))}">${off ? '+' : '−'}</button></div>`; };
  return `<div class="top top-start">${backBtn()}<h1 class="title">Langues des cartes</h1></div>
  <div class="sect small" style="font-weight:600;padding-top:16px">${F('Mes langues ({0})', L.filter(([c]) => !ex.has(c)).length)}</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => !ex.has(c)).map(langRow).join('')}</div></div>
  ${L.some(([c]) => ex.has(c)) ? `<div class="sect small" style="font-weight:600">Ajouter une langue</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => ex.has(c)).map(langRow).join('')}
  ${PKM ? '<div class="setrow"><div><div style="font-weight:600;font-size:var(--t-m);color:var(--muted2)">Néerlandais, polonais</div><div class="small">Pas encore de cartes dans ces langues</div></div></div>' : ''}</div></div>` : ''}
  <div class="sect small" style="font-weight:600">Où appliquer l'exclusion</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">
   <label class="setrow"><span style="font-size:var(--t-m);font-weight:600">Recherche et Galerie</span><input type="checkbox" data-act="exclsearch" ${S.exclSearch ? 'checked' : ''}></label></div>
  <div class="note stack" style="margin-top:14px;gap:6px"><span>Les autres langues sont masquées des résultats.</span></div></div>${tabs('reglages')}`;
}
