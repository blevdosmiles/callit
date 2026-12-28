/* CallIt! · Le style de la personne (28/12/2026, idée de Jérémie) : un petit test, 15 cartes à noter sur 10, puis des cartes dans son style.
   - data/styles.json : le style de chaque illustration, relevé à l'œil. Une lettre pour le style principal, parfois une deuxième.
   - Un style noté 7 ou plus en moyenne est un style aimé ; « Noter d'autres cartes » affine le résultat au fil du temps.
   - Les notes restent sur l'appareil. Pokémon seulement. */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const NOMS = { S: 'Sombre', D: 'Très détaillé', G: 'Graphique', P: 'Pastel', M: 'Mignon', E: 'Explosif', N: 'Manga', B: 'Paysage', R: 'Réaliste', H: 'Cartoon', F: 'Fait main', L: 'Flashy',
    A: 'Aquarelle', C: 'BD rétro', U: 'Street art', V: 'Vitrail', O: 'Cosy', X: 'Néon', Z: 'Épuré', W: 'Œuvre d’art' }; // W : reprend une œuvre connue (Hokusai, Hiroshige, Van Gogh, Munch…)
  // Les 15 cartes du test : à elles toutes, les 20 styles
  const TEST = ['en:sv08.5:165', 'en:sv10.5b:151', 'en:sv04:216', 'en:sv10.5w:143', 'en:sv03:202', 'en:sv06:168', 'en:me02.5:292', 'en:sv02:203', 'en:me05:114', 'en:sv10.5w:138', 'en:sv03.5:200', 'en:me05:085', 'en:me04:118', 'en:sv09:170', 'en:sv06:188'];
  const AIME = 7, SERIE = 10;
  const nom = k => tr(NOMS[k]);

  let notes = load('style', {}); if (!notes || typeof notes !== 'object' || Array.isArray(notes)) notes = {};
  let DATA = null, attente = null, serie = null, pose = false;
  const charge = () => attente || (attente = fetch('data/styles.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    if (!d || !d.cartes) { attente = null; return; } // sans réseau : on réessaiera à la prochaine ouverture
    DATA = d;
    if (PKM && (['style', 'illustrateur'].includes(app.dataset.r) || document.querySelector('.gou-att'))) render(true);
  }));

  const testFait = () => TEST.every(k => notes[k] || !BYKEY.has(k));
  const codes = k => (DATA && DATA.cartes[k]) || '';

  // Moyenne des notes de chaque style : le style principal d'une carte compte double du deuxième
  function gouts() {
    const m = {};
    for (const [k, n] of Object.entries(notes)) [...codes(k)].forEach((s, i) => { const p = i ? 1 : 2, g = m[s] || (m[s] = { s, t: 0, p: 0 }); g.t += n * p; g.p += p; });
    return Object.values(m).map(g => ({ s: g.s, p: g.p, n: g.t / g.p })).sort((a, b) => b.n - a.n || b.p - a.p);
  }
  const aimes = g => g.filter(x => Math.round(x.n) >= AIME);
  function titre(g) {
    const a = aimes(g).slice(0, 2).map(x => nom(x.s));
    return !a.length ? tr('Ton style se cherche encore') : a.length === 1 ? a[0] : F('{0} et {1}', a[0], UI === 'de' && /^(Landschaft|Manga|Aquarell|Retro-Comic|Street-Art|Buntglas|Neon|Kunstwerk|Cartoon)$/.test(a[1]) ? a[1] : a[1].replace(/^\p{Lu}(?!\p{Lu})/u, x => x.toLowerCase()));
  }

  // Un petit hasard qui change chaque jour, le même toute la journée
  const hasard = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) ^ h) >>> 0) / 4294967296; };
  const jour = () => Math.floor(Date.now() / 864e5);

  // Les cartes à découvrir : dans les styles aimés, pas encore dans la collection ni notées, une par illustrateur
  function idees(n) {
    const g = gouts(), v = new Map(g.map(x => [x.s, x.n])), ok = new Set(aimes(g).map(x => x.s)); if (!ok.size) return [];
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

  // Les cartes à noter : d'abord le test, puis les styles qu'on connaît le moins
  function nouvelleSerie() {
    if (!testFait()) return TEST.filter(k => BYKEY.has(k));
    const poids = {}; gouts().forEach(g => { poids[g.s] = g.p; });
    const libres = Object.keys(DATA.cartes).filter(k => { const c = !notes[k] && BYKEY.get(k); return c && hasImg(c) && !isHidden(c); }).map(k => [k, Math.random()]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    const out = [], arts = new Set();
    while (out.length < SERIE) {
      const ordre = Object.keys(NOMS).sort((a, b) => (poids[a] || 0) - (poids[b] || 0));
      let k = null;
      for (const s of ordre) { k = libres.find(x => codes(x)[0] === s && !out.includes(x) && !arts.has(ill(BYKEY.get(x)))); if (k) break; }
      if (!k) break;
      out.push(k); arts.add(ill(BYKEY.get(k))); [...codes(k)].forEach((s, i) => { poids[s] = (poids[s] || 0) + (i ? 1 : 2); });
    }
    return out;
  }

  const tuiles = l => l.map(c => `<a class="gou-t" href="#/carte/${encodeURIComponent(c.key)}">${cimg(c)}<span>${esc(cardName(c))}</span><b class="num">${price(c) ? eurC(price(c)) : ''}</b></a>`).join('');

  /* ---------- Accueil ---------- */
  function bloc() {
    if (!PKM) return '';
    if (!testFait()) {
      const cs = [1, 7, 4, 0, 14].map(i => BYKEY.get(TEST[i])).filter(Boolean); if (cs.length < 5) return '';
      const debut = TEST.some(k => notes[k]);
      return `<div class="panel gou-b"><div class="gou-x"><h2 class="h2">${esc(tr('Quel est ton style ?')).replace(/ \?/, '&nbsp;?')}</h2><p>${esc(tr('Note 15 cartes pour le découvrir.'))}</p><a class="btn primary" href="#/style/test">${esc(tr(debut ? 'Continuer le test' : 'Faire le test'))}</a></div>
      <a class="gou-ev" href="#/style/test" tabindex="-1" aria-hidden="true">${cs.map(c => cimg(c)).join('')}</a></div>`;
    }
    if (!DATA) { charge(); return '<div class="panel gou-b gou-att"></div>'; }
    return `<div class="panel gou-b"><div class="gou-x"><h2 class="h2">${esc(tr('Dans ton style'))}</h2><p><a href="#/style">${esc(titre(gouts()))}</a></p><a class="btn" href="#/style/test">${esc(tr('Noter d’autres cartes'))}</a></div><div class="gou-l">${tuiles(idees(8))}</div></div>`;
  }

  /* ---------- Écrans #/style (résultat) et #/style/test ---------- */
  const haut = t => `<div class="top top-start">${backBtn()}<h1 class="title">${esc(tr(t))}</h1></div>`;
  function vue(sous) {
    if (!PKM) return `${haut('Ton style')}${impasse('Le test de style existe pour Pokémon.', [['#/', 'Accueil']])}${tabs('')}`;
    if (!DATA) { charge(); return `${haut('Ton style')}<div class="pad gou-p"></div>${tabs('')}`; }
    return sous === 'test' || !testFait() ? vueTest() : vueResultat();
  }
  function vueTest() {
    if (!serie) serie = nouvelleSerie();
    const i = serie.findIndex(k => !notes[k]);
    if (i < 0) { serie = null; setTimeout(() => location.replace('#/style')); return `${haut('Ton style')}<div class="pad gou-p"></div>${tabs('')}`; }
    const c = BYKEY.get(serie[i]), suite = serie.slice(i + 1).find(k => !notes[k]);
    return `${haut('Ton style')}<div class="pad gou-p"><div class="gou-av"><i><u style="width:${i / serie.length * 100}%"></u></i><span>${esc(F('{0} sur {1}', i + 1, serie.length))}</span></div>
    <div class="gou-te"><div class="gou-c">${cimg(c, { big: true, eager: true })}</div>
    <div role="group" aria-label="${esc(tr('Ta note sur 10'))}"><div class="gou-n">${Array.from({ length: 10 }, (_, n) => `<button data-gou-note="${n + 1}">${n + 1}</button>`).join('')}</div><div class="gou-le"><span>${esc(tr('Pas pour moi'))}</span><span>${esc(tr('J’adore'))}</span></div></div></div>
    ${suite ? `<div hidden>${cimg(BYKEY.get(suite), { big: true, eager: true })}</div>` : ''}</div>${tabs('')}`;
  }
  function vueResultat() {
    const g = gouts(), l = idees(6);
    return `${haut('Ton style')}<div class="pad gou-p gou-r"><div><h2>${esc(titre(g))}</h2>
    <div class="gou-g">${g.slice(0, 6).map(x => { const n = Math.round(x.n); return `<div class="${Math.round(x.n) >= AIME ? 'ok' : ''}"><span>${esc(nom(x.s))}</span><i><u style="width:${x.n * 10}%"></u></i><b class="num">${n}</b></div>`; }).join('')}</div>
    <div class="gou-bt"><a class="btn primary" href="#/style/test">${esc(tr('Noter d’autres cartes'))}</a><button class="btn" data-gou-refaire>${esc(tr('Refaire le test'))}</button></div></div>
    ${l.length ? `<div><h3>${esc(tr('À découvrir'))}</h3><div class="gou-gr">${tuiles(l)}</div></div>` : ''}</div>${tabs('')}`;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gou-note], [data-gou-refaire]'); if (!b) return;
    if (b.hasAttribute('data-gou-refaire')) { TEST.forEach(k => delete notes[k]); save('style', notes); serie = null; location.hash = '#/style/test'; return; }
    if (pose || !serie) return;
    const k = serie.find(x => !notes[x]); if (!k) return;
    pose = true; b.classList.add('on');
    // La note se voit un instant, puis la carte suivante arrive
    setTimeout(() => { pose = false; notes[k] = +b.dataset.gouNote; save('style', notes); if (app.dataset.r === 'style') render(true); }, 180);
  });

  // Fiche d'un illustrateur : son style, en un ou deux mots
  function artiste(name) {
    if (!PKM) return '';
    if (!DATA) { charge(); return ''; }
    const k = Object.keys(DATA.artistes).find(a => illKey(a) === illKey(name));
    return k ? [...DATA.artistes[k]].map(nom).join(', ') : '';
  }

  window.CallItStyle = { bloc, vue, artiste };
})();
