/* CallIt! · Liste de cadeaux (idée du 26/12/2026 : « une sorte de wishlist qu'on pourrait envoyer quand les gens cherchent des cadeaux à nous faire »).
   - Mes envies : « Partager » ouvre un panneau sur place. Le lien envoie le dossier ouvert, ses Pokémon préférés et les illustrateurs qu'il suit.
     Figurines et peluches ne sont proposées aux proches que s'il les a cochées : un cadeau qui ne plaît pas déçoit tout le monde.
   - #/liste/<code> (callitcards.com/liste-<code>) : la page des proches, sans compte. La date et le budget sont demandés une fois, en haut, et trient tout.
     « Je l'offre » réserve en secret ; de retour d'eBay, on demande si c'est acheté. Sans réponse, le cadeau redevient libre après 3 jours.
   - Le lien suit la liste : envie ajoutée ou retirée, carte entrée dans la collection. Une envie sort des envies quand la carte entre dans la collection.
   Prix : annonces eBay en achat immédiat (/api/ebay/cadeau). Pas de lien Cardmarket ici (la cote en vient, citée en bas), pas de prix Amazon (leur règlement l'interdit).
   Réutilise les fonctions de app/. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;
  const API = SHARE_API + '/api/liste', SITE_LISTE = (SHARE_API ? 'https://callitcards.com' : location.origin) + '/liste-'; // copie de test : son propre lien
  const jour = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  // Délai annoncé par le vendeur, en jours à partir d'aujourd'hui : « 3 à 6 jours »
  // Le vendeur ne donne pas de date : durée habituelle entre son pays et celui du proche, d'après les dates eBay relevées le 28/12/2026
  // (Italie vers l'Italie 3 à 15 jours, France, Allemagne et Pays-Bas vers l'Italie 5 à 17, Royaume-Uni 22 à 24, Japon, États-Unis et Canada 11 à 52)
  const UNION = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '), VOISINS = [...UNION, 'GB', 'CH', 'NO'];
  const habituel = x => { const a = x && !x.a2 && !x.non && x.pays, b = a && pays(); return !a || !b ? null : a === b ? [4, 10] : UNION.includes(a) && UNION.includes(b) ? [7, 15] : VOISINS.includes(a) && VOISINS.includes(b) ? [15, 25] : [15, 45]; };
  // Un camion et le délai en court, toujours sur une ligne ; « ≈ » : durée habituelle, pas une date du vendeur. Le texte entier est lu à voix haute.
  const CAMION = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 17H2V6h12v11H8.5M14 10h4.5l3.5 3.5V17h-2.5M15.5 17H14"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/></svg>';
  const dansJours = d => Math.max(1, Math.ceil((Date.parse(d) - Date.now()) / 864e5));
  const delai = x => { if (!x) return null; if (!x.a2) return habituel(x); const b = Math.max(2, dansJours(x.a2)); return [x.a1 ? Math.min(dansJours(x.a1), b) : b, b]; };
  const camion = (court, entier) => `<span class="lk-jr" role="img" title="${esc(entier)}" aria-label="${esc(entier)}">${CAMION}<span>${esc(court)}</span></span>`;
  const enJours = x => { const d = delai(x); if (!d) return ''; const [a, b] = d, sur = !!x.a2;
    return camion((sur ? '' : '≈ ') + (a < b ? F('{0}-{1} j', a, b) : F('{0} j', b)), !sur ? F('environ {0} à {1} jours', a, b) : a < b ? F('{0} à {1} jours', a, b) : F('{0} jours', b)); };
  const entreDates = x => { const f = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' }), a = new Date(x.a1 || x.a2), b = new Date(x.a2), fin = f.format(b);
    if (!(a < b) || f.format(a) === fin) return fin; return f.formatRange && a.getMonth() === b.getMonth() ? f.formatRange(a, b) : f.format(a) + ' – ' + fin; };
  const dateC = d => new Date(d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  const alea = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  const svg = (d, w, e = 2.2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${e}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const COCHE = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 13, 2.6), CROIX = svg('<path d="M6 6l12 12M18 6L6 18"/>', 18), CHEVRON = svg('<path d="M6 9l6 6 6-6"/>', 16);
  const FIGURINE = svg('<rect x="4" y="2.5" width="16" height="19" rx="1.8"/><rect x="8" y="6" width="8" height="6.6" rx="3"/><path d="M10.2 12.6l-.7 4.4h5l-.7-4.4M4 18.5h16"/>', 32, 1.6);
  const BOITE = svg('<path d="M5 9.5h14v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM5 9.5L6.6 3h10.8L19 9.5M9.5 9.5v3.2h5V9.5"/>', 32, 1.6);
  const PELUCHE = svg('<circle cx="6.8" cy="5.4" r="2.3"/><circle cx="17.2" cy="5.4" r="2.3"/><circle cx="12" cy="8.6" r="5.4"/><path d="M8.2 12.6C6.6 14 6 15.6 6 17.2c0 2.7 2.6 4.3 6 4.3s6-1.6 6-4.3c0-1.6-.6-3.2-2.2-4.6M10 8h.01M14 8h.01M11 10.5h2"/>', 32, 1.6);

  /* ---------- Le propriétaire : panneau « Partager » de Mes envies ---------- */
  const liens = () => load('listes', {}) || {}; // { 'pkm:f1' : { code, cle, h } }, sur cet appareil
  const choix = () => Object.assign({ non: [], figurines: false, peluches: false }, load('listeChoix', {}));
  // À qui sont ces envies (app/proches.js) : un proche a sa liste et son lien, sans mes Pokémon ni mes artistes préférés, et son prénom n'y est que si je l'écris
  const deListe = f => (f && f.id !== 'f0' ? deQui(f) : quiVu()), cleNom = qui => 'listeNom' + (qui ? '.' + qui : '');
  const preferes = qui => { if (qui) return []; const f = load('favs', {}); return PKM && Array.isArray(f.pkm) ? f.pkm.filter(x => x && x.t === 'dex').map(x => String(x.v)).slice(0, 12) : []; };
  const artistes = qui => (qui ? [] : follows.slice(0, 12));
  let ouvert = false;
  const dossierOuvert = () => wish.folders.find(f => f.id === wishFolder) || null;
  const cleLien = (f, g = GAME, qui = deListe(f)) => g + ':' + (f ? f.id : '') + (qui ? '@' + qui : '');
  const nomme = f => (f && f.id !== 'f0' ? f.name : '');
  function cases(qui = deListe(dossierOuvert())) { // [id, texte, coché] ; au-delà de deux, les Pokémon ou les artistes tiennent dans une seule case
    const c = choix(), oui = id => !c.non.includes(id), p = preferes(qui), a = artistes(qui), l = [];
    if (p.length > 2) l.push(['pkm', F('Mes {0} Pokémon', p.length), oui('pkm')]); else p.forEach(d => l.push(['pkm:' + d, speciesName(d), oui('pkm:' + d)]));
    if (a.length > 2) l.push(['art', F('Mes {0} artistes', a.length), oui('art')]); else a.forEach(n => l.push(['art:' + n, n, oui('art:' + n)]));
    if (p.length) l.push(['figurines', F('Figurines'), c.figurines], ['peluches', F('Peluches'), c.peluches]);
    l.push(['protections', F('Protections et rangement'), oui('protections')]);
    return l;
  }
  function envoi(f, jeu = GAME, qui = deListe(f)) { // ce qui part : jamais le reste de la collection
    const c = choix(), oui = id => !c.non.includes(id), mes = colDe(qui), pris = (t, tous) => { const l = tous(qui); return l.length > 2 ? (oui(t) ? l : []) : l.filter(x => oui(t + ':' + x)); };
    const pkm = pris('pkm', preferes), art = pris('art', artistes), have = new Set(mes.map(x => x.key)), eues = new Set();
    for (const d of pkm) for (const x of CallItCompteur.compte(d, have).all) if (have.has(x.c.key)) eues.add(x.c.key);
    for (const n of art) for (const x of cartesArtiste(n)) if (have.has(x.key)) eues.add(x.key);
    return { nom: load(cleNom(qui), '') || '', dossier: nomme(f), jeu, lang: UI, cartes: S.nameLang || COUNTRY_LANG[S.country] || UI, langues: [...new Set(mes.map(x => x.lang).filter(Boolean))],
      envies: enviesDe(qui).filter(x => (!f || x.folder === f.id) && gameOf(x.key) === jeu).map(x => ({ k: x.key, l: x.lang || '' })), pkm, art, eues: [...eues],
      plus: { figurines: !!c.figurines && pkm.length > 0, peluches: !!c.peluches && pkm.length > 0, protections: oui('protections') } };
  }
  const cartesArtiste = n => { const a = artistIndex().byKey.get(illKey(n)); return a ? CARDS.filter(c => a.idx.has(c.i)) : []; };
  const bouton = () => (enviesVues().some(x => gameOf(x.key) === GAME) ? `<button type="button" class="btn small lk-part" data-lk="part" aria-expanded="${ouvert}"${ouvert ? ' style="visibility:hidden"' : ''}>${icon('share', 16)} ${esc(F('Partager'))}</button>` : '');
  function panneau() {
    if (!ouvert) return '';
    const f = dossierOuvert(), qui = deListe(f), nom = nomme(f), lien = liens()[cleLien(f)];
    return `<div class="pad lk-pli"><div class="panel lk-pan"><div class="lk-th"><h2>${esc(nom ? F('Partager « {0} » et aussi…', nom) : F(qui ? 'Partager ses envies et aussi…' : 'Partager mes envies et aussi…'))}</h2><button type="button" class="lk-x" data-lk="part" aria-label="${esc(F('Fermer'))}">${CROIX}</button></div>
      <div class="lk-cases">${cases().map(([id, t, on]) => `<button type="button" data-lk="case" data-v="${esc(id)}" class="${on ? 'on' : ''}" aria-pressed="${on}">${on ? COCHE : ''}${esc(t)}</button>`).join('')}</div>
      <div class="lk-env">${lien ? '' : `<input class="lk-nom" maxlength="24" autocomplete="given-name" value="${esc(load(cleNom(qui), '') || '')}" placeholder="${esc(F(qui ? 'Prénom' : 'Ton prénom'))}" aria-label="${esc(F(qui ? 'Prénom' : 'Ton prénom'))}">`}<button type="button" class="btn primary" data-lk="copier">${esc(F('Copier le lien'))}</button><button type="button" class="btn soft" data-lk="envoyer"${lien ? '' : ` aria-label="${esc(F('Envoyer'))}"`}>${icon('share', 16)}${lien ? ' ' + esc(F('Envoyer')) : ''}</button>${lien ? `<button type="button" class="lk-stop" data-lk="stop">${esc(F('Arrêter'))}</button>` : ''}</div></div></div>`;
  }
  // Le même lien pour un dossier, mis à jour à chaque envoi
  async function publier(f, jeu = GAME, qui = deListe(f)) {
    if (PKM && !CAMEOS) await loadCameos();
    const k = cleLien(f, jeu, qui), l = liens(), d = envoi(f, jeu, qui), h = JSON.stringify(d);
    const appel = (m, u) => fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: h });
    if (l[k]) {
      if (l[k].h === empreinte(h)) return l[k];
      const r = await appel('PUT', `${API}/${l[k].code}?cle=${l[k].cle}`);
      if (r.ok) return noter(k, { ...l[k], h: empreinte(h) });
      if (r.status !== 404) throw new Error('liste ' + r.status);
    }
    const r = await appel('POST', API); if (!r.ok) throw new Error('liste ' + r.status);
    const n = await r.json(); return noter(k, { code: n.code, cle: n.cle, h: empreinte(h) });
  }
  const empreinte = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
  const noter = (k, v) => { const l = liens(); if (v) l[k] = v; else delete l[k]; save('listes', l); return v; };
  // La liste change : les liens déjà donnés suivent, sans rien demander
  let suiteT = 0;
  function suivre() {
    clearTimeout(suiteT);
    if (Object.keys(liens()).length) suiteT = setTimeout(async () => {
      for (const k of Object.keys(liens())) {
        const i = k.indexOf(':'), jeu = k.slice(0, i), [id, de = ''] = k.slice(i + 1).split('@'), f = id ? wish.folders.find(x => x.id === id) : null;
        if (jeu !== GAME || !DB) continue; // un autre jeu : ses cartes ne sont pas chargées, ce sera à sa prochaine ouverture
        const qui = de && procheIds.has(de) ? de : '', perdu = (id && !f) || qui !== de || (id && id !== 'f0' && deQui(f) !== qui); // dossier supprimé, proche retiré : leur lien aussi
        if (perdu) { const l = liens()[k]; fetch(`${API}/${l.code}?cle=${l.cle}`, { method: 'DELETE' }).then(r => { if (r.ok) noter(k, null); }).catch(() => {}); continue; }
        const d = envoi(f, jeu, qui); if (!d.envies.length && !d.pkm.length && !d.art.length) continue;
        await publier(f, jeu, qui).catch(() => {});
      }
    }, 4000);
  }
  async function agirPart(b) {
    const quoi = b.dataset.lk;
    if (quoi === 'part') return plier(!ouvert);
    if (quoi === 'case') {
      const c = choix(), v = b.dataset.v;
      if (v === 'figurines' || v === 'peluches') c[v] = !c[v]; else c.non = c.non.includes(v) ? c.non.filter(x => x !== v) : [...c.non, v];
      save('listeChoix', c); const on = b.getAttribute('aria-pressed') !== 'true', t = b.textContent, l0 = b.offsetWidth;
      b.setAttribute('aria-pressed', on); b.className = on ? 'on' : ''; b.innerHTML = (on ? COCHE : '') + esc(t); if (!calmMotion()) b.animate([{ width: l0 + 'px' }, { width: b.offsetWidth + 'px' }], { duration: 200, easing: 'ease-out' });
      return suivre();
    }
    const f = dossierOuvert(), champ = app.querySelector('.lk-nom'); if (champ) save(cleNom(deListe(f)), champ.value.trim().slice(0, 24));
    if (quoi === 'stop') return ask(F('Arrêter de partager cette liste ? Le lien ne marchera plus.'), F('Arrêter'), async () => {
      const k = cleLien(f), l = liens()[k]; if (!l) return;
      const r = await fetch(`${API}/${l.code}?cle=${l.cle}`, { method: 'DELETE' }).catch(() => null);
      if (r && (r.ok || r.status === 404)) { noter(k, null); render(); toast(F('Liste plus partagée')); } else toast(F('Envoi impossible, réessaie.'));
    });
    if (b.dataset.occupe) return; b.dataset.occupe = '1';
    try {
      const url = publier(f).then(l => SITE_LISTE + l.code);
      if (quoi === 'copier') {
        // La copie commence dans le geste (Safari la refuse après une attente) : le lien arrive dedans
        try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': url.then(u => new Blob([u], { type: 'text/plain' })) })]); }
        catch (e) { const u = await url; try { await navigator.clipboard.writeText(u); } catch (er) { prompt('', u); } }
        await url; copieFaite(b); setTimeout(relire, 2100);
      } else {
        const u = await url, de = load(cleNom(deListe(f)), ''), titre = de ? F('La liste de {0}', de) : F(deListe(f) ? 'Sa liste de cadeaux' : 'Ma liste de cadeaux');
        if (navigator.share) await navigator.share({ title: titre, text: titre, url: u }).catch(e => { if (e.name !== 'AbortError') throw e; });
        else { await navigator.clipboard.writeText(u); toast(F('Lien copié')); }
        relire();
      }
      if (window.CallItEtape) CallItEtape('partage/liste/' + quoi);
    } catch (e) { toast(F('Envoi impossible, réessaie.')); }
    delete b.dataset.occupe;
  }
  const relire = () => { const p = app.querySelector('.lk-pan'); if (p && ouvert) { const t = document.createElement('div'); t.innerHTML = panneau(); const n = t.querySelector('.lk-env'), a = p.querySelector('.lk-env'); if (n && !!a.querySelector('.lk-nom') !== !!n.querySelector('.lk-nom')) a.replaceWith(n); } };
  // Le panneau s'ouvre sur place : ce qui est dessous descend avec lui
  function plier(v) {
    const top = app.querySelector('.top'), b = app.querySelector('.lk-part'); ouvert = v; if (!top) return;
    let p = app.querySelector('.lk-pli');
    if (v && !p) { top.insertAdjacentHTML('afterend', panneau()); p = app.querySelector('.lk-pli'); }
    if (b) { b.style.visibility = v ? 'hidden' : ''; b.setAttribute('aria-expanded', v); }
    if (!p) return; if (calmMotion()) { if (!v) p.remove(); return; }
    const h = p.offsetHeight, pli = { height: 0, overflow: 'hidden' }, plein = { height: h + 'px', overflow: 'hidden' };
    p.animate(v ? [pli, plein] : [plein, pli], { duration: 380, easing: DOUX }).onfinish = () => { if (!ouvert) p.remove(); };
  }

  /* ---------- Une carte des envies entre dans la collection : elle sort des envies ---------- */
  let connus = new Set(collection.map(x => x.id));
  function arrivees() {
    const neuves = collection.filter(x => !connus.has(x.id)); connus = new Set(collection.map(x => x.id));
    if (!neuves.length || neuves.length > 60) return; // une collection entière importée ou synchronisée : on ne touche à rien
    const cle = x => x.key + '|' + deQui(x), k = new Set(neuves.map(cle)), parties = wish.items.filter(x => k.has(cle(x))); // l'envie de la même personne if (!parties.length) return;
    wish.items = wish.items.filter(x => !k.has(cle(x))); parties.forEach(x => markDeleted(x.id, 'wish')); save('wish', wish);
    setTimeout(() => toastAction(F(parties.length > 1 ? 'Ajoutées, et retirées de tes envies' : 'Ajoutée, et retirée de tes envies'), F('Rétablir'), () => {
      const ids = new Set(parties.map(x => x.id)); deletedIds = deletedIds.filter(x => !ids.has(x.id)); save('deletedIds', deletedIds);
      wish.items.push(...parties.filter(x => !wished(x.key, deQui(x)))); saveWish(); render(true);
    }, 5000), 60);
    if (/^#\/envies/.test(ADR.hash)) render(true);
  }

  /* ---------- La page des proches ---------- */
  const DOUX = 'cubic-bezier(.32,.08,.16,1)', DUREE = 420;
  const PALIERS = [10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, Infinity];
  const P = { code: '', d: null, etat: '', quand: 'calme', date: '', budget: PALIERS.length - 1, glisse: false, par: {}, pas: {}, get places() { return this.par[this.onglet] || []; }, set places(v) { this.par[this.onglet] = v; }, get passees() { return this.pas[this.onglet] || (this.pas[this.onglet] = new Set()); }, set passees(v) { this.pas[this.onglet] = v; }, // par onglet : on retrouve ses cartes comme on les a laissées
    images: new Set(), avance: 0, lus: new Map(), par2: {}, lots: new Map(), lotsPrets: new Set(), etats: new Map(), livre: new Map(), lotsOuv: false, lot: '', // au départ sans limite : ses envies d'abord, toutes visibles
    ouv: '', plis: new Set(), prix: new Map(), lang: {}, onglet: 0, montre: 6, cp: '', shops: null, shopsEtat: '', lieu: '', achat: null, pays: '', sortie: null, offres: {} };
  const jeton = () => { let j = load('listeJeton', ''); if (!j) save('listeJeton', j = alea(24)); return j; };
  const ici = () => parseHash().parts[0] === 'liste';
  const pays = () => P.pays || S.country, siteEbay = () => (COUNTRY[pays()] || COUNTRY[S.country] || COUNTRY.FR).ebay;
  const langSite = () => ({ fr: 'fr', befr: 'fr', it: 'it', es: 'es', de: 'de', at: 'de', ch: 'de' }[siteEbay()] || 'en');
  const court = l => String(l || '').slice(0, 2);
  const MOTS = { etb: { fr: 'protection ETB Pokémon', en: 'acrylic case ETB Pokémon', de: 'Acryl Schutz ETB Pokémon', it: 'protezione ETB Pokémon', es: 'protector ETB Pokémon' },
    // Pas de carton (28/12/2026 : « c'est très laid ») : des boîtes aimantées, gainées et doublées, d'une marque connue
    boite: Object.fromEntries(['fr', 'en', 'de', 'it', 'es'].map(l => [l, 'Ultimate Guard Sidewinder 100'])), coffre: Object.fromEntries(['fr', 'en', 'de', 'it', 'es'].map(l => [l, 'Ultimate Guard Arkhive 800'])), peluche: { fr: 'peluche Pokémon', en: 'Pokémon plush', de: 'Pokémon Plüsch', it: 'peluche Pokémon', es: 'peluche Pokémon' } };
  const scelle = k => (SEALED && k.startsWith('sealed:') ? SEALED.byId.get(+k.slice(7)) : null), objet = k => (k.startsWith('objet:') ? k.split(':') : null);
  const par = k => (P.par2[k] ? F('Offert par {0}', P.par2[k]) : F('Déjà pris')), prenom = () => load('listePrenom', '') || '';
  const nomDe = () => (P.d && P.d.nom) || '';

  // Langues proposées pour une carte : la sienne d'abord, l'anglais toujours, les autres seulement s'il en collectionne déjà
  function languesDe(k) {
    const c = BYKEY.get(k), x = P.d.envies.find(y => y.k === k); if (!c) return [''];
    if (x && x.l) return [court(x.l)];
    const la = [...new Set((c.langs.length ? c.langs : [c.set.reg === 'en' ? 'en' : 'ja']).map(court)), ...(versionJa(c) ? ['ja'] : [])], sienne = court(P.d.cartes), a = new Set((P.d.langues || []).map(court));
    const l = [sienne, 'en', 'ja', ...a].filter((z, i, t) => la.includes(z) && t.indexOf(z) === i); return l.length ? l : [la[0]];
  }
  // La même carte dans un set japonais : même Pokémon, même illustrateur, et même numéro (151) ou sortie dans les 14 mois autour. Plusieurs possibles : on ne propose rien.
  const JA = new Map(); let parSig = null;
  const jaDe = s => { if (!parSig) { parSig = new Map(); for (const x of CARDS) if (x.set && x.set.reg === 'ja') { const k = sigCarte(x); if (k) parSig.has(k) ? parSig.get(k).push(x) : parSig.set(k, [x]); } } return parSig.get(s) || []; };
  function versionJa(c) {
    if (!PKM || !c.set || c.set.reg !== 'en') return null; if (JA.has(c.key)) return JA.get(c.key);
    const j = d => Date.parse(d) / 864e5, l = jaDe(sigCarte(c)), num = l.filter(x => +x.num && +x.num === +c.num && c.set.date >= '2016'), pres = l.filter(x => Math.abs(j(x.set.date) - j(c.set.date)) < 425);
    const v = num.length === 1 ? num[0] : pres.length === 1 ? pres[0] : null; JA.set(c.key, v); return v;
  }
  const langDe = k => P.lang[k] || languesDe(k)[0];
  function demande(k, l) { // ce qu'on cherche sur eBay pour un cadeau
    const o = objet(k), c = BYKEY.get(k), x = scelle(k), s = langSite();
    if (o) { const [, t, dex] = o, noms = dex ? [...new Set(['fr', 'en', 'de'].map(z => speciesName(dex, z)).filter(Boolean))] : [], n = dex ? speciesName(dex, s) || noms[0] : '';
      return { t, q: t === 'funko' ? 'funko pop ' + n : MOTS[t][s] + (n ? ' ' + n : ''), l: '', n: noms.join('|'), v: '' }; }
    if (x) return { t: 'scelle', q: sealQ(x), l: x.asia ? '' : court(P.d.cartes), n: '', v: '' };
    return c ? { t: 'carte', q: ebayApiQuery((l === 'ja' && versionJa(c)) || c), l, n: '', v: PKM && c.set && c.set.date && c.set.date < '2021' ? '1' : '' } : null;
  }
  const clePrix = (k, l = langDe(k)) => k + '|' + l;
  let file = [], lignesEbay = 0; const enCours = new Set();
  function lirePrix(ks, avance) { // ks : [[clé, langue]] ; six recherches par demande, deux demandes à la fois
    for (const [k, l] of ks) { const c = clePrix(k, l); if (scelle(k) && window.CallItOuAcheter) { lireScelle(k, c); continue; } if (!P.prix.has(c) && !enCours.has(c) && !file.some(x => x[2] === c)) file.push([k, l, c, avance]); }
    while (lignesEbay < 2 && file.length > lignesEbay * 6) vider();
  }
  // Un produit scellé : les titres sont relus par ou-acheter.js (le bon produit, la bonne extension), dans sa langue
  const scellesEnCours = new Set();
  async function lireScelle(k, c) {
    if (P.prix.has(c) || scellesEnCours.has(c)) return; scellesEnCours.add(c); const x = scelle(k), code = P.code, la = court(P.d.cartes);
    const lu = await CallItOuAcheter.annonces(x); scellesEnCours.delete(c); if (P.code !== code) return;
    const l = lu.muet ? null : lu.offres.filter(o => !o.loin && (x.asia || o.langue === la || !o.langue) && !(o.pays && o.pays !== pays() && o.port == null && !o.a2)); // livraison chez le proche pas proposée
    P.prix.set(c, l && { n: l.length, annonces: l.map(o => ({ u: o.v || 'eBay', av: o.av, p: o.prix, d: 'EUR', port: o.port, pays: o.pays, a1: o.a1, a2: o.a2, of: o.of, url: o.u, im: o.im })) }); if (ici()) bouge(dessiner);
  }
  async function vider() {
    lignesEbay++; const code = P.code;
    while (file.length && ici() && P.code === code) {
      const lot = file.splice(0, 6), d = lot.map(([k, l]) => demande(k, l)), p = new URLSearchParams({ m: siteEbay(), p: pays() }); lot.forEach(x => enCours.add(x[2]));
      d.forEach(x => { p.append('t', x ? x.t : 'carte'); p.append('q', x ? x.q : '---'); p.append('l', x ? x.l : ''); p.append('n', x ? x.n : ''); p.append('v', x ? x.v : ''); });
      let r = null; try { const f = await fetch(SHARE_API + '/api/ebay/cadeau?' + p); r = f.ok ? await f.json() : null; } catch (e) { /* pas de réseau */ }
      lot.forEach(x => enCours.delete(x[2])); if (P.code !== code) break;
      lot.forEach(([, , c], i) => P.prix.set(c, (r && r.lots && r.lots[i]) || null));
      if (!lot.every(x => x[3]) || app.querySelector('.lk-att')) { await tourFin; if (P.code !== code) break; if (ici()) bouge(dessiner); }
    }
    lignesEbay--; if (!file.length && !lignesEbay && P.code === code) prevoir();
  }

  // Vendeurs bien notés d'abord ; à défaut, ceux qui ont déjà quelques avis
  function vendeurs(k, l) {
    const r = P.prix.get(clePrix(k, l)); if (!r) return [];
    const eu = r.annonces.map(x => ({ ...x, e: toUser(enEur(x.p + (x.tri == null ? x.port || 0 : x.tri), x.d)) })).filter(x => x.e != null).sort((a, b) => a.e - b.e);
    const surs = eu.filter(x => x.av && x.av.pc >= 98 && x.av.n >= 50), moyens = eu.filter(x => x.av && x.av.pc >= 95 && x.av.n >= 10);
    const bons = surs.length ? surs : moyens, lent = x => (delai(x) || [0, 0])[1] > 45; // deux mois d'attente chez un vendeur (vu le 28/12/2026) : après ceux qui livrent normalement
    return [...bons.filter(x => !lent(x)), ...bons.filter(lent)];
  }
  const limite = () => (P.quand === 'date' && P.date ? new Date(P.date + 'T23:59:59').getTime() : 0);
  const auPlusTard = x => (x.a2 ? Date.parse(x.a2) : habituel(x) ? Date.now() + habituel(x)[1] * 864e5 : Infinity);
  const aTemps = x => !limite() || auPlusTard(x) <= limite();
  const budget = () => PALIERS[P.budget];
  // Où va un cadeau : null (sa ligne), 'cher', 'tard' ou 'rien' (repliés, jamais supprimés)
  function place(k) {
    if (P.offres[k]) return null;
    if (P.quand === 'jour' || (P.quand === 'demain' && !['objet:etb', 'objet:boite', 'objet:coffre'].includes(k))) return 'tard';
    if (P.quand === 'demain') return null;
    const c = clePrix(k); if (!P.prix.get(c)) return null; // pas encore lu, ou eBay ne répond pas : il attend à sa place
    const v = vendeurs(k); if (!v.length) return 'rien';
    const t = v.filter(aTemps); if (!t.length) return 'tard';
    return t[0].e > budget() ? 'cher' : null;
  }
  const meilleur = k => { const v = vendeurs(k); return v.find(aTemps) || v[0] || null; };

  const titre = k => { const o = objet(k), c = BYKEY.get(k), x = scelle(k); return o ? (o[1] === 'etb' ? F('Protection pour ETB') : o[1] === 'boite' ? F('Boîte à cartes aimantée') : o[1] === 'coffre' ? F('Grande boîte aimantée') : o[1] === 'funko' ? 'Funko Pop ' + speciesName(o[2]) : F('Peluche {0}', speciesName(o[2]))) : c ? cardName(c) : x ? sealNom(x) : ''; };
  const sous = k => { const o = objet(k), c = BYKEY.get(k), x = scelle(k); return o ? (o[1] === 'etb' ? F('À l’abri de la poussière') : o[1] === 'boite' ? 'Ultimate Guard · ' + F('100 cartes') : o[1] === 'coffre' ? 'Ultimate Guard · ' + F('800 cartes') : o[1] === 'funko' ? F('Figurine neuve') : F('Peluche neuve')) : c ? setName(c.set) + ' · ' + numLabel(c) : x ? tr(x.catFr) : ''; };
  function image(k) {
    const o = objet(k), c = BYKEY.get(k), x = scelle(k), v = o && o[1] !== 'etb' && meilleur(k);
    if (c) return imgNue(c) || '<span class="lk-vide lk-vi"></span>';
    if (x) return sealPic(x, 26);
    return o[1] === 'etb' ? '<img src="data/cadeaux/protection-etb.webp" alt="">' : v && v.im ? `<img src="${esc(v.im)}" alt="" referrerpolicy="no-referrer">` : o[1] === 'funko' ? FIGURINE : o[1] === 'peluche' ? PELUCHE : BOITE;
  }
  const VENTE = { etb: 'Beaucoup de collectionneurs gardent leurs coffrets fermés. Cette boîte transparente les protège de la poussière et des rayures, et ils restent beaux à exposer.', boite: 'Pour garder ses plus belles cartes à l’abri et les emporter.', coffre: 'Pour ranger les cartes qui ne vont pas dans un classeur.' };
  const amazon = k => { const o = objet(k), R = window.CallItRevenus; return o && MOTS[o[1]] && !o[2] && R ? R.shopLink('amazon', MOTS[o[1]][UI] || MOTS[o[1]].en) : null; };
  const prixTxt = k => {
    const c = clePrix(k), m = meilleur(k), am = P.quand === 'demain' && amazon(k);
    if (am) return `<a class="lk-am" href="${esc(am.url)}" target="_blank" rel="noopener sponsored">Amazon ↗</a>`;
    return m ? `<span class="lk-des">${esc(F('dès {0}', '')).trim()}</span> <b class="num" data-f="px">${esc(prixEn(m.p, m.d))}</b>${enJours(m)}` : P.prix.has(c) ? '' : '<i class="lk-att"></i>';
  };
  function actions(k) {
    if (P.d.sienne) return '';
    const o = P.offres[k];
    if (o === 'pris') return `<span class="lk-ok">${icon('check', 16)}${esc(par(k))}</span>`;
    if (P.achat && P.achat.k === k && P.achat.revenu && o === 'moi') return `<div class="lk-act lk-q"><span>${esc(P.achat.u ? F('Tu l’as acheté chez {0} ?', P.achat.u) : F('Tu l’as acheté ?'))}</span><button type="button" class="btn small primary" data-lk="achete" data-k="${esc(k)}">${esc(F('Oui'))}</button><button type="button" class="btn small soft" data-lk="pasencore">${esc(F('Pas encore'))}</button></div>`;
    return `<div class="lk-act"><button type="button" class="btn small primary lk-offre" data-lk="offre" data-k="${esc(k)}" aria-pressed="${!!o}">${bi(!!o, esc(F('Je l’offre')), icon('check', 15) + esc(F(o === 'achete' ? 'Acheté' : 'Tu l’offres')))}</button>${o ? `<button type="button" class="lk-ann" data-lk="annule" data-k="${esc(k)}">${esc(F('Annuler'))}</button><label class="lk-par"><span>${esc(F('Offert par'))}</span><input maxlength="24" autocomplete="given-name" enterkeyhint="done" data-k="${esc(k)}" value="${esc(prenom())}" placeholder="${esc(F('Ton prénom'))}"></label><span class="lk-sec">${esc(nomDe() ? F('Visible par les autres proches, pas par {0}', nomDe()) : F('Visible par les autres proches seulement'))}</span>` : `<span class="lk-sec">${esc(nomDe() ? F('Secret pour {0}', nomDe()) : F('Ça reste secret'))}</span>`}</div>`;
  }
  // Vendeur d'un autre pays : port et délai sont lus sur l'annonce, seulement pour les trois montrées. Leur ordre ne bouge pas.
  async function lireLivraison(k, l) {
    const code = P.code, lire = l.map(x => ({ x, m: /^https:\/\/www\.ebay\.([a-z.]{2,6})\/itm\/(\d{9,15})/.exec(x.url) })).filter(o => !o.x.lue && o.m && (!o.x.a2 || o.x.port == null)); if (!lire.length) return;
    const brutes = (P.prix.get(clePrix(k)) || { annonces: [] }).annonces, vraies = lire.map(o => brutes.find(a => a.url === o.x.url)); vraies.forEach(a => { if (a) a.lue = 1; });
    let r = null; try { const p = new URLSearchParams({ p: pays() }); lire.forEach(o => p.append('a', o.m[1] + ':' + o.m[2])); const f = await fetch(SHARE_API + '/api/ebay/livraison?' + p); r = f.ok ? (await f.json()).livraison : null; } catch (e) { /* pas de réseau */ }
    lire.forEach((o, i) => { const a = vraies[i], v = r && r[o.m[2]]; if (a && v) { a.tri = a.port || 0; Object.assign(a, v); } }); if (P.code === code && ici()) bouge(dessiner);
  }
  // État écrit par le vendeur : lu pour les annonces montrées d'une carte ouverte (un appel à eBay chacune, gardé 6 h par le serveur)
  async function lireEtats(k, l) {
    if (!BYKEY.get(k)) return;
    const code = P.code, brutes = (P.prix.get(clePrix(k)) || { annonces: [] }).annonces, par = {};
    l.forEach(x => { const m = /^https:\/\/www\.ebay\.([a-z.]{2,6})\/itm\/(\d{9,15})/.exec(x.url), a = m && brutes.find(a => a.url === x.url); if (a && !a.etatLu) { a.etatLu = 1; (par[m[1]] = par[m[1]] || {})[m[2]] = a; } });
    const lus = await Promise.all(Object.entries(par).map(async ([site, as]) => { // pas de réseau : l'état reste inconnu, la cote reste celle d'une belle carte
      try { const f = await fetch(SHARE_API + '/api/ebay/etats?' + new URLSearchParams({ ids: Object.keys(as).join(','), m: site })), e = f.ok ? (await f.json()).etats : {}; return Object.keys(as).filter(id => e[id] && OWN_COND_K[e[id]] && (as[id].etat = e[id])).length; } catch (e) { return 0; } }));
    if (lus.some(n => n) && P.code === code && ici()) bouge(dessiner);
  }
  const nomEtat = e => (CONDS.find(x => x[0] === e) || [])[1] || '';
  function detail(k) {
    const v = vendeurs(k), t = v.filter(aTemps), l = (t.length ? t : v).slice(0, 3), r = P.prix.get(clePrix(k)), o = objet(k), moi = P.offres[k] === 'moi', lgs = languesDe(k), d = demande(k, langDe(k)), am = amazon(k);
    setTimeout(() => { lireLivraison(k, l); lireEtats(k, l); }, 0);
    const noms = z => (LANG[z] ? tr(LANG[z].name) : z === 'zh' ? tr('Chinois') : z), deja = k => { const m = vendeurs(...k)[0]; return m ? ' ' + prixEn(m.p, m.d) : ''; };
    const lg = lgs.length > 1 ? `<div class="lk-lgs">${lgs.map(z => `<button type="button" class="${z === langDe(k) ? 'on' : ''}" data-lk="lang" data-k="${esc(k)}" data-v="${z}">${esc(noms(z))}<span class="num">${esc(deja([k, z]))}</span></button>`).join('')}</div>` : '';
    const toutes = d ? ebayLink(`${ebayHome()}/sch/i.html?_nkw=${encodeURIComponent(d.q)}&LH_BIN=1`) : null;
    return `<div class="lk-det">${o && VENTE[o[1]] ? `<p>${esc(F(VENTE[o[1]]))}</p>` : ''}${lg}<div class="lk-eb"><span>${EBAY_LOGO}</span><b>${esc(F('Achat immédiat'))}</b><span class="small">${esc(F('Sans compte sous {0}', siteEbay() === 'co.uk' ? '£1,000' : prixEn(1000, 'EUR')))}</span></div>
      ${l.map(x => { const u = ebayLink(x.url); return `<a class="lk-an" href="${esc(u.url)}" ${ebayRel(u)} data-lk="vendeur" data-k="${esc(k)}" data-u="${esc(x.u)}"><span><b>${esc(x.u)}</b><span>${esc([ebayAvis(x.av), x.port ? F('port {0}', prixEn(x.port, x.d)) : x.port === 0 ? F('port offert') : x.non ? F('ne livre pas ce pays') : x.lue ? F('port à voir sur eBay') : ''].filter(Boolean).join(' · '))}</span>${x.a2 ? camion(entreDates(x), x.a1 && dateC(x.a1) !== dateC(x.a2) ? F('Chez toi : {0} au {1}', dateC(x.a1), dateC(x.a2)) : F('Chez toi le {0} au plus tard', dateC(x.a2))) : enJours(x)}${x.etat || x.of ? `<span class="lk-of">${esc([nomEtat(x.etat), x.of ? F('Offre possible') : ''].filter(Boolean).join(' · '))}</span>` : ''}</span><b class="num">${esc(prixEn(x.p, x.d))}</b><span class="lk-go${moi ? ' v' : ''}">${esc(F(moi ? 'Acheter' : 'Voir'))} ↗</span></a>`; }).join('') || `<div class="lk-rien">${esc(F(P.prix.has(clePrix(k)) ? (r ? 'Aucun vendeur bien noté en ce moment.' : 'Les annonces ne se chargent pas. Réessaie dans une minute.') : 'Recherche des annonces…'))}</div>`}
      ${l.some(x => x.of) ? `<p class="lk-sec">${esc(F('Faire une offre demande un compte eBay.'))}</p>` : ''}<div class="lk-tt">${toutes ? `<a href="${esc(toutes.url)}" ${ebayRel(toutes)}>${esc(F('Toutes les annonces'))} ↗</a>` : ''}${am ? `<a href="${esc(am.url)}" target="_blank" rel="noopener sponsored">Amazon ↗</a>` : ''}</div></div>`;
  }
  // La cote (toutes langues ; celle de la version japonaise si on la regarde), pour juger le prix du vendeur
  const carteDe = k => { const c = BYKEY.get(k); return c ? (langDe(k) === 'ja' && versionJa(c)) || c : null; };
  const coteDeK = k => { const c = carteDe(k), x = c ? null : scelle(k); return (c ? price(c) : x ? sPrice(x) : null) || 0; };
  // Une carte moins belle vaut moins : la cote suit l'état de l'annonce la moins chère, dès qu'il est lu (même règle que Ma collection)
  const etatMoins = k => { const m = carteDe(k) && meilleur(k); return m && m.etat && OWN_COND_K[m.etat] < 1 ? m.etat : ''; };
  const coteEtat = k => coteDeK(k) * (OWN_COND_K[etatMoins(k)] || 1);
  const cote = k => { const v = coteEtat(k); return v ? eur(v) : ''; };
  // Prévenir un proche qui ne connaît pas les prix (02/01/2027, son idée) : « Cher » quand l'annonce la moins chère, port compris, demande au moins
  // le double de la cote et 20 € de plus ; sinon « En hausse » quand la cote a pris 30 % en un mois et que l'annonce n'est pas en dessous. Rien si la cote est peu sûre.
  function alerte(k) {
    const c = carteDe(k), v = coteEtat(k), m = v && meilleur(k); if (!m || P.offres[k] || (c && PKM && (quote(c) || {}).conf === 0)) return null;
    const u = toUser(v), h = c ? evolSur(c) : null;
    if (m.e >= 2 * u && m.e - u >= 20) return { cher: 1, t: F('Cher'), d: F('{0} % plus cher', Math.round((m.e / u - 1) * 100)) };
    return h >= .3 && v >= 10 && m.e >= u ? { t: F('En hausse'), d: F('{0} sur 30 jours', `+${Math.round(h * 100)} %`) } : null;
  }
  function ligne(k, cam) {
    const on = P.ouv === k, o = P.offres[k], pris = o === 'pris', c = !!BYKEY.get(k), dess = k === 'objet:etb', m = !o && limite() && meilleur(k), al = (on || !c) && alerte(k), et = on && etatMoins(k), co = (on || al) && cote(k) ? F('Cote {0}', cote(k)) : '';
    const etq = pris || o ? `<span class="lk-ok">${icon('check', 16)}${esc(pris ? par(k) : F(o === 'achete' ? 'Acheté' : 'Tu l’offres'))}</span>` : prixTxt(k);
    return `<div class="lk-it${on ? ' on' : ''}${pris ? ' pris' : ''}${c ? ' ca' : ' ob'}" data-b="${esc(k)}"><div class="lk-in" ${pris ? '' : `role="button" tabindex="0" aria-expanded="${on}" data-lk="ligne" data-k="${esc(k)}"`}><span class="lk-im${scelle(k) ? ' scl' : ''}" data-f="im">${image(k)}${dess && on ? `<span class="lk-ill">${esc(F('Illustration'))}</span>` : ''}</span><span class="lk-tx"><span class="lk-nm" data-f="nm">${esc(titre(k))}</span><span class="lk-sb" data-f="sb">${esc(sous(k))}${cam ? ' · ' + esc(F('Caméo')) : ''}${co && !al && !et ? ' · ' + esc(co) : ''}</span>${et ? `<span class="lk-sb">${esc(nomEtat(et) + ' · ' + co)}</span>` : ''}${al ? `<span class="lk-sb${al.cher ? ' lk-al' : ''}">${et ? '' : esc(co) + ' · '}${esc(al.d)}</span>` : ''}${m && m.a2 && !on ? `<span class="lk-sb lk-arr">${esc(F('Chez toi le {0} au plus tard', dateC(m.a2)))}</span>` : ''}</span>${on ? actions(k) : `<span class="lk-px">${etq}</span>`}</div>${on ? detail(k) : ''}</div>`;
  }
  // Une carte à offrir, en image : la même vignette dans « Choisi par Lucas » et « Lucas collectionne » ; touchée, elle s'ouvre sur toute la largeur.
  // gd : les cartes gardées, avec leur cœur (« Lucas collectionne » seulement)
  function tuile(x, gd) {
    const k = x.c.key, o = P.offres[k], al = alerte(k);
    return P.ouv === k ? `<div class="lk-large" data-b="g:${esc(k)}">${ligne(k, x.cam)}</div>` : `<div class="lk-tu${o === 'pris' ? ' pris' : ''}" data-b="${esc(k)}"><button type="button" class="lk-tb" ${o === 'pris' ? 'disabled' : `data-lk="ligne" data-k="${esc(k)}"`}><span class="lk-tc" data-f="im">${imgNue(x.c)}${al ? `<span class="lk-cam lk-alc${al.cher ? ' ko' : ''}">${esc(al.t)}</span>` : x.cam ? `<span class="lk-cam">${esc(F('Caméo'))}</span>` : ''}</span><span class="n" data-f="nm">${esc(cardName(x.c))}</span><span class="p">${o ? `<span class="lk-ok">${esc(o === 'pris' ? par(k) : F('Tu l’offres'))}</span>` : prixTuile(k)}</span></button>${o || !gd ? '' : `<button type="button" class="lk-gd" data-lk="garder" data-k="${esc(k)}" aria-pressed="${gd.has(k)}" aria-label="${esc(F('Garder cette carte'))}">${icon('heart', 16)}</button>`}</div>`;
  }
  const PLIS = [['cher', 'Au-dessus de ton budget'], ['tard', ''], ['rien', 'Pas d’annonce en ce moment']];
  const ENVIES = () => P.d.envies.map(x => x.k).filter(k => BYKEY.has(k) || scelle(k)), OBJETS = () => (P.d.plus.protections && PKM ? ['objet:etb', 'objet:boite', 'objet:coffre'] : []);
  function blocEnvies() {
    const tous = [...ENVIES(), ...OBJETS()], par = { cher: [], tard: [], rien: [] }, vus = []; for (const k of tous) { const p = place(k); if (p) par[p].push(k); else vus.push(k); }
    const cartes = vus.filter(k => BYKEY.has(k)), partis = Object.keys(P.offres).filter(k => P.offres[k] !== 'pris' && BYKEY.has(k) && P.d.eues.includes(k));
    const plis = PLIS.filter(([p]) => par[p].length).map(([p, t]) => `<button type="button" class="lk-pl" data-b="pli:${p}" data-lk="pli" data-v="${p}" aria-expanded="${P.plis.has(p)}"><span>${esc(p === 'tard' ? (limite() ? F('Arrive après le {0}', dateC(P.date + 'T12:00')) : F('Arrivent trop tard')) : F(t))}</span><span class="num">${par[p].length}</span>${CHEVRON}</button>${P.plis.has(p) ? par[p].map(k => ligne(k)).join('') : ''}`).join('');
    return vus.length || plis ? `<div class="panel lk-pan2" data-b="envies"><h2>${esc(nomDe() ? sansTr(F('Choisi par {0}', nomDe())) : F('Ses envies'))}</h2>${partis.map(k => `<div class="lk-it lk-deja" data-b="deja:${esc(k)}">${esc(F('{0} : déjà dans sa collection', titre(k)))}</div>`).join('')}${cartes.length ? `<div class="lk-gr">${cartes.map(k => tuile({ c: BYKEY.get(k) })).join('')}</div>` : ''}${vus.filter(k => !BYKEY.has(k)).map(k => ligne(k)).join('')}${plis}</div>` : '';
  }

  // « Lucas collectionne » : les cartes qui manquent d'un Pokémon préféré ou d'un artiste suivi, les plus proches du budget d'abord
  const themes = () => [...P.d.pkm.filter(d => PKM && DB.species[d]).map(d => ({ d, nom: speciesName(d) })), ...P.d.art.map(n => ({ n, nom: n }))];
  const memo = new Map(), RECHARGER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/></svg>';
  function manquantes(t) {
    const cle = [P.code, P.d.maj, t.d || t.n, P.budget, !!CAMEOS].join('|'); if (memo.has(cle)) return memo.get(cle);
    const have = new Set(P.d.eues), sauf = new Set(P.d.envies.map(x => x.k)), tout = t.d ? CallItCompteur.compte(t.d, have).all : cartesArtiste(t.n).map(c => ({ c })), l = tout.filter(x => !have.has(x.c.key) && !sauf.has(x.c.key));
    const B = budget() === Infinity ? 50 : budget(), // sans limite : des cartes autour de 50, un cadeau courant
      v = x => toUser(price(x.c)) || 0, rang = x => { const p = v(x); return !p ? 9 : p > B * .85 ? 1 + Math.log(p / B) : Math.log(B * .85 / p); }; // sur eBay, port compris, une carte coûte plus que sa cote
    const r = { total: tout.length, manque: tout.filter(x => !have.has(x.c.key)).length, l: l.filter(x => hasImg(x.c)).map(x => [rang(x), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]) };
    if (memo.size > 40) memo.clear(); memo.set(cle, r); return r;
  }
  // Les cartes proposées : celles qu'on a gardées, puis les plus proches du budget d'après leur cote. Elles s'affichent tout de suite, le prix
  // eBay les rejoint (28/12/2026 : « le chargement des cartes est toujours très long »). Pour un même choix (onglet, budget, délai,
  // « D'autres cartes »), ce sont toujours les mêmes : une carte affichée ne change jamais toute seule. Sans annonce ou trop chère, elle
  // laisse sa place au choix suivant.
  const gardees = () => load('listeGardees', {})[P.code] || [];
  function choisir(t, M, i = P.onglet) {
    const G2 = new Set(gardees()), passees = P.pas[i] || new Set(), cl = [i, P.budget, P.quand, P.date, P.montre, ...passees].join('|'), fixe = P.lus.get(cl);
    const libre = x => { const k = x.c.key; return !passees.has(k) && !(P.prix.has(clePrix(k)) && place(k)); };
    let vues = fixe && M.l.filter(x => fixe.has(x.c.key));
    if (!vues || vues.length < fixe.size) { vues = [...M.l.filter(x => G2.has(x.c.key)), ...M.l.filter(x => !G2.has(x.c.key) && libre(x))].slice(0, P.montre); P.lus.set(cl, new Set(vues.map(x => x.c.key))); }
    return { vues, lire: vues.map(x => x.c.key).filter(k => !P.prix.has(clePrix(k)) && !P.offres[k]).map(k => [k, langDe(k)]), restent: M.l.length - vues.length };
  }
  // Les autres onglets se préparent pendant qu'on regarde le premier : au clic, cartes, prix et images sont là
  function prevoir() {
    if (P.avance >= 1 || !P.d || P.quand === 'jour' || P.quand === 'demain') return; P.avance++;
    themes().slice(0, 4).forEach((t, i) => { if (i === P.onglet) return; const { vues, lire } = choisir(t, manquantes(t), i); lirePrix(lire, true);
      const d = document.createElement('div'); d.innerHTML = vues.map(x => imgNue(x.c)).join(''); d.querySelectorAll('img').forEach(im => { if (!P.images.has(im.src)) { P.images.add(im.src); im.loading = 'eager'; if (im.decode) im.decode().catch(() => {}); } }); });
  }
  // « Plusieurs cartes chez un même vendeur » : lu seulement quand on l'ouvre (six recherches eBay). Regroupement de lots-vendeurs.js.
  // Une annonce dans une langue qu'il ne collectionne pas, ou dans un état sous EX, n'est jamais proposée.
  const cleT = t => (t.d ? 'dex:' + t.d : 'art:' + t.n), LG_PAYS = { FR: 'fr', BE: 'fr', LU: 'fr', DE: 'de', AT: 'de', CH: 'de', IT: 'it', ES: 'es', PT: 'pt', GB: 'en', US: 'en', IE: 'en', CA: 'en', AU: 'en', JP: 'ja', KR: 'ko', CN: 'zh', TW: 'zh' };
  const LG_TITRE = [['fr', /\b(fr|vf|fran[cç]ais\w*|french)\b/i], ['ja', /\b(jap\w*|japonais\w*|jpn?|giapponese)\b/i], ['de', /\b(de|ger|german|deutsch\w*|allemand\w*)\b/i], ['it', /\b(ita?|italian\w*|italien\w*)\b/i], ['es', /\b(esp|espa[nñ]ol\w*|spanish|espagnol\w*)\b/i], ['pt', /\b(portug\w*)\b/i], ['ko', /\b(kor\w*|cor[ée]en\w*)\b/i], ['zh', /\b(chin\w*|chn)\b/i], ['en', /\b(en|eng|english|anglais\w*|vo|inglese|englisch\w*)\b/i]];
  async function lireLots(t) {
    const cle = cleT(t), code = P.code; if (P.lots.has(cle)) return; P.lots.set(cle, 'lit');
    const { qs, cartes } = CallItLots.demandes(cle, new Set(P.d.eues)); let lues = qs.length ? null : [];
    try { if (qs.length) { const p = new URLSearchParams({ m: siteEbay() }); qs.forEach(q => p.append('q', q)); const x = await fetch(SHARE_API + '/api/ebay/lots?' + p); if (x.ok) lues = CallItLots.ranger(cartes.filter(c => hasImg(c)), await x.json()); } } catch (e) { /* pas de réseau */ }
    if (P.code !== code) return; const ok = new Set([court(P.d.cartes), 'en', 'ja', ...(P.d.langues || []).map(court)]);
    if (lues) lues = lues.map(([c, d]) => [c, { ...d, vendeurs: d.vendeurs.filter(v => { const l = (LG_TITRE.find(([, re]) => re.test(v.t)) || [])[0] || LG_PAYS[v.pays]; return !v.g && l && ok.has(l) && v.av && v.av.pc >= 98 && v.av.n >= 50; }) }]);
    P.lots.set(cle, lues); if (!lues) setTimeout(() => { if (P.lots.get(cle) === null) { P.lots.delete(cle); P.lotsPrets.delete(cle); } }, 6e4);
    if (lues) for (let i = 0; i < 2; i++) { // l'état déclaré, seulement pour les cartes montrées
      const ids = lots(t).flatMap(g => g.ok.map(x => x.id)).filter(x => x && !P.etats.has(x)).slice(0, 12); if (!ids.length) break;
      try { const x = await fetch(SHARE_API + '/api/ebay/etats?' + new URLSearchParams({ m: siteEbay(), ids: ids.join(',') })), d = x.ok ? await x.json() : { etats: {} }; ids.forEach(id => P.etats.set(id, d.etats[id] || null)); } catch (e) { break; }
      if (P.code !== code) return;
    }
    if (lues) for (let i = 0; i < 2; i++) { // un vendeur d'un autre pays doit livrer chez le proche : lu sur une de ses annonces
      const loin = lots(t).filter(g => g.pays && g.pays !== pays() && g.ok[0].id && !P.livre.has(g.u)); if (!loin.length) break;
      try { const p = new URLSearchParams({ p: pays() }); loin.forEach(g => p.append('a', siteEbay() + ':' + g.ok[0].id)); const x = await fetch(SHARE_API + '/api/ebay/livraison?' + p), d = x.ok ? (await x.json()).livraison : {}; loin.forEach(g => { const v = d[g.ok[0].id]; P.livre.set(g.u, !(v && v.non)); }); } catch (e) { break; }
      if (P.code !== code) return;
    }
    P.lotsPrets.add(cle); if (ici()) bouge(dessiner);
  }
  function lots(t) { // les cartes les mieux placées par rapport à la cote, tant que le total tient dans le budget
    const lues = P.lots.get(cleT(t)); if (!Array.isArray(lues)) return [];
    const bons = lues.filter(([c]) => P.offres[c.key] !== 'pris').map(([c, d]) => [c, { ...d, vendeurs: d.vendeurs.filter(v => P.livre.get(v.u) !== false).map(v => ({ ...v, e: P.etats.get(v.id) || v.e })).filter(v => !v.e || COND_RANK[v.e] <= COND_RANK.EX) }]);
    return CallItLots.grouper(bons).brut.map(g => { const ok = []; let tot = 0; for (const x of g.cartes.slice().sort((a, b) => (a.p == null) - (b.p == null) || a.p - b.p)) if (!(x.p > .25) && ok.length < 6 && toUser(tot + x.px) <= budget()) { ok.push(x); tot += x.px; } return { ...g, ok, tot }; })
      .filter(g => g.ok.length > 1).sort((a, b) => b.ok.length - a.ok.length || a.tot - b.tot).slice(0, 3);
  }
  function blocLots(t) {
    if (!PKM || !window.CallItLots || P.quand !== 'calme') return ''; const cle = cleT(t), l = P.lots.get(cle), pret = P.lotsPrets.has(cle); if (P.lotsOuv && l === undefined) setTimeout(() => lireLots(t), 0);
    const gs = pret ? lots(t) : [], port = c => { try { return new Intl.DisplayNames([LOCALE], { type: 'region' }).of(c) || ''; } catch (e) { return ''; } };
    const rang = g => { const on = P.lot === g.u, moi = g.ok.every(x => P.offres[x.c.key]);
      return `<div class="lk-lot" data-b="lot:${esc(g.u)}"><button type="button" class="lk-lv" data-lk="lot" data-v="${esc(g.u)}" aria-expanded="${on}"><span class="lk-pile">${g.ok.slice(0, 3).map(x => imgNue(x.c)).join('')}</span><span class="lk-tx"><span class="lk-nm">${esc(F('{0} cartes', g.ok.length))}</span><span class="lk-sb">${esc([g.u, port(g.pays), ebayAvis(g.av)].filter(Boolean).join(' · '))}</span></span><b class="num">${esc(prixEn(g.tot, 'EUR'))}</b>${CHEVRON}</button>${on ? `<div class="lk-det">${g.ok.map(x => { const u = ebayLink(x.url); return `<a class="lk-an lk-lc" href="${esc(u.url)}" ${ebayRel(u)}><span class="lk-mi">${imgNue(x.c)}</span><span><b>${esc(cardName(x.c))}</b><span>${esc([setName(x.c.set) + ' · ' + numLabel(x.c), x.e].filter(Boolean).join(' · '))}</span></span><b class="num">${esc(prixEn(x.px, 'EUR'))}</b><span class="lk-go">${esc(F('Voir'))} ↗</span></a>`; }).join('')}${P.d.sienne ? '' : `<div class="lk-act"><button type="button" class="btn small ${moi ? 'soft' : 'primary'}" data-lk="${moi ? 'lotnon' : 'lotoui'}" data-v="${esc(g.u)}">${esc(F(moi ? 'Annuler' : 'J’offre ce lot'))}</button><span class="lk-sec">${esc(F('Un seul port si le vendeur regroupe'))}</span></div>`}</div>` : ''}</div>`; };
    return `<button type="button" class="lk-pl lk-plot" data-b="lots" data-lk="lots" aria-expanded="${P.lotsOuv}"><span>${esc(F('Plusieurs cartes chez un même vendeur'))}</span>${CHEVRON}</button>${!P.lotsOuv ? '' : gs.length ? gs.map(rang).join('') : `<div class="lk-rien" data-b="lots:vide">${esc(F(l === null ? 'eBay ne répond pas. Réessaie dans un moment.' : pret ? 'Aucun vendeur n’a plusieurs de ces cartes avec ces choix.' : 'Recherche des annonces…'))}</div>`}`;
  }
  async function offrirLot(u, oui) {
    const g = lots(themes()[P.onglet]).find(x => x.u === u); if (!g) return; const ks = g.ok.map(x => x.c.key).filter(k => (oui ? !P.offres[k] : P.offres[k] === 'moi'));
    ks.forEach(k => { if (oui) P.offres[k] = 'moi'; else delete P.offres[k]; }); bouge(dessiner);
    let rate = 0; for (const k of ks) { let r = null; try { r = await fetch(`${API}/${P.code}/offre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k, quoi: oui ? 'offre' : 'annule', jeton: jeton(), nom: prenom() }) }); } catch (e) { /* pas de réseau */ } if (!r || !r.ok) { rate++; if (r && r.status === 409) P.offres[k] = 'pris'; else if (oui) delete P.offres[k]; else P.offres[k] = 'moi'; } }
    if (rate) { toast(F('Pas enregistré. Vérifie ta connexion et réessaie.')); if (ici()) bouge(dessiner); }
  }
  // Sous une carte proposée : son prix, ou pourquoi il n'y en a pas
  const prixTuile = k => { const r = P.prix.get(clePrix(k)), p = r && place(k); return p === 'rien' || p === 'tard' ? `<span class="lk-sec">${esc(F(p === 'rien' ? 'Pas d’annonce' : 'Arrive trop tard'))}</span>` : prixTxt(k); };
  function blocCollection() {
    if (P.quand === 'jour' || P.quand === 'demain') return '';
    const T = themes(); if (!T.length) return ''; const t = T[Math.min(P.onglet, T.length - 1)], M = manquantes(t);
    const { vues, lire, restent } = choisir(t, M); lirePrix(lire);
    // Une carte déjà montrée garde sa place : seules les autres se retournent
    const avant = P.places.slice(0, vues.length), reste = vues.filter(x => !avant.includes(x.c.key));
    const rangees = vues.map((_, i) => vues.find(x => x.c.key === avant[i]) || reste.shift()); vues.splice(0, vues.length, ...rangees); P.places = vues.map(x => x.c.key);
    const ev = M.l.slice(0, 2).map(x => imgNue(x.c)).join(''), gd = new Set(gardees()), uneTuile = x => tuile(x, gd);
    const objs = t.d ? [P.d.plus.figurines && 'objet:funko:' + t.d, P.d.plus.peluches && 'objet:peluche:' + t.d].filter(Boolean) : []; lirePrix(objs.map(k => [k, '']));
    return `<div class="panel lk-cc" data-b="collection"><div class="lk-tete"><span class="lk-ev">${ev}</span><span><h2>${esc(nomDe() ? sansTr(F('{0} collectionne', nomDe())) : F('Aussi dans sa collection'))}</h2></span></div>
      ${T.length > 1 ? `<div class="lk-cho">${T.map((x, i) => `<button type="button" data-lk="theme" data-v="${i}" class="${x === t ? 'on' : ''}" aria-pressed="${x === t}">${esc(x.nom)}</button>`).join('')}</div>` : `<div class="lk-cho"><b>${esc(t.nom)}</b></div>`}
      <div class="lk-gr">${vues.map(uneTuile).join('')}</div>${restent ? `<div class="lk-suite"><button type="button" class="btn small soft" data-lk="autres">${RECHARGER}${esc(F('D’autres cartes'))}</button><button type="button" class="lk-plus" data-lk="plus">${esc(F('Voir plus'))}</button></div>` : ''}
      ${objs.filter(k => !place(k)).map(k => ligne(k)).join('')}${blocLots(t)}</div>`;
  }

  // En magasin : seulement un produit scellé de la dernière extension sortie, au prix vu en ligne, dans le budget. On ne connaît pas le stock.
  function derniere() {
    if (!PKM || !SEALED || !P.sorties) return []; if (P.sortie) return P.sortie;
    const s = P.sorties.filter(x => (x.jeu || 'pkm') === 'pkm' && x.zone === 'int' && x.set && /^\d{4}-\d\d-\d\d$/.test(x.d) && x.d <= jour(Date.now()) && (x.p || []).length).sort((a, b) => (a.d < b.d ? 1 : -1))[0];
    return P.sortie = s ? SEALED.vente.filter(x => /(Booster Bundle|(?<!Center )Elite Trainer Box)$/i.test(x.name) && !x.asia && (sealSet(x) || {}).id === s.set).map(x => 'sealed:' + x.id) : [];
  }
  function blocMagasin() { // prix au tiers des annonces : la moitié haute est faite de vendeurs qui espèrent beaucoup plus
    if (P.quand === 'calme') return '';
    const ks = derniere(); lirePrix(ks.map(k => [k, langDe(k)]));
    const l = ks.map(k => { const r = P.prix.get(clePrix(k)), v = r ? r.annonces.map(x => toUser(enEur(x.p, x.d))).sort((a, b) => a - b) : []; return [k, v.length >= 3 ? v[Math.floor(v.length / 3)] : 0]; }).filter(x => x[1] && x[1] <= budget()).sort((a, b) => b[1] - a[1])[0], x = l && scelle(l[0]);
    const ch = s => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;
    return `<div class="panel lk-mg" data-b="magasin"><div class="lk-mh"><h2>${esc(F('En magasin'))}</h2><form data-lk-cp><input class="num" name="cp" value="${esc(P.cp)}" maxlength="40" autocomplete="postal-code" enterkeyhint="search" placeholder="${esc(F('Ville ou code postal'))}" aria-label="${esc(F('Ville ou code postal'))}"><button class="btn small soft" aria-label="${esc(F('Chercher'))}">${icon('search', 16)}</button></form></div>
      ${x ? `<div class="lk-dem" data-b="demander">${sealPic(x, 40)}<div><b>${esc(/Booster Bundle$/i.test(x.name) ? F('Bundle de 6 boosters') : sealNom(x))}</b><span>${esc(F('Scellé. {0}, la dernière extension. Autour de {1}.', setName(sealSet(x)), prixEn(Math.round(l[1]), userCur())))}</span></div></div>` : ''}
      ${(P.shops || []).map(s => `<div class="lk-sh" data-b="shop:${esc(String(s.id))}"><span><b>${esc(s.name)}</b><span>${esc([s.addr, s.quoi].filter(Boolean).join(' · '))}</span></span><a class="lk-go" href="${esc(ch(s))}" target="_blank" rel="noopener">${esc(F('Y aller'))} ↗</a></div>`).join('')}
      ${P.shopsEtat || (P.shops && P.shops.length) ? `<div class="lk-st">${P.lieu ? esc(F('Autour de {0}.', P.lieu)) + ' ' : ''}${esc(F(P.shopsEtat || 'Appelle avant : le stock change vite.'))}</div>` : ''}</div>`;
  }
  async function chercherShops(cp) {
    P.cp = cp; if (!cp || !window.CallItBoutiques) return; P.lieu = ''; P.shopsEtat = 'Recherche des boutiques…'; dessiner();
    try { const r = await CallItBoutiques(cp, pays(), (COUNTRY[pays()] || {}).name || ''); if (P.cp !== cp) return; P.shops = r.l; P.lieu = r.lieu; P.shopsEtat = r.l.length ? '' : !r.lieu ? 'Ville introuvable. Essaie avec le nom du pays, par exemple « Rome, Italie ».' : 'Aucune boutique de cartes trouvée à moins de 15 km.'; } catch (e) { P.shopsEtat = 'La recherche ne répond pas. Réessaie dans une minute.'; }
    if (ici()) bouge(dessiner);
  }

  const reglages = () => `<div class="panel lk-qq" data-b="reglages"><div class="lk-ch" role="group" aria-label="${esc(F('C’est pour quand ?'))}">${[['jour', F('Aujourd’hui')], ['demain', F('Demain')], ['date', P.quand === 'date' && P.date ? dateC(P.date + 'T12:00') : F('Une date')], ['calme', F('Pas pressé')]].map(([v, t]) => `<button type="button" data-lk="quand" data-v="${v}" class="${P.quand === v ? 'on' : ''}" aria-pressed="${P.quand === v}">${esc(t)}</button>`).join('')}<input type="date" class="lk-date" tabindex="-1" aria-label="${esc(F('Une date'))}" min="${jour(Date.now() + 864e5)}" value="${esc(P.date)}"></div>
    <label class="lk-bu"><span>${esc(F('Mon budget'))}</span><input type="range" min="0" max="${PALIERS.length - 1}" step="0.01" value="${P.budget}" aria-valuetext="${esc(budgetTxt())}" style="--v:${P.budget / (PALIERS.length - 1) * 100}%"><b class="num">${esc(budgetTxt())}</b></label></div>`;
  const budgetTxt = () => (budget() === Infinity ? F('Sans limite') : prixEn(budget(), userCur()));

  function vue() {
    if (P.etat === 'perdue' || !P.code) return `<div class="lk-haut">${logo(22)}</div>${videRiche({ titre: esc(F('Cette liste n’est plus partagée')), texte: esc(F('Demande un nouveau lien à la personne qui te l’a envoyé.')), actions: [['#/', esc(F('Découvrir CallIt!')), true]] })}`;
    if (P.etat === 'panne') return `<div class="lk-haut">${logo(22)}</div><div class="loading"><div class="sub">${esc(F('La liste ne se charge pas. Vérifie ta connexion.'))}</div><button class="btn" data-act="reload">${esc(F('Recharger'))}</button></div>`;
    if (!P.d) return `<div class="loading"><div class="title"><span class="cl-mix" style="font-size:30px"></span></div><div class="sub">${esc(F('Chargement de la liste…'))}</div></div>`;
    lirePrix(P.quand === 'jour' ? [] : (P.quand === 'demain' ? [] : [...ENVIES(), ...OBJETS()]).map(k => [k, langDe(k)]));
    if (P.ouv) lirePrix(languesDe(P.ouv).map(l => [P.ouv, l]));
    const mag = blocMagasin(), env = blocEnvies(), col = blocCollection(), avant = P.quand !== 'date';
    return `<div class="lk-page"><div class="lk-haut">${logo(22)}</div><div class="lk-tit" data-b="titre"><h1 class="title">${esc(nomDe() ? sansTr(F('La liste de {0}', nomDe())) : F('Liste de cadeaux'))}</h1>${P.d.dossier ? `<div class="sub" data-noi18n>${esc(P.d.dossier)}</div>` : ''}</div>
      ${P.d.sienne ? `<div class="lk-sienne" data-b="sienne">${esc(F('C’est ta liste, vue par tes proches. Ce qui est réservé ne s’affiche pas chez toi.'))}</div>` : ''}${reglages()}${avant ? mag + env + col : env + mag + col}
      <div class="lk-pied">${esc(F('eBay et Amazon : liens partenaires. Port en plus.'))} ${esc(F('Cote d’après Cardmarket.'))} ${F('En tant que Partenaire Amazon, {0} réalise un bénéfice sur les achats remplissant les conditions requises.', '<span class="marque"><span class="call">Call</span><span class="it">It!</span></span>')}${col && P.d.pkm.length ? ` ${esc(F('Caméos :'))} <a href="${esc((CAMEOS && CAMEOS.url) || 'https://docs.google.com/spreadsheets/d/18nIkOgqQrHZTz0TrH_gL1e1nL1RcHiCmPF5finAjToY/htmlview')}" target="_blank" rel="noopener">RotomAmiti ↗</a>` : ''}</div></div>`;
  }
  function dessiner() {
    if (!ici()) return;
    const en = P.glisse && app.querySelector('.lk-page > [data-b="envies"]'); // le budget glisse : ses envies suivent, le reste attend qu'il se pose
    // Les images déjà affichées sont reprises telles quelles : redessiner ne les fait jamais clignoter
    const vieux = new Map(); app.querySelectorAll('.lk-page img').forEach(i => { const l = vieux.get(i.getAttribute('src')) || []; l.push(i); vieux.set(i.getAttribute('src'), l); });
    const champ = document.activeElement && document.activeElement.closest && document.activeElement.closest('.lk-mg input, .lk-par input'), saisie = champ ? champ.value : null;
    const t = document.createElement('template'); t.innerHTML = en ? blocEnvies() : vue();
    t.content.querySelectorAll('img').forEach(i => { if (!vieux.has(i.getAttribute('src'))) return; const l = vieux.get(i.getAttribute('src')), v = l && l.shift(); if (v && v.complete) { v.className = i.className; i.replaceWith(v); } });
    if (en) { en.replaceWith(t.content); return; }
    // Le bloc des réglages reste le même : le remplacer ferait lâcher le curseur qu'on est en train de glisser
    const q = app.querySelector('.lk-page > .lk-qq'), q2 = t.content.querySelector('.lk-page > .lk-qq');
    if (q && q2) {
      const p = q.parentElement, n = q2.parentElement, i = [...n.childNodes].indexOf(q2), suite = [...n.childNodes];
      const c = q.querySelector('.lk-ch'), c2 = q2.querySelector('.lk-ch'); if (c.innerHTML !== c2.innerHTML) c.replaceWith(c2);
      [...p.childNodes].forEach(x => { if (x !== q) x.remove(); }); q.before(...suite.slice(0, i)); q.after(...suite.slice(i + 1));
    } else app.replaceChildren(t.content);
    app.dataset.r = 'liste';
    document.title = (nomDe() ? F('La liste de {0}', nomDe()) : F('Liste de cadeaux')) + ' · CallIt!';
    if (saisie != null) { const c = app.querySelector('.lk-mg input'); if (c) { c.value = saisie; c.focus({ preventScroll: true }); } }
    window.CallItLogoAnime?.scan(app);
  }
  // Tout ce qui change se réorganise d'un seul mouvement : une ligne ouverte pousse les suivantes, une ligne qui part se replie,
  // l'image et le nom de la carte touchée vont de leur ancienne place à la nouvelle.
  const figer = () => {
    app.getAnimations({ subtree: true }).forEach(x => { if (x.id === 'lc') x.cancel(); }); app.querySelectorAll('.lk-parti').forEach(x => { x.classList.remove('lk-parti'); x.remove(); }); app.querySelectorAll('.lk-tu').forEach(x => { x.style.visibility = ''; }); tourN++;
  };
  function bouge(faire) {
    if (document.hidden) { figer(); return faire(); } // page cachée : rien à montrer, tout est en place au retour
    if (calmMotion() || !app.querySelector('.lk-page')) return faire();
    const lis = () => { const m = new Map(); app.querySelectorAll('.lk-page [data-b]').forEach(el => { const r = el.getBoundingClientRect(), f = {}; el.querySelectorAll('[data-f]').forEach(x => { if (x.closest('[data-b]') === el && !f[x.dataset.f]) f[x.dataset.f] = [x.getBoundingClientRect(), parseFloat(getComputedStyle(x).fontSize)]; }); const pr = el.parentElement.closest('[data-b]'); m.set(el.dataset.b, { el, r, f, pere: pr ? pr.dataset.b : '', rang: [...el.parentElement.children].indexOf(el) }); }); return m; };
    const a = lis(), y = scrollY; // un mouvement en cours repart d'où il en est
    figer();
    faire(); if (scrollY !== y) scrollTo(0, y); const b = lis(), o = { duration: P.glisse ? 300 : DUREE, easing: P.glisse ? 'cubic-bezier(.2,.7,.2,1)' : DOUX, id: 'lc' };
    const zero = { height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0, overflow: 'hidden' }, haut = (el, h) => { const s = getComputedStyle(el); return { height: h + 'px', paddingTop: s.paddingTop, paddingBottom: s.paddingBottom, marginTop: s.marginTop, marginBottom: s.marginBottom, overflow: 'hidden' }; };
    const vu = r => r.bottom > -200 && r.top < innerHeight + 200, jobs = [];
    for (const [k, n] of b) {
      const v = a.get(k);
      if (!v) { if (b.has(n.pere) && !a.has(n.pere) || !vu(n.r)) continue; if (n.el.matches('.lk-large, .lk-tu')) continue; jobs.push([n.el, [zero, haut(n.el, n.r.height)]]); continue; }
      if (Math.abs(v.r.height - n.r.height) > .5 && !n.el.matches('.panel') && (vu(v.r) || vu(n.r))) jobs.push([n.el, [haut(n.el, v.r.height), haut(n.el, n.r.height)]]);
      if (n.el.matches('.lk-tu') && v.el.matches('.lk-tu') && (Math.abs(v.r.left - n.r.left) > 1)) jobs.push([n.el, [{ transform: `translate(${v.r.left - n.r.left}px,${v.r.top - n.r.top}px)` }, { transform: 'none' }]]);
      if (v.el.className !== n.el.className) for (const f in n.f) if (v.f[f]) {
        const [r0, t0] = v.f[f], [r1, t1] = n.f[f], el = n.el.querySelector(`[data-f="${f}"]`), s = f === 'im' ? r0.width / r1.width : t0 / t1;
        jobs.push([el, [{ transformOrigin: '0 0', transform: `translate(${r0.left - r1.left}px,${r0.top - (f === 'im' || n.el.matches('.lk-tu') || v.el.matches('.lk-tu') ? r1.top : r1.top) - (v.r.top - n.r.top) * (n.pere === v.pere && !n.el.matches('.lk-tu') && !v.el.matches('.lk-tu') ? 1 : 0)}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }]]);
      }
    }
    for (const [k, v] of a) { // ce qui part se replie à sa place
      if (b.has(k) || !vu(v.r) || v.el.matches('.lk-tu, .lk-large') || (v.pere && !b.has(v.pere))) continue;
      const g = v.el, pere = v.pere ? b.get(v.pere).el : app.querySelector('.lk-page');
      g.classList.add('lk-parti'); g.inert = true; if (v.pere && v.rang >= pere.children.length) pere.append(g); else if (pere.children[v.rang]) pere.insertBefore(g, pere.children[v.rang]); else pere.lastChild.before(g);
      jobs.push([g, [haut(g, v.r.height), zero], () => g.remove()]);
    }
    tourner(a, b, vu);
    for (const [el, k, fin] of jobs) { const x = el.animate(k, { ...o, ...(fin ? { fill: 'forwards' } : {}) }); if (fin) x.onfinish = fin; }
  }

  // Une autre carte à la même place : la vignette se retourne dès que la nouvelle image est prête
  let tourFin = Promise.resolve(), tourN = 0;
  function tourner(a, b, vu) {
    const run = ++tourN, finis = [];
    const grille = app.querySelector('.lk-cc .lk-gr'); if (!grille) return; if (getComputedStyle(grille).position === 'static') grille.style.position = 'relative';
    const tuiles = m => [...m].filter(([, x]) => x.el.matches('.lk-tu') && x.pere === 'collection'), vieilles = tuiles(a);
    tuiles(b).forEach(([k, n], i) => {
      const v = vieilles[i]; if (a.has(k) || !v || b.has(v[0]) || !vu(n.r)) return;
      const g = v[1].el, im = n.el.querySelector('img'), T = 210;
      g.removeAttribute('data-b'); g.inert = true; g.classList.add('lk-parti'); Object.assign(g.style, { position: 'absolute', margin: 0, left: n.el.offsetLeft + 'px', top: n.el.offsetTop + 'px', width: n.r.width + 'px' });
      n.el.style.visibility = 'hidden'; grille.append(g);
      finis.push(Promise.race([im && im.decode ? im.decode().catch(() => {}) : 0, new Promise(r => setTimeout(r, 2500))]).then(() => {
        if (run !== tourN) return;
        const p = 'perspective(700px) ', x = g.animate([{ transform: p + 'rotateY(0)' }, { transform: p + 'rotateY(90deg)' }], { duration: T, delay: i * 25, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards', id: 'lc' });
        x.onfinish = () => { g.remove(); n.el.style.visibility = ''; n.el.animate([{ transform: p + 'rotateY(-90deg)' }, { transform: p + 'rotateY(0)' }], { duration: T, easing: 'cubic-bezier(0,0,.2,1)', id: 'lc' }); };
        return new Promise(r => setTimeout(r, 2 * T + i * 25 + 30));
      }));
    });
    tourFin = Promise.all(finis);
  }

  async function ouvrir(code) {
    P.lus.clear(); P.lots.clear(); P.lotsPrets.clear(); P.livre.clear(); Object.assign(P, { lotsOuv: false, lot: '', par: {}, pas: {}, avance: 0, code, d: null, etat: '', ouv: '', prix: new Map(), lang: {}, onglet: 0, montre: 6, shops: null, shopsEtat: '', lieu: '', achat: null, sortie: null, offres: {} }); P.plis.clear(); file = [];
    const mien = Object.values(liens()).find(l => l.code === code);
    const [r, p] = await Promise.all([fetch(`${API}/${code}?${mien ? 'cle=' + mien.cle : 'j=' + jeton()}`).catch(() => null), P.pays ? null : fetch(SHARE_API + '/api/pays').then(x => x.json()).catch(() => null)]);
    if (P.code !== code) return; if (p && p.pays && COUNTRY[p.pays]) P.pays = p.pays;
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    if (!d) { P.etat = r && r.status === 404 ? 'perdue' : 'panne'; if (ici()) dessiner(); return; }
    P.d = d; P.offres = d.offres || {}; P.par2 = d.par || {}; suite();
  }
  async function suite() { // les cartes du jeu de la liste, puis ce dont la page a besoin
    if (!P.d || !ici()) return; if (P.d.jeu !== GAME) { ouvreJeu(P.d.jeu); return; }
    await Promise.all([PKM && loadSealed(), PKM && loadBoites(), PKM && loadCameos(), P.sorties || fetch('data/sorties.json').then(x => x.json()).then(x => { P.sorties = x.sorties || []; }).catch(() => { P.sorties = []; })]);
    P.pret = GAME; if (ici()) dessiner();
  }
  async function reserver(k, quoi) {
    const avant = P.offres[k]; if (quoi === 'annule') delete P.offres[k]; else P.offres[k] = quoi === 'achete' ? 'achete' : 'moi';
    if (quoi !== 'offre') P.achat = null; bouge(dessiner);
    let r = null; try { r = await fetch(`${API}/${P.code}/offre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k, quoi, jeton: jeton(), nom: prenom() }) }); } catch (e) { /* pas de réseau */ }
    if (r && r.ok) { if (window.CallItEtape) CallItEtape('liste/' + quoi); return; }
    if (r && r.status === 409) { P.offres[k] = 'pris'; P.ouv = ''; toast(F('Quelqu’un vient de le prendre')); }
    else { if (avant) P.offres[k] = avant; else delete P.offres[k]; toast(F(r && r.status === 404 ? 'Cette liste n’est plus partagée' : 'Pas enregistré. Vérifie ta connexion et réessaie.')); }
    if (ici()) bouge(dessiner);
  }
  const choisirDate = v => { P.quand = 'date'; P.date = v; P.ouv = ''; bouge(dessiner); };
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-lk]'); if (!b) return; const q = b.dataset.lk, k = b.dataset.k, v = b.dataset.v;
    if (['part', 'case', 'copier', 'envoyer', 'stop'].includes(q)) { e.preventDefault(); agirPart(b); return; }
    if (!ici()) return;
    if (q === 'vendeur') { P.achat = { k, u: b.dataset.u }; return; } // le lien s'ouvre ; la question vient au retour
    if (q === 'ligne') { if (e.target.closest('a, button') && e.target.closest('a, button') !== b) return; P.ouv = P.ouv === k ? '' : k; bouge(dessiner); montrer(k); }
    else if (q === 'quand') {
      if (v !== 'date') { P.quand = v; P.ouv = ''; bouge(dessiner); return; }
      const i = app.querySelector('.lk-date'); try { i.showPicker(); } catch (er) { i.focus(); i.click(); }
    } else if (q === 'pli') { if (P.plis.has(v)) P.plis.delete(v); else P.plis.add(v); bouge(dessiner); }
    else if (q === 'theme') { P.onglet = +v; P.montre = 6; P.ouv = ''; bouge(dessiner); }
    else if (q === 'plus') { P.passees.clear(); P.montre += 6; bouge(dessiner); }
    else if (q === 'garder') {
      const l = gardees(), on = !l.includes(k), t = load('listeGardees', {}); t[P.code] = on ? [...l, k].slice(-60) : l.filter(x => x !== k); save('listeGardees', t);
      b.setAttribute('aria-pressed', on); if (!calmMotion()) b.firstElementChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
    } else if (q === 'autres') { // les cartes gardées restent, les autres se retournent ; arrivé au bout, on reprend au début
      const g = new Set(gardees()), t = themes()[P.onglet], M = manquantes(t); P.places.forEach(x => { if (!g.has(x)) P.passees.add(x); }); P.ouv = '';
      if (P.places.length && P.places.every(x => g.has(x))) P.montre += 3;
      const reste = choisir(t, M).vues.filter(x => !g.has(x.c.key)).length; if (reste < P.montre - P.places.filter(x => g.has(x)).length) { const vus = new Set(P.places); P.passees = new Set([...P.passees].filter(x => vus.has(x))); }
      if (!calmMotion()) b.firstElementChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 600, easing: 'ease-in-out', iterations: 3 });
      bouge(dessiner);
    }
    else if (q === 'lots') { P.lotsOuv = !P.lotsOuv; P.lot = ''; bouge(dessiner); }
    else if (q === 'lot') { P.lot = P.lot === v ? '' : v; bouge(dessiner); }
    else if (q === 'lotoui' || q === 'lotnon') offrirLot(v, q === 'lotoui');
    else if (q === 'lang') { P.lang[k] = v; bouge(dessiner); }
    else if (q === 'offre') { if (!P.offres[k]) reserver(k, 'offre'); }
    else if (q === 'annule') reserver(k, 'annule');
    else if (q === 'achete') reserver(k, 'achete');
    else if (q === 'pasencore') { P.achat = null; bouge(dessiner); }
  });
  function montrer(k) { // une carte ouverte en bas de l'écran : on descend juste ce qu'il faut pour la voir
    if (P.ouv !== k) return; setTimeout(() => { const el = app.querySelector(`.lk-it[data-b="${CSS.escape(k)}"]`); if (!el) return; const r = el.getBoundingClientRect(), dy = Math.min(r.bottom + 14 - innerHeight, r.top - 12); if (dy > 4) scrollBy({ top: dy, behavior: calmMotion() ? 'instant' : 'smooth' }); }, calmMotion() ? 0 : DUREE);
  }
  document.addEventListener('keydown', e => { // au clavier, un palier à la fois
    const i = e.target, d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d || !i.matches || !i.matches('.lk-bu input')) return;
    e.preventDefault(); i.value = Math.round(i.value) + d; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.lk-in[data-lk]')) { e.preventDefault(); e.target.click(); } });
  // Le prénom de celui qui offre : gardé au fil de la frappe, envoyé quand on quitte le champ, pour tous les cadeaux qu'il a pris ici
  let envoye = null;
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('.lk-par input') && envoye == null) envoye = prenom(); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.lk-par input')) e.target.blur(); });
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.lk-par input')) save('listePrenom', e.target.value.trim().slice(0, 24)); });
  document.addEventListener('change', async e => {
    if (!e.target.matches || !e.target.matches('.lk-par input') || !ici()) return; save('listePrenom', e.target.value.trim().slice(0, 24)); if (envoye === prenom()) return; envoye = prenom();
    const code = P.code; let rate = false;
    for (const k of Object.keys(P.offres).filter(k => ['moi', 'achete'].includes(P.offres[k]))) { let r = null; try { r = await fetch(`${API}/${code}/offre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ k, quoi: P.offres[k] === 'achete' ? 'achete' : 'offre', jeton: jeton(), nom: envoye }) }); } catch (er) { /* pas de réseau */ } if (!r || !r.ok) rate = true; }
    if (rate) { envoye = null; toast(F('Pas enregistré. Vérifie ta connexion et réessaie.')); }
  });
  document.addEventListener('submit', e => { if (!e.target.matches('[data-lk-cp]')) return; e.preventDefault(); const i = e.target.cp; i.blur(); chercherShops(i.value.trim()); });
  let budgetT = 0, budgetR = 0;
  const budgetPose = () => { clearTimeout(budgetT); if (!P.glisse) return; P.glisse = false; P.montre = 6; P.pas = {}; if (ici()) bouge(dessiner); };
  document.addEventListener('input', e => {
    const i = e.target; if (!i.matches) return; if (i.matches('.lk-nom')) return save(cleNom(deListe(dossierOuvert())), i.value.trim().slice(0, 24)); // gardé au fil de la frappe : la page peut se redessiner
    if (!ici()) return;
    if (i.matches('.lk-bu input')) {
      const b = Math.round(i.value); i.style.setProperty('--v', i.value / (PALIERS.length - 1) * 100 + '%');
      clearTimeout(budgetT); budgetT = setTimeout(budgetPose, 350); if (b === P.budget) return;
      P.budget = b; P.glisse = true; i.nextElementSibling.textContent = budgetTxt(); i.setAttribute('aria-valuetext', budgetTxt());
      if (!budgetR) budgetR = requestAnimationFrame(() => { budgetR = 0; if (P.glisse) bouge(dessiner); });
    }
  });
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('.lk-bu input')) return budgetPose(); if (e.target.matches && e.target.matches('.lk-date') && e.target.value) choisirDate(e.target.value); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && ici()) { figer(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && P.achat && !P.achat.revenu && ici() && P.offres[P.achat.k] === 'moi') { P.achat.revenu = true; bouge(dessiner); } });

  ecran(function () {
    if (DB && ici()) {
      if (!S.face) { presetLangs(); S.face = 'galerie'; S.langsSet = true; saveS(); applyTheme(); } // ouvert par un lien : droit à la liste, sans l'écran Bienvenue
      const code = String(parseHash().parts[1] || '');
      if (P.code !== code) { ouvrir(code); dessiner(); } else if (P.d && P.pret !== GAME) suite(); else if (!app.querySelector('.lk-page')) dessiner();
      return true;
    }
    if (P.code) { P.code = ''; P.d = null; }
  });
  // 29/12/2026 : ce nom-là, pas « CallItListe » : Mes cartes, la recherche et quatre autres écrans y rangent déjà leur liste de cartes
  // (carte-suivante.js). L'un effaçait l'autre, et « Mes envies » ne s'ouvrait plus en venant de « Mes cartes » (LC.bouton is not a function).
  window.CallItListeEnvies = { bouton, panneau, arrivees, suivre }; // les deux derniers : syncSoon (app/compte.js)
  if (DB && (ici() || /^#\/envies/.test(ADR.hash))) render();
  setTimeout(suivre, 8000);
})();
