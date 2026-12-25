/* CallIt! · Social › « Découvrir » (05/12/2026, fil « Créer un feed culture des cartes », maquette validée par Jérémie :
   apercus/feed-culture/). Premier onglet du Social : on fait défiler et on découvre des cartes, leur histoire, et les bonnes
   affaires eBay de ses envies.
   - En haut, deux blocs eBay calculés à partir de MES ENVIES (rien n'est envoyé à part la recherche eBay, comme sur Mes envies) :
     « bientôt finies » = enchères qui se terminent le plus tôt ; « sous la cote » = achats immédiats moins chers que la cote
     CallIt! (pas plus de 50 % sous la cote : en dessous, ce sont presque toujours des reproductions ou un autre objet). Les deux ne montrent que ce qui est sous mon prix max quand j'en ai mis un. Liens partenaires eBay signalés.
   - Puis des fiches « cartel de musée », tirées du jour (même ordre toute la journée, il change le lendemain) :
     erreur d'impression (data/erreurs.json, textes en français seulement), caméo (data/cameos.json, RotomAmiti),
     illustrateur (DB.ills + data/artistes.json, comptes vérifiés à la main) et prochaine sortie (data/sorties.json).
     Chaque fiche cite sa source. Aucun texte inventé : tout vient de ces fichiers.
   - Plus tard (pas dans cette version) : anecdotes relues par Jérémie, lives annoncés par les vendeurs, salles publiques.
   Fichier séparé : il réutilise les fonctions de app.js (CARDS, BYKEY, wish, price, cimg, heartBtn, ebayLink…). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const MAX_ENVIES = 10; // demandes eBay par affichage, une à la fois (le serveur limite les demandes par minute)
  let ebay = {}; // cle : mes envies cherchées ; vu : la réponse que le bloc montre ; neuf : la suivante ; place : le bloc se pose avant cette fiche
  const data = { erreurs: null, cameos: null, pos: null, artistes: null, sorties: null, sortiesImg: null, zones: null, photos: null };
  const pris = {};
  function lire(nom, url) {
    if (pris[nom]) return; pris[nom] = 1;
    fetch(url, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null).then(j => { data[nom] = j || {}; bientot(); });
  }
  let redessiner = () => {};
  // Fichiers et recherches eBay arrivent presque ensemble : un seul dessin pour tous (24/12/2026, le fil se redessinait 23 fois à la première ouverture)
  let prevu = 0;
  const bientot = () => { if (!prevu) prevu = setTimeout(() => { prevu = 0; redessiner(); }, 60); };
  let pages = 1, ioEncore = null;
  // Le repère en bas du fil : visible → une page de plus (le fil se redessine en gardant la position)
  const suivre = () => { const el = document.querySelector('.dc-encore'); if (!el || !('IntersectionObserver' in window)) return;
    if (!ioEncore) ioEncore = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && pages < 40) { pages++; redessiner(); setTimeout(suivre, 50); } }, { rootMargin: '600px 0px' });
    ioEncore.disconnect(); ioEncore.observe(el); };

  // Tirage du jour : un nombre fixe pour la journée, différent pour chaque sorte de fiche
  const jour = () => { const d = new Date(); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); };
  const tirer = (liste, sel) => liste.length ? liste[(jour() * 7 + sel * 13) % liste.length] : null;
  // Une page sur deux, on tire dans mes préférés quand il y en a (11/12/2026, « selon ce qu'ils préfèrent »)
  // Les goûts sont lus une fois, comme l'ordre des fiches (25/12/2026) : un cœur ou un « Suivre » touché dans le fil les changeait,
  // et les fiches autour devenaient d'autres cartes sous le doigt. Les nouveaux goûts comptent à la prochaine visite.
  const aimes = new Map(), suivisVus = new Map();
  const aime = c => { if (!c || !window.CallItSocial || !CallItSocial.aime) return false; if (!aimes.has(c.key)) aimes.set(c.key, CallItSocial.aime(c)); return aimes.get(c.key); };
  const suivisDe = () => { if (!suivisVus.has(GAME)) suivisVus.set(GAME, (follows || []).slice()); return suivisVus.get(GAME); };
  const prefere = (l, k, carteDe) => { if (k % 2) return l; const f = l.filter(x => aime(carteDe(x))); return f.length ? f : l; };

  /* ---------- eBay : mes envies ---------- */
  // Scellés en envie aussi (06/12/2026, Jérémie : « mettre les scellés dans les envies pour avoir les enchères »)
  const scelleDe = x => x.key.startsWith('sealed:') && PKM && typeof SEALED !== 'undefined' && SEALED ? SEALED.byId.get(+x.key.slice(7)) : null;
  const objet = x => BYKEY.get(x.key) || scelleDe(x);
  const envies = () => { if ((wish.items || []).some(x => x.key.startsWith('sealed:')) && PKM && !SEALED) loadSealed(); return (wish.items || []).filter(objet).slice(0, MAX_ENVIES); };
  const marche = () => (COUNTRY[S.country] || COUNTRY.FR).ebay;
  const estScelle = c => c && c.catFr !== undefined;
  const requete = c => estScelle(c) ? sealQ(c) : ebayApiQuery(c);
  const cleAnn = c => requete(c) + '|' + marche() + (SPORT_ON ? '|s' : '') + (estScelle(c) ? '|scelle' : '') + '|';
  // Rien ne bouge sous le doigt (25/12/2026) : « Recherche de tes envies sur eBay… », puis les annonces, arrivaient en tête du fil et
  // poussaient les fiches qu'on regardait (290 px), à l'ouverture et à chaque cœur touché. Maintenant : les envies sont lues une fois
  // par visite (les nouveaux cœurs comptent à la suivante, comme les goûts) et le bloc se pose, complet, juste sous l'écran. Il garde
  // ensuite sa place : « Retour » rend le fil tel qu'on l'a laissé.
  const enFil = () => !!document.querySelector('.dc');
  const sousEcran = () => { const l = [...document.querySelectorAll('.dc > .dc-fi')], i = l.findIndex(f => f.getBoundingClientRect().top >= innerHeight); return i < 0 ? l.length : i; };
  async function chargerEbay() {
    const cle = (wish.items || []).map(x => x.key + ':' + (x.max == null ? '' : x.max)).join(','), jeu = GAME + '|' + marche();
    if (ebay.jeu !== jeu) ebay = { jeu, cle: null, charge: false, vu: null, neuf: null, place: 0 };
    if (ebay.charge || ebay.cle === cle || (ebay.cle !== null && enFil())) return;
    const e = ebay; let attendu = false;
    e.cle = cle; e.charge = true;
    if (PKM && !SEALED && cle.includes('sealed:')) { attendu = true; await loadSealed(); }
    const l = envies();
    for (const x of l) {
      const c = objet(x), k = cleAnn(c);
      if (EBAY_ANN.get(k) === undefined) {
        attendu = true; let d;
        try { const r = await fetch(SHARE_API + '/api/ebay/annonces?' + new URLSearchParams({ q: requete(c), m: marche(), sport: SPORT_ON ? '1' : '0', ...(estScelle(c) ? { scelle: '1' } : {}) })); d = r.ok ? await r.json() : null; } catch (er) { d = null; }
        EBAY_ANN.set(k, d);
      }
    }
    e.charge = false; e.neuf = { l, vide: !cle };
    if (attendu) redessiner();
  }
  // Les réponses arrivées se montrent si le bloc n'est pas sous les yeux ; sinon, au prochain dessin où il n'y est plus
  function montrerEbay() {
    const b = document.querySelector('.dc-eb'), r = b && b.getBoundingClientRect();
    if (!ebay.neuf || (r && r.top < innerHeight && r.bottom > 0)) return;
    if (!r && enFil()) ebay.place = sousEcran();
    ebay.vu = ebay.neuf; ebay.neuf = null;
  }
  const sousMax = (x, eurV) => x.max == null || eurV == null || toUser(eurV) <= wishMax(x);
  function trouvailles() {
    const fin = [], bas = [];
    for (const x of ebay.vu.l) {
      const c = objet(x), d = c && EBAY_ANN.get(cleAnn(c));
      if (!d) continue;
      const cote = estScelle(c) ? sPrice(c) : price(c);
      const en = d.enchere;
      if (en && en.url && Date.parse(en.fin) > Date.now() + 60000) {
        const e = enEur(en.prix, en.devise);
        if (sousMax(x, e)) fin.push({ c, x, o: en, devise: en.devise, cote, t: Date.parse(en.fin) });
      }
      const ex = d.exemple;
      if (ex && ex.url && cote) {
        const e = enEur(ex.prix, d.devise);
        if (e != null && e < cote * 0.97 && e > cote * 0.5 && sousMax(x, e)) bas.push({ c, x, o: ex, devise: d.devise, cote, ecart: Math.round((e / cote - 1) * 100) });
      }
    }
    fin.sort((a, b) => a.t - b.t);
    bas.sort((a, b) => a.ecart - b.ecart);
    return { fin: fin.slice(0, 3), bas: bas.slice(0, 3) };
  }
  const reste = t => { const mn = Math.max(1, Math.round((t - Date.now()) / 60000)); return mn < 60 ? F('{0} min', mn) : mn < 1440 ? F('{0} h {1}', Math.floor(mn / 60), String(mn % 60).padStart(2, '0')) : F('{0} j', Math.round(mn / 1440)); };
  function tuile(it, haut) {
    const l = ebayLink(it.o.url);
    const sc = estScelle(it.c);
    const img = it.o.image ? `<img src="${esc(it.o.image.replace(/\/s-l\d+\./, '/s-l400.'))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : sc ? sealPic(it.c, 40) : cimg(it.c);
    return `<a class="dc-t" href="${esc(l.url)}" target="_blank" rel="noopener${l.partner ? ' sponsored' : ''}" title="${esc(it.o.titre || '')}">
      <span class="dc-ti">${img}</span>${haut}<b>${esc(prixEn(it.o.prix, it.devise))}</b>
      <span class="dc-s">${esc(F('cote {0}', eurC(it.cote)))}</span><span class="dc-s dc-nm">${sc ? esc(it.c.name) : `${esc(cardName(it.c))}, ${esc(setName(it.c.set))}`}</span></a>`;
  }
  function blocEbay(titre, liste, haut, lien) {
    if (!liste.length) return '';
    const l = ebayLink(liste[0].o.url), max = liste.some(it => it.x.max != null);
    return `<section class="dc-eb"><h2 class="dc-h">${esc(tr(titre))}</h2><div class="dc-tl">${liste.map(it => tuile(it, haut(it))).join('')}</div>
      <div class="dc-pied"><span>${max ? esc(tr('Sous ton prix max')) + ', ' : ''}${esc(linkTag(l))} eBay</span><a href="${lien}">${esc(tr('Mes envies'))}</a></div></section>`;
  }
  function blocsEbay() {
    chargerEbay(); montrerEbay();
    if (!ebay.vu) return '';
    if (ebay.vu.vide) return `<a class="dc-eb dc-vide" href="#/recherche"><span><b>${esc(tr('Tes envies sur eBay'))}</b><span class="dc-s">${esc(tr('Ajoute des cartes à tes envies : leurs enchères qui finissent et les annonces sous la cote s’afficheront ici.'))}</span></span><span class="btn small">${esc(tr('Chercher une carte'))}</span></a>`;
    const { fin, bas } = trouvailles();
    const a = blocEbay('Tes envies, bientôt finies', fin, it => `<span class="dc-fin">${esc(reste(it.t))}</span>`, '#/envies');
    const b = blocEbay('Tes envies, sous la cote', bas, it => `<span class="dc-bas">${it.ecart} %</span>`, '#/envies');
    return a + b;
  }
  const avecEbay = fiches => { const b = blocsEbay(), n = ebay.place; return fiches.slice(0, n).join('') + b + fiches.slice(n).join(''); };

  /* ---------- Fiches « cartel » ---------- */
  const partager = (url, titre) => `<button class="iconbtn dc-part" data-dc="partager" data-u="${esc(url)}" data-t="${esc(titre)}" aria-label="${esc(tr('Partager'))}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></button>`;
  const carteHref = c => '#/carte/' + encodeURIComponent(c.key);
  // La carte sur la nébuleuse à ses couleurs, qu'on incline au doigt comme dans le fil (06/12/2026, Jérémie : « pareil pour les autres cartes »)
  const murCarte = (c, z) => {
    // Plusieurs caméos repérés (17/12/2026) : un cadre sur chacun, sans loupe
    if (Array.isArray(z) && Array.isArray(z[0])) {
      if (z.length === 1) z = z[0];
      else return `<a class="dc-mur" href="${carteHref(c)}"><span class="so-tilt">${cimg(c, { big: true })}${z.map(([x, y, w, h]) => `<i class="dc-zone" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%" aria-hidden="true"></i>`).join('')}<i class="so-reflet" aria-hidden="true"></i></span></a>`;
    }
    if (!z) return `<a class="dc-mur" href="${carteHref(c)}"><span class="so-tilt">${cimg(c, { big: true })}<i class="so-reflet" aria-hidden="true"></i></span></a>`;
    // Erreur d'impression (06/12/2026, Jérémie : « on ne voit pas l'erreur ») : un cadre sur l'endroit, et une loupe à côté qui l'agrandit.
    // La zone est élargie pour que la loupe garde une forme simple (entre carré et 5 fois plus large que haute).
    const im = cimg(c, { big: true }), src = (im.match(/src="([^"]+)"/) || [])[1] || '';
    let [x, y, w, h] = z; const a = (w * 63) / (h * 88);
    if (a > 5) { const h2 = w * 63 / (5 * 88); y -= (h2 - h) / 2; h = h2; } else if (a < 1) { const w2 = h * 88 / 63; x -= (w2 - w) / 2; w = w2; }
    x = Math.max(0, Math.min(100 - w, x)); y = Math.max(0, Math.min(100 - h, y));
    const r = (w * 63) / (h * 88), pos = v => (v[1] >= 100 ? 0 : v[0] / (100 - v[1]) * 100).toFixed(1) + '%';
    const loupe = `<span class="dc-loupe" style="--ar:${r.toFixed(3)};--zy:${(y + h / 2).toFixed(1)};background-image:url('${esc(src)}');background-size:${(10000 / w).toFixed(1)}% ${(10000 / h).toFixed(1)}%;background-position:${pos([x, w])} ${pos([y, h])}" aria-hidden="true"></span>`;
    return `<a class="dc-mur dc-mur-loupe" href="${carteHref(c)}"><span class="so-tilt">${im}<i class="dc-zone" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%" aria-hidden="true"></i><i class="so-reflet" aria-hidden="true"></i></span>${loupe}</a>`;
  };
  // Produits d'une sortie, avec le pictogramme de leur sorte (pas de photo : les visuels ne sont pas encore publiés)
  const sorteProduit = n => /présentoir|display/i.test(n) ? 'Displays' : /élite|elite/i.test(n) ? 'ETB' : /blister/i.test(n) ? 'Blisters' : /deck/i.test(n) ? 'Decks' : /tin\b|boîte métal/i.test(n) ? 'Tins' : /booster/i.test(n) ? 'Boosters' : 'Coffrets';
  function fiche({ c, mur, sorte, droite, titre, corps, src, bouton, href, part }) {
    const m = mur || murCarte(c);
    return `<article class="dc-fi"><div class="dc-murw so-scene dc-scene"><div class="aa-bg" aria-hidden="true"></div>${m}${c ? heartBtn(c.key) : ''}</div><div class="dc-cartel">
      <p class="dc-sorte"><b>${esc(tr(sorte))}</b><span>${esc(droite || '')}</span></p>
      <h2 class="dc-titre">${titre}</h2>${corps || ''}${src ? `<p class="dc-src">${src}</p>` : ''}
      <div class="dc-acts">${bouton ? `<a class="btn primary" href="${href}">${esc(tr(bouton))}</a>` : ''}<span class="grow"></span>${part ? partager(part[0], part[1]) : ''}</div></div></article>`;
  }
  const ok = c => c && hasImg(c) && !isHidden(c);
  const urlCarte = c => location.origin + location.pathname + carteHref(c);

  // Vraies photos de cartes qui ont l'erreur (06/12/2026, Jérémie : « on a pas les photos des erreurs ? », puis « copie avec
  // sources » et « demander aux gens qui l'ont de nous l'envoyer ») :
  // 1) photos envoyées par les membres et publiées par l'équipe (outils/supabase/erreurs-photos.sql), avec leur pseudo, d'abord ;
  // 2) sinon, photos des guides d'erreurs de misprintjeff sur Elite Fourum (data/erreurs-photos.json, choisies et vérifiées à la
  //    main une par une le 06/12/2026), montrées depuis le serveur du forum avec l'auteur et le lien du guide. Retirées sur demande.
  let membres = null, membresPris = false;
  function lireMembres() {
    if (membresPris || typeof SUPA === 'undefined') return; membresPris = true;
    fetch(SUPA.url + '/rest/v1/rpc/ep_photos', { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ j: GAME }) })
      .then(r => r.ok ? r.json() : []).catch(() => []).then(l => { membres = {}; for (const x of (Array.isArray(l) ? l : [])) (membres[x.erreur] = membres[x.erreur] || []).push(x); if (Array.isArray(l) && l.length) bientot(); });
  }
  function vraiesPhotos(ie) {
    const P = data.photos; if (!P) lire('photos', 'data/erreurs-photos.json'); lireMembres();
    const m = ((membres && membres[ie]) || []).filter(x => /^[0-9a-f-]{36}\/e\d{1,4}-[a-z0-9]{6,24}\.jpg$/.test(x.chemin)).slice(0, 2)
      .map(x => ({ u: SUPA.url + '/storage/v1/object/public/erreurs/' + x.chemin, cred: F('Photo de {0}', x.pseudo || tr('un membre')) }));
    const f = P && P.e && P.e[ie], so = f && P.sources && P.sources[f.src];
    const fo = f && so ? f.ph.slice(0, 2).reverse().map(([ch]) => ({ u: P.base + ch, cred: '' })) : []; // le gros plan d'abord
    const L = (m.length ? m : fo);
    const credit = m.length ? esc(m[0].cred) : so ? `${esc(tr('Photos :'))} <a href="${esc(so.lien)}" target="_blank" rel="noopener">${esc(so.auteur)}, ${esc(so.site)} ↗</a>` : esc(tr('Pas encore de photo de cette erreur.'));
    const btn = `<button class="linkbtn dc-jai" data-so="photoerreur" data-e="${ie}" data-j="${esc(GAME)}">${esc(tr('J’ai cette erreur : envoyer ma photo'))}</button>`;
    return `<div class="dc-vraies">${L.length ? `<div class="dc-vph">${L.map(x => `<button class="dc-vimg" data-dc-ph="${esc(x.u)}" data-dc-cred="${esc(x.cred || (so ? so.auteur + ', ' + so.site : ''))}" aria-label="${esc(tr('Voir la photo'))}"><img src="${esc(x.u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>` : ''}
      <div class="dc-vtx"><span class="small">${credit}</span>${btn}</div></div>`;
  }

  const TITRE_ERR = {
    corrigee: ['{0} existe avec et sans erreur', '{0} : une version avec erreur, une sans', 'Il y a deux versions de {0}'],
    variante: ['{0} a une variante souvent prise pour une erreur', 'Erreur ou variante ? Le cas de {0}', '{0} : une variante à connaître'],
    encre: ['{0} a un défaut d’encre connu', 'Un défaut d’encre connu sur {0}', '{0} : un défaut d’encre à vérifier'] };
  // Erreur d'impression : seulement celles qui peuvent valoir plus (erreur corrigée, variante, défaut d'encre connu)
  function ficheErreur(k = 0) {
    if (UI !== 'fr' || typeof ERR_JEU !== 'function' || !ERR_JEU()) return '';
    const E = data.erreurs; if (!E) { lire('erreurs', 'data/erreurs.json'); return ''; }
    const bon = i => E.e[i] && ['corrigee', 'variante', 'encre'].includes(E.e[i][0]);
    const P = data.photos; if (!P) { lire('photos', 'data/erreurs-photos.json'); return ''; } lireMembres();
    const aPhoto = i => bon(i) && ((P.e && P.e[i]) || (membres && membres[i]));
    let l = Object.entries(E.cartes || {}).filter(([k, ix]) => ok(BYKEY.get(k)) && ix.some(bon));
    // 2 fiches sur 3 : une erreur dont on a une vraie photo (Jérémie veut voir l'erreur sur une vraie carte)
    const lp = l.filter(([, ix]) => ix.some(aPhoto)); if (lp.length && k % 3 !== 2) l = lp;
    l = prefere(l, k, x => BYKEY.get(x[0]));
    const t = tirer(l, 1 + 4 * k); if (!t) return '';
    const c = BYKEY.get(t[0]), ie = t[1].find(aPhoto) ?? t[1].find(bon), e = E.e[ie];
    const Z = data.zones; if (!Z) lire('zones', 'data/erreurs-zones.json');
    const so = (typeof ERR_SORTE !== 'undefined' && ERR_SORTE[e[0]]) || [e[0]];
    return fiche({ c, mur: Z && Z[ie] ? murCarte(c, Z[ie]) : null, sorte: 'Erreur d’impression', droite: setName(c.set), titre: esc(elide(F((l => l ? l[hache(cardName(c) + '|' + ie) % l.length] : '{0} : erreur connue')(TITRE_ERR[e[0]]), cardName(c)))),
      corps: `<p class="dc-p">${esc(e[3])}</p>${vraiesPhotos(ie)}`, src: esc(F('Source : {0}', (typeof ERR_SOURCES !== 'undefined' && (ERR_SOURCES[GAME] || ERR_SOURCES.pkm)) || 'Bulbapedia')),
      bouton: 'Vérifier la mienne', href: carteHref(c), part: [urlCarte(c), cardName(c)] });
  }
  /* Caméo : un ou plusieurs Pokémon dans l'illustration d'une carte, sans en être le sujet (liste de RotomAmiti, data/cameos.json).
     12/12/2026, Jérémie : « toujours la même phrase, ça se voit que c'est l'IA », « il se cache, mais en vrai il est au premier
     plan », « quand il y a plusieurs caméos, dire tous ceux qui se trouvent et demander si tu arrives à les voir », « reste appuyé
     pour zoomer ». On part donc de la carte (tous ses caméos), et la phrase change selon la note de la liste (silhouette, peluche,
     statue…). Sans note, on ne sait ni la taille ni la place du Pokémon : tournures neutres, jamais « se cache ». Rien de deviné. */
  let camInv = null;
  function camCartes(C) {
    if (camInv && camInv.src === C) return camInv.l;
    const m = new Map();
    for (const [dex, ks] of Object.entries(C.d || {})) for (const k of ks) { if (!camPos(k, dex) || (typeof camEvident === 'function' && camEvident(BYKEY.get(k), dex))) continue; if (!m.has(k)) m.set(k, []); const l = m.get(k); if (!l.some(x => x.dex === dex)) l.push({ dex, note: (C.notes || {})[k + '|' + dex] || '' }); }
    const l = [...m].map(([k, cs]) => [BYKEY.get(k), cs]).filter(([c]) => ok(c));
    camInv = { src: C, l }; return l;
  }
  // Note de la liste (en anglais) → tournure. Seulement les notes claires ; « Jumbo » parle du format de la carte, pas du Pokémon.
  const CAM_NOTES = [
    [/only partially visible/i, 'On n’aperçoit qu’une partie de {0}', 'en partie'],
    [/silhouette|shadow/i, 'La silhouette de {0} sur cette carte', 'en silhouette'],
    [/ditto'?s disguise/i, 'Métamorphe déguisé en {0}', 'Métamorphe déguisé'],
    [/plush/i, 'Une peluche {0} dans le décor', 'en peluche'],
    [/statue|carving/i, 'Une statue de {0} dans le décor', 'en statue'],
    [/figure/i, 'Une figurine {0} dans le décor', 'en figurine'],
    [/fossil/i, 'Le fossile de {0} dans l’illustration', 'en fossile'],
    [/picture|drawing|poster|painting|graffiti|stained glass/i, '{0} en image dans le décor', 'en image'],
    [/sign/i, '{0} sur une enseigne', 'sur une enseigne'],
    [/sweets|cake|candy/i, '{0} en friandise', 'en friandise'],
    [/costume/i, 'Un costume de {0}', 'en costume'],
    [/mask/i, 'Un masque de {0}', 'en masque'],
    [/clothing/i, '{0} sur un vêtement', 'sur un vêtement'],
  ];
  const camNote = n => n ? CAM_NOTES.find(([re]) => re.test(n)) : null;
  // 17/12/2026, Jérémie : « les phrases sont toujours les mêmes sur le feed » → plus de tournures, choisies par la carte
  const CAM_UN = ['{0} apparaît aussi sur cette carte', '{0} fait une apparition', '{0} s’invite sur cette carte', 'Tu avais remarqué {0} ?',
    'Tu as repéré {0} ?', 'Regarde bien : {0} est sur cette carte', 'Un invité sur cette carte : {0}', '{0} est dans l’illustration'];
  const CAM_AUTRES = [['On retrouve {0} sur une autre carte.', 'On retrouve {0} sur {1} autres cartes.'],
    ['{0} apparaît aussi sur une autre carte.', '{0} apparaît aussi sur {1} autres cartes.'],
    ['Ce n’est pas sa seule apparition : une autre carte le montre.', 'Ce n’est pas sa seule apparition : {1} autres cartes le montrent.']];
  // Plusieurs caméos (12/12/2026, Jérémie : « Arrives-tu à voir X, Y et Z ? », « Tu les vois tous ? Il y a : ») : [titre, phrase avant les noms]
  const CAM_PLUS = [['Tu arrives à tous les voir ?', 'Dans l’illustration de {1} :'], ['Tu les vois tous ?', 'Il y a :'],
    ['{0} Pokémon à retrouver sur cette carte', 'Dans l’illustration de {1} :'], ['Tu les as tous repérés ?', 'Il y a :']];
  const liste = l => { try { return new Intl.ListFormat(LOCALE, { type: 'conjunction' }).format(l); } catch (e) { return l.join(', '); } };
  // « une partie de Amonistar » → « une partie d’Amonistar » (élision devant une voyelle, en français seulement)
  const elide = t => UI === 'fr' ? t.replace(/\b([dD])e ([AEIOUYÉÈÊÂÎÔ])/g, '$1’$2') : t;
  // mélangé à la fin : sans ça, h % 3 ne dépendait que de la somme des lettres et tombait souvent pareil (17/12/2026)
  const hache = t => { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };
  /* 17/12/2026, Jérémie sur l'Aquali-ex d'Évolutions Prismatiques : « je vois même pas où il est ». La liste ne donne pas la place
     du Pokémon dans l'illustration : tant qu'on ne peut pas la montrer, pas de fiche Caméo dans le feed (recherche et quiz gardent les caméos). */
  // Place de chaque caméo (data/cameos-pos.json) : repérée le 17/12/2026 sur l'image de la carte, puis revérifiée sur un
  // gros plan ; seuls les caméos vus les deux fois y sont. Le feed ne montre que ceux-là, avec un cadre et la loupe.
  const camPos = (k, dex) => { const p = data.pos && data.pos.p && data.pos.p[k]; return p && p[dex] || null; };
  function ficheCameo(k = 0) {
    if (!PKM) return '';
    const C = data.cameos; if (!C) { lire('cameos', 'data/cameos.json'); return ''; }
    if (!data.pos) { lire('pos', 'data/cameos-pos.json'); return ''; }
    // Une fiche sur trois : une carte à plusieurs caméos ; les autres, un seul caméo
    let l = camCartes(C); const lm = l.filter(x => x[1].length > 1), l1 = l.filter(x => x[1].length === 1);
    l = k % 3 === 1 && lm.length ? lm : l1.length ? l1 : l;
    const t = tirer(prefere(l, k, x => x[0]), 2 + 4 * k); if (!t) return '';
    const [c, cs0] = t, cs = cs0.map(x => ({ ...x, nom: (speciesName(+x.dex) || speciesName(x.dex) || '').replace(/[- ](ex|gx|v|vmax|vstar)$/i, '') })).filter(x => x.nom); // « Terapagos-ex », « Zéroïd GX » dans la table des espèces
    if (!cs.length) return '';
    const h = hache(c.key), src = `${esc(tr('Source :'))} <a href="${esc(C.url || '')}" target="_blank" rel="noopener">${esc(tr('liste des caméos de RotomAmiti'))}</a>`;
    // La pastille « Reste appuyé pour zoomer » reste là tant que la personne n'a jamais zoomé (12/12/2026, Jérémie : « faut faire comprendre qu'ils peuvent zoomer »)
    const mur = murCarte(c, cs.map(x => camPos(c.key, x.dex)));
    if (cs.length === 1) {
      const x = cs[0], n = camNote(x.note), autres = (C.d[x.dex] || []).filter(kk => kk !== c.key && ok(BYKEY.get(kk))).length;
      const titre = F(n ? n[1] : CAM_UN[h % CAM_UN.length], x.nom);
      return fiche({ c, mur, sorte: 'Caméo', droite: setName(c.set), titre: esc(elide(titre)),
        corps: autres ? `<p class="dc-p">${esc(elide(F(CAM_AUTRES[(h >>> 4) % CAM_AUTRES.length][autres > 1 ? 1 : 0], x.nom, autres)))}</p>` : '',
        src, bouton: autres ? 'Voir les cartes' : '', href: '#/recherche?cameo=' + encodeURIComponent(x.dex), part: [urlCarte(c), cardName(c)] });
    }
    // Plusieurs caméos : on les nomme tous, et on demande si on arrive à tous les voir
    const MAX = 12, puce = x => { const n = camNote(x.note); return `<a class="dc-cam" href="#/recherche?cameo=${encodeURIComponent(x.dex)}">${esc(x.nom)}${n ? ` <small>${esc(tr(n[2]))}</small>` : ''}</a>`; };
    const reste = cs.length - MAX;
    const puces = `<div class="dc-cams">${cs.slice(0, MAX).map(puce).join('')}${reste > 0 ? `<button class="dc-cam dc-cam-plus" data-dc="camplus">+${reste}</button><span class="dc-cam-suite" hidden>${cs.slice(MAX).map(puce).join('')}</span>` : ''}</div>`;
    // La carte qui en a le plus dans CallIt! (selon la liste, sur les cartes que nous avons) : on le dit, c'est vrai et vérifiable
    const record = cs.length >= 6 && !camCartes(C).some(x => x[1].length > cs0.length);
    const v = h % (cs.length <= 4 ? CAM_PLUS.length + 1 : CAM_PLUS.length);
    let titre, avant;
    if (record) { titre = F('{0} Pokémon sur une seule carte : tu les vois tous ?', cs.length); avant = F('Aucune autre carte de CallIt! n’en a autant. Il y a :'); }
    else if (v === CAM_PLUS.length) { titre = F('Arrives-tu à voir {0} ?', liste(cs.map(x => x.nom))); avant = F('Ils sont tous dans l’illustration de {0}.', cardName(c)); }
    else { titre = F(CAM_PLUS[v][0], cs.length); avant = F(CAM_PLUS[v][1], cs.length, cardName(c)); }
    return fiche({ c, mur, sorte: 'Caméos', droite: setName(c.set), titre: esc(elide(titre)),
      corps: `<p class="dc-p">${esc(elide(avant))}</p>${v === CAM_PLUS.length && !record ? '' : puces}`,
      src, bouton: '', href: '', part: [urlCarte(c), cardName(c)] });
  }
  // Illustrateur : un artiste (ceux que je suis d'abord), sa carte la plus chère, ses comptes officiels vérifiés
  function ficheArtiste(k = 0) {
    if (typeof topArtists !== 'function' || !DB.ills) return '';
    const A = data.artistes; if (!A) { lire('artistes', 'data/artistes.json'); return ''; }
    const arts = topArtists(); if (!arts.length) return '';
    const suivis = arts.filter(a => suivisDe().includes(a.name));
    const a = tirer(suivis.length > k ? suivis : arts, 3 + 4 * k);
    const c = CARDS.filter(x => x.i === a.i && ok(x)).sort((x, y) => (price(y) || 0) - (price(x) || 0))[(jour() + hache(a.name)) % 3];
    if (!c) return '';
    const liens = A[a.name] || {}, noms = { site: tr('Son site'), x: 'X', instagram: 'Instagram', bluesky: 'Bluesky', pixiv: 'pixiv' };
    const ln = Object.keys(noms).filter(k => liens[k]).map(k => `<a href="${esc(liens[k])}" target="_blank" rel="noopener">${esc(noms[k])}</a>`).join('');
    const n = CARDS.filter(x => x.i === a.i).length, r = (jour() + hache(a.name)) % 3, v = hache(c.key);
    const ART_T = ['{0} a dessiné cette carte', 'Illustration signée {0}', 'Une carte de {0}', 'Le trait de {0}'];
    const ART_P = [['{0} cartes à son nom dans CallIt!.'], ['On compte {0} cartes de {1} dans CallIt!.'],
      [['C’est sa carte la mieux cotée en ce moment.', 'C’est sa 2e carte la mieux cotée en ce moment.', 'C’est sa 3e carte la mieux cotée en ce moment.'][r], '{0} cartes à son nom dans CallIt!.']];
    return `<article class="dc-fi"><div class="dc-murw so-scene dc-scene"><div class="aa-bg" aria-hidden="true"></div>${murCarte(c)}${heartBtn(c.key)}</div><div class="dc-cartel">
      <p class="dc-sorte"><b>${esc(tr('Illustrateur'))}</b><span>${esc(setName(c.set))}</span></p>
      <h2 class="dc-titre">${esc(elide(F(ART_T[v % ART_T.length], a.name)))}</h2>
      <p class="dc-p">${esc(elide(ART_P[(v >>> 3) % 3 === 2 && !(price(c) > 0) ? 0 : (v >>> 3) % 3].map(t => F(t, n.toLocaleString(LOCALE), a.name)).join(' ')))}</p>
      ${ln ? `<div class="dc-liens">${ln}</div><p class="dc-src">${esc(tr('Comptes officiels vérifiés à la main'))}</p>` : ''}
      <div class="dc-acts">${followBtn(a.name)}<a class="btn" href="${artistHref(a.name)}">${esc(tr('Ses cartes'))}</a><span class="grow"></span>${partager(urlCarte(c), cardName(c))}</div></div></article>`;
  }
  // Prochaine sortie du jeu choisi (Europe d'abord) : le mur montre la date, pas d'image inventée
  function ficheSortie(k = 0) {
    const D = data.sorties; if (!D) { lire('sorties', 'data/sorties.json'); return ''; }
    const auj = new Date().toISOString().slice(0, 10);
    const l = (D.sorties || []).filter(s => (s.jeu || 'pkm') === GAME && s.d >= auj.slice(0, s.d.length)).sort((a, b) => (a.zone === 'int' ? 0 : 1) - (b.zone === 'int' ? 0 : 1) || a.d.localeCompare(b.d));
    const s = l[k]; if (!s) return '';
    const d = new Date(s.d + (s.d.length === 7 ? '-01' : '') + 'T12:00:00');
    const mois = d.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
    const nom = (s.n && (s.n[UI] || s.n.en || Object.values(s.n)[0])) || '';
    const src = (s.src || [])[0];
    // Photos des produits (06/12/2026, Jérémie : « on pourrait pas mettre l'ETB ? ») : outils/sorties_images.py, catalogue TCGplayer
    const SI = data.sortiesImg; if (!SI) lire('sortiesImg', 'data/sorties-images.json');
    const ph = SI && SI[s.id], quandTxt = s.d.length > 7 ? d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : mois;
    // Vraie boîte en 3D quand la photo s'y prête (06/12/2026, « pas vraiment de profondeur ») : 6 faces, avant et côté tirés de la photo
    const B = ph && ph.boite, bx = B ? (() => { const H = 176, W = Math.round(H * B.ra), D = Math.round(H * B.rc);
      const f = (cl, st, inner) => `<i class="dc-bf ${cl}" style="${st}">${inner || ''}</i>`;
      return `<span class="dc-boite" style="--w:${W}px;--h:${H}px;--d:${D}px;--dessus:${esc(B.dessus || '#333')}">` +
        f('av', `background-image:url('${esc(surSite(B.av))}')`) + f('ar', `background-image:url('${esc(surSite(B.av))}')`) +
        f('dr', `background-image:url('${esc(surSite(B.co))}')`) + f('ga', `background-image:url('${esc(surSite(B.co))}')`) + f('de', '') + f('so', '') +
        // photo témoin : si la face ne se charge pas, la boîte vide est retirée (repli : la date seule sur la nébuleuse)
        `<img class="dc-temoin" src="${esc(surSite(B.av))}" alt="" aria-hidden="true"></span>`; })() : '';
    const mur = B ? `<a class="dc-mur dc-prod" href="#/sorties"><span class="so-tilt obj b3d">${bx}</span><span class="dc-quand">${esc(quandTxt)}</span></a>`
      : ph && ph.hero ? `<a class="dc-mur dc-prod" href="#/sorties"><span class="so-tilt obj"><img src="${esc(surSite(ph.hero))}" alt="" draggable="false"></span><span class="dc-quand">${esc(quandTxt)}</span></a>`
      : `<a class="dc-mur dc-date" href="#/sorties">${s.d.length > 7 ? `<b>${d.getDate()}</b>` : ''}<span>${esc(mois)}</span></a>`;
    const vign = n => ph && ph.p && ph.p[n] ? `<img class="dc-prod-i" src="${esc(surSite(ph.p[n]))}" alt="" loading="lazy">${typeof SEAL_ICON === 'function' ? `<span class="dc-prod-r">${SEAL_ICON(sorteProduit(n), 20)}</span>` : ''}` : (typeof SEAL_ICON === 'function' ? SEAL_ICON(sorteProduit(n), 20) : '');
    return fiche({ mur, sorte: 'Sortie', droite: (GAMES[GAME] ? GAMES[GAME].name : '') + ', ' + tr(s.zone === 'jp' ? 'Japon' : 'Europe'), titre: esc(nom),
      corps: (s.info && UI === 'fr' ? `<p class="dc-p">${esc(s.info)}</p>` : '') + ((s.p || []).length ? `<ul class="dc-prods">${s.p.map(([n, q]) => `<li>${vign(n)}<span>${esc(tr(n))}${q ? ` <small>× ${q}</small>` : ''}</span></li>`).join('')}</ul>` : ''), src: src ? `${esc(tr('Source :'))} <a href="${esc(src.u)}" target="_blank" rel="noopener">${esc(src.t)}</a>` : '',
      bouton: 'Me prévenir', href: '#/sorties', part: [location.origin + location.pathname + '#/sorties', nom] });
  }

  // Cartes qui se suivent (ensembles.js, 15/12/2026) : un groupe officiel posé comme sur une page de classeur
  function ficheEnsemble(k = 0) {
    const E = window.CallItEnsembles; if (!E) return '';
    const f = E.fiche(k, bientot); if (!f) return '';
    const { c, mur, n, a, g, sets } = f;
    const p = a ? F('Tu en as {0} sur {1}.', a, n) : tr((g.t === 'h' ? ['Posées dans cet ordre, elles racontent une histoire.', 'Dans l’ordre, chaque carte raconte la suite.']
      : ['Posées dans cet ordre, leurs dessins se raccordent.', 'Côte à côte, leurs dessins n’en font qu’un.'])[(hache(c.key) >>> 5) % 2]);
    return fiche({ c: null, mur, sorte: g.t === 'h' ? 'Une histoire' : 'Ces cartes se suivent', droite: sets.length === 1 ? setName(sets[0]) : F('{0} sets', sets.length),
      titre: esc(F((g.t === 'h' ? ['Ces {0} cartes racontent une histoire', 'Une histoire en {0} cartes', 'Lis ces {0} cartes dans l’ordre']
        : ['Ces {0} cartes se suivent', 'Ces {0} cartes forment un seul dessin', 'Mets ces {0} cartes côte à côte'])[hache(c.key) % 3], n)),
      corps: `<p class="dc-p">${esc(p)}${g.a ? ' ' + esc(F('Illustrées par {0}.', g.a)) : ''}</p>`,
      src: `${esc(tr('Source :'))} <a href="https://bulbapedia.bulbagarden.net/wiki/${g.t === 'h' ? 'Narrative_illustration' : 'Combined_illustration'}" target="_blank" rel="noopener">Bulbapedia</a>`,
      bouton: 'Voir les cartes', href: '#/carte/' + encodeURIComponent(c.key), part: [urlCarte(c), F('Ces {0} cartes se suivent', n)] });
  }

  const FICHES = { erreur: ficheErreur, cameo: ficheCameo, artiste: ficheArtiste, sortie: ficheSortie, ensemble: ficheEnsemble };
  // opts.ordre(k) (fil « Pour toi » de social.js) : les sortes de la page k dans l'ordre des goûts ; « sorte+ » = une 2e fiche
  // de cette sorte, tirée plus loin. Chaque fiche porte sa sorte (data-sorte) pour apprendre ce qu'on regarde.
  function html(redraw, opts) {
    redessiner = redraw || redessiner;
    if (opts && opts.ordre) {
      const vus = new Set(), fiches = [];
      for (let k = 0; k < pages; k++) for (const so of opts.ordre(k)) {
        const s = so.replace('+', ''), h = FICHES[s] && FICHES[s](so.endsWith('+') ? k + 20 : k); if (!h) continue;
        const cle = h.slice(0, 400); if (vus.has(cle)) continue; vus.add(cle);
        fiches.push(h.replace('<article class="dc-fi"', `<article class="dc-fi" data-sorte="${s}" data-dcid="${s}${fiches.length}"`));
      }
      setTimeout(suivre, 0);
      return `<div class="dc">${fiches.length ? avecEbay(fiches) : ''}${!fiches.length ? `<div class="so-vide small">${tr('Chargement…')}</div>` : ''}${fiches.length && pages < 40 ? '<div class="dc-encore" aria-hidden="true"></div>' : ''}</div>`;
    }
    // Défilement sans fin (06/12/2026, Jérémie : « il regénère d'autres news et anecdotes ? ») : arrivé en bas, une page de plus,
    // tirée autrement (autre erreur, autre caméo, autre illustrateur, sortie suivante) ; les doublons du jour sont écartés
    const vus = new Set(), fiches = [];
    for (let k = 0; k < pages; k++) {
      const pg = [ficheErreur(k), ficheCameo(k), ficheArtiste(k), ficheSortie(k), k % 2 ? '' : ficheEnsemble(k / 2)].filter(Boolean);
      for (const h of (k % 2 ? pg.reverse() : pg)) { const cle = h.slice(0, 400); if (!vus.has(cle)) { vus.add(cle); fiches.push(h); } }
    }
    setTimeout(suivre, 0);
    const att = !fiches.length ? `<div class="so-vide small">${tr('Chargement…')}</div>` : '';
    return `<div class="dc">${avecEbay(fiches)}${att}${fiches.length && pages < 40 ? '<div class="dc-encore" aria-hidden="true"></div>' : ''}</div>`;
  }

  // « +N » des caméos : le reste de la liste
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-dc="camplus"]'); if (!b) return;
    e.preventDefault(); const s = b.nextElementSibling; if (s) { s.hidden = false; s.replaceWith(...s.childNodes); } b.remove();
  });

  /* Loupe au doigt (12/12/2026, Jérémie : « reste appuyé sur l'image pour zoomer ») : un appui long sur la carte d'une fiche
     ouvre une loupe ronde qui suit le doigt (au-dessus du doigt au téléphone, sous la souris à l'ordinateur). Pendant ce
     temps, la carte ne penche plus et la page ne défile plus ; en lâchant, la loupe disparaît et la fiche ne s'ouvre pas. */
  const LZ = 3, LT = 360;
  let lp = null;
  // Après le premier zoom, la pastille s'en va partout (une fois le doigt levé, pour que la carte ne bouge pas sous le doigt)
  const sansPastille = () => document.querySelectorAll('.dc-mur-tip').forEach(m => { m.classList.remove('dc-mur-tip'); const t = m.querySelector('.dc-ztip'); if (t) t.remove(); });
  const lpFin = () => { if (!lp) return; clearTimeout(lp.t); if (lp.el) { setTimeout(sansPastille, 250); lp.el.remove(); lp.mur.classList.remove('dc-loupant'); lp.mur._glisse = true; const m = lp.mur; setTimeout(() => { m._glisse = false; }, 80); } lp = null; };
  function lpPlace(x, y) {
    if (!lp.img.isConnected) { lpFin(); return; } // le fil s'est redessiné entre-temps
    const r = lp.img.getBoundingClientRect(), D = lp.el.offsetWidth;
    const cx = Math.max(r.left, Math.min(r.right, x)), cy = Math.max(r.top, Math.min(r.bottom, y));
    let top = y - D / 2 - (lp.tactile ? D * .75 : 0); if (top < 8) top = y + D * .3; // trop haut : sous le doigt
    lp.el.style.left = Math.max(4, Math.min(innerWidth - D - 4, x - D / 2)) + 'px'; lp.el.style.top = top + 'px';
    lp.el.style.backgroundSize = (r.width * LZ) + 'px ' + (r.height * LZ) + 'px';
    lp.el.style.backgroundPosition = (D / 2 - (cx - r.left) * LZ) + 'px ' + (D / 2 - (cy - r.top) * LZ) + 'px';
  }
  window.addEventListener('pointerdown', e => {
    const mur = e.target.closest && e.target.closest('.dc-scene .dc-mur'); const img = mur && mur.querySelector('.cimg img');
    if (!img || (e.pointerType === 'mouse' && e.button)) return;
    lpFin(); lp = { mur, img, x: e.clientX, y: e.clientY, tactile: e.pointerType !== 'mouse' };
    lp.t = setTimeout(() => {
      if (!lp || lp.el || !img.isConnected) return;
      const el = document.createElement('div'); el.className = 'dc-lens'; el.setAttribute('aria-hidden', 'true');
      el.style.backgroundImage = `url("${(img.currentSrc || img.src).replace(/"/g, '%22')}")`;
      document.body.appendChild(el); lp.el = el; mur.classList.add('dc-loupant');
      mur.querySelectorAll('.so-tilt').forEach(t => { t.style.transform = ''; });
      lpPlace(lp.x, lp.y);
      if (!load('loupeVue', false)) save('loupeVue', true);
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (er) { /* rien */ }
    }, LT);
  }, true);
  window.addEventListener('pointermove', e => {
    if (!lp) return;
    if (!lp.el) { if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) { clearTimeout(lp.t); lp = null; } return; }
    e.stopImmediatePropagation(); lp.x = e.clientX; lp.y = e.clientY; lpPlace(lp.x, lp.y);
  }, true);
  window.addEventListener('pointerup', lpFin, true); window.addEventListener('pointercancel', lpFin, true);
  document.addEventListener('touchmove', e => { if (lp && lp.el) e.preventDefault(); }, { passive: false });
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.dc-scene .dc-mur')) e.preventDefault(); });
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.dc-scene .dc-mur')) e.preventDefault(); });

  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-dc="partager"]'); if (!b) return;
    e.preventDefault();
    const url = b.dataset.u, t = b.dataset.t + ' · CallIt!';
    try { if (navigator.share) { await navigator.share({ title: t, url }); return; } } catch (er) { return; }
    try { await navigator.clipboard.writeText(url); toast(tr('Lien copié')); } catch (er) { /* rien */ }
  });

  // Photo d'erreur en grand (toucher pour fermer)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-dc-ph]'); if (!b) return;
    e.preventDefault();
    const d = document.createElement('dialog'); d.className = 'dc-lb';
    d.innerHTML = `<img src="${esc(b.dataset.dcPh)}" alt="" referrerpolicy="no-referrer">${b.dataset.dcCred ? `<p class="small">${esc(b.dataset.dcCred)}</p>` : ''}`;
    document.body.appendChild(d); d.addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove()); d.showModal();
  });

  // Photo de produit qui ne se charge pas : jamais d'image cassée. Vignette → le pictogramme du produit ;
  // grande photo ou boîte 3D → la date seule sur la nébuleuse ; étagère des Sorties → le nom seul.
  document.addEventListener('error', e => {
    const im = e.target; if (!im || im.tagName !== 'IMG') return;
    if (im.classList.contains('dc-prod-i')) im.closest('li').classList.add('ko');
    else if (im.classList.contains('dc-temoin') || im.closest('.dc-prod .so-tilt')) { const m = im.closest('.dc-mur'); if (m) m.classList.add('ko'); }
    else if (im.closest('.so-prod')) im.classList.add('ko');
  }, true);

  window.CallItDecouvrir = { html };
})();
