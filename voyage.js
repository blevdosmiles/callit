/* CallIt! · En voyage : les boutiques de cartes autour d'une ville, avec leur profil CallIt!.
   Sources : OpenStreetMap (carte libre et gratuite) et Overture Maps (base libre de commerces). Le site sert lui-même ces boutiques,
   en petites tuiles (data/boutiques-osm/ et data/boutiques-o/) : chercher des boutiques ne demande rien à un autre serveur.
   Seule la ville tapée est cherchée chez OpenStreetMap (Nominatim), dans le respect de ses règles d'usage : une requête par action de l'utilisateur.
   On n'enregistre que des commerces (nom, adresse de la boutique, horaires publics), jamais d'adresse de particulier.
   « Autour de moi » : la position est arrondie (~1 km) avant de servir à retrouver le nom de la ville (Nominatim), et n'est pas gardée.
   Les étiquettes (profil) et le passeport restent sur l'appareil.
   Réutilise les fonctions de app/ (load, save, esc, norm, money, rate, userCur, F, tr…) et inscrit son écran (ecran, app/prix.js). */
(function () {
  'use strict';
  if (typeof render !== 'function') return;

  const NOMINATIM = 'https://nominatim.openstreetmap.org';
  // Une liste déjà cherchée est gardée quelques jours sur l'appareil : elle s'affiche tout de suite, et reste visible hors connexion
  const CACHE_DAYS = 3;
  const SUPA_RPC = (typeof SUPA === 'object' && SUPA.url) ? SUPA.url + '/rest/v1/rpc/' : '';

  /* ---------- Étiquettes du profil d'une boutique ---------- */
  // alert : « alerte fiabilité » (encadré rouge) ; 'warn' : étiquette en rouge seulement ; user:false : déduite des données (pas proposée à l'utilisateur)
  const TAGS = [
    ['vraie', 'Vraie boutique de cartes'], ['unite', 'Cartes à l’unité'], ['scelle', 'Produits scellés'],
    ['vintage', 'Cartes anciennes (vintage)'], ['gradees', 'Cartes gradées'], ['japonais', 'Cartes japonaises'],
    ['rachat', 'Rachète des cartes'], ['echange', 'Échanges sur place'], ['tournois', 'Tournois'],
    ['prixok', 'Prix du marché'], ['affaire', 'Bonnes affaires'], ['prixhaut', 'Prix au-dessus du marché', 'warn'], ['horaires', 'Horaires pas toujours respectés', true],
    ['dimanche', 'Ouvert le dimanche', false, false], ['reco', 'Recommandée', false, false]
  ].map(([id, label, alert, user]) => ({ id, label, alert: alert === true, warn: !!alert, user: user !== false }));
  const TAG = Object.fromEntries(TAGS.map(t => [t.id, t]));

  const KINDS = { games: ['Jeux et cartes', 2], collector: ['Objets de collection', 2], anime: ['Manga et anime', 2], comics: ['BD et mangas', 1], hobby: ['Loisirs', 1], toys: ['Jouets', 1], video_games: ['Jeux vidéo', 1], second_hand: ['Occasion', 0], books: ['Librairie', 0], gift: ['Cadeaux', 0], newsagent: ['Presse', 0], kiosk: ['Kiosque', 0], stationery: ['Papeterie', 0] };
  const NAME_RE = /(^|[^a-z])(cards?|cartes?|carte da gioco|carta|karten?|tcg|ccg|pokemon|magic|yu-?gi(-?oh)?|one piece|lorcana|trading|collezionabili|coleccionables|sammelkarten)([^a-z]|$)/i;
  /* Commerces « larges » (librairie, cadeaux, papeterie, presse, kiosque, dépôt-vente : note 0 dans KINDS) : « cards », « carta »,
     « trading » ou « magic » seuls y désignent des cartes de vœux, du papier ou un bazar. Pour eux il faut un mot sans doute
     possible (NAME_SUR_RE), ou un mot de cartes (NAME_CARTES_RE) à côté d'un mot de jeux, de BD ou de collection (NAME_AVEC_RE).
     Ces trois règles sont relues par outils/boutiques/osm_tuiles.py, comme NAME_RE. */
  const NAME_SUR_RE = /(^|[^a-z])(tcg|ccg|mtg|pokemon|yu-?gi(-?oh)?|one piece|lorcana|trading cards?|magic the gathering|sports? ?cards?|cartes? a collectionner|carte da gioco|collezionabili|coleccionables|sammelkarten)([^a-z]|$)/i;
  const NAME_CARTES_RE = /(^|[^a-z])(cards?|cartes?|karten?)([^a-z]|$)/i;
  const NAME_AVEC_RE = /(^|[^a-z])(comics?|bd|mangas?|games?|gaming|jeux|giochi|juegos|spiele|collectibles?|collectables?|collections?|coins?|memorabilia|hobby|hobbies)([^a-z]|$)/i;
  /* Ces noms parlent de cartes ou de papier qui ne se collectionnent pas chez nous : papier peint (« carte da parati », Rome), cartes
     de vœux, cartes postales, restaurants « à la carte ». Ils passent avant toutes les autres règles, et avant l'avis de la tuile (01/01/2027). */
  const NAME_SANS_RE = /(^|[^a-z])(cart[ae] da parati|papiers? peints?|cartes? postales?|cartoline|postcards?|greetings? cards?|hallmark|card factory|a la carte)([^a-z]|$)/i;
  const parleDeCartes = (s, large) => large ? NAME_SUR_RE.test(s) || (NAME_CARTES_RE.test(s) && NAME_AVEC_RE.test(s)) : NAME_RE.test(s);

  // Pays → devise, pour le petit convertisseur (pays de CallIt! + destinations fréquentes)
  const CUR_OF = Object.assign({ KR: 'KRW', TH: 'THB', CN: 'CNY', HK: 'HKD', SG: 'SGD', TR: 'TRY', BR: 'BRL', IL: 'ILS', IN: 'INR', MX: 'MXN', MY: 'MYR', NZ: 'NZD', PH: 'PHP', ZA: 'ZAR', ID: 'IDR', ME: 'EUR', XK: 'EUR', SM: 'EUR', VA: 'EUR', AD: 'EUR' },
    Object.fromEntries(COUNTRIES.map(c => [c[0], c[2]])));

  /* ---------- Les villes proposées : une image chacune (img/voyage/villes/, pixel art PixelLab, 256 × 160) ----------
     Leur place est connue d'avance : les ouvrir ne demande rien à personne, même hors connexion. Nom français (traduit à l'écran) et nom local. */
  const VILLES = [['rome', 'Rome', 41.8933, 12.4829, 'IT', 'Roma'], ['paris', 'Paris', 48.8535, 2.3484, 'FR', 'Paris'], ['tokyo', 'Tokyo', 35.6769, 139.7639, 'JP', 'Tokyo'], ['londres', 'Londres', 51.5074, -0.1278, 'GB', 'London'],
    ['milan', 'Milan', 45.4642, 9.1896, 'IT', 'Milano'], ['barcelone', 'Barcelone', 41.3829, 2.1774, 'ES', 'Barcelona'], ['lyon', 'Lyon', 45.7578, 4.832, 'FR', 'Lyon'], ['newyork', 'New York', 40.7127, -74.006, 'US', 'New York']]
    .map(([id, nom, lat, lon, cc, ici]) => ({ id, nom, lat, lon, cc, ici }));
  const villeDe = t => (t && isFinite(t.lat) && VILLES.find(v => dist(t.lat, t.lon, v.lat, v.lon) < 12)) || null; // par la place, pas par le nom (Paris, Texas)
  const imgVille = id => surSite('img/voyage/villes/' + id + '.webp');

  /* ---------- Données gardées sur l'appareil ---------- */
  const V = Object.assign({ trip: null, radius: 5, all: false }, load('voyage', {}));
  const saveV = () => save('voyage', V);
  let marks = load('boutiques', {});         // { id: { tags: [], visited: 'AAAA-MM-JJ', snap: {…} } }
  if (!marks || typeof marks !== 'object' || Array.isArray(marks)) marks = {};
  const saveMarks = () => save('boutiques', marks);
  addEventListener('callit:recu', () => { const m = load('boutiques', {}); marks = m && typeof m === 'object' && !Array.isArray(m) ? m : {}; });
  let cache = load('voyageCache', {});       // { clé: { at, list } }
  if (!cache || typeof cache !== 'object' || Array.isArray(cache)) cache = {};

  const st = { loading: false, err: '', places: null, shops: null, run: null, amount: '', last: 0,
    but: null, autre: false, tard: false, plus: false, tape: null }; // but : la destination demandée, avant d'en connaître la place ; tard : l'attente ne se montre qu'après 0,4 s ; plus : « Jouets, BD, jeux vidéo » déplié ; tape : la ville tapée qui n'a rien donné
  let CURATED = null;
  function loadCurated() {
    if (CURATED) return Promise.resolve(CURATED);
    return fetch('data/boutiques.json').then(r => r.ok ? r.json() : { shops: [] }).catch(() => ({ shops: [] })).then(d => { CURATED = d; return d; });
  }

  /* ---------- Outils ---------- */
  const R2 = v => Math.round(v * 100) / 100; // arrondi à ~1 km
  function dist(a, b, c, d) {
    const r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
    return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
  }
  const km = v => v < 1 ? Math.max(50, Math.round(v * 20) * 50).toLocaleString(LOCALE) + ' m' : (Math.round(v * 10) / 10).toLocaleString(LOCALE) + ' km';
  const safeUrl = u => { if (!u) return ''; u = String(u).trim().split(/\s*;\s*/)[0]; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  const today = () => new Date().toISOString().slice(0, 10);
  const fdateShort = s => { const d = new Date(s + 'T12:00:00'); return isNaN(d) ? s : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }); };

  // Horaires OpenStreetMap (« Mo-Fr 10:00-19:00; Sa 10:00-13:00,15:00-19:00; Su off ») → 7 lignes, lundi d'abord. null si format inconnu.
  const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  function parseHours(s) {
    if (!s) return null;
    s = String(s).trim();
    if (s === '24/7') return DAYS.map(() => '24 h/24');
    const out = DAYS.map(() => null); let any = false;
    for (let part of s.split(';')) {
      part = part.trim(); if (!part) continue;
      const m = /^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:\s*,\s*(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?)*)\s+(off|closed|(?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*))$/.exec(part);
      if (!m) { if (/^PH\b/.test(part)) continue; return null; }
      const times = /off|closed/.test(m[2]) ? '' : m[2].replace(/\s+/g, '').replace(/-/g, '–').replace(/,/g, ', ');
      for (const rg of m[1].split(',')) {
        const [a, b] = rg.split('-').map(x => DAYS.indexOf(x.trim()));
        for (let i = a; ; i = (i + 1) % 7) { out[i] = times; if (b < 0 || b === undefined || i === b) break; }
      }
      any = true;
    }
    return any ? out : null;
  }
  const dayName = i => new Date(2024, 0, 1 + i).toLocaleDateString(LOCALE, { weekday: 'long' }); // 1er janvier 2024 = lundi
  const openSunday = h => !!(h && h[6]);

  /* ---------- Recherche ---------- */
  async function getJSON(url) {
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }
  async function geocode(q) {
    const u = NOMINATIM + '/search?format=jsonv2&limit=5&addressdetails=1&accept-language=' + encodeURIComponent(UI) + '&q=' + encodeURIComponent(q);
    const rows = await getJSON(u);
    return (rows || []).map(p => ({
      name: p.name || String(p.display_name || '').split(',')[0],
      label: String(p.display_name || '').split(',').slice(0, 3).map(x => x.trim()).filter(Boolean).join(', '),
      lat: +p.lat, lon: +p.lon, cc: ((p.address && p.address.country_code) || '').toUpperCase(), adr: p.address || {}, imp: +p.importance || 0
    })).filter(p => isFinite(p.lat) && isFinite(p.lon));
  }
  async function reverse(lat, lon) {
    try {
      const p = await getJSON(NOMINATIM + '/reverse?format=jsonv2&zoom=10&addressdetails=1&accept-language=' + encodeURIComponent(UI) + '&lat=' + lat + '&lon=' + lon);
      const a = p.address || {};
      return { name: a.city || a.town || a.village || a.municipality || '', cc: (a.country_code || '').toUpperCase() };
    } catch (e) { return { name: '', cc: '' }; }
  }
  // Une recherche déjà faite plus large autour du même point suffit : on trie sur l'appareil, sans attendre le réseau
  function fromCache(lat, lon, radius, stale) {
    let best = null;
    for (const r of [radius, 5, 15]) {
      if (r < radius) continue;
      const hit = cache[R2(lat) + ',' + R2(lon) + ',' + r];
      if (hit && hit.v === 5 && (stale || Date.now() - hit.at < CACHE_DAYS * 864e5)) { best = hit.list; break; }
    }
    return best && best.filter(s => s.d <= radius + 0.05);
  }
  /* ---------- Boutiques servies par le site ----------
     Tuiles de 1° (≈ 110 km), chargées seulement autour de la ville :
     - OpenStreetMap, monde entier (data/boutiques-osm/, refaites chaque mois par outils/boutiques/osm_tuiles.py, qui garde
       les commerces où l'on trouve des cartes et, pour les catégories larges comme les librairies, ceux dont le nom parle de cartes) ;
     - Overture Maps, Europe (data/boutiques-o/, outils/boutiques/overture_tuiles.py).
     Une tuile absente veut dire : pas de boutique dans ce carré. */
  const tiles = {};
  function tile(dir, k) {
    const id = dir + '/' + k;
    if (!tiles[id]) tiles[id] = fetch('data/' + id + '.json').then(r => { if (r.ok) return r.json(); if (r.status === 404) return []; throw new Error('tuile'); })
      .catch(e => { delete tiles[id]; throw e; }); // pas de réseau : la prochaine recherche réessaiera
    return tiles[id];
  }
  async function tileRows(dir, lat, lon, radius) {
    const dLat = radius / 111, dLon = radius / (111 * Math.max(0.2, Math.cos(lat * Math.PI / 180))), keys = new Set();
    for (const a of [lat - dLat, lat + dLat]) for (const b of [lon - dLon, lon + dLon]) keys.add(Math.floor(a) + '_' + Math.floor(b));
    return [].concat(...await Promise.all([...keys].map(k => tile(dir, k))));
  }
  async function osmShops(lat, lon, radius) {
    const out = [];
    for (const [id, name, la, lo, type, sure, addr, hours, web] of await tileRows('boutiques-osm', lat, lon, radius)) {
      const d = dist(lat, lon, la, lo); if (d > radius) continue;
      const kind = KINDS[type] ? type : 'other', n = norm(name), nameHit = !NAME_SANS_RE.test(n) && (!!sure || parleDeCartes(n, !!KINDS[kind] && KINDS[kind][1] === 0));
      out.push({ id, name, lat: la, lon: lo, kind, sure: nameHit || undefined, score: (nameHit ? 3 : 0) + (KINDS[kind] ? KINDS[kind][1] : 0), addr, hours, web: safeUrl(web), d });
    }
    return out;
  }
  async function overtureShops(lat, lon, radius) {
    const out = [];
    for (const [id, name, la, lo, kind, sure, addr, city, web] of await tileRows('boutiques-o', lat, lon, radius)) {
      const d = dist(lat, lon, la, lo); if (d > radius) continue;
      const n = norm(name), nameHit = !NAME_SANS_RE.test(n) && (!!sure || NAME_RE.test(n.replace(/(^|[^a-z])magic([^a-z]|$)/g, ' '))); // « Magic » seul : souvent une boutique de fête ou de magie
      out.push({ id: 'o' + id, name, lat: la, lon: lo, kind, sure: nameHit || undefined, score: (nameHit ? 3 : 0) + (KINDS[kind] ? KINDS[kind][1] : 0), addr, city, hours: '', web: safeUrl(web), d, src: 'ov' });
    }
    return out;
  }
  // Même boutique dans les deux bases : on garde la fiche OpenStreetMap (horaires), complétée du site d'Overture
  // Même boutique vue deux fois : un nom contient l'autre, ou les deux ont le même début sur presque tout le nom le plus court.
  // Six lettres en commun ne suffisent pas : « Librairie Momie » et « Librairie Harry Morgan » sont deux boutiques.
  const sameName = (a, b) => { a = norm(a).replace(/[^a-z0-9]/g, ''); b = norm(b).replace(/[^a-z0-9]/g, ''); if (!a || !b) return false; if (a.includes(b) || b.includes(a)) return true;
    const n = Math.min(a.length, b.length); let i = 0; while (i < n && a[i] === b[i]) i++; return i >= 6 && i >= 0.8 * n; };
  function mergeShops(osm, ov) {
    const list = osm.slice();
    for (const s of ov) {
      const twin = list.find(o => dist(o.lat, o.lon, s.lat, s.lon) < (o.src === s.src ? 1 : 0.15) && sameName(o.name, s.name));
      if (twin) { if (!twin.web && s.web) twin.web = s.web; if (s.sure && !twin.sure) { twin.sure = true; twin.score += 3; } continue; }
      list.push(s);
    }
    return list.sort((a, b) => b.score - a.score || a.d - b.d);
  }
  async function findShops(lat, lon, radius) {
    const hit = fromCache(lat, lon, radius);
    if (hit) return hit;
    const [osm, ov] = await Promise.all([osmShops(lat, lon, radius), overtureShops(lat, lon, radius)]);
    const list = mergeShops(osm, ov);
    // Cache : 6 recherches au plus, les plus récentes
    cache[R2(lat) + ',' + R2(lon) + ',' + radius] = { at: Date.now(), v: 5, list };
    const keys = Object.keys(cache).sort((a, b) => cache[b].at - cache[a].at);
    for (const k of keys.slice(6)) delete cache[k];
    save('voyageCache', cache);
    return list;
  }
  // Trois boutiques autour d'un code postal, pour la liste de cadeaux (liste.js). Rien n'est gardé de ce qui est tapé.
  window.CallItBoutiques = async (cp, cc, pays) => {
    const lire = async q => { if (Date.now() - st.last < 1100) await new Promise(r => setTimeout(r, 1100)); st.last = Date.now(); return geocode(q); }; // règle Nominatim : une requête par seconde
    // Un code postal existe dans plusieurs pays : d'abord celui du visiteur. Une ville se cherche partout, la sienne passant devant à taille proche.
    const code = /\d/.test(cp) && !cp.includes(','), r = (code && pays && await lire(cp + ', ' + pays)) || [], l0 = r.length ? r : await lire(cp);
    const p = l0.find(x => x.cc === cc && x.imp >= l0[0].imp * .75) || l0[0]; if (!p) return { lieu: '', l: [] };
    const a = p.adr, lieu = [a.city || a.town || a.village || a.municipality || p.name, a.country].filter(Boolean).join(', ');
    const [osm, ov] = await Promise.all([osmShops(p.lat, p.lon, 15), overtureShops(p.lat, p.lon, 15), loadCurated()]);
    const l = mergeShops(osm, ov).map(s => { const c = curatedFor(s, p), t = (c && c.tags) || []; return { s, t, n: t.some(x => (TAG[x] || {}).warn) ? -1 : t.includes('scelle') ? 3 : t.length ? 2 : s.sure ? 1 : -1 }; }).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.s.d - b.s.d);
    return { lieu, l: l.slice(0, 3).map(({ s, t }) => ({ id: s.id, name: s.name, addr: s.addr || '', lat: s.lat, lon: s.lon, quoi: t.filter(x => ['scelle', 'unite', 'japonais'].includes(x)).map(x => tr(TAG[x].label)).slice(0, 2).join(', ') })) };
  };
  // garde : un autre rayon. La liste reste à l'écran jusqu'à la nouvelle, sauf si elle se fait attendre
  async function loadTrip(garde) {
    if (!V.trip) return;
    const lat = V.trip.lat, lon = V.trip.lon, radius = V.radius, run = st.run = {};
    const quick = fromCache(lat, lon, radius), attente = () => { startLoading(); st.err = ''; draw(); };
    const patience = garde && !quick ? setTimeout(() => { if (st.run === run) attente(); }, 400) : 0;
    if (garde) draw(); else if (!quick) attente();
    try {
      const membres = loadMembres(lat, lon, radius, run); // au-dessus de la liste : attendus un peu, pour ne pas la faire descendre
      const list = quick || await findShops(lat, lon, radius);
      if (st.run !== run) return; // une autre recherche a été lancée entre-temps : c'est elle qui affichera sa liste
      await Promise.all([loadCurated(), Promise.race([membres, new Promise(r => setTimeout(r, st.muet ? 150 : 400))])]);
      if (st.run !== run) return;
      st.shops = list; loadVotes(st.shops);
    } catch (e) {
      if (st.run !== run) return;
      await loadCurated();
      const old = fromCache(lat, lon, radius, true); if (old) st.shops = old; // la dernière liste connue de cet endroit, même ancienne
      st.err = navigator.onLine === false ? 'Pas de connexion. Les boutiques déjà cherchées restent visibles hors connexion.' : 'La liste des boutiques ne s’est pas chargée. Réessaie dans une minute.';
    }
    clearTimeout(patience);
    if (st.run !== run) return;
    st.loading = st.tard = false; draw();
  }
  async function searchCity(q) {
    q = (q || '').trim(); if (!q) return;
    const k = norm(q), v = VILLES.find(x => [x.nom, x.ici, tr(x.nom)].some(n => norm(n) === k));
    if (v) return ouvrirVille(v);
    if (Date.now() - st.last < 1500) return; // règle Nominatim : pas plus d'une requête par seconde
    st.last = Date.now(); vers({ name: q, label: q });
    try {
      const places = await geocode(q);
      if (!places.length) { rate0('Ville introuvable. Essaie avec le nom du pays, par exemple « Rome, Italie ».', q); return; }
      st.places = places.length > 1 ? places : null;
      pickPlace(places[0]);
    } catch (e) { rate0('La recherche de ville ne répond pas pour l’instant. Réessaie dans une minute.', q); }
  }
  // Une des villes en image : sa place est connue. Ses boutiques sont lues avant de partir (0,25 s au plus), la liste monte déjà remplie.
  function ouvrirVille(v) {
    st.places = null; st.autre = false; st.err = ''; st.tape = null;
    pickPlace({ name: tr(v.nom), label: tr(v.nom), autres: v.nom + ' ' + v.ici, lat: v.lat, lon: v.lon, cc: v.cc }, true);
  }
  // La ville n'a pas été trouvée : le champ revient avec ce qui a été tapé
  function rate0(err, q = '') { st.loading = false; st.but = null; st.err = err; st.tape = q; draw(); }
  // La destination s'affiche dès l'appui, et l'attente est à la place de la liste : rien ne descend quand les boutiques arrivent
  function vers(but) { st.but = but; st.run = null; st.tard = st.autre = false; startLoading(); st.err = ''; st.places = st.tape = null; aller(); }
  // L'écran de la ville a son adresse : « Retour » ramène au choix des villes
  const VILLE = '#/voyage/ville', surVille = () => location.hash.split('?')[0] === VILLE;
  function aller() { if (surVille()) draw(); else location.hash = VILLE; }
  /* Boutiques des membres CallIt!, vérifiées par l'équipe (16/12/2026, outils/supabase/boutiques-profil.sql) : placées au centre de leur
     ville, elles ouvrent le profil de la boutique (ses lives, ses réseaux). Table absente ou hors connexion : rien ne s'affiche. */
  function loadMembres(lat, lon, radius, run) {
    return rpc('sl_boutiques_pres', { p_lat: lat, p_lon: lon, p_km: radius }).then(rows => { if (st.run !== run) return; const avant = st.membres || []; st.membres = Array.isArray(rows) ? rows : null; if (!st.loading && st.membres && String(avant.map(b => b.user_id)) !== String(st.membres.map(b => b.user_id))) draw(); });
  }
  async function pickPlace(p, attendre) {
    V.trip = { name: p.name, label: p.label || p.name, autres: p.autres, lat: p.lat, lon: p.lon, cc: p.cc, mine: !!p.mine, at: today() };
    saveV(); st.but = null; st.plus = false; st.shops = st.membres = null;
    if (!attendre) { loadTrip(); aller(); return; }
    st.muet = true; const t = V.trip;
    await Promise.race([loadTrip(), new Promise(r => setTimeout(r, 250))]);
    if (V.trip !== t) return;
    st.muet = false; aller();
  }
  function aroundMe() {
    if (!navigator.geolocation) { rate0('Ton appareil ne donne pas sa position.'); return; }
    vers({ name: '', label: tr('Autour de moi'), mine: true });
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = R2(pos.coords.latitude), lon = R2(pos.coords.longitude);
      // Les boutiques sont cherchées tout de suite ; le nom de la ville arrive en même temps et s'ajoute ensuite
      pickPlace({ name: tr('Autour de moi'), label: tr('Autour de moi'), lat, lon, cc: '', mine: true });
      reverse(lat, lon).then(r => {
        if (!V.trip || !V.trip.mine || V.trip.lat !== lat || V.trip.lon !== lon || !r.name) return;
        V.trip.name = r.name; V.trip.label = F('Autour de moi ({0})', r.name); V.trip.cc = r.cc; saveV();
        if (!st.loading) draw(); else { const w = document.getElementById('vywhere'); if (w) w.textContent = V.trip.name; }
      });
    }, () => rate0('Position refusée ou indisponible. Tape plutôt le nom de la ville.'), { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  }

  /* ---------- Profil : fiches CallIt! + étiquettes de l'utilisateur ---------- */
  // Villes au même nom des deux côtés de l'Atlantique (Boston, Paris au Texas…) : une fiche des États-Unis ne sort que pour un voyage aux États-Unis, et inversement.
  const sameSide = (c, l = V.trip) => !l || !l.cc || (c.cc === 'us') === (l.cc === 'US');
  function curatedHere() {
    if (!CURATED || !V.trip) return [];
    const n = norm([V.trip.name, V.trip.label, V.trip.autres].filter(Boolean).join(' '));
    return (CURATED.shops || []).filter(c => sameSide(c) && (c.cities || []).some(k => new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(n)));
  }
  // Fiche CallIt! d'une boutique OpenStreetMap : même nom, dans la même ville (la ville cherchée ou celle de la boutique)
  function curatedFor(s, l = V.trip) { // l : la ville cherchée
    if (!s || !CURATED) return null;
    const where = norm([l && l.name, l && l.label, l && l.autres, s.city, s.addr].filter(Boolean).join(' '));
    return (CURATED.shops || []).find(c => sameSide(c, l) && (c.match || []).some(m => norm(s.name).includes(m)) && (c.cities || []).some(k => new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(where))) || null;
  }
  function tagsOf(s, cur) {
    const set = new Set([...(cur ? cur.tags : []), ...((marks[s.id] && marks[s.id].tags) || []), ...Object.keys(tagCounts(s)).filter(k => tagCounts(s)[k] > 0)]);
    if (openSunday(parseHours(s.hours))) set.add('dimanche');
    return TAGS.filter(t => set.has(t.id));
  }
  /* ---------- Y a-t-il des cartes ? Vert = sûr, orange = à vérifier, gris = pas de cartes selon les visiteurs ---------- */
  // Avis partagés : un avis par appareil et par boutique (identifiant au hasard, sans nom), envoyé à CallIt! et compté pour tous.
  let votes = {}; const askedVotes = new Set();                            // { id: { oui, non } } : avis de tous les visiteurs
  const deviceId = () => {
    let d = load('appareil', '');
    if (!/^[0-9a-f-]{36}$/.test(d)) { d = crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16)); save('appareil', d); }
    return d;
  };
  const rpc = (fn, body) => SUPA_RPC ? fetch(SUPA_RPC + fn, { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null);
  function loadVotes(list) {
    const ids = (list || []).map(s => s.id).filter(id => /^([nwr]\d+|o[0-9a-f]{32})$/.test(id)).slice(0, 300);
    if (!ids.length) return;
    rpc('boutiques_avis_lire', { p_ids: ids }).then(rows => {
      if (!Array.isArray(rows)) return;
      for (const r of rows) votes[r.shop_id] = readTot(r);
      draw();
    });
  }
  const readTot = r => ({ oui: +r.oui || 0, non: +r.non || 0, tags: (r.etiquettes && typeof r.etiquettes === 'object') ? r.etiquettes : {} });
  // Étiquettes des visiteurs : { id: nombre }, en comptant les miennes si elles ne sont pas encore remontées
  function tagCounts(s) {
    const m = marks[s.id], c = Object.assign({}, (votes[s.id] && votes[s.id].tags) || {});
    if (m && !(m.tagsSent && votes[s.id])) for (const t of m.tags || []) c[t] = (+c[t] || 0) + 1;
    return c;
  }
  function sendTags(s) {
    const m = marks[s.id]; if (m) m.tagsSent = false;
    const tags = ((m && m.tags) || []).filter(t => TAG[t] && TAG[t].user);
    rpc('boutique_etiquettes_donner', { p_shop: s.id, p_appareil: deviceId(), p_etiquettes: tags }).then(r => {
      if (r === null) return;
      if (marks[s.id]) { marks[s.id].tagsSent = true; saveMarks(); }
      votes[s.id] = readTot(r); draw();
    });
  }
  /* ---------- Avis écrits des visiteurs (un par appareil et par boutique, visibles par tous, sans nom) ---------- */
  const comments = {};                       // { id: [{ id, texte, jour, mien }] }
  function loadComments(id) {
    rpc('boutique_commentaires_lire', { p_shop: id, p_appareil: deviceId() }).then(rows => { if (Array.isArray(rows)) { comments[id] = rows; draw(); } });
  }
  // Pas d'adresse e-mail, de lien ni de numéro de téléphone dans un avis (même règle côté serveur)
  const badText = t => /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t) || /(https?:\/\/|www\.)/i.test(t) || /\d[\d .-]{7,}\d/.test(t);
  async function sendComment(s, texte) {
    texte = (texte || '').trim().slice(0, 400);
    if (texte && texte.length < 3) return;
    if (badText(texte)) { toast(tr('Pas de lien, d’e-mail ni de numéro de téléphone dans un avis')); return; }
    const r = await fetch(SUPA_RPC + 'boutique_commentaire_donner', { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_shop: s.id, p_appareil: deviceId(), p_texte: texte, p_langue: UI }) }).catch(() => null);
    if (!r || !r.ok) { toast(tr('Envoi impossible. Réessaie plus tard.')); return; }
    st.draft = null; toast(tr(texte ? 'Avis publié, merci !' : 'Avis retiré')); loadComments(s.id);
  }
  function reportComment(id, shopId) {
    rpc('boutique_commentaire_signaler', { p_id: +id, p_appareil: deviceId() });
    if (comments[shopId]) comments[shopId] = comments[shopId].filter(c => c.id !== +id);
    toast(tr('Merci, l’avis a été signalé')); draw();
  }
  // Ce que disent les visiteurs, en comptant mon avis (gardé aussi sur l'appareil) s'il n'est pas encore remonté
  function tally(s) {
    const v = Object.assign({ oui: 0, non: 0 }, votes[s.id]), mine = marks[s.id] && marks[s.id].cartes;
    if (mine != null && !(marks[s.id].sent && votes[s.id])) { if (mine) v.oui++; else v.non++; }
    return v;
  }
  function certainty(s) {
    const v = tally(s), mine = marks[s.id] && marks[s.id].cartes;
    if (mine === false || (v.non >= 2 && v.non > v.oui)) return 'non';
    if (mine === true || (v.oui >= 1 && v.oui >= v.non)) return 'oui';
    const tg = (marks[s.id] && marks[s.id].tags) || [];
    if (s.sure || curatedFor(s) || ['vraie', 'unite', 'scelle'].some(t => tg.includes(t))) return 'oui';
    return 'peut';
  }
  const RANK = { oui: 0, peut: 1, non: 2 };
  function sendVote(s, val) {
    const m = mark(s), before = m.cartes;
    if (before === val) delete m.cartes; else m.cartes = val;
    m.sent = false; cleanMark(s.id); saveMarks(); draw();
    rpc('boutique_avis_donner', { p_shop: s.id, p_appareil: deviceId(), p_cartes: m.cartes == null ? null : m.cartes }).then(r => {
      if (r === null) return; // pas encore de partage possible : l'avis reste sur l'appareil
      if (marks[s.id]) { marks[s.id].sent = true; saveMarks(); }
      votes[s.id] = readTot(r); draw();
    });
    toast(tr(m.cartes == null ? 'Avis retiré' : 'Merci, ton avis aide les autres collectionneurs'));
  }
  function findShop(id) {
    if (st.shops) { const s = st.shops.find(x => x.id === id); if (s) return s; }
    for (const k in cache) { const s = (cache[k].list || []).find(x => x.id === id); if (s) return s; }
    if (marks[id] && marks[id].snap) return marks[id].snap;
    const c = CURATED && (CURATED.shops || []).find(x => x.id === id);
    return c ? { id, name: c.name, city: c.city, kind: 'other', score: 3, hours: '', web: '', addr: c.addr || '', curatedOnly: true } : null;
  }
  function mark(s) {
    const m = marks[s.id] || (marks[s.id] = { tags: [] });
    m.snap = { id: s.id, name: s.name, lat: s.lat, lon: s.lon, kind: s.kind, score: s.score, addr: s.addr, hours: s.hours, web: s.web, city: s.city || (V.trip && V.trip.name) || '', cur: s.cur || '', src: s.src };
    return m;
  }
  function cleanMark(id) { const m = marks[id]; if (m && !m.visited && !(m.tags || []).length && m.cartes == null) delete marks[id]; }

  /* ---------- Affichage ---------- */
  // Pendant qu'une ville s'ouvre, l'écran ne se redessine pas (le mouvement serait coupé) : il se met à jour à l'arrivée
  const draw = () => { if (!isVoyage() || st.muet) return; if (vol) { vol.redessine = true; return; } render(); };
  const PIN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  // Petite Terre qui tourne (05/12/2026 : « une petite terre qui tourne en continu ») : logo d’« En voyage » dans le menu et les tuiles.
  // Continents dessinés d’après une vraie carte du monde, qui glissent derrière un disque (voyage.css, .gb-t) ; immobile si l’appareil demande moins d’animations.
  let gbN = 0;
  const GB_LAND = '<path d="M1.33 5.77C1.57 5.63 2.07 5.36 2.67 5.29C3.26 5.23 4.07 5.40 4.89 5.39C5.70 5.37 6.89 5.20 7.56 5.20C8.22 5.20 8.40 5.20 8.89 5.39C9.38 5.58 10.13 6.02 10.49 6.33C10.84 6.65 11.08 7.03 11.02 7.28C10.96 7.53 10.43 7.62 10.13 7.84C9.84 8.06 9.45 8.32 9.24 8.60C9.04 8.88 8.98 9.45 8.89 9.54C8.80 9.64 8.86 9.21 8.71 9.17C8.56 9.12 8.22 9.20 8.00 9.26C7.78 9.32 7.47 9.39 7.38 9.54C7.29 9.70 7.33 10.06 7.47 10.21C7.60 10.35 7.99 10.24 8.18 10.39C8.37 10.55 8.68 11.12 8.62 11.15C8.56 11.18 8.15 10.76 7.82 10.58C7.50 10.41 6.96 10.32 6.67 10.11C6.37 9.91 6.24 9.58 6.04 9.36C5.85 9.14 5.69 9.01 5.51 8.79C5.33 8.57 5.08 8.27 4.98 8.03C4.87 7.80 5.05 7.62 4.89 7.37C4.73 7.12 4.37 6.70 4.00 6.52C3.63 6.35 3.04 6.33 2.67 6.33C2.30 6.33 2.01 6.55 1.78 6.52C1.54 6.49 1.32 6.27 1.24 6.14C1.17 6.02 1.10 5.91 1.33 5.77ZM9.07 11.15C9.33 11.01 10.07 10.85 10.49 10.96C10.90 11.07 11.16 11.54 11.56 11.81C11.96 12.08 12.71 12.31 12.89 12.57C13.07 12.82 12.81 13.01 12.62 13.32C12.43 13.64 12.03 14.11 11.73 14.46C11.44 14.80 11.11 15.09 10.84 15.40C10.58 15.71 10.31 16.06 10.13 16.34C9.96 16.63 9.90 17.04 9.78 17.10C9.66 17.16 9.45 17.10 9.42 16.72C9.39 16.34 9.56 15.34 9.60 14.83C9.64 14.33 9.81 14.08 9.69 13.70C9.57 13.32 9.02 12.88 8.89 12.57C8.76 12.25 8.86 12.05 8.89 11.81C8.92 11.58 8.80 11.29 9.07 11.15ZM11.11 4.63C11.44 4.37 12.81 4.16 13.33 4.16C13.85 4.16 14.13 4.43 14.22 4.63C14.31 4.84 14.19 5.11 13.87 5.39C13.54 5.67 12.68 6.27 12.27 6.33C11.85 6.40 11.57 6.05 11.38 5.77C11.19 5.48 10.79 4.90 11.11 4.63ZM15.20 8.41C15.10 8.30 15.10 8.00 15.20 7.84C15.30 7.69 15.63 7.59 15.82 7.47C16.01 7.34 16.21 7.23 16.36 7.09C16.50 6.95 16.59 6.68 16.71 6.62C16.83 6.55 16.92 6.76 17.07 6.71C17.21 6.66 17.45 6.49 17.60 6.33C17.75 6.18 17.81 5.94 17.96 5.77C18.10 5.59 18.22 5.33 18.49 5.29C18.76 5.26 19.35 5.40 19.56 5.58C19.76 5.75 19.73 5.97 19.73 6.33C19.73 6.70 19.76 7.45 19.56 7.75C19.35 8.05 18.76 8.00 18.49 8.13C18.22 8.25 18.13 8.46 17.96 8.51C17.78 8.55 17.57 8.52 17.42 8.41C17.27 8.30 17.21 7.92 17.07 7.84C16.92 7.77 16.74 7.83 16.53 7.94C16.33 8.05 16.04 8.43 15.82 8.51C15.60 8.58 15.30 8.52 15.20 8.41ZM14.49 10.02C14.56 9.76 14.77 9.39 14.93 9.17C15.10 8.95 15.14 8.80 15.47 8.69C15.79 8.58 16.50 8.46 16.89 8.51C17.27 8.55 17.45 8.88 17.78 8.98C18.10 9.07 18.61 8.91 18.84 9.07C19.08 9.23 19.04 9.62 19.20 9.92C19.36 10.22 19.60 10.69 19.82 10.87C20.04 11.04 20.55 10.74 20.53 10.96C20.52 11.18 19.90 11.78 19.73 12.19C19.57 12.60 19.66 13.05 19.56 13.42C19.45 13.78 19.32 14.06 19.11 14.36C18.90 14.66 18.55 15.05 18.31 15.21C18.07 15.37 17.87 15.53 17.69 15.31C17.51 15.09 17.35 14.35 17.24 13.89C17.14 13.43 17.14 12.94 17.07 12.57C16.99 12.19 17.01 11.80 16.80 11.62C16.59 11.45 16.13 11.59 15.82 11.53C15.51 11.46 15.16 11.39 14.93 11.24C14.71 11.10 14.56 10.88 14.49 10.68C14.41 10.47 14.41 10.27 14.49 10.02ZM19.56 7.75C19.64 7.39 19.73 6.70 19.73 6.33C19.73 5.97 19.29 5.77 19.56 5.58C19.82 5.39 20.74 5.31 21.33 5.20C21.93 5.09 22.37 5.00 23.11 4.92C23.85 4.84 24.89 4.70 25.78 4.73C26.67 4.76 27.56 5.00 28.44 5.11C29.33 5.22 30.53 5.28 31.11 5.39C31.69 5.50 31.88 5.61 31.91 5.77C31.94 5.92 31.57 6.21 31.29 6.33C31.01 6.46 30.55 6.33 30.22 6.52C29.90 6.71 29.60 7.18 29.33 7.47C29.07 7.75 28.92 8.02 28.62 8.22C28.33 8.43 27.85 8.54 27.56 8.69C27.26 8.85 26.99 8.98 26.84 9.17C26.70 9.36 26.84 9.67 26.67 9.83C26.49 9.99 25.96 9.94 25.78 10.11C25.60 10.28 25.69 10.69 25.60 10.87C25.51 11.04 25.36 11.18 25.24 11.15C25.13 11.12 24.98 10.66 24.89 10.68C24.80 10.69 24.80 11.28 24.71 11.24C24.62 11.21 24.50 10.71 24.36 10.49C24.21 10.27 24.03 9.91 23.82 9.92C23.61 9.94 23.27 10.36 23.11 10.58C22.95 10.80 22.96 11.32 22.84 11.24C22.73 11.17 22.56 10.38 22.40 10.11C22.24 9.84 22.09 9.73 21.87 9.64C21.64 9.54 21.27 9.42 21.07 9.54C20.86 9.67 20.81 10.19 20.62 10.39C20.43 10.60 20.15 11.01 19.91 10.77C19.67 10.54 19.32 9.36 19.20 8.98C19.08 8.60 19.14 8.71 19.20 8.51C19.26 8.30 19.47 8.11 19.56 7.75ZM26.13 14.08C26.22 13.79 26.61 13.76 26.84 13.61C27.08 13.45 27.33 13.21 27.56 13.13C27.78 13.05 28.00 13.15 28.18 13.13C28.36 13.12 28.49 12.94 28.62 13.04C28.76 13.13 28.81 13.46 28.98 13.70C29.14 13.94 29.54 14.16 29.60 14.46C29.66 14.75 29.51 15.31 29.33 15.49C29.16 15.68 28.81 15.68 28.53 15.59C28.25 15.49 28.01 14.97 27.64 14.93C27.27 14.88 26.56 15.45 26.31 15.31C26.06 15.16 26.04 14.36 26.13 14.08Z"/>';
  function globe(w = 18) {
    const id = 'gbc' + (++gbN);
    return `<svg class="gb" width="${w}" height="${w}" viewBox="1.6 1.6 20.8 20.8" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><radialGradient id="${id}g" cx=".42" cy=".4" r=".62"><stop offset=".55" stop-color="currentColor" stop-opacity="0"/><stop offset="1" stop-color="currentColor" stop-opacity=".22"/></radialGradient><clipPath id="${id}"><circle cx="12" cy="12" r="8.6"/></clipPath><g clip-path="url(#${id})" stroke="none" fill="currentColor"><circle cx="12" cy="12" r="8.4" fill-opacity=".16"/><g class="gb-t">${GB_LAND}<g transform="translate(32 0)">${GB_LAND}</g></g><circle cx="12" cy="12" r="8.6" fill="url(#${id}g)"/></g><circle cx="12" cy="12" r="8.6"/></svg>`;
  }
  const STAMP = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>';
  const kindLabel = s => KINDS[s.kind] ? KINDS[s.kind][0] : 'Boutique';

  /* ---------- Chargement : un petit voyageur (une recherche sur deux, une voyageuse), sac à dos sur le dos,
     marche sur une petite planète qui tourne ; des cartes s'envolent de son sac et le drapeau de la ville passe sous ses pieds.
     Images en pixel art dans img/voyage/ (faites avec PixelLab), agrandies ×2 sans flou. ---------- */
  const scene = () => `<div class="vy-scene" aria-hidden="true">
        <div class="vy-planet"><img src="${surSite('img/voyage/')}planete.png" alt="" width="96" height="96"><span class="vy-pflag"></span><span class="vy-pflag b"></span></div>
        <div class="vy-walker ${V.wk ? 'voyageuse' : 'voyageur'}"></div>
        <img class="vy-fly" src="${surSite('img/voyage/')}carte.png" alt=""><img class="vy-fly b" src="${surSite('img/voyage/')}carte.png" alt="">
      </div>`;
  // En haut de l'écran d'une ville : son image, ou la scène du voyageur pour une ville qui n'en a pas
  function vue(t) {
    const v = villeDe(t);
    return v ? `<div class="vy-vue" data-ville="${v.id}"><i style="background-image:url(${imgVille(v.id)})"></i></div>` : `<div class="vy-vue">${scene()}</div>`;
  }
  const attente = t => `<p class="pad vy-load-txt${st.tard ? ' tard' : ''}" id="vyloadtxt" role="status" aria-live="polite">${esc(t && !t.mine ? F('En route pour {0}…', t.name) : tr('Je cherche les boutiques autour de toi…'))}</p>`;
  // Messages qui changent pendant l'attente (sans tout redessiner, pour ne pas couper l'animation)
  let loadTimers = [];
  // Début d'une attente : une recherche sur deux, c'est une voyageuse
  function startLoading() { if (!st.loading) { V.wk = !V.wk; saveV(); loadMessages(); } st.loading = true; }
  function loadMessages() {
    loadTimers.forEach(clearTimeout); loadTimers = [];
    [[4000, 'Je fouille les rues à la recherche de cartes…'], [9000, 'Encore un peu de route…'], [16000, 'La carte du monde est très demandée en ce moment, on insiste…']].forEach(([ms, txt]) => loadTimers.push(setTimeout(() => {
      const el = document.getElementById('vyloadtxt'); if (el && st.loading) el.textContent = tr(txt);
    }, ms)));
  }

  const LEVEL = { oui: 'Cartes sûres', peut: 'Cartes à vérifier', non: 'Pas de cartes selon les visiteurs' };
  /* Une ligne = le nom, ce qu'on y trouve (deux étiquettes au plus, ou l'avertissement en rouge) et la distance. Le reste est sur la fiche. */
  const minus = (x, i) => i && UI !== 'de' ? x[0].toLowerCase() + x.slice(1) : x; // les noms allemands gardent leur majuscule
  function dire(tg) {
    const autres = tg.filter(t => t.id !== 'vraie' && t.id !== 'reco'), l = autres.length ? autres : tg, mal = l.find(t => t.warn);
    const mots = [...l.filter(t => !t.warn).slice(0, mal ? 0 : 2), ...(mal ? [mal] : [])];
    return mots.map((t, i) => { const x = esc(minus(tr(t.label), i)); return t.warn ? `<em>${x}</em>` : x; }).join(', ');
  }
  const ligne = (href, lv, nom, sous, d, tampon) => `<a class="line vy-shop vy-${lv}" href="${href}"><span class="mid"><b data-noi18n>${esc(nom)}</b>${sous ? `<span data-noi18n>${sous}</span>` : ''}</span><span class="px">${tampon ? `<span class="vy-stamped" title="${esc(tr('Tamponnée'))}">${STAMP}</span>` : ''}${d != null ? `<span class="num" data-noi18n>${km(d)}</span>` : ''}</span></a>`;
  function shopRow(s) {
    const lv = certainty(s), m = marks[s.id], mots = dire(tagsOf(s, curatedFor(s)));
    return ligne('#/boutique/' + encodeURIComponent(s.id), lv, s.name, lv === 'non' ? esc(tr(LEVEL.non)) : mots || (lv === 'peut' ? esc(tr(kindLabel(s))) : ''), s.d, m && m.visited);
  }
  const membreRow = b => ligne('#/salles/u/' + encodeURIComponent(b.user_id), 'oui', b.nom, '✓ ' + esc(tr('Boutique')) + ' CallIt!', null);
  const curatedRow = c => ligne('#/boutique/' + encodeURIComponent(c.id), 'oui', c.name, dire(c.tags.map(id => TAG[id]).filter(Boolean)), null);
  function currencyBox() {
    const cc = V.trip && V.trip.cc, local = cc && CUR_OF[cc], mine = userCur();
    if (!local || local === mine || !rate(local) || !rate(mine)) return '';
    const ref = rate(local) / rate(mine) > 20 ? 1000 : 10;
    const conv = v => v / rate(local) * rate(mine);
    const amt = NUMV(st.amount, null);
    return `<div class="pad vy-change"><div class="panel stack" style="gap:8px"><b style="font-size:var(--t-m)">${esc(F('Là-bas, on paie en {0}', local))}</b>
      <div class="small">${esc(money(ref, local))} ≈ <b>${esc(money(conv(ref), mine))}</b> · ${RATES.approx ? esc(tr('taux approximatif')) : esc(F('taux BCE du {0}', fdateShort(RATES.date)))}</div>
      <label class="vy-conv"><span class="sr">Prix affiché en boutique</span><input id="vyamt" inputmode="decimal" autocomplete="off" placeholder="${esc(tr('Prix en boutique'))} (${esc(local)})" value="${esc(st.amount)}"><span id="vyconv" class="num">${amt != null ? '≈ ' + esc(money(conv(amt), mine)) : ''}</span></label>
      <div class="small">Ta banque ajoute souvent des frais de change : regarde-les avant de payer.</div></div></div>`;
  }
  function passport() {
    const stamps = Object.entries(marks).filter(([, m]) => m.visited && m.snap).sort((a, b) => b[1].visited.localeCompare(a[1].visited));
    if (!stamps.length) return '';
    const cities = new Set(stamps.map(([, m]) => norm(m.snap.city || '')).filter(Boolean));
    return `<div class="sect between"><h2 class="h2">Mon passeport</h2><span class="sub">${esc(F(stamps.length > 1 ? '{0} boutiques' : '{0} boutique', stamps.length))}${cities.size ? ' · ' + esc(F(cities.size > 1 ? '{0} villes' : '{0} ville', cities.size)) : ''}</span></div>
      <div class="vy-pass">${stamps.slice(0, 24).map(([id, m]) => `<a class="vy-stamp" href="#/boutique/${encodeURIComponent(id)}"><b data-noi18n>${esc(m.snap.name)}</b><span>${esc(m.snap.city || '')}</span><span>${esc(fdateShort(m.visited))}</span></a>`).join('')}</div>`;
  }
  const FLECHE = '<svg class="vy-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const champ = val => `<form class="pad vy-champ" id="vyform" role="search"><label for="vyq" class="sr">Ville</label><input id="vyq" class="search" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(tr('Boutiques de cartes à…'))}" value="${esc(val || '')}"><button type="button" class="vy-pos" data-act="vyme" aria-label="${esc(tr('Autour de moi'))}" title="${esc(tr('Autour de moi'))}">${PIN}</button></form>`;
  const erreur = encore => st.err ? `<div class="pad vy-err"><div class="note" role="alert">${esc(tr(st.err))}${encore ? ' <button class="btn small" data-act="vyretry">Réessayer</button>' : ''}</div></div>` : '';
  /* Bas de page (01/01/2027 : « ça donne pas trop envie de cliquer ») : deux images à toucher au lieu de liens gris. Le nom d'OpenStreetMap est
     le seul que sa licence oblige à écrire ici ; Overture Maps est cité sur la fiche de chaque boutique qui en vient. */
  const invite = (img, nom, k) => `<button type="button" class="vy-ville" data-act="vybout" data-v="${k}"><i style="background-image:url(${surSite('img/voyage/' + img + '.webp')})"></i><b data-noi18n>${esc(tr(nom))}</b></button>`;
  const bas = () => `<div class="vy-villes vy-invite">${invite('ajouter', 'Boutique oubliée ?', 'autre')}${invite('boutique', 'Ajoute ta boutique', 'mienne')}</div>
    <p class="pad small vy-src"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></p>`;
  const combien = n => `<span class="sub">${esc(F(n > 1 ? '{0} boutiques' : '{0} boutique', n))}</span>`;
  const partie = (titre, n, rows) => `<div class="sect between"><h2 class="h2">${titre}</h2>${n ? combien(n) : ''}</div>${rows ? `<div class="list">${rows}</div>` : ''}`;

  /* Le choix de la ville (01/01/2027, maquette validée) : le champ, puis les villes en image */
  function viewVilles() {
    const t = V.trip, der = t && !t.mine && !villeDe(t) ? t : null; // la dernière ville, si elle n'est pas dans les images
    return `<div class="top top-start">${backBtn()}<h1 class="title">En voyage</h1></div>
    ${champ(st.tape)}${erreur()}
    ${der ? `<div class="pad vy-der"><button type="button" class="chip" data-act="vyder" data-noi18n>${esc(der.name)}</button></div>` : ''}
    <div class="vy-villes">${VILLES.map(v => `<button type="button" class="vy-ville" data-act="vyville" data-v="${v.id}"><i style="background-image:url(${imgVille(v.id)})"></i><b data-noi18n>${esc(tr(v.nom))}</b></button>`).join('')}</div>
    ${passport()}${bas()}${tabs('')}`;
  }
  /* Une ville : ce qui est sûr d'abord (Repérées par CallIt!, puis les autres boutiques de cartes), le reste replié.
     Une boutique avec un avertissement passe à la fin de sa partie. */
  function viewVoyage() {
    const t = V.trip, vu = (st.loading && st.but) || t;
    if (!surVille() || !vu || st.tape != null) return viewVilles();
    const haut = `<div class="top top-start">${backBtn('#/voyage')}<h1 class="title" id="vywhere" data-noi18n>${esc(vu.name || vu.label)}</h1>${boutonMenu('vyrayon', V.radius + ' km', false, tr('Distance'))}</div>`;
    const choix = st.places && !st.loading ? `<div class="pad small vy-ou"><span class="vy-ou-n" data-noi18n>${esc(vu.label)}</span><button class="linkbtn small" data-act="vyautre" aria-expanded="${st.autre}">Pas cette ville ?</button></div>${st.autre ? `<div class="pad chips wrap vy-autres">${st.places.slice(1).map((p, i) => `<button class="chip" data-act="vyplace" data-v="${i + 1}" data-noi18n>${esc(p.label)}</button>`).join('')}</div>` : ''}` : '';
    let prem = '', suite = '';
    if (!st.loading && t && (st.shops || st.err)) {
      const list = (st.shops || []).slice().sort((a, b) => a.d - b.d), cur = curatedHere(), lv = new Map(list.map(s => [s.id, certainty(s)]));
      const seules = cur.filter(c => !list.some(s => (c.match || []).some(m => norm(s.name).includes(m)))), mal = tg => tg.some(x => x && x.warn) ? 1 : 0;
      const rep = [...list.filter(s => lv.get(s.id) !== 'non' && curatedFor(s)).map(s => [mal(tagsOf(s, curatedFor(s))), shopRow(s)]), ...seules.map(c => [mal(c.tags.map(id => TAG[id])), curatedRow(c)])].sort((a, b) => a[0] - b[0]).map(x => x[1]);
      rep.unshift(...(st.membres || []).map(membreRow));
      const reste = list.filter(s => lv.get(s.id) === 'non' || !curatedFor(s)), sures = reste.filter(s => lv.get(s.id) === 'oui').sort((a, b) => mal(tagsOf(a)) - mal(tagsOf(b)));
      const peut = reste.filter(s => lv.get(s.id) !== 'oui').sort((a, b) => RANK[lv.get(a.id)] - RANK[lv.get(b.id)]);
      const plis = peut.length ? `<div class="list vy-plus"><button type="button" class="line" data-act="vyplus" aria-expanded="${st.plus}" aria-controls="vyplus"><span class="mid"><b>Jouets, BD, jeux vidéo</b><span>Peut-être des cartes</span></span><span class="px"><span class="num">${peut.length}</span>${FLECHE}</span></button></div>${st.plus ? `<div class="list vy-suite" id="vyplus">${peut.map(shopRow).join('')}</div>` : ''}` : '';
      const blocs = [rep.length && partie('Repérées par CallIt!', rep.length, rep.join('')),
        sures.length ? partie(tr(rep.length ? 'Autres boutiques' : 'Boutiques de cartes'), sures.length, sures.map(shopRow).join('')) + plis : plis && partie('À vérifier', 0, '') + plis].filter(Boolean);
      if (!blocs.length && !st.err) blocs.push(`<div class="pad vy-err"><div class="note">${esc(tr('Aucune boutique trouvée dans ce rayon. Essaie un rayon plus large.'))}</div></div>`);
      prem = blocs[0] || ''; suite = blocs.slice(1).join('');
    } else { // l'attente : une ville gardée d'une autre fois, ou une recherche en cours
      if (!st.loading && !st.pending) { st.pending = true; st.tard = true; setTimeout(() => { st.pending = false; loadTrip(); }, 0); }
      prem = attente(vu);
    }
    return `${haut}<div class="vy-pg">${vue(vu)}<div class="vy-rep">${choix}${erreur(true)}${prem}</div><div class="vy-aut">${suite}${st.loading ? '' : currencyBox()}${bas()}</div></div>${tabs('')}`;
  }

  /* ---------- D'une image à l'écran de sa ville, et retour (01/01/2027) ----------
     L'image touchée grandit jusqu'en haut de l'écran de la ville pendant que la liste monte par-dessus les autres villes ; au retour,
     elle reprend sa place. Aucune image en fondu, et seuls transform et la découpe bougent. Appelé par app/transitions.js. */
  let vol = null;
  const DOUX = { duration: 420, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'both' };
  const versVille = h => h === VILLE, versChoix = h => h === '#/voyage';
  function partir(de, a) { // vrai : l'écran change avec ce mouvement, pas avec le glissé des autres pages
    if (vol) finVol();
    const v = villeDe(V.trip); if (!v || st.loading && st.but || !(versChoix(de) && versVille(a) || versVille(de) && versChoix(a))) return false;
    const im = app.querySelector(versChoix(de) ? `.vy-ville[data-v="${v.id}"]` : `.vy-vue[data-ville="${v.id}"]`), r = im && im.getBoundingClientRect();
    if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return false;
    im.style.visibility = 'hidden';
    const ancien = document.createElement('div'); ancien.className = 'vy-ancien'; ancien.inert = true; ancien.setAttribute('aria-hidden', 'true');
    const b = app.getBoundingClientRect(), copie = app.cloneNode(true); /* garde #app : ses styles en dépendent */ copie.querySelectorAll('.tabs').forEach(x => x.remove()); copie.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    Object.assign(copie.style, { position: 'absolute', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', margin: 0 }); ancien.append(copie);
    vol = { v, vers: versVille(a), r, ancien, anims: [] };
    requestAnimationFrame(voler); // après le dessin du nouvel écran, avant qu'il se voie
    return true;
  }
  function voler() {
    const x = vol; if (!x || x.vole) return; x.vole = true;
    const im = app.querySelector(x.vers ? `.vy-vue[data-ville="${x.v.id}"]` : `.vy-ville[data-v="${x.v.id}"]`), q = im && im.getBoundingClientRect();
    if (!q || q.bottom < 0 || q.top > innerHeight) return finVol();
    const joue = (el, k, o = DOUX) => { const n = el.animate(k, o); x.anims.push(n); return n; };
    // L'image entière (8 × 5) posée à sa taille finale en haut de l'écran : dans une ville, on n'en voit qu'une bande
    const grand = x.vers ? q : x.r, petit = x.vers ? x.r : q, W = Math.max(512, grand.width), H = W * 5 / 8, L = grand.left + (grand.width - W) / 2, T = grand.top + (grand.height - H) * .34, k = petit.width / W;
    const url = `url(${imgVille(x.v.id)})`, voile = document.createElement('i'), f = x.image = document.createElement('i'); f.className = 'vy-vol'; f.append(voile);
    Object.assign(f.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px', backgroundImage: url });
    voile.innerHTML = `<b data-noi18n style="font-size:${20 / k}px;left:${12 / k}px;bottom:${8 / k}px">${esc(tr(x.v.nom))}</b>`;
    // Le fond de la page, d'abord caché sous l'image, la suit et recouvre les villes restées autour d'elle
    const M = 24, m = x.marge = document.createElement('i'), fond = getComputedStyle(document.body).backgroundColor; m.className = 'vy-marge';
    Object.assign(m.style, { left: grand.left - M + 'px', top: grand.top - 8 + 'px', width: grand.width + 2 * M + 'px', height: grand.height + 16 + 'px', background: fond });
    const mP = { transform: `translate(${petit.left - grand.left + M}px, ${petit.top - grand.top + 8}px) scale(${petit.width / (grand.width + 2 * M)}, ${petit.height / (grand.height + 16)})` }, mG = { transform: 'none' };
    // Le cadre visible va tout droit d'une place à l'autre : l'agrandissement et la découpe sont recalculés à chaque pas
    const pas = Array.from({ length: 13 }, (_, i) => {
      const p = i / 12, va = (a, b) => a + (b - a) * p, s = va(k, 1), l = va(0, grand.left - L), h = va(0, grand.top - T), lw = va(petit.width, grand.width) / s, lh = va(petit.height, grand.height) / s;
      return { transform: `translate(${va(petit.left, grand.left) - l * s - L}px, ${va(petit.top, grand.top) - h * s - T}px) scale(${s})`, clipPath: `inset(${h}px ${W - l - lw}px ${H - h - lh}px ${l}px round ${18 / s}px)` };
    });
    // Toute la liste se déplace d'un bloc
    const bouge = (ou, images) => { const l = [...ou.querySelectorAll('.vy-rep, .vy-aut')], y = Math.min(...l.map(e => e.getBoundingClientRect().top)); l.forEach(e => joue(e, images({ transform: `translateY(${Math.max(0, innerHeight - y)}px)` }))); };
    im.style.visibility = 'hidden'; x.cache = im;
    if (x.vers) { // la ville arrive : l'ancien écran reste dessous, l'en-tête et la liste passent par-dessus
      app.prepend(x.ancien); app.classList.add('vy-arrive'); app.style.setProperty('--vy-fond', fond);
      joue(app.querySelector(':scope > .top'), [{ opacity: 0 }, { opacity: 1 }], { duration: 220, fill: 'both' });
      bouge(app, l => [l, { transform: 'none' }]);
      app.append(m, f);
    } else { // le choix des villes est déjà là, dessous : la liste redescend et l'en-tête de la ville s'efface
      x.ancien.classList.add('vy-part'); x.ancien.style.setProperty('--vy-fond', fond); app.append(x.ancien, m, f);
      x.ancien.querySelectorAll('.top').forEach(t => joue(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }));
      bouge(x.ancien, l => [{ transform: 'none' }, l]);
    }
    joue(m, x.vers ? [mP, mG] : [mG, mP]);
    joue(voile, x.vers ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: x.vers ? 0 : 260, fill: 'both' });
    joue(f, x.vers ? pas : pas.reverse()).finished.then(() => { if (vol === x) finVol(); }, () => {});
  }
  function finVol() {
    const x = vol; if (!x) return; vol = null;
    x.anims.forEach(a => a.cancel()); x.ancien.remove(); if (x.image) { x.image.remove(); x.marge.remove(); } if (x.cache) x.cache.style.visibility = '';
    app.classList.remove('vy-arrive'); app.style.removeProperty('--vy-fond');
    if (x.redessine) draw();
  }
  window.CallItVoyage = { partir };
  /* « Ajoute ta boutique » et « Boutique oubliée ? » (01/01/2027) : une petite fenêtre dans l'appli, pas un e-mail. La demande arrive à l'équipe
     dans « Nous écrire » (il faut un compte), et la réponse au même endroit. Rien n'est publié tout seul. */
  const VEND = ['unite', 'scelle', 'gradees', 'japonais', 'rachat', 'tournois'];
  function feuilleBoutique(k, v0, partir0) {
    const mienne = k === 'mienne', t = V.trip, v = v0 || { nom: '', ville: surVille() && t && !(t.mine && t.name === tr('Autour de moi')) ? t.name : '', lien: '', tags: [] };
    const d = document.createElement('dialog'); d.className = 'sheet vy-feuille' + (mienne ? '' : ' autre'); d.setAttribute('aria-labelledby', 'vybt');
    const champ1 = (n, nom, max, plus = '') => `<label class="vy-f"><span>${esc(tr(nom))}</span><input class="fld" name="${n}" maxlength="${max}" autocomplete="off" value="${esc(v[n])}"${plus}></label>`;
    d.innerHTML = `<div class="vy-vue" aria-hidden="true"><i style="background-image:url(${surSite('img/voyage/' + (mienne ? 'boutique' : 'ajouter') + '.webp')})"></i></div>
      <form class="sheet-in" novalidate tabindex="-1" autofocus><h2 class="h2" id="vybt">${esc(tr(mienne ? 'Ajoute ta boutique' : 'Boutique oubliée ?'))}</h2>
      ${champ1('nom', 'Nom', 60)}${champ1('ville', 'Ville', 60)}${champ1('lien', mienne ? 'Site ou réseau' : 'Adresse ou lien', 200, ` placeholder="${esc(tr('facultatif'))}"`)}
      <div class="vy-f"><span id="vytl">${esc(tr('On y trouve'))}</span><button type="button" class="fld vy-choix" data-f="choix" aria-expanded="false" aria-controls="vytags" aria-labelledby="vytl vytc"><span id="vytc"></span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/><path class="v" d="M12 5v14"/></svg></button></div>
      <div class="chips wrap" id="vytags" role="group" aria-labelledby="vytl" hidden>${VEND.map(id => `<button type="button" class="chip${v.tags.includes(id) ? ' on' : ''}" data-tag="${id}" aria-pressed="${v.tags.includes(id)}">${esc(tr(TAG[id].label))}</button>`).join('')}</div>
      <p class="small vy-f-err" role="alert"></p>
      <p class="small vy-f-note">${esc(tr('On vérifie chaque boutique avant de l’ajouter.'))}</p>
      <div class="btns"><button type="button" class="btn" data-f="non">${esc(tr('Annuler'))}</button><button class="btn primary">${esc(tr('Envoyer'))}</button></div></form>`;
    const f = d.querySelector('form'), err = d.querySelector('.vy-f-err'), go = f.querySelector('.primary');
    const choix = f.querySelector('.vy-choix'), tags = f.querySelector('#vytags');
    const dire = () => { const c = f.querySelector('#vytc'); c.textContent = v.tags.length ? VEND.filter(x => v.tags.includes(x)).map(x => tr(TAG[x].label)).join(', ') : tr('facultatif'); c.classList.toggle('mis', !!v.tags.length); };
    dire();
    const lire = () => { for (const n of ['nom', 'ville', 'lien']) v[n] = f.elements[n].value.trim(); };
    d.addEventListener('click', e => {
      const c = e.target.closest('[data-tag]');
      if (c) { const on = !v.tags.includes(c.dataset.tag); v.tags = on ? [...v.tags, c.dataset.tag] : v.tags.filter(x => x !== c.dataset.tag); c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); dire(); }
      else if (e.target.closest('[data-f="choix"]')) { tags.hidden = !tags.hidden; choix.setAttribute('aria-expanded', !tags.hidden); if (!tags.hidden && !calmMotion()) tags.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)' }], { duration: 200, easing: 'ease-out' }); }
      else if (e.target === d || e.target.closest('[data-f="non"]')) d.close();
    });
    f.addEventListener('input', () => { err.textContent = ''; });
    f.addEventListener('submit', async e => {
      e.preventDefault(); lire(); if (go.disabled) return;
      const vide = v.nom.length < 2 ? 'nom' : v.ville.length < 2 ? 'ville' : '';
      if (vide) { err.textContent = tr(vide === 'nom' ? 'Écris le nom de la boutique.' : 'Écris la ville de la boutique.'); f.elements[vide].focus(); return; }
      go.disabled = true;
      try {
        if (!me) await supa();
        if (!me) { d.close(); demandeCompte({ pour: tr('Pour qu’on puisse te répondre.'), apres: () => feuilleBoutique(k, v, true) }); return; }
        await CallItEcrire.envoyer([mienne ? 'Ma boutique à ajouter' : 'Boutique à ajouter', 'Nom : ' + v.nom, 'Ville : ' + v.ville, v.lien && 'Lien : ' + v.lien, v.tags.length && 'On y trouve : ' + v.tags.map(x => TAG[x].label).join(', ')].filter(Boolean).join('\n'));
      } catch (er) { go.disabled = false; err.textContent = tr('Envoi impossible. Réessaie plus tard.'); return; }
      f.innerHTML = `<h2 class="h2" id="vybt">${esc(tr('Merci, c’est bien reçu !'))}</h2><p class="vy-f-ok">${esc(tr('On vérifie la boutique avant de l’ajouter. Notre réponse arrivera dans « Nous écrire ».'))}</p><div class="btns"><button type="button" class="btn" data-f="non">${esc(tr('Fermer'))}</button></div>`;
    });
    d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal(); if (partir0) f.requestSubmit();
  }
  // « Jouets, BD, jeux vidéo » : la liste se déroule sous la ligne, puis s'y range
  const replie = () => document.getElementById('vyplus');
  function deplier() {
    const o = { duration: 240, easing: 'cubic-bezier(.3,.9,.3,1)' }, ferme = { clipPath: 'inset(0 0 100% 0)' }, ouvert = { clipPath: 'inset(0 0 0% 0)' };
    const fin = () => { st.plus = !st.plus; draw(); }, l = replie();
    if (calmMotion()) return fin();
    if (st.plus && l) { l.animate([ouvert, ferme], { ...o, fill: 'forwards' }).onfinish = fin; return; }
    fin(); const n = replie(); if (n) n.animate([ferme, ouvert], o);
    const c = app.querySelector('.vy-plus .vy-chev'); if (c) c.animate([{ transform: 'none' }, { transform: 'rotate(180deg)' }], o);
  }

  // « Il y a des cartes ? » : la couleur de la boutique suit l'avis des visiteurs
  function voteBlock(s) {
    if (s.curatedOnly) return '';
    const v = tally(s), mine = marks[s.id] && marks[s.id].cartes, lv = certainty(s);
    const said = v.oui + v.non ? (v.oui ? F(v.oui > 1 ? '{0} visiteurs ont trouvé des cartes' : '{0} visiteur a trouvé des cartes', v.oui) : '') + (v.oui && v.non ? ' · ' : '') + (v.non ? F(v.non > 1 ? '{0} n’en ont pas trouvé' : '{0} n’en a pas trouvé', v.non) : '') : tr('Pas encore d’avis');
    return `<div class="pad" style="margin-top:14px"><div class="vy-vote vy-${lv}"><div class="vy-vote-head"><span class="vy-dot"></span><b>${esc(tr(LEVEL[lv]))}</b><span class="small">${esc(said)}</span></div>
      <div class="vy-vote-row"><span>Il y a des cartes ?</span><span class="row" style="gap:8px"><button class="chip ${mine === true ? 'on' : ''}" data-act="vycartes" data-id="${esc(s.id)}" data-v="1" aria-pressed="${mine === true}">Oui</button><button class="chip ${mine === false ? 'on' : ''}" data-act="vycartes" data-id="${esc(s.id)}" data-v="0" aria-pressed="${mine === false}">Non</button></span></div></div></div>`;
  }
  function reviews(s) {
    const list = comments[s.id] || [];
    if (!list.length) return '';
    return `<div class="sect between"><h2 class="h2">Avis des visiteurs</h2><span class="sub">${esc(F(list.length > 1 ? '{0} avis' : '{0} avis', list.length))}</span></div>
      <div class="pad stack vy-revs" style="gap:8px">${list.map(c => `<div class="vy-rev"><p data-noi18n>${esc(c.texte)}</p><div class="vy-rev-foot"><span>${esc(c.mien ? tr('Ton avis') : tr('Un visiteur'))} · ${esc(fdateShort(String(c.jour)))}</span>${c.mien ? '' : `<button class="vy-link" data-act="vyreport" data-id="${esc(s.id)}" data-v="${+c.id}">Signaler</button>`}</div></div>`).join('')}</div>`;
  }
  function writeBox(s) {
    const mine = (comments[s.id] || []).find(c => c.mien);
    const val = st.draft != null && st.draftFor === s.id ? st.draft : mine ? mine.texte : '';
    return `<form class="vy-write" data-id="${esc(s.id)}" id="vywrite"><label for="vytxt" class="sr">Ton avis sur la boutique</label><textarea id="vytxt" maxlength="400" rows="3" placeholder="${esc(tr('Ton avis sur la boutique : accueil, choix, prix…'))}">${esc(val)}</textarea>
      <div class="vy-write-row"><span class="small">Visible par tous, sans ton nom.</span><span class="row" style="gap:8px">${mine ? '<button type="button" class="btn small" data-act="vyunsay">Retirer</button>' : ''}<button class="btn small primary" type="submit">${mine ? 'Modifier' : 'Publier'}</button></span></div></form>`;
  }
  function viewShop(id) {
    const cur0 = CURATED && (CURATED.shops || []).find(c => c.id === id);
    const s = findShop(id);
    if (!s) {
      if (!CURATED) loadCurated().then(draw);
      return `<div class="top">${backBtn()}<h1 class="title">Boutique</h1></div><div class="pad"><div class="note">${esc(tr(CURATED ? 'Cette boutique n’est plus dans les recherches gardées sur l’appareil. Cherche à nouveau la ville.' : 'Chargement…'))}</div><a class="btn small" style="margin-top:12px" href="#/voyage">En voyage</a></div>${tabs('')}`;
    }
    const cur = cur0 || curatedFor(s), tg = tagsOf(s, cur), m = marks[s.id] || { tags: [] }, h = parseHours(s.hours);
    // Alerte fiabilité : seulement si au moins 2 visiteurs la donnent (ou moi, ou la fiche CallIt!)
    const alerts = tg.filter(t => t.alert && ((m.tags || []).includes(t.id) || (cur && cur.tags.includes(t.id)) || (tagCounts(s)[t.id] || 0) >= 2));
    const today0 = (new Date().getDay() + 6) % 7;
    const hours = h ? `<table class="vy-hours">${h.map((x, i) => `<tr class="${i === today0 ? 'today' : ''}"><th>${esc(dayName(i))}</th><td>${x == null ? '—' : x ? esc(x) : esc(tr('fermé'))}</td></tr>`).join('')}</table>`
      : s.hours ? `<div class="small" data-noi18n>${esc(s.hours)}</div>` : (s.src === 'ov' ? `<div class="small">Horaires non indiqués. Vérifie sur le site de la boutique ou sur place.</div>` : `<div class="small">Horaires non indiqués sur OpenStreetMap.</div>`);
    return `<div class="top">${backBtn()}<h1 class="title" data-noi18n>${esc(s.name)}</h1></div>
    <div class="pad"><p class="sub" style="margin-top:0">
${esc(tr(kindLabel(s)))}${s.d != null && !s.curatedOnly ? ' · ' + esc(km(s.d)) + ' ' + esc(tr(V.trip && V.trip.mine ? 'de toi' : 'du centre')) : ''}${s.city && s.curatedOnly ? ' · ' + esc(s.city) : ''}</p>${s.addr ? `<button class="vy-addr small" data-act="vygo" data-id="${esc(s.id)}" data-noi18n>${PIN}<span>${esc(s.addr)}</span></button>` : ''}</div>
    ${alerts.length ? `<div class="pad" style="margin-top:10px"><div class="vy-alert" role="note"><b>Alerte fiabilité</b> · ${alerts.map(t => esc(tr(t.label))).join(' · ')}</div></div>` : ''}
    <div class="pad row" style="flex-wrap:wrap;gap:8px;margin-top:12px"><button class="btn small primary" data-act="vygo" data-id="${esc(s.id)}">Itinéraire</button>${s.web ? `<a class="btn small" href="${esc(s.web)}" target="_blank" rel="noopener nofollow">Site de la boutique</a>` : ''}${!s.curatedOnly && /^[nwr]\d/.test(s.id) ? `<a class="btn small" href="https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[s.id[0]]}/${esc(s.id.slice(1))}" target="_blank" rel="noopener">Voir sur OpenStreetMap</a>` : ''}</div>
    ${voteBlock(s)}
    <div class="sect"><h2 class="h2">Profil CallIt!</h2></div>
    <div class="pad stack" style="gap:8px">${tg.length ? `<div class="vy-tags big">${tg.map(t => { const n = tagCounts(s)[t.id]; return `<span class="vy-tag ${t.warn ? 'alert' : ''}">${esc(t.label)}${n > 1 ? ` <span class="vy-n">${n}</span>` : ''}</span>`; }).join('')}</div>` : '<p class="small" style="margin:0">Pas encore de profil. Ajoute tes étiquettes ci-dessous après ta visite.</p>'}
    ${cur ? `<div class="note"><b>Repérée par CallIt!</b> · ${esc(tr(cur.text))}<div class="small" style="margin-top:4px">${esc(F('Relevé du {0} à partir de sources publiques. À confirmer sur place.', fdateShort(cur.date || CURATED.date)))}${cur.src && cur.src.length ? '<br>' + esc(tr('Sources :')) + ' ' + cur.src.map(x => esc(tr(x))).join(', ') : ''}</div></div>` : ''}</div>
    <div class="sect"><h2 class="h2">Horaires</h2></div><div class="pad">${hours}${h ? '<div class="small" style="margin-top:6px">D’après OpenStreetMap. Vérifie sur le site de la boutique avant de faire le trajet.</div>' : ''}</div>
    ${s.curatedOnly ? '' : reviews(s)}
    <div class="sect"><h2 class="h2">Mon avis</h2></div>
    <div class="pad"><div class="chips wrap">${TAGS.filter(t => t.user).map(t => `<button class="chip ${(m.tags || []).includes(t.id) ? 'on' : ''}" data-act="vytag" data-id="${esc(s.id)}" data-v="${t.id}" aria-pressed="${(m.tags || []).includes(t.id)}">${esc(t.label)}</button>`).join('')}</div>
    ${s.curatedOnly ? (me ? '' : '<p class="small">Tes étiquettes restent sur ton appareil.</p>') : `<p class="small">Tes étiquettes sont partagées avec les autres collectionneurs, sans ton nom.</p>${writeBox(s)}`}
    <button class="btn ${m.visited ? '' : 'primary'}" data-act="vystamp" data-id="${esc(s.id)}" style="margin-top:6px">${STAMP}&nbsp; ${m.visited ? esc(F('Tamponnée le {0} (retirer)', fdateShort(m.visited))) : esc(tr('Tamponner mon passeport'))}</button></div>
    <p class="pad small" style="margin-top:18px">Tu tiens cette boutique ? Écris-nous à <a href="mailto:request@callitcards.com">request@callitcards.com</a> pour compléter sa fiche.</p>
    ${!s.curatedOnly ? (s.src === 'ov' ? '<p class="pad small">Données : <a href="https://overturemaps.org/" target="_blank" rel="noopener">Overture Maps Foundation</a> (licence CDLA Permissive 2.0).</p>' : '<p class="pad small">Données : © les contributeurs d’' + (UI === 'fr' ? '' : ' ') + '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (licence ODbL).</p>') : ''}${tabs('')}`;
  }

  /* ---------- Itinéraire : l'utilisateur choisit son appli (Google Maps, Waze, Plans…) ---------- */
  // Liens web « universels » : sur téléphone, ils ouvrent l'appli si elle est installée, sinon le site.
  const APPLE = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  function routeApps(s) {
    const ll = s.curatedOnly ? null : s.lat + ',' + s.lon, q = encodeURIComponent(s.name + (s.city ? ', ' + s.city : ''));
    const apps = [
      ['google', 'Google Maps', ll ? 'https://www.google.com/maps/dir/?api=1&destination=' + ll : 'https://www.google.com/maps/search/?api=1&query=' + q],
      ['waze', 'Waze', ll ? 'https://waze.com/ul?ll=' + ll + '&navigate=yes' : 'https://waze.com/ul?q=' + q + '&navigate=yes'],
      ['apple', 'Plans (Apple)', ll ? 'https://maps.apple.com/?daddr=' + ll + '&q=' + encodeURIComponent(s.name) : 'https://maps.apple.com/?q=' + q],
      ['osm', 'OpenStreetMap', ll ? 'https://www.openstreetmap.org/directions?to=' + ll : 'https://www.openstreetmap.org/search?query=' + q]
    ].filter(a => a[0] !== 'apple' || APPLE);
    const last = V.mapApp; apps.sort((a, b) => (b[0] === last) - (a[0] === last));
    return apps;
  }
  // « Scanner » du menu : la personne choisit ensuite une carte (photo) ou tout un album
  // Un seul chemin (06/12/2026) : l'accueil, le menu et Ma collection ouvrent tous cette fenêtre (une carte, un album, un set)
  // « Scanner… » : d'abord Une carte ou Un album (30/11/2026). « Une carte » mène à l'écran Recto / Verso / Détails
  // (#/scanner), qui mesure le centrage et analyse l'état ; avant, elle ouvrait l'appareil photo et affichait seulement la carte.
  // Boîte qui s'ouvre (« Un scellé », 06/12/2026 : une boîte plutôt qu'un booster, en ambre)
  const BOITE_SCELLE = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5l9-4 9 4v8.5l-9 4-9-4z"/><path d="M3 9.5l9 4 9-4M12 13.5V22"/><path d="M7.5 7.5l9 4" stroke-width="2.2"/><path d="M5 2.5l1 1.6M12 1.5v2M19 2.5l-1 1.6" stroke-linecap="round"/></svg>';
  const CLASSEUR = '<svg class="nofix" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 4.5h12.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5z"/><path d="M8.5 4.5v15M3.5 8h3M3.5 12h3M3.5 16h3"/><path d="M11.5 8.2h4.5v6.3h-4.5z"/></svg>';
  function openScanChoice() {
    closeMenu();
    if (document.querySelector('dialog[open] .dw-scan')) return; // déjà ouverte (deux clics, ou deux écouteurs)
    const d = document.createElement('dialog'); d.className = 'sheet';
    // Deux parties (24/12/2026 : « on séparerait les ajouts des analyses ») : analyser une carte, recto puis verso, ou ajouter
    // sans verso ni analyse. L'analyse est la première (28/12/2026 : venu de l'accueil pour l'analyser, on touchait « Des cartes »). L'album et les scellés n'existent que pour Pokémon : les autres jeux gardent la carte et le set.
    const tuile = (attr, sw, img, titre, txt) => `<a class="dw-tile" ${attr}><span class="hl-sw ${sw}">${img}</span><b>${titre}</b><span>${txt}</span></a>`;
    const ajouter = PKM ? `<h2>Ajouter à ma collection</h2><div class="dw-scan trois">${tuile('href="#/scan" data-cartes', 'sw-noir', icon('deck', 22), 'Des cartes', 'À la suite, sans analyse.')}${tuile('href="#/classeurs" data-classeur', 'sw-classeur', CLASSEUR, 'Un classeur', 'Une photo par page.')}${tuile('href="#/scanner-scelle"', 'sw-ambre', BOITE_SCELLE, 'Un scellé', 'Boîte, booster, blister.')}</div>` : '';
    const set = GAME !== 'sport' ? `<a class="dw-set" href="#/set">${icon('check', 18)}<span><b>Cocher un set</b>Sans photo.</span></a>` : '';
    const analyser = `<a class="dw-tile dw-ana" href="#/scanner" data-carte><span class="hl-sw sw-vert">${icon('camera', 22)}</span><span class="dw-t"><b>Analyser une carte</b><span>Sa cote, son centrage et son état.</span></span></a>`;
    d.innerHTML = `<form class="sheet-in dw-choix" method="dialog" tabindex="-1" autofocus>${analyser}${ajouter}${set}<button class="btn small" value="">Annuler</button></form>`;
    document.body.appendChild(d);
    if (typeof i18nApply === 'function') i18nApply(d);
    d.addEventListener('click', e => {
      const a = e.target.closest('a[href]'); if (!a) return;
      if (a.hasAttribute('data-carte')) { if (window.CallItScanner) CallItScanner.neuf(''); if (/^#\/scanner(\?|$)/.test(location.hash)) { e.preventDefault(); render(); } if (window.CallItScanner && CallItScanner.photoDirecte) setTimeout(() => CallItScanner.photoDirecte(), 30); }
      else if (a.hasAttribute('data-cartes') && window.CallItScanAlbum) { e.preventDefault(); setTimeout(() => CallItScanAlbum.cartes(), 0); }
      else if (a.hasAttribute('data-classeur') && window.CallItClasseurs && CallItClasseurs.choisirScan) { e.preventDefault(); setTimeout(() => CallItClasseurs.choisirScan(), 0); }
      setTimeout(() => d.close(), 0);
    });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }
  window.CallItScanSheet = openScanChoice;
  // L'appareil photo à côté de la recherche ouvre aussi ce choix (un seul chemin, 06/12/2026)
  document.addEventListener('click', e => {
    const l = e.target.closest && e.target.closest('label[for="scanfile"]'); if (!l) return;
    e.preventDefault(); openScanChoice();
  }, true);
  function openRoute(s) {
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">Y aller avec…</b>${routeApps(s).map(([k, n, u]) => `<a class="btn ${k === V.mapApp ? 'primary' : ''}" href="${esc(u)}" target="_blank" rel="noopener" data-app="${k}">${esc(n)}</a>`).join('')}<button class="btn" value="">Annuler</button><div class="note">L’appli s’ouvre si elle est installée sur ton téléphone, sinon son site. CallIt! retient ton choix pour la prochaine fois.</div></form>`;
    document.body.appendChild(d);
    d.addEventListener('click', e => { const a = e.target.closest('a[data-app]'); if (a) { V.mapApp = a.dataset.app; saveV(); setTimeout(() => d.close(), 0); } });
    d.addEventListener('close', () => d.remove());
    d.showModal();
  }

  /* ---------- Menu latéral : les outils et « mon espace », ouvert par ☰ ou en glissant depuis le bord gauche ---------- */
  const LIVE_DOT = '<span class="lv-dot"></span>';
  const GAVEL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4l6 6M11 7l6 6M12.5 5.5l-5 5 6 6 5-5M10.5 13.5L4 20"/><path d="M13 21h8"/></svg>';
  // Illustrateurs : un petit tableau fait de blocs aux couleurs de CallIt!
  const PAINTING = '<svg class="nofix" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="3" fill="#fff" stroke="#16161a" stroke-width="1.6"/><rect x="5" y="6" width="7.5" height="6.5" rx="1.2" fill="#0a7a44"/><rect x="13.5" y="6" width="5.5" height="4" rx="1.2" fill="#d9a23a"/><rect x="13.5" y="11" width="5.5" height="7" rx="1.2" fill="#b4232a"/><rect x="5" y="13.5" width="7.5" height="4.5" rx="1.2" fill="#3b6fb6"/></svg>';
  // Loupe posée sur une carte : « Analyser la carte » (l'état complet, pas seulement le centrage)
  // Menu rangé par usage (28/11/2026) : mes cartes, les outils pour une carte, acheter, puis mon espace
  /* Carte « Mon profil » en haut du menu (05/12/2026 : « un truc plus complet, qui peut s'ouvrir ») : photo et pseudo
     (ou « Ton espace » sans compte), la carte mène au profil ; la flèche déplie tout ce qui est à moi. Repliée au départ (01/01/2027, même contenu que Mon profil) ; ouverte ou fermée : gardé sur l'appareil. */
  const moiOuvert = () => { try { return localStorage.getItem('callit-menu-moi') === '1'; } catch (e) { return false; } };
  function carteMoi() {
    const m = window.CallItSalles && CallItSalles.moiMenu ? CallItSalles.moiMenu() : null;
    const nom = m ? (m.pseudo || tr('Mon profil')) : tr('Ton espace'), sous = m ? tr('Voir mon profil') : tr('Créer mon compte ou me connecter');
    const rond = m ? m.av : `<span class="dw-moi-av">${icon('user', 22)}</span>`;
    const ouvert = moiOuvert(), wl = typeof wish !== 'undefined' && wish.items ? wish.items.length : 0, n = typeof collection !== 'undefined' ? collection.length : 0;
    const sous_ = [
      ['#/collection', 'Ma collection', icon('coll', 16), n || '', '#0a7a44'],
      ['#/envies', 'Mes envies', '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.6A4.3 4.3 0 0 1 12 7.1a4.3 4.3 0 0 1 7.5 2.8c0 6-7.5 10.6-7.5 10.6z" fill="#b4232a"/></svg>', wl || '', '#b4232a'],
      ['#/analyses', 'Mes analyses', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M9 12.5l2 2 4-4.5"/></svg>', window.CallItAvisNouveaux && CallItAvisNouveaux() ? '●' : '', '#3a6ea5'],
      ...(window.CallItSalle && window.CallItSalle.dispo() ? [['#/salle', 'Ma salle 3D', CUBE.replace(/width="18" height="18"/, 'width="16" height="16"'), tr('Bêta'), '#7a3a44']] : []),
      ['#/preferes', 'Mes préférés', '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/></svg>', '', '#c58a12'],
      ['#/reglages', 'Réglages', icon('set', 16), '', 'var(--ink)']
    ];
    return `<div class="dw-moi${ouvert ? ' open' : ''}"><div class="dw-moi-h"><a class="dw-moi-id" href="#/salles/moi">${rond}<span class="grow"><b>${esc(nom)}</b><span class="small">${esc(sous)}</span></span></a>
      <button class="iconbtn dw-moi-x" data-act="vymoi" aria-expanded="${ouvert}" aria-label="${tr(ouvert ? 'Replier' : 'Déplier')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>
      <div class="dw-moi-l">${sous_.map(([h, l, ic, x, c]) => `<a class="dw-moi-i" href="${h}"><span class="dw-moi-ic" style="--c:${c}">${ic}</span><span class="grow">${esc(tr(l))}</span>${x !== '' ? `<span class="${h === '#/salle' ? 'dw-tag' : 'dw-moi-n'}">${esc(x)}</span>` : ''}</a>`).join('')}</div></div>`;
  }
  // Quiz sur les cartes (quiz.js, 06/12/2026) : un chronomètre
  const QUIZ_IC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M18.5 6l1.5-1.5"/></svg>';
  window.CallItMenuMaj = () => { if (drawer) { const d = drawer.querySelector('.dw'); if (d) d.innerHTML = menuItems(); } };
  const livesAnnonces = () => { try { const c = JSON.parse(localStorage.getItem('callit.v1.livesCache') || 'null'); return !!(c && Array.isArray(c.l) && c.l.length); } catch (e) { return false; } };
  function menuItems() {
    // Parcours repensé (05/12/2026) : Ma collection, Mes envies, Mes analyses, Mon profil et Réglages sont dans la barre du bas
    // (Ma collection, Profil) ; le menu garde « Mon profil » en haut, puis les outils et l'aide.
    // Rangement du 17/12/2026 (« ce qui est rangé dans les outils ne me semble pas être des outils ») :
    // « Outils » = ce qui sert à faire quelque chose avec une carte ; « Découvrir » = ce qui se lit ou se joue.
    const tools = [
      ...(PKM ? [['scan', 'Scanner', icon('camera', 18), '#0a7a44']] : []),
      ['#/live', 'Mode Live', LIVE_DOT, null],
      ['#/annonce', 'Vérifier une annonce eBay', GAVEL, '#b4232a'],
      ...(PKM ? [['#/indices', 'Indices de prix', icon('chart', 18), 'green']] : []),
    ];
    const buy = [
      // Boutique 3D : retirée du menu le 31/12/2026, l'écran #/boutique-3d reste pour la remettre plus tard (boutique-3d.js)
      ['#/illustrateurs', 'Illustrateurs', PAINTING, 'paint'],
      ...(GAME !== 'sport' ? [['#/sorties', 'Sorties', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>', 'calme:#a87412']] : []),
      ...(GAME !== 'sport' ? [['#/quiz', 'Quiz', QUIZ_IC, 'calme:#6b4fa3']] : []),
      ['#/voyage', 'En voyage', globe(18), 'calme:#0a7a44'],
      // Pochettes, toploaders, classeurs… : page du site avec les liens eBay et Amazon du pays (31/12/2026)
      ...(typeof guideHref === 'function' ? [[guideHref('selection-accessoires'), 'Le matériel', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v16.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V3"/><rect x="8.5" y="6" width="7" height="11" rx="1"/></svg>', 'calme:#3a6ea5']] : []),
      ...(livesAnnonces() ? [['#/lives', 'Lives à venir', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M8 2.5l4 3.5 4-3.5"/><circle cx="12" cy="12.5" r="2.2" fill="currentColor" stroke="none"/></svg>', 'calme:#b4232a']] : []),
    ];
    const mine = [
      // Guides du collectionneur (30/11/2026) : avant, seulement tout en bas des Réglages
      ...(PKM && typeof GUIDES_DIR !== 'undefined' ? [[guideHref(), 'Guides du collectionneur', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>', 'calme:var(--ink)']] : []),
      // Drapeau rempli de rouge (05/12/2026), sur fond clair comme le cœur de Mes envies
      ['#/gratuit', 'Pourquoi c’est gratuit ?', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12v8H4v-8M2 7h20v5H2zM12 20V7M12 7H8a2 2 0 1 1 0-4c3 0 4 4 4 4zM12 7h4a2 2 0 1 0 0-4c-3 0-4 4-4 4z"/></svg>', 'green'],
      ['#/signaler', 'Nous écrire', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H4l1.9-3.2A7.5 7.5 0 1 1 20.5 11.5z"/><path d="M9.5 11.5h7M9.5 14.5h4"/></svg>', 'soft'],
      ['#/testeur', 'Devenir testeur', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>', '#0a7a44']
    ];
    // One Piece, Yu-Gi-Oh!, Digimon… : aucun illustrateur dans la base, la page s'ouvrait vide (24/12/2026)
    const utile = x => x[0] !== '#/illustrateurs' || !(DB && DB.ills && !DB.ills.length);
    const sw = (ic, c) => !c ? `<span class="dw-live">${ic}</span>` : /^calme:/.test(c) ? `<span class="hl-sw sw-calme" style="--c:${c.slice(6)}">${ic}</span>` : c === 'soft' || c === 'paint' || c === 'green' ? `<span class="hl-sw sw-${c}">${ic}</span>` : `<span class="hl-sw" style="background:${c}">${ic}</span>`;
    const row = ([h, n, ic, c, tag]) => h === 'scan'
      ? `<button class="dw-item dw-toggle" data-act="vyscan" aria-haspopup="dialog">${sw(ic, c)}<b>${esc(n)}</b></button>`
      : `<a class="dw-item" href="${h}">${sw(ic, c)}<b>${esc(n)}</b>${tag ? `<span class="dw-tag">${esc(tag)}</span>` : ''}</a>`;
    return `<div class="dw-head">${logo(26)}<button class="iconbtn" data-act="vymenuclose" aria-label="Fermer le menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      ${carteMoi()}
      ${tools.length ? `<div class="dw-sec">Outils</div>${tools.map(row).join('')}` : ''}
      <div class="dw-sec">Découvrir</div>${buy.filter(utile).map(row).join('')}
      <div class="dw-sec">Aide</div>${mine.map(row).join('')}
      <div class="dw-item dw-siderow"><b>Menu</b><div class="dw-side" role="group" aria-label="Côté du menu"><button data-act="vymenuside" data-side="g" class="${menuRight() ? '' : 'on'}" aria-pressed="${!menuRight()}">Gauche</button><button data-act="vymenuside" data-side="d" class="${menuRight() ? 'on' : ''}" aria-pressed="${menuRight()}">Droite</button></div></div>`;
  }
  // Picto de la salle 3D (29/11/2026) : un petit tableau, un grand à droite avec une carte, un banc, une plante en pot (sans symétrie : sinon on y voit un visage)
  const CUBE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9.2" y="4.4" width="3.1" height="4.2" rx=".6"/><rect x="15" y="3" width="6.4" height="8.6" rx=".8"/><rect x="16.9" y="5" width="2.6" height="4.6" rx=".4" fill="currentColor" fill-opacity=".5" stroke="none"/><path d="M2.5 20.6h19"/><path d="M12.2 17.6h7.4M13.4 17.6v3M18.4 17.6v3"/><g stroke-width="1.1"><path d="M3.4 18h2.6l-.35 2.6H3.75z"/><path d="M4.7 18v-3.6"/><path d="M4.7 16.4c-1.2-.1-1.9-.9-1.9-2.2 1.2.1 1.8.9 1.9 2.2zM4.7 15.1c.1-1.4.8-2.2 2-2.4 0 1.4-.8 2.2-2 2.4z"/></g></svg>';
  let drawer = null;
  // Côté du menu (gauche par défaut), gardé sur l'appareil
  const menuRight = () => { try { return localStorage.getItem('callit-menu-cote') === 'd'; } catch (e) { return false; } };
  const applySide = () => document.body.classList.toggle('dw-right', menuRight());
  applySide();
  function openMenu() {
    if (!drawer) {
      drawer = document.createElement('div'); drawer.className = 'dw-wrap';
      drawer.innerHTML = '<div class="dw-ov" data-act="vymenuclose"></div><nav class="dw" aria-label="Menu"></nav>';
      document.body.appendChild(drawer);
    }
    drawer.querySelector('.dw').innerHTML = menuItems();
    if (typeof i18nApply === 'function') i18nApply(drawer);
    requestAnimationFrame(() => drawer.classList.add('open'));
    document.body.classList.add('dw-lock');
  }
  function closeMenu() { if (drawer) drawer.classList.remove('open'); document.body.classList.remove('dw-lock'); }
  const MENU_BTN = '<button class="iconbtn dw-btn" data-act="vymenu" aria-label="Menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>';
  // Glisser depuis le bord du côté choisi ouvre le menu ; glisser dans l'autre sens le ferme
  let sx = null, sy = 0, fromEdge = false;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; fromEdge = menuRight() ? sx > window.innerWidth - 24 : sx < 24; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (sx == null) return; const t = e.changedTouches[0], dy = Math.abs(t.clientY - sy);
    const dx = (t.clientX - sx) * (menuRight() ? -1 : 1);
    const isOpen = drawer && drawer.classList.contains('open');
    if (!isOpen && fromEdge && dx > 60 && dy < 50 && S.face && DB) openMenu();
    else if (isOpen && dx < -60 && dy < 50) closeMenu();
    sx = null;
  }, { passive: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('hashchange', () => { if (!document.documentElement.classList.contains('vt-menu')) closeMenu(); }); // vt-menu : il part avec l'ancien écran (app/transitions.js)

  /* ---------- Actions ---------- */
  document.addEventListener('submit', e => {
    if (e.target && e.target.id === 'vywrite') { e.preventDefault(); const s = findShop(e.target.dataset.id), t = document.getElementById('vytxt'); if (s && t && t.value.trim().length >= 3) sendComment(s, t.value); return; }
    if (e.target && e.target.id === 'vyform') { e.preventDefault(); const i = document.getElementById('vyq'); if (i) { i.blur(); searchCity(i.value); } }
  });
  document.addEventListener('input', e => {
    if (e.target && e.target.id === 'vytxt') { st.draft = e.target.value; st.draftFor = (e.target.form && e.target.form.dataset.id) || ''; return; }
    if (e.target && e.target.id === 'vyamt') {
      st.amount = e.target.value; const out = document.getElementById('vyconv');
      const local = V.trip && CUR_OF[V.trip.cc], amt = NUMV(st.amount, null);
      if (out && local) out.textContent = amt != null ? '≈ ' + money(amt / rate(local) * rate(userCur()), userCur()) : '';
    }
  });
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act^="vy"]'); if (!el) return;

    const a = el.dataset.act;
    if (a === 'vymenu') openMenu();
    else if (a === 'vymoi') {
      const o = !moiOuvert(); try { localStorage.setItem('callit-menu-moi', o ? '1' : '0'); } catch (e) {}
      const c = el.closest('.dw-moi'); if (c) { c.classList.toggle('open', o); el.setAttribute('aria-expanded', o); }
    }
    else if (a === 'vymenuside') {
      try { localStorage.setItem('callit-menu-cote', el.dataset.side); } catch (e) {}
      applySide(); if (drawer) drawer.querySelector('.dw').innerHTML = menuItems();
      app.querySelectorAll('.dw-btn').forEach(b => b.remove()); addMenuBtn();
    }
    else if (a === 'vymenuclose') closeMenu();
    // « Scanner » mène tout droit à l'écran Recto / Verso / Détails (30/11/2026 : il arrivait sur la fiche de la carte
    // au lieu de pouvoir mesurer et analyser). L'album reste en lien sur cet écran.
    else if (a === 'vyscan') openScanChoice();
    else if (a === 'vyme') aroundMe();
    else if (a === 'vyville') { const v = VILLES.find(x => x.id === el.dataset.v); if (v) ouvrirVille(v); }
    else if (a === 'vyder') { st.err = ''; st.tape = null; if (!st.shops) loadTrip(); aller(); }
    else if (a === 'vyplus') deplier();
    else if (a === 'vybout') feuilleBoutique(el.dataset.v);
    else if (a === 'vyrayon') menuBouton(el, tr('Distance'), [2, 5, 15].map(r => [String(r), r + ' km']), String(V.radius), v => { if (+v === V.radius) return; V.radius = +v; saveV(); loadTrip(true); });
    else if (a === 'vyautre') { st.autre = !st.autre; draw(); }
    else if (a === 'vygo') { const s = findShop(el.dataset.id); if (s) openRoute(s); }
    else if (a === 'vyretry') { st.err = ''; loadTrip(); }
    else if (a === 'vyreport') reportComment(el.dataset.v, el.dataset.id);
    else if (a === 'vyunsay') { const f = el.closest('form'), s = f && findShop(f.dataset.id); if (s) sendComment(s, ''); }
    else if (a === 'vycartes') { const s = findShop(el.dataset.id); if (s) sendVote(s, el.dataset.v === '1'); }
    else if (a === 'vyplace') { const p = st.places && st.places[+el.dataset.v]; if (p) { st.places = null; st.autre = false; pickPlace(p); } }
    else if (a === 'vytag') {
      const s = findShop(el.dataset.id); if (!s) return;
      const m = mark(s), v = el.dataset.v; m.tags = (m.tags || []).includes(v) ? m.tags.filter(x => x !== v) : [...(m.tags || []), v];
      cleanMark(s.id); saveMarks(); draw(); if (!s.curatedOnly) sendTags(s);
    } else if (a === 'vystamp') {
      const s = findShop(el.dataset.id); if (!s) return;
      const m = mark(s); if (m.visited) delete m.visited; else { m.visited = today(); toast(tr('Boutique tamponnée dans ton passeport')); }
      cleanMark(s.id); saveMarks(); draw();
    }
  });

  /* ---------- Branchement dans l'appli ---------- */
  const route = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  const isVoyage = () => DB && S.face && (route() === 'voyage' || route() === 'boutique');
  // Bouton ☰ en haut à gauche des pages principales (pas sur celles qui ont un bouton Retour)
  function addMenuBtn() {
    if (!DB || !S.face) return;
    const top = app.querySelector('.home-top') || app.querySelector('.top');
    if (!top || top.querySelector('.dw-btn') || top.querySelector('[data-act="back"], [data-back]')) return;

    top.insertAdjacentHTML(menuRight() ? 'beforeend' : 'afterbegin', MENU_BTN);
  }
  window.CallItMenuBtn = addMenuBtn; // pour les écrans dessinés sans passer par ici (sport.js)
  ecran(function () {
    if (isVoyage()) {
      const r = route();
      if (r === 'boutique') { const id = decodeURIComponent(location.hash.split('/')[2] || '').split('?')[0]; if (!CURATED) loadCurated().then(draw);
        if (!askedVotes.has(id)) { askedVotes.add(id); loadVotes([{ id }]); loadComments(id); } app.innerHTML = viewShop(id); document.title = tr('Boutique') + ' · CallIt!'; }
      else { if (!CURATED) { const p = loadCurated(); if (V.trip) p.then(draw); } app.innerHTML = viewVoyage(); document.title = tr('En voyage') + ' · CallIt!'; }
      addMenuBtn();
      return true;
    }
    return () => { // une fois l'écran dessiné
      addMenuBtn();
      // Les outils (En voyage, Centrage…) sont dans le menu latéral : on les retire de l'accueil.
      // Restent : le raccourci « Mode Live » (demande du 26/11) et « Installer l'appli » (téléphone seulement).
      if (DB && S.face && route() === '') app.querySelectorAll('.home-head .ctr-homelink:not([data-act="install"])').forEach(x => x.remove());
    };
  });
  // Les cartes ont pu finir de charger avant ce fichier : on refait l'affichage pour ajouter le lien ou la page
  if (DB && S.face) render();
})();
