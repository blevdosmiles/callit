/* CallIt! · Les proches (02/01/2027) : « faire des profils dans l'appli, par exemple pour les cartes de son fils, de sa femme ».
   Un seul compte. Chaque carte, scellé, envie, dossier, classeur et vente peut porter « pour » : l'identifiant d'un proche. Sans lui, c'est à moi.
   - `collection`, `wish` et `sealedCol` restent ENTIERS : la sauvegarde, la synchronisation et le ménage des photos les lisent tels quels.
     Un écran qui montre des cartes lit colVue() (la personne regardée), ce qui se voit du public lit colMoi().
   - Ce qu'on ajoute va à la personne regardée : aQui({ … }). Sur « Tous », c'est à moi.
   - Les prénoms ne sortent jamais du compte : ni profil, ni Social, ni salle 3D.
   - Sans proche, rien ne change : les mêmes listes, et aucun bouton en plus. */
'use strict';

// [{ id, nom, x }] ; x : retiré. La ligne reste, sinon un autre appareil ferait revenir la personne.
const prochesPropres = l => (Array.isArray(l) ? l : []).filter(p => p && /^q[0-9a-z]{1,16}$/.test(p.id)).slice(0, 60).map(p => (p.x ? { id: p.id, nom: '', x: true } : { id: p.id, nom: String(p.nom || '').trim().slice(0, 20) || '?' }));
let PROCHES = prochesPropres(load('proches', [])), procheIds = new Set(), procheVu = ''; // procheVu : '' moi, un identifiant, ou '*' tous. On revient à soi à chaque ouverture.
function prochesPoses(l) { PROCHES = prochesPropres(l); procheIds = new Set(PROCHES.filter(p => !p.x).map(p => p.id)); if (procheVu && !(procheIds.size && (procheVu === '*' || procheIds.has(procheVu)))) procheVu = ''; }
prochesPoses(PROCHES);
const prochesReunis = (a, b) => { const m = new Map(b.map(p => [p.id, p])); a.forEach(p => { if (!m.has(p.id) || p.x) m.set(p.id, p); }); return [...m.values()]; };
const deQui = o => (o && o.pour && procheIds.has(o.pour) ? o.pour : '');
const quiVu = () => (procheVu === '*' ? '' : procheVu); // à qui va ce qu'on ajoute
const nomProche = id => (PROCHES.find(p => p.id === id && !p.x) || {}).nom || '';
const aQui = (o, qui = quiVu()) => { if (qui) o.pour = qui; else delete o.pour; return o; };

/* ---------- Les listes d'une personne ---------- */
// prochesN (app/reglages.js) : une liste vient d'être enregistrée, on trie de nouveau
const procheTri = new Map();
function triDe(nom, l, qui) {
  if (!procheIds.size) return l;
  const k = nom + '|' + qui, t = procheTri.get(k); if (t && t.l === l && t.n === l.length && t.v === prochesN && t.p === PROCHES) return t.r;
  const r = l.filter(o => deQui(o) === qui); procheTri.set(k, { l, n: l.length, v: prochesN, p: PROCHES, r }); return r;
}
const colDe = qui => triDe('col', collection, qui), colMoi = () => colDe(''), colVue = () => (procheVu === '*' ? collection : colDe(procheVu));
const scellesDe = qui => triDe('sc', sealedCol, qui), scellesVus = () => (procheVu === '*' ? sealedCol : scellesDe(procheVu));
const enviesDe = qui => triDe('env', wish.items, qui), enviesVues = () => (procheVu === '*' ? wish.items : enviesDe(procheVu));
const dossiersDe = qui => (procheIds.size ? wish.folders.filter(f => f.id === 'f0' || deQui(f) === qui) : wish.folders), dossiersVus = () => (procheVu === '*' ? wish.folders : dossiersDe(procheVu)); // « Sans dossier » est à tout le monde
const dossierCourant = (qui = quiVu()) => { const l = dossiersDe(qui); return l.find(f => f.id === lastFolder) || l[0] || wish.folders[0]; };

/* ---------- Les mots : « ta collection », ou celle de la personne regardée ---------- */
const chezProche = () => procheVu !== '';
const motAjoutee = () => (quiVu() ? sansTr(F('Ajoutée à la collection de {0}', nomProche(quiVu()))) : tr('Ajoutée à ta collection'));
const motAjouter = () => (quiVu() ? sansTr(F('Ajouter pour {0}', nomProche(quiVu()))) : tr('Ajouter à ma collection'));
const motDans = () => (quiVu() ? sansTr(F('Chez {0}', nomProche(quiVu()))) : tr('Dans ta collection'));
const procheVign = l => { const m = l.map(it => BYKEY.get(it.key)).filter(Boolean).sort((a, b) => (price(b) || 0) - (price(a) || 0))[0]; return `<span class="pf-v">${m ? imgNue(m) : ''}</span>`; };
const procheNoms = tous => [['', F('Moi')], ...PROCHES.filter(p => !p.x).map(p => [p.id, p.nom]), ...(tous ? [['*', F('Tous')]] : [])];
// Le titre des quatre onglets de Ma collection, et à sa droite la personne regardée
const colTitre = () => `<h1 class="title">${F(chezProche() ? 'Collection' : 'Ma collection')}</h1>${procheIds.size ? boutonMenu('pfmenu', (procheNoms(true).find(x => x[0] === procheVu) || ['', ''])[1], false, F('Collection de'), null, true) : ''}`;

