/* CallIt! · Écrans Réglages et Langues. */
'use strict';

/* Réglages (06/12/2026 : « très fade », « un peu fouillis ») : rangés par usage, chaque ligne avec son picto en couleur
   (mêmes pastilles que « Mon profil » du menu). Plus de doublons : nombre de cartes et valeur (Mon profil), Mes préférés (Mon profil),
   Signaler, testeur et guides (menu ☰). On y vient par la roue de Mon profil : la flèche y ramène. */
const RG = {
  cloche: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  eclair: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  amis: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0M18.5 8v6M15.5 11h6"/>',
  jeux: '<rect x="4" y="3.5" width="10" height="14" rx="2" transform="rotate(-8 9 10.5)"/><path d="M16.5 7l2.6.6a1.6 1.6 0 0 1 1.2 2l-2.4 9.2a1.6 1.6 0 0 1-2 1.1L11 18.6"/>',
  tab: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.2"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2a3.2 3.2 0 1 0 0 5.6M8 11h5M8 13.2h5"/>',
  talk: '<path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z"/><path d="M8.5 10.5h7"/>',
  langs: '<path d="M10 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1"/><rect x="10" y="7" width="11" height="13" rx="2"/>',
  name: '<path d="M4 20l5.5-15h1L16 20M6.2 14.5h7.6"/><path d="M17.5 9.5h3M19 8v3"/>',
  star: '<path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  up: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>',
  bin: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'
};
const rgIc = (c, p) => `<span class="rg-ic" style="--c:${c}" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
const rgFleche = (cl, d) => `<svg class="rg-chev${cl}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const rgChev = rgFleche('', 'M9 6l6 6-6 6'), rgBas = rgFleche(' bas', 'M6 9l6 6 6-6'); // à droite : une autre page ; vers le bas : un choix, ou la suite sur place
// Une ligne : picto, titre sur une seule ligne, et à droite la valeur en clair (01/01/2027 : plus de cadre autour de chaque choix)
const rgRow = (ic, c, t, right, tag = 'div', attrs = '') => `<${tag} class="rg-row"${attrs}>${rgIc(c, ic)}<b class="rg-t">${t}</b>${right}</${tag}>`;
const rgVal = v => `<span class="rg-val">${v}</span>`;
// Un choix : la vraie liste est posée, invisible, sur toute la ligne ; choix.js ouvre la feuille comme avant
const rgChoix = (ic, c, t, k, val, opts) => rgRow(ic, c, t, `${rgVal(val)}${rgBas}<select data-act="set" data-k="${k}" aria-label="${t}">${opts}</select>`, 'label');
// Une ligne qui s'ouvre sur place ; restée ouverte si l'écran est redessiné
const RGO = new Set();
const rgPli = (id, ic, c, t, val, body) => { const on = RGO.has(id); return `<div class="rg-pli${on ? ' ouvert' : ''}">${rgRow(ic, c, t, rgVal(val) + rgBas, 'button', ` type="button" data-act="rgpli" data-v="${id}" aria-expanded="${on}" aria-controls="rg-${id}"`)}<div class="rg-suite" id="rg-${id}"${on ? '' : ' inert'}><div><div class="rg-dans">${body}</div></div></div></div>`; };
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-act="rgpli"]'); if (!b) return;
  const on = !RGO.has(b.dataset.v); RGO[on ? 'add' : 'delete'](b.dataset.v);
  b.setAttribute('aria-expanded', on); b.parentElement.classList.toggle('ouvert', on); b.nextElementSibling.inert = !on;
});
// Alertes : seulement dans l'appli du téléphone (pushOk)
const pushCompte = () => `${pushTypesOn().length}/${PUSH_TYPES.length}`;
function rgAlertes() {
  if (!pushOk()) return '';
  let on = false; try { on = !!localStorage.getItem('callit.push'); } catch (e) { /* stockage indisponible */ }
  if (!on) return rgRow(RG.cloche, '#b4532a', 'Alertes', '<button class="btn small" data-act="pushon">Activer</button>');
  const p = pushPrefs();
  return rgPli('alertes', RG.cloche, '#b4532a', 'Alertes', pushCompte(), `${me ? '' : '<div class="small">Activées. Connecte-toi pour les recevoir.</div>'}${PUSH_TYPES.map(([k, l]) => `<label class="rg-sw"><span>${tr(l)}</span><input type="checkbox" class="sw" data-act="pushtype" data-k="${k}"${p[k] ? '' : ' checked'}></label>`).join('')}`);
}
const rgSec = (t, body) => `<section class="rg-sec">${t ? `<h2 class="rg-h">${t}</h2>` : ''}<div class="rg-panel">${body}</div></section>`;
// Connecté : le compte, les crédits et l'invitation tiennent en trois lignes, le détail s'ouvre sur place
function rgCompte() {
  const quand = syncing ? 'Synchronisation…' : lastSync ? 'Collection sauvegardée · ' + new Date(lastSync).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : 'Pas encore synchronisée';
  return rgSec('', rgPli('compte', RG.user, '#0a7a44', `<span data-noi18n>${esc(me.email || 'Mon compte')}</span>`, '', `<div class="small">${quand}</div>
    <div class="rg-btns"><button class="btn small" data-act="syncnow">Synchroniser</button><button class="btn small" data-act="logout">Se déconnecter</button></div>
    <div class="small rg-liens"><a href="#/confidentialite">Données personnelles</a><a href="#" data-act="delacct">Supprimer mon compte</a></div>
    ${statsAdmin ? '<div class="small rg-liens"><a href="#/stats">Statistiques</a><a href="#/messages">Messages reçus</a><a href="#/salles/moderation">Signalements</a></div>' : ''}`)
    + (window.CallItCredits ? CallItCredits.bloc() : '') + rgBloques());
}
// Membres bloqués (02/01/2027 : bloquer était définitif) : la ligne n'existe que s'il y en a ; la liste est lue par social.js
function rgBloques() {
  const l = window.CallItSocial && CallItSocial.bloques ? CallItSocial.bloques() : []; if (!l.length) return '';
  return rgPli('bloques', PICTOS_ACTIONS.bloquer, '#5c5c56', 'Membres bloqués', String(l.length), l.map(x => `<div class="rg-sw"><span data-noi18n>${esc(x.p || '?')}</span><button type="button" class="btn small" data-so-debloque="${esc(x.u)}" aria-label="${esc(F('Débloquer {0}', x.p || ''))}">Débloquer</button></div>`).join(''));
}
const tauxLong = cur => (rate(cur) ? rate(cur).toLocaleString(LOCALE, { maximumFractionDigits: 4 }) : '?') + ' ' + cur;
function viewSettings() {
  const cur = userCur(), curs = [...new Set(COUNTRIES.map(c => c[2]))], ctry = COUNTRY[S.country] || COUNTRY.FR;
  const seg = (act, list, on) => `<div class="face" role="group">${list.map(([k, l]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${on(k)}">${l}</button>`).join('')}</div>`;
  const opt = (v, l, on) => `<option value="${v}" ${on ? 'selected' : ''}>${l}</option>`;
  const jeuxMiens = myGames(), jeux = shownGames();
  const general = rgRow(RG.moon, '#4b4f9e', 'Thème', seg('theme', [['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']], k => S.theme === k))
    + rgRow(RG.talk, '#3a6ea5', 'Langue', rgVal(langFlag(UI) + esc(UI_LANGS[UI] || '')) + rgBas + uiLangSel(), 'label')
    + rgChoix(RG.pin, '#0a7a44', 'Pays', 'country', esc(tr(ctry.name)), COUNTRIES.slice().sort((a, b) => tr(a[1]).localeCompare(tr(b[1]), UI)).map(([c, n]) => opt(c, esc(tr(n)), S.country === c)).join(''))
    + rgChoix(RG.coin, '#a87412', 'Devise', 'currency', cur, opt('auto', F('Selon le pays ({0})', ctry.cur), S.currency === 'auto') + curs.map(c => opt(c, c, S.currency === c)).join(''));
  const alertes = rgAlertes();
  const cartes = rgPli('jeux', RG.jeux, '#a3482a', 'Mes jeux', esc(jeux.filter(([k]) => jeuxMiens.includes(k)).map(([, x]) => x.name).join(', ')), `<div class="mj" role="group" aria-label="Mes jeux">${jeux.map(([k, x]) => `<button class="chip${jeuxMiens.includes(k) ? ' on' : ''}" data-act="monjeu" data-v="${k}" aria-pressed="${jeuxMiens.includes(k)}">${esc(x.name)}</button>`).join('')}</div>`)
    + rgRow(RG.langs, '#7a3a44', 'Langues des cartes', rgVal(S.excluded.length ? LANGS.length - S.excluded.length : 'Toutes') + rgChev, 'a', ' href="#/langues"')
    + rgChoix(RG.name, '#3a6ea5', 'Noms des cartes', 'nameLang', langFlag(S.nameLang) + LANGS.find(l => l[0] === S.nameLang)[1], LANGS.map(([c, n]) => opt(c, n, S.nameLang === c)).join(''))
    + rgChoix(RG.star, '#0a7a44', 'État minimum', 'minCond', `<i class="cnd-d" style="--c:${COND_COL[S.minCond]}"></i>${CONDS.find(l => l[0] === S.minCond)[1]}`, CONDS.map(([c, n]) => opt(c, n, S.minCond === c)).join(''));
  const donnees = (window.CallItImport ? rgRow(RG.up, '#a87412', 'Importer une collection', rgChev, 'a', ' href="#/importer"') + rgRow(RG.tab, '#0a7a44', 'Exporter en Excel', '', 'button', ' data-act="export-csv"') : '')
    + rgRow(RG.dl, '#3a6ea5', 'Sauvegarder', '', 'button', ' data-act="export"')
    + (window.CallItPartageScans && PKM ? rgRow(RG.up, '#0a7a44', 'Partager mes scans', `<div class="face" role="group">${[['non', 'Non'], ['oui', 'Oui']].map(([k, l]) => `<button type="button" data-partage="${k}" aria-pressed="${(CallItPartageScans.choix() || 'non') === k}">${l}</button>`).join('')}</div>`) : '')
    + rgRow(RG.bin, '#b4232a', '<span class="rg-red">Tout effacer</span>', '', 'button', ' data-act="wipe"');
  const infos = `<div class="small">${PKM ? `Données des cartes : TCGdex (fiches et images) et guide de prix public Cardmarket du ${fdate(priceDate())}. ${CARDS.length.toLocaleString(LOCALE)} cartes. CallIt! n'est pas affilié à Nintendo, The Pokémon Company ni Cardmarket. <span>${tr('Erreurs et caméos : Bulbapedia, Poképédia et RotomAmiti.')}</span>` : `${esc(tr(DB.credits || ''))} ${DB.priceSource === 'Cardmarket' ? 'Prix : guide de prix public Cardmarket du ' + fdate(priceDate()) + '.' : ''} ${F('{0} cartes.', CARDS.length.toLocaleString(LOCALE))} CallIt! n'est affilié à aucun éditeur de jeu ni à Cardmarket.`}${cur === 'EUR' ? '' : `<span> ${esc(RATES.approx ? F('1 € = {0} : taux approximatif.', tauxLong(cur)) : F('1 € = {0} : taux de la Banque centrale européenne du {1}.', tauxLong(cur), fmtDate(RATES.date)))}</span>`}</div>`;
  return `<div class="top top-start">${backBtn('#/salles/moi')}<h1 class="title">Réglages</h1></div>
  <div class="rg">
  ${me ? rgCompte() : accountPanel()}
  <div class="rg-cols"><div>${rgSec('Général', general + alertes)}${rgSec('Cartes', cartes)}</div><div>${rgSec('Mes données', donnees)}${rgSec('', rgPli('infos', RG.info, '#5c5c56', 'À propos', '', infos))}</div></div>
  </div>${tabs('reglages')}`;
}
function viewLangs() {
  const ex = excluded();
  const counts = {}; for (const c of CARDS) for (const l of c.langs) counts[l] = (counts[l] || 0) + 1;
  const L = PKM ? LANGS : LANGS.filter(([c]) => counts[c]); // autres jeux : pas de langue à 0 carte (24/12/2026)
  const langRow = ([c, n]) => { const off = ex.has(c); const note = c === S.nameLang ? 'Langue des noms' : c === 'it' && S.country === 'IT' ? 'Ton pays' : ''; return `<div class="setrow rg-lg"><b>${langFlag(c)}${n}</b><span class="small">${note}</span><span class="small num">${(counts[c] || 0).toLocaleString(LOCALE)}</span><button class="pmbtn${off ? ' add' : ''}" data-act="lang" data-v="${c}" aria-label="${esc(F(off ? 'Ajouter {0}' : 'Retirer {0}', tr(n)))}">${off ? '+' : '−'}</button></div>`; };
  return `<div class="top top-start">${backBtn()}<h1 class="title">Langues des cartes</h1></div>
  <div class="sect small" style="font-weight:600;padding-top:16px">${F('Mes langues ({0})', L.filter(([c]) => !ex.has(c)).length)}</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => !ex.has(c)).map(langRow).join('')}</div></div>
  ${L.some(([c]) => ex.has(c)) ? `<div class="sect small" style="font-weight:600">Ajouter une langue</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">${L.filter(([c]) => ex.has(c)).map(langRow).join('')}
  ${PKM ? '<div class="setrow"><div><div style="font-weight:600;font-size:var(--t-m);color:var(--muted2)">Néerlandais, polonais</div><div class="small">Pas encore de cartes dans ces langues</div></div></div>' : ''}</div></div>` : ''}
  <div class="sect small" style="font-weight:600">Où appliquer l'exclusion</div>
  <div class="pad"><div class="panel" style="padding-top:0;padding-bottom:0">
   <label class="setrow"><span style="font-size:var(--t-m);font-weight:600">Recherche et Galerie</span><input type="checkbox" data-act="exclsearch" ${S.exclSearch ? 'checked' : ''}></label></div></div>${tabs('reglages')}`;
}
