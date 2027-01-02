/* CallIt! · Mes envies : le cœur, les dossiers, le prix maximum. */
'use strict';

/* ---------- Liste d'envies : un cœur sur les cartes et les scellés, rangée en dossiers ---------- */
// wish = { folders: [{id, name}], items: [{id, key, folder, max, lang, added}] } ; key = clé de carte ou « sealed:<id> »
let wish = load('wish', { folders: [{ id: 'f0', name: 'Mes envies' }], items: [] });
wish = { folders: cleanList(wish && wish.folders, 'folder'), items: cleanList(wish && wish.items, 'wish') };
if (!wish.folders.length) wish.folders.push({ id: 'f0', name: 'Mes envies' });
const saveWish = () => { save('wish', wish); syncSoon(); };
// Une carte n'est qu'une fois dans les envies d'une même personne (app/proches.js)
const wished = (key, qui = quiVu()) => wish.items.find(x => x.key === key && deQui(x) === qui);
let lastFolder = load('lastFolder', 'f0');
function heartBtn(key) {
  const on = !!wished(key);
  return `<span class="heart${on ? ' on' : ''}" role="button" tabindex="0" data-act="heart" data-key="${esc(key)}" aria-pressed="${on}" aria-label="${on ? 'Retirer de mes envies' : 'Ajouter à mes envies'}">${icon('heart', 16)}</span>`;
}
function toggleWish(key, surPlace) {
  const it = wished(key);
  if (it) { wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); saveWish(); toast('Retirée de tes envies'); if (!surPlace) render(); return; }
  const f = dossierCourant();
  wish.items.push(aQui({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, folder: f.id, max: null, lang: '', added: new Date().toISOString().slice(0, 10) }));
  saveWish(); if (!surPlace) render();
  toastAction(sansTr(F('Ajoutée à « {0} »', nomEnvies(f))), surPlace ? tr('Ranger / prix max') : 'Ranger', () => openWishSheet(key), surPlace ? 5000 : 0);
}
// Fiche carte (24/12/2026) : le bouton Envie change sur place, sans redessiner la page. Le cœur se remplit avec une ondulation,
// le bouton garde son texte et sa taille ; dossier et prix max sont dans le petit message, puis dans l'onglet Infos.
function rangeeEnvie(key) {
  const w = wished(key); if (!w) return `<span>${tr('Envie')}</span><b>${tr('Non')}</b>`; // la ligne est toujours là : rien ne bouge au clic
  const nom = nomEnvies(wish.folders.find(f => f.id === w.folder));
  return `<span>${esc(sansTr(F('Dans « {0} »', nom)))}</span><a href="#" data-act="wishsheet" data-key="${esc(key)}">${w.max != null ? 'max ' + money(wishMax(w)) : tr('Ranger / prix max')}</a>`;
}
function toggleEnvieFiche(btn) {
  const key = btn.dataset.key;
  toggleWish(key, true);
  const on = !!wished(key);
  btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
  btn.classList.remove('onde'); if (on) { void btn.offsetWidth; btn.classList.add('onde'); }
  rangeeEnvieMaj();
}
function rangeeEnvieMaj() {
  const l = app.querySelector('.fc-rangee'); if (!l) return;
  l.innerHTML = rangeeEnvie(l.dataset.key);
}
// Bouton Partager de la fiche : le lien de la fiche, ou « Je cherche cette carte » (état, langues, prix max, image pour les groupes)
function shareChoice(key) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(F('Partager'))}</b>
  <div class="sh-choix"><span>${esc(F('Montrer à quelqu’un'))}</span><button class="btn" value="fiche">${icon('share', 16)} ${esc(F('Envoyer le lien'))}</button></div>
  <div class="sh-choix"><span>${esc(F('Demander dans un groupe'))}</span><button class="btn primary" value="cherche">${icon('search', 16)} ${esc(F('Je la cherche'))}</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => {
    const v = d.returnValue; d.remove();
    if (v === 'cherche') window.CallItCherche.open(key);
    else if (v === 'fiche') { const b = document.createElement('button'); b.dataset.act = 'fshare'; b.dataset.key = key; b.dataset.direct = '1'; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); }
  });
  d.showModal();
}
function toastAction(msg, label, fn, duree) {
  toast(msg); const t = document.querySelector('.toast'); if (!t) return;
  if (duree) { clearTimeout(toastT); toastT = setTimeout(() => toastSortie(t), duree); } // une question laisse le temps de répondre
  const b = document.createElement('button'); b.className = 'toast-btn'; b.textContent = label; b.onclick = () => { t.remove(); fn(); }; t.appendChild(b);
}
function wishLabel(key) {
  if (key.startsWith('sealed:')) { const x = SEALED && SEALED.byId.get(+key.slice(7)); return x ? sealNom(x) : 'Produit scellé'; }
  const c = BYKEY.get(key); return c ? cardName(c) + ' · ' + setName(c.set) : key;
}
// Changer de monnaie (ou de pays) : ce qui est déjà tapé garde sa valeur (avant, un prix max de 40 € devenait 40 $, 24/12/2026).
// Les écrans qui gardent leurs propres montants (budget d'un set, annonce en cours) écoutent « callit:monnaie ».
function changeMonnaie(avant) {
  const xs = wish.items.filter(x => x.max != null && !x.cur);
  if (xs.length) { xs.forEach(x => { x.cur = avant; }); saveWish(); }
  window.dispatchEvent(new CustomEvent('callit:monnaie', { detail: { avant } }));
}
function openWishSheet(key) {
  const it = wished(key); if (!it) return;
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${esc(wishLabel(key))}</b>
  <label class="field fl"><span>Dossier</span><select name="folder">${wish.folders.map(f => `<option value="${f.id}" ${f.id === it.folder ? 'selected' : ''} data-noi18n>${esc(nomDossier(f))}</option>`).join('')}<option value="__new">+ Nouveau dossier…</option></select></label>
  <label class="field fl" data-new style="display:none"><span>${esc(F('Son nom'))}</span><input name="fname" maxlength="40" placeholder="${PKM ? 'ex. Évoli, Dracaufeu, Cadeaux' : esc(F('ex. {0}, Cadeaux', carteExemple('', true)))}"></label>
  <label class="field fl"><span>${esc(F('Prix max'))}</span><input name="max" inputmode="decimal" placeholder="${esc(userCur())} (${esc(tr('facultatif'))})" value="${it.max != null ? String(wishMax(it)).replace('.', ',') : ''}"></label>
  <div class="btns"><button class="btn" value="delete">Retirer</button><button class="btn primary" value="ok">Enregistrer</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  f.folder.addEventListener('change', () => { f.querySelector('[data-new]').style.display = f.folder.value === '__new' ? '' : 'none'; });
  d.addEventListener('close', () => {
    if (d.returnValue === 'ok') {
      let fid = f.folder.value;
      if (fid === '__new') { const name = f.fname.value.trim() || 'Nouveau dossier'; fid = 'f' + Date.now().toString(36); wish.folders.push({ id: fid, name }); }
      const m = parseFloat(String(f.max.value).replace(/\s/g, '').replace(',', '.'));
      it.folder = fid; it.max = isNaN(m) ? null : m; it.cur = isNaN(m) ? null : userCur(); lastFolder = fid; save('lastFolder', fid); saveWish(); toast('Enregistré'); render();
    } else if (d.returnValue === 'delete') { wish.items = wish.items.filter(x => x !== it); markDeleted(it.id, 'wish'); saveWish(); render(); }
    d.remove();
  });
  d.showModal();
}
let wishFolder = '', wishVus = [], lotsBas = null; // lotsBas : « Chez un même vendeur » n'était pas prêt à l'arrivée, il vient après les cartes au lieu de les pousser (01/01/2027)
const nomEnvies = f => (!f ? '' : f.id === 'f0' ? F('Mes envies') : f.name); // dans une phrase : « Ajoutée à « … » »
const nomDossier = f => (f.id === 'f0' ? F('Sans dossier') : f.name); // « Mes envies » était aussi le nom de l'onglet
function viewWish() {
  // Les envies du jeu ouvert ; celles des autres jeux sont derrière la rangée des jeux. Un dossier qui n'a que des envies d'un autre
  // jeu n'est pas montré ici (un dossier encore vide l'est partout).
  const ici = [], ailleurs = new Set();
  for (const x of enviesVues()) if (gameOf(x.key) === GAME) ici.push(x); else ailleurs.add(x.folder);
  const folders = dossiersVus().map(f => [f, ici.filter(x => x.folder === f.id)]).filter(([f, xs]) => xs.length || !ailleurs.has(f.id));
  const cur = folders.find(([f]) => f.id === wishFolder) || null;
  const list = cur ? cur[1] : ici;
  const LC = window.CallItListeEnvies, head = `<div class="top top-col">${colTitre()}${LC ? LC.bouton() : ''}</div>${LC ? LC.panneau() : ''}${colHaut()}${colTabs('envies')}`, jeux = enviesVues().map(x => [gameOf(x.key), 1]);
  if (!ici.length) return head + colLigne(jeux) + videRiche({ demo: 'envies', titre: enviesVues().length ? esc(F('Aucune carte de {0} dans tes envies', GI.name)) : F('Les cartes que tu veux'), texte: `${tr('Touche le cœur')} ${icon('heart', 14)} ${tr('sur une carte ou un produit scellé pour l’ajouter ici.')}`,
    points: [['cadeau', F('Une liste de cadeaux à envoyer à tes proches')], F('Les annonces sous ta limite de prix'), F('Les enchères qui finissent bientôt')], actions: [['#/recherche', tr('Chercher une carte'), true]] }) + tabs('collection');
  if ([...new Set(list.filter(x => x.key.startsWith('sealed:')))].length && !SEALED) loadSealed();
  const cards = list.map(x => [x, BYKEY.get(x.key)]).filter(r => r[1]), seals = list.filter(x => x.key.startsWith('sealed:')), dEbay = new Map(enviesEbay().map(e => [e.x, ligneEbay(e)]));
  const total = cards.reduce((s, [, c]) => s + (prixAff(price(c)) || 0), 0) + (SEALED ? seals.reduce((s, x) => { const y = SEALED.byId.get(+x.key.slice(7)); return s + (y ? prixAff(sPrice(y)) || 0 : 0); }, 0) : 0);
  wishVus = [['', F('Toutes'), ici.length], ...(folders.some(([f]) => f.id !== 'f0') ? folders.map(([f, xs]) => [f.id, nomDossier(f), xs.length]) : [])];
  const lots = cards.length > 1 || (window.CallItLots && CallItLots.montre()) ? (window.CallItLots ? CallItLots.place() : '<div id="lv-box" hidden></div>') : '';
  if (lotsBas == null && lots) lotsBas = !(window.CallItLots && CallItLots.pret());
  return head + colLigne(jeux, `<button type="button" class="btn small ce-menu" data-act="wfmenu" aria-haspopup="dialog"><span data-noi18n>${esc(cur ? nomDossier(cur[0]) : F('Toutes'))}</span><span class="num">${list.length}</span>${chevBas}</button>${total ? `<span class="ce-total"><span class="sub">${esc(F('Total'))}</span> <b class="num">${prixEn(total)}</b></span>` : ''}`) + `
  ${lotsBas ? '' : lots}
  ${cards.length ? `<div class="grid env-grid">${cards.map(([x, c]) => tile(c, { ligne: price(c) ? `<b class="num">${eurC(price(c))}</b>` : esc(tr('sans cote')), max: x.max != null ? F('max {0}', prixEn(wishMax(x))) : '', pour: window.CallItClasseurs && CallItClasseurs.pour ? CallItClasseurs.pour(c.key) : '', bas: dEbay.get(x) })).join('')}</div>` : ''}
  ${seals.length && SEALED ? `<div class="sect"><h2 class="h2">Scellés</h2></div><div class="list">${seals.map(x => { const y = SEALED.byId.get(+x.key.slice(7)); return y ? sealedRow(y, x.max != null ? 'max ' + prixEn(wishMax(x)) : '', dEbay.get(x)) : ''; }).join('')}</div>` : ''}
  ${lotsBas ? lots : ''}
  ${tabs('collection')}`;
}
