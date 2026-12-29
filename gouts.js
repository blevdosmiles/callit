/* CallIt! · Le style de la personne (28/12/2026, idée de Jérémie) : un petit test, un avis sur 15 cartes (pas pour moi, j'aime bien, j'adore), puis des cartes dans son style.
   - data/styles.json : le style de chaque illustration, relevé à l'œil. Une lettre pour le style principal, parfois une deuxième.
   - Une seule carte ne juge pas un style : il faut 3 cartes différentes. Le test montre donc 10 cartes variées, puis 5 autres pour vérifier ce qui a plu.
   - Un style surtout présent dans la collection et les envies remonte un peu.
   - Les notes restent sur l'appareil. Pokémon seulement.
   - #/style/sombre, #/style/pastel… : toutes les cartes d'un style. La fiche d'une carte y mène (onglet Infos), avec un crayon pour proposer
     un autre style ; la proposition part dans « retours », data/styles.json est corrigé à la main ensuite. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const NOMS = { S: 'Sombre', D: 'Très détaillé', G: 'Graphique', P: 'Pastel', M: 'Mignon', E: 'Explosif', N: 'Manga', B: 'Paysage', R: 'Réaliste', H: 'Cartoon', F: 'Fait main', L: 'Flashy',
    A: 'Aquarelle', C: 'BD rétro', U: 'Street art', V: 'Vitrail', O: 'Cosy', X: 'Néon', Z: 'Épuré', W: 'Œuvre d’art' }; // W : reprend une œuvre connue (Hokusai, Hiroshige, Van Gogh, Munch…)
  // Les 10 premières cartes du test : à elles toutes, une fois chacun des 20 styles
  const TEST = ['en:sv02:203', 'en:sv10.5b:151', 'en:me02.5:284', 'en:sv03:202', 'en:sv06:186', 'en:sv03.5:201', 'en:sv09:187', 'en:sv10:203', 'en:sv04:254', 'en:sv05:166'];
  const AIME = 7, DEBUT = 15, SERIE = 10, SUR = 3; // SUR : le nombre de cartes notées à partir duquel un style est retenu
  const AVIS = [[2, 'Pas pour moi'], [7, 'J’aime bien'], [10, 'J’adore']]; // ce que chaque réponse vaut sur 10
  const nom = k => tr(NOMS[k]);
  const slug = k => NOMS[k].toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-');
  const lien = k => `<a href="#/style/${slug(k)}">${esc(nom(k))}</a>`;
  const liens = codes => [...codes].map(lien).join(', ');

  let notes = load('style', {}); if (!notes || typeof notes !== 'object' || Array.isArray(notes)) notes = {};
  let DATA = null, attente = null, serie = null, total = 0, pose = false;
  const charge = () => attente || (attente = fetch('data/styles.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    if (!d || !d.cartes) { attente = null; return; } // sans réseau : on réessaiera à la prochaine ouverture
    DATA = d;
    document.querySelectorAll('[data-gou-f]').forEach(e => { const c = BYKEY.get(e.dataset.gouF), h = c && ligne(c); if (h) { e.innerHTML = h; e.hidden = false; } });
    if (PKM && (['style', 'illustrateur'].includes(app.dataset.r) || document.querySelector('.gou-att'))) render(true);
  }));
  // La fiche d'un illustrateur attend son style (25 Ko) : arrivé après, il ajoutait une ligne sous le nom et tout descendait de 21 px (29/12/2026)
  if (typeof BESOINS !== 'undefined') BESOINS.push(h => PKM && !DATA && /^#\/illustrateur\//.test(h) && charge());

  const testFait = () => Object.keys(notes).length >= DEBUT;
  const codes = k => (DATA && DATA.cartes[k]) || '';

  // Ce que la personne possède ou cherche déjà : de 0 à 1 pour un style bien plus présent chez elle que dans l'ensemble des cartes
  function penchants() {
    const m = {}, tout = {}; let n = 0, N = 0;
    for (const k of new Set([...collection, ...wish.items].map(x => x.key))) if (codes(k)) { m[codes(k)[0]] = (m[codes(k)[0]] || 0) + 1; n++; }
    if (n < 5) return {};
    for (const c of Object.values(DATA.cartes)) { tout[c[0]] = (tout[c[0]] || 0) + 1; N++; }
    for (const s in m) m[s] = Math.min(1, Math.max(0, m[s] / n / (tout[s] / N) - 1));
    return m;
  }
  // Pour chaque style : les cartes vues (c), celles notées 7 ou plus (l), la moyenne (n) où le style principal compte double, et un score prudent (v)
  // qui reste proche des notes habituelles de la personne tant que peu de cartes ont été vues
  function gouts() {
    const m = {}, l = Object.entries(notes), moy = l.reduce((a, x) => a + x[1], 0) / (l.length || 1), pen = penchants();
    for (const [k, n] of l) [...codes(k)].forEach((s, i) => { const p = i ? .5 : 1, g = m[s] || (m[s] = { s, t: 0, p: 0, c: 0, l: 0 }); g.t += n * p; g.p += p; g.c++; if (n >= AIME) g.l++; });
    return Object.values(m).map(g => ({ s: g.s, p: g.p, c: g.c, l: g.l, n: g.t / g.p, v: (g.t + moy) / (g.p + 1) + (pen[g.s] || 0) })).sort((a, b) => b.v - a.v || b.p - a.p);
  }
  const plait = x => Math.round(x.n) >= AIME;
  const aimes = g => g.filter(x => plait(x) && x.c >= SUR);
  function titre(g) {
    const a = aimes(g).slice(0, 2).map(x => nom(x.s));
    return !a.length ? tr('Ton style se cherche encore') : a.length === 1 ? a[0] : F('{0} et {1}', a[0], UI === 'de' && /^(Landschaft|Manga|Aquarell|Retro-Comic|Street-Art|Buntglas|Neon|Kunstwerk|Cartoon)$/.test(a[1]) ? a[1] : a[1].replace(/^\p{Lu}(?!\p{Lu})/u, x => x.toLowerCase()));
  }

  // Un petit hasard qui change chaque jour, le même toute la journée
  const hasard = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) ^ h) >>> 0) / 4294967296; };
  const jour = () => Math.floor(Date.now() / 864e5);

  // Les cartes à découvrir : dans les styles aimés, pas encore dans la collection ni notées, une par illustrateur
  function idees(n, st) { // st : seulement les cartes de ce style
    const g = gouts(), v = new Map(g.map(x => [x.s, x.v])), surs = aimes(g), ok = new Set(st ? [st] : (surs.length ? surs : g.slice(0, 2)).map(x => x.s));
    const mine = new Set(collection.map(it => it.key)), pref = new Set((load('favs', {}).pkm || []).filter(f => f && f.t === 'dex').map(f => String(f.v)));
    const l = [];
    for (const [k, c] of Object.entries(DATA.cartes)) {
      if (!ok.has(c[0]) || notes[k] || mine.has(k)) continue;
      const x = BYKEY.get(k); if (!x || !hasImg(x) || isHidden(x)) continue;
      let p = 0; [...c].forEach((s, i) => { p += ((v.has(s) ? v.get(s) : 5) - 5) * (i ? 1 : 2); });
      if (pref.has(String(x.dex))) p += 2;
      if (isFollowed(ill(x) || '')) p += 2;
      l.push([p + hasard(k + jour()) * 5, x]);
    }
    l.sort((a, b) => b[0] - a[0]);
    const vus = new Set(), out = [];
    for (const [, x] of l) { const a = ill(x); if (!vus.has(a)) { vus.add(a); out.push(x); if (out.length === n) break; } }
    return out;
  }

  // La prochaine carte à noter : vérifier un style qui a plu, avec un autre Pokémon et un autre illustrateur, ou faire voir un style peu vu
  function suivante(verifier) {
    const g = gouts(), vues = [...new Set([...Object.keys(notes), ...serie])], arts = new Set(), pok = new Set(), poids = {};
    vues.forEach(k => { const c = BYKEY.get(k); if (c) { arts.add(ill(c)); pok.add(c.dex); } [...codes(k)].forEach((s, i) => { poids[s] = (poids[s] || 0) + (i ? 1 : 2); }); });
    const doute = g.filter(x => x.c < SUR && plait(x)).map(x => x.s), rares = Object.keys(NOMS).sort((a, b) => (poids[a] || 0) - (poids[b] || 0));
    const libres = Object.keys(DATA.cartes).filter(k => { const c = !vues.includes(k) && BYKEY.get(k); return c && hasImg(c) && !isHidden(c); }).map(k => [k, Math.random() + (doute.includes(codes(k)[1]) ? 1 : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    for (const s of [...(verifier ? doute : []), ...rares]) {
      const l = libres.filter(k => codes(k)[0] === s), neuf = l.find(k => { const c = BYKEY.get(k); return !arts.has(ill(c)) && !pok.has(c.dex); });
      if (l.length) return neuf || l[0];
    }
    return null;
  }
  // La carte d'après est choisie pendant qu'on regarde celle-ci : son image a le temps d'arriver
  function prepare() {
    if (!serie) { const test = !testFait(); serie = test ? [...new Set([...Object.keys(notes), ...TEST.filter(k => BYKEY.has(k))])] : []; total = test ? DEBUT : SERIE; }
    let i = serie.findIndex(k => !notes[k]); if (i < 0) i = serie.length;
    while (serie.length < Math.min(total, i + 2)) { const k = suivante(total === DEBUT || serie.length % 2 === 0); if (!k) { total = serie.length; break; } serie.push(k); }
    return i < total ? i : -1;
  }

  const tuiles = l => l.map(c => `<a class="gou-t" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c)}<span>${esc(cardName(c))}</span><b class="num">${price(c) ? eurC(price(c)) : ''}</b></a>`).join('');

  /* ---------- Accueil ---------- */
  function bloc() {
    if (!PKM) return '';
    if (!testFait()) {
      const cs = [1, 4, 3, 2, 0].map(i => BYKEY.get(TEST[i])).filter(Boolean); if (cs.length < 5) return '';
      const debut = Object.keys(notes).length;
      return `<div class="panel gou-b"><div class="gou-x"><h2 class="h2">${esc(tr('Quel est ton style ?')).replace(/ \?/, '&nbsp;?')}</h2><p>${esc(tr('15 cartes pour le découvrir.'))}</p><a class="btn primary" href="#/style/test">${esc(tr(debut ? 'Continuer le test' : 'Faire le test'))}</a></div>
      <a class="gou-ev" href="#/style/test" tabindex="-1" aria-hidden="true">${cs.map(c => cimg(c)).join('')}</a></div>`;
    }
    if (!DATA) { charge(); return '<div class="panel gou-b gou-att"></div>'; }
    return `<div class="panel gou-b"><div class="gou-x"><h2 class="h2">${esc(tr('Dans ton style'))}</h2><p><a href="#/style">${esc(titre(gouts()))}</a></p><a class="btn" href="#/style/test">${esc(tr('Affiner mon style'))}</a></div><div class="gou-l">${tuiles(idees(8))}</div></div>`;
  }

  /* ---------- Écrans #/style (résultat) et #/style/test ---------- */
  const haut = t => `<div class="top top-start">${backBtn()}<h1 class="title">${esc(tr(t))}</h1></div>`;
  function vue(sous) {
    if (!PKM) return `${haut('Ton style')}${impasse('Le test de style existe pour Pokémon.', [['#/', 'Accueil']])}${tabs('')}`;
    if (!DATA) { charge(); return `${haut('Ton style')}<div class="pad gou-p"></div>${tabs('')}`; }
    const st = Object.keys(NOMS).find(k => slug(k) === sous);
    return st ? vueStyle(st) : sous === 'test' || !testFait() ? vueTest() : vueResultat();
  }

  // Toutes les cartes d'un style ; la rangée du haut passe d'un style à l'autre
  const PAR = 48, TRIS = [['prix-', 'Prix décroissant'], ['prix+', 'Prix croissant'], ['recent', 'Plus récentes'], ['ancien', 'Plus anciennes'], ['artiste', 'Illustrateur']];
  const TRI = { 'prix-': (a, b) => (price(b) || 0) - (price(a) || 0), 'prix+': (a, b) => (price(a) || 1e9) - (price(b) || 1e9),
    recent: (a, b) => (b.set.date || '').localeCompare(a.set.date || ''), ancien: (a, b) => (a.set.date || '9').localeCompare(b.set.date || '9'),
    artiste: (a, b) => (ill(a) || '~').localeCompare(ill(b) || '~') || (b.set.date || '').localeCompare(a.set.date || '') };
  let tri = 'prix-', montre = PAR, ouvert = '';
  function vueStyle(st) {
    if (ouvert !== st) { ouvert = st; montre = PAR; }
    const l = Object.keys(DATA.cartes).filter(k => codes(k).includes(st)).map(k => BYKEY.get(k)).filter(c => c && !isHidden(c)).sort(TRI[tri]);
    window.CallItListe = { page: location.hash, cles: () => l.map(c => c.key) }; // d'une carte à la suivante (carte-suivante.js)
    setTimeout(() => { const n = app.querySelector('.gou-st'), a = n && n.querySelector('.on'); if (a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; });
    return `<div class="top top-start">${backBtn()}<h1 class="title">${esc(nom(st))}</h1></div>
    <nav class="pad chips scroll gou-st" aria-label="${esc(tr('Styles'))}">${Object.keys(NOMS).sort((a, b) => nom(a).localeCompare(nom(b), UI)).map(k => `<a class="chip${k === st ? ' on' : ''}" href="#/style/${slug(k)}"${k === st ? ' aria-current="page"' : ''}>${esc(nom(k))}</a>`).join('')}</nav>
    <div class="pad gou-tr"><span>${esc(F(l.length > 1 ? '{0} cartes' : '{0} carte', l.length))}</span><select data-gou-tri aria-label="${esc(tr('Trier'))}">${TRIS.map(([k, x]) => `<option value="${k}"${k === tri ? ' selected' : ''}>${esc(tr(x))}</option>`).join('')}</select></div>
    <div class="grid">${l.slice(0, montre).map(c => tile(c, { meta: (tri === 'artiste' ? ill(c) || '' : setName(c.set)) + ' · ' + (price(c) ? eurC(price(c)) : year(c.set)) })).join('')}</div>
    ${l.length > montre ? `<div class="pad gou-su"><button class="btn" data-gou-plus>${esc(F('Voir plus ({0})', l.length - montre))}</button></div>` : ''}<div style="height:24px"></div>${tabs('')}`;
  }
  function vueTest() {
    const i = prepare();
    if (i < 0) { serie = null; setTimeout(() => location.replace('#/style')); return `${haut('Ton style')}<div class="pad gou-p"></div>${tabs('')}`; }
    const c = BYKEY.get(serie[i]), suite = serie[i + 1];
    return `${haut('Ton style')}<div class="pad gou-p"><div class="gou-av"><i><u style="width:${i / total * 100}%"></u></i><span>${esc(F('{0} sur {1}', i + 1, total))}</span></div>
    <div class="gou-te"><div class="gou-c">${cimg(c, { big: true, eager: true })}</div>
    <div class="gou-n" role="group" aria-label="${esc(tr('Ton avis'))}">${AVIS.map(([n, x]) => `<button data-gou-note="${n}">${esc(tr(x))}</button>`).join('')}</div></div>
    ${suite ? `<div hidden>${cimg(BYKEY.get(suite), { big: true, eager: true })}</div>` : ''}</div>${tabs('')}`;
  }
  function vueResultat() {
    // Les trois styles préférés avec leurs cartes, puis tous les autres, à ouvrir d'un toucher
    const g = gouts(), top = aimes(g).slice(0, 3), reste = g.filter(x => !top.includes(x)), vues = x => esc(F('Aimées : {0} sur {1}', x.l, x.c));
    const cartes = x => { const l = idees(4, x.s); return l.length ? `<div class="gou-gr">${tuiles(l)}</div>` : ''; };
    return `${haut('Ton style')}<div class="pad gou-p gou-r"><div class="gou-ha"><h2>${esc(titre(g))}</h2>
    <div class="gou-bt"><a class="btn primary" href="#/style/test">${esc(tr('Affiner mon style'))}</a><button class="btn" data-gou-refaire>${esc(tr('Refaire le test'))}</button></div></div>
    ${top.length ? `<div class="gou-to">${top.map(x => `<section><h3>${lien(x.s)}<span>${vues(x)}</span></h3>${cartes(x)}</section>`).join('')}</div>` : ''}
    ${reste.length ? `<div class="gou-au"><h3>${esc(tr('Les autres styles'))}</h3>${reste.map(x => `<details><summary><b>${esc(nom(x.s))}</b><span>${vues(x)}</span></summary>${cartes(x)}</details>`).join('')}</div>` : ''}</div>${tabs('')}`;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gou-note], [data-gou-refaire], [data-gou-plus], [data-gou-avis]'); if (!b) return;
    if (b.hasAttribute('data-gou-plus')) { montre += PAR; render(true); return; }
    if (b.hasAttribute('data-gou-avis')) { corriger(b.dataset.gouAvis); return; }
    if (b.hasAttribute('data-gou-refaire')) { notes = {}; save('style', notes); serie = null; location.hash = '#/style/test'; return; }
    if (pose || !serie) return;
    const k = serie.find(x => !notes[x]); if (!k) return;
    pose = true; b.classList.add('on');
    // La note se voit un instant, puis la carte suivante arrive
    setTimeout(() => { pose = false; notes[k] = +b.dataset.gouNote; save('style', notes); if (app.dataset.r === 'style') render(true); }, 180);
  });

  document.addEventListener('change', e => {
    if (!e.target.matches || !e.target.matches('[data-gou-tri]')) return;
    tri = e.target.value; montre = PAR; render(true);
  });

  // Fiche d'une carte, onglet Infos : une ligne avec son ou ses deux styles. Rien quand la carte n'est pas classée.
  const ligne = c => codes(c.key) ? `<span>${esc(tr('Style'))}</span><span class="gou-fs"><b>${liens(codes(c.key))}</b><button class="gou-cr" data-gou-avis="${esc(c.key)}" aria-label="${esc(tr('Proposer un autre style'))}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg></button></span>` : '';
  function fiche(c) {
    if (!PKM) return '';
    if (DATA) { const h = ligne(c); return h ? `<div class="setrow gou-f">${h}</div>` : ''; }
    charge(); return `<div class="setrow gou-f" data-gou-f="${esc(c.key)}" hidden></div>`;
  }

  // Proposer un autre style : un ou deux, puis Envoyer
  function corriger(key) {
    const c = BYKEY.get(key), avant = codes(key); if (!c || !avant) return;
    const d = document.createElement('dialog'); d.className = 'sheet';
    let choix = [...avant];
    const pareil = () => !choix.length || [...choix].sort().join('') === [...avant].sort().join('');
    d.innerHTML = `<form class="sheet-in gou-co" method="dialog"><div><h2 class="h2">${esc(tr('Quel style lui va le mieux ?')).replace(/ \?/, '&nbsp;?')}</h2><p>${esc(tr('Un ou deux styles.'))}</p></div>
    <div class="chips wrap">${Object.keys(NOMS).sort((a, b) => nom(a).localeCompare(nom(b), UI)).map(k => `<button type="button" class="chip" data-s="${k}">${esc(nom(k))}</button>`).join('')}</div>
    <div class="btns"><button class="btn" value="cancel">${esc(tr('Annuler'))}</button><button class="btn primary" value="ok">${esc(tr('Envoyer'))}</button></div></form>`;
    const montrer = () => { d.querySelectorAll('[data-s]').forEach(b => { const x = choix.includes(b.dataset.s); b.classList.toggle('on', x); b.setAttribute('aria-pressed', x); }); d.querySelector('[value="ok"]').disabled = pareil(); };
    d.addEventListener('click', e => {
      if (e.target === d) { d.close(); return; }
      const b = e.target.closest('[data-s]'); if (!b) return;
      const s = b.dataset.s;
      choix = choix.includes(s) ? choix.filter(x => x !== s) : [...choix, s].slice(-2); // un troisième remplace le plus ancien
      montrer();
    });
    d.addEventListener('close', async () => {
      d.remove(); if (d.returnValue !== 'ok' || pareil()) return;
      const n = l => [...l].map(k => NOMS[k]).join(' + ');
      try {
        const s = await supa(); if (!s) throw new Error('hors ligne');
        const { error } = await s.from('retours').insert({ kind: 'idee', texte: `Style de ${cardName(c, 'fr')} (${key}) : ${n(avant)} → ${n(choix)}`, capture: null, page: '#/carte/' + key, langue: UI, appareil: navigator.userAgent.slice(0, 300) });
        if (error) throw error;
        toast(tr('Merci, c’est bien reçu !'));
      } catch (er) { toast(tr('Envoi impossible. Réessaie plus tard ou écris à request@callitcards.com')); }
    });
    montrer(); document.body.appendChild(d); d.showModal();
  }

  // Fiche d'un illustrateur : son style, en un ou deux mots
  function artiste(name) {
    if (!PKM) return '';
    if (!DATA) { charge(); return ''; }
    const k = Object.keys(DATA.artistes).find(a => illKey(a) === illKey(name));
    return k ? liens(DATA.artistes[k]) : '';
  }

  window.CallItStyle = { bloc, vue, artiste, fiche, titre: s => { const k = Object.keys(NOMS).find(x => slug(x) === s); return k ? nom(k) : tr('Ton style'); } };
})();