/* ---------- Choisir, ajouter, renommer, retirer ---------- */
function voirProche(id) {
  procheVu = id; prochesPoses(PROCHES); wishFolder = '';
  if (window.CallItColScreen) CallItColScreen.reset();
  render();
}
function procheMenu(btn) {
  const nb = l => l.reduce((n, it) => n + (it.qty || 1), 0), de = id => (id === '*' ? collection : colDe(id)), p = procheIds.has(procheVu) ? procheVu : '';
  menuBouton(btn, F('Collection de'), procheNoms(true).map(([id, n]) => [id, n, nb(de(id)), procheVign(de(id)), true]), procheVu, v => { const f = () => voirProche(v); window.CallItOnglets ? CallItOnglets.choix('#app .ce-top, #app .ce-ligne', f) : f(); },
    `<div class="ch-actes">${procheIds.size < 12 ? `<button type="button" class="btn small ch-pied-act" data-act="pfplus">+ ${esc(F('Proche'))}</button>` : ''}${p ? `<span><button type="button" class="ch-lien ch-pied-act" data-act="pfren">${esc(F('Renommer'))}</button><button type="button" class="ch-lien ch-pied-act" data-act="pfdel">${esc(F('Retirer'))}</button></span>` : ''}</div>`);
}
const prochesGarder = l => { prochesPoses(l); save('proches', PROCHES); };
function procheFeuille(id) { // sans id : un nouveau
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<form class="sheet-in" method="dialog"><b class="fa-t">${esc(F(id ? 'Renommer' : 'Ajouter un proche'))}</b><label class="field fl"><span>${esc(F('Prénom'))}</span><input name="nom" maxlength="20" autocomplete="off" required placeholder="${esc(F('ou surnom'))}" value="${esc(id ? nomProche(id) : '')}"></label>
  <div class="small">${esc(F('Visible par toi seul.'))}</div><div class="btns"><button class="btn" value="cancel" formnovalidate>${esc(F('Annuler'))}</button><button class="btn primary" value="ok">${esc(F(id ? 'Enregistrer' : 'Ajouter'))}</button></div></form>`;
  document.body.appendChild(d); const f = d.querySelector('form');
  d.addEventListener('close', () => {
    const nom = f.nom.value.trim(), ok = d.returnValue === 'ok' && nom; d.remove(); if (!ok) return;
    if (id) { prochesGarder(PROCHES.map(p => (p.id === id ? { id, nom } : p))); return render(); }
    const n = 'q' + Date.now().toString(36); prochesGarder([...PROCHES, { id: n, nom }]); procheVu = n;
    if (/^#\/collection/.test(ADR.hash)) voirProche(n); else { voirProche(n); ADR.hash = '#/collection'; }
  });
  d.showModal(); f.nom.focus();
}
// Retirer un proche n'efface aucune carte : tout revient chez moi
function procheRetirer(id) {
  ask(sansTr(F('Retirer {0} ?', nomProche(id))), F('Retirer'), () => {
    const mien = l => l.filter(o => o.pour === id).forEach(o => { delete o.pour; }), c = [collection, sealedCol, wish.items, wish.folders].map(l => l.some(o => o.pour === id));
    [collection, sealedCol, wish.items, wish.folders].forEach(mien);
    for (const g of Object.keys(GAMES)) { const l = clLire(g); if (l.some(o => o.pour === id)) { mien(l); clEcrire(g, l); } }
    const v = load('sold', []) || []; if (v.some(o => o && o.pour === id)) { mien(v.filter(Boolean)); save('sold', v); dispatchEvent(new Event('callit:recu')); }
    prochesGarder(PROCHES.map(p => (p.id === id ? { id, x: true } : p)));
    if (c[0]) saveCol(); if (c[1]) saveSealed(); if (c[2] || c[3]) saveWish(); synchroBientot();
    voirProche('');
  }, F('Ses cartes, ses envies et ses classeurs reviennent dans les tiens.'));
}

/* ---------- La fenêtre d'une carte : à qui elle est, à droite de son nom ---------- */
let carteDe = '';
const ligneDe = nom => (procheIds.size ? `<div class="pf-l">${nom}${boutonMenu('pfde', carteDe ? nomProche(carteDe) : F('Moi'), false, F('À qui'), null, true)}</div>` : nom);
const deMenu = btn => menuBouton(btn, F('À qui'), procheNoms().map(([id, n]) => [id, n, null, procheVign(colDe(id)), true]), carteDe, v => { carteDe = v; });
