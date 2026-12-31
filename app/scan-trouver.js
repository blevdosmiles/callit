/* CallIt! · Scan, 2 : du texte lu aux cartes possibles, puis au bon dessin. */
'use strict';

// Les cartes trouvées par le texte, avec le nom lu dans le titre (noms)
function matchScan(text, ja) { const t = sansEvolution(text); return { ...matchTexte(t, ja), noms: nomsLus(t) }; }
/* « Évolution de : Reptincel » cite un AUTRE Pokémon (30/12/2026, Méga-Dracaufeu X-ex doré donné Reptincel : or sur or, son nom
   était mal lu et la ligne d'en dessous, bien lue, passait pour le titre). Le Pokémon cité est retiré du texte avant de chercher
   un nom, même quand les mots sont collés (« Evolutionde:Reptincel ») ou qu'une lettre du nom est fausse. Le mot n'est retiré
   que si c'est un Pokémon : « Encens Évolution », « Évolutions » gardent leur texte. */
const EVOLUTION_DE = /([^\s:]*(?:[eé]vol[uv]|volut|ntwick)[^\s:]*)((?:[\s:;.,|]+(?:sich|aus|von|from|de|da|di|du|desde|a|partir))*[\s:;.,|]+)([^\s:;.,|]{4,})/gi;
function sansEvolution(text) {
  if (GAME !== 'pkm' || !text) return text;
  const esp = nomsIndex().esp;
  return String(text).replace(EVOLUTION_DE, (tout, mot, entre, nom) => {
    if (!/(de|da|di|du|aus|von|from|desde)$/i.test((mot + entre).replace(/[^a-zé]+$/i, ''))) return tout; // « Évolution Raichu 90 » : Raichu est le titre
    const n = nomPlat(nom).replace(/^d'/, ''); if (n.length < 4) return tout;
    return esp.some(([e]) => e === n || (n.length >= 6 && (e.startsWith(n) || ecartMot(n, e, e.length >= 9 ? 2 : 1) <= (e.length >= 9 ? 2 : 1)))) ? mot + entre : tout;
  });
}
function matchTexte(text, ja) {
  const t = norm(text).replace(/[|]/g, '/');
  const nums = [...t.matchAll(/\b([a-z]{0,3}\d{1,3}[a-z]?|\d{4})\s*\/\s*([a-z]{0,3}\d{1,3})\b/g)].map(m => [m[1].replace(/^0+(?=\d)/, ''), m[2].replace(/^0+(?=\d)/, '')]);
  const words = new Set(t.split(/[^a-z0-9éèêàâîïôûùç'-]+/).filter(w => w.length >= 3));
  const nameScore = c => { let best = 0; for (const n of Object.values(c.n)) { const nn = norm(n); if (nn.length >= 3 && t.includes(nn)) best = Math.max(best, 3 + nn.length / 10); else { const parts = nn.split(/[\s-]+/).filter(w => w.length >= 3); const hit = parts.filter(w => words.has(w)).length; if (hit) best = Math.max(best, hit / parts.length * 2); } } return best; };
  // Nom japonais ou chinois (voir jaHit pour les signes mal lus tolérés)
  const T = ja ? jaSkel(ja) : '', TS = new Set(T), jh = new Map();
  const jaOf = c => { if (!T) return null; if (!jh.has(c)) jh.set(c, jaHit(c, T, TS, nums.length > 0)); return jh.get(c); };
  // Code du set, imprimé en lettres latines sur les cartes japonaises (SV2a, S12a, SM12a, M1L…)
  const up = ' ' + String(text || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
  const intl = codesLus(text), codesI = new Set(intl.map(x => x.code));
  // Promo ou énergie : pas de total après le numéro (« SVP FR 134 »)
  for (const x of intl) if (x.num) { const s = DB.sets.find(y => y.reg === 'en' && SANS_TOTAL.has(y.id) && codeImprime(y) === x.code); if (s) nums.push([x.num, totN({ set: s })]); }
  const codeIn = c => c.set.reg === 'en' ? codesI.size > 0 && codesI.has(codeImprime(c.set)) : c.set.reg === 'ja' && c.set.id.length >= 3 && /\d/.test(c.set.id) && up.includes(' ' + c.set.id.toUpperCase() + ' ');
  // Noms d'attaques et de talents lus (« Call of the Night », « Danseflamme ») : rare = +3 par nom, courant (> 60 cartes) = +1
  const atk = new Map(), atkN = new Map(); // atkN : combien de noms d'attaque rares différents de cette carte sont lus
  if (ATTAQUES && GAME === 'pkm') {
    const tw0 = ' ' + t.replace(/[^a-z0-9'-]+/g, ' ').trim() + ' ';
    /* Nom d'un seul mot coupé par un reflet (« Meteorpug », « Puliscopp », « teorpugno ») : un morceau de 7 lettres au moins,
       qui fait au moins les trois quarts du nom, compte aussi (Metagross italienne en pochette, 13/12/2026) */
    const bouts = tw0.split(' ').filter(w => w.length >= 7 && /^[a-z]+$/.test(w));
    const coupe = n => { const m = n.trim(); if (m.includes(' ') || m.length > 16) return false; return bouts.some(b => b.length >= m.length * 0.75 && b.length < m.length && (m.startsWith(b) || m.endsWith(b))); };
    /* Nom de plusieurs mots lu avec des lettres fausses sur une carte brillante (20/12/2026, Feunard V :
       « Rolymoyphe Multicaudal » pour « Polymorphe Multicaudal ») : les mots se suivent, chaque mot de 8 lettres ou plus
       à 2 lettres près (même longueur), les plus courts exacts, et au moins un mot exact de 8 lettres ou plus. */
    const mots = tw0.trim().split(' ');
    const proche = (a, b) => { if (a === b) return 0; if (a.length !== b.length || a.length < 8) return 9; let e = 0; for (let i = 0; i < a.length && e < 3; i++) if (a[i] !== b[i]) e++; return e; };
    const abime = n => { const w = n.trim().split(' '); if (w.length < 2 || n.length < 14) return false;
      for (let i = 0; i + w.length <= mots.length; i++) { let ok = true, exact = false; for (let j = 0; j < w.length && ok; j++) { const e = proche(mots[i + j], w[j]); if (e > 2) ok = false; else if (!e && w[j].length >= 8) exact = true; } if (ok && exact) return true; } return false; };
    for (const [n, cs] of ATTAQUES) if (tw0.includes(n) || (bouts.length && coupe(n)) || abime(n)) { const w = cs.length <= 60 ? 3 : 1; for (const c of cs) { atk.set(c, Math.min(6, (atk.get(c) || 0) + w)); if (w === 3) atkN.set(c, (atkN.get(c) || 0) + 1); } }
  }
  /* Numéro du Pokédex imprimé sous l'illustration des cartes récentes (« N. 0376 », « No. 0376 », « N° 0376 », « Nr. 0376 »),
     souvent mieux lu que le nom ou le petit numéro du bas (Metagross italienne dans une pochette, 13/12/2026) : +2 aux cartes de
     ce Pokémon. Seul, il ne propose rien (une quarantaine de Metagross) ; avec une attaque ou le nom, il les départage. */
  const dexLus = new Set();
  for (const mm of t.matchAll(/(\bn[or]?\s*[.°º:]?\s*)?\b(0\d{3}|10[0-2]\d)\b(?=([^\n]{0,40}pokemon)?)/g)) if (mm[1] || mm[3]) { const d = +mm[2]; if (d >= 1) dexLus.add(d); }
  const fort = []; // cartes désignées par deux indices lus parmi : le nom, une attaque rare, le n° du Pokédex
  const scored = [];
  for (const c of CARDS) {
    let sc = 0;
    for (const [a, b] of nums) { if (c.numN === a) { sc += 3; if (totN(c) === b.replace(/\D/g, '') || norm(totN(c)) === b) sc += 3; } }
    const j = jaOf(c);
    if (sc || !nums.length || j) {
      const nmS = nameScore(c), atS = atk.get(c) || 0, dexOk = !!(c.dex && dexLus.has(c.dex));
      let ns = nmS + atS + (dexOk ? 2 : 0);
      if (!nums.length && ((nmS >= 3) + Math.min(2, atkN.get(c) || 0) + dexOk) >= 2) fort.push(c);
      if (j) ns = Math.max(ns, j.d ? 3.2 - j.d / 10 : 3.5 + j.k.length / 10);
      // Nom japonais lu mais numéro mal lu (« 8/165 » pour « 025/165 ») : la carte reste proposée, devant si le total du set va
      if (!sc && j && nums.some(([, b]) => totN(c) === b.replace(/\D/g, ''))) ns += 3;
      sc += ns; if (!nums.length && ns < 2) sc = 0;
      if (sc && nums.length && codeIn(c)) sc += 4;
    }
    if (sc >= 3) scored.push([c, sc]);
  }
  scored.sort((a, b) => b[1] - a[1] || (b[0].set.reg === 'en') - (a[0].set.reg === 'en'));
  const top = scored.length ? scored[0][1] : 0;
  // Carte sûre : une seule carte de la base a à la fois son numéro ET son nom entier lus sur la photo. Le nom se lit mot à mot
  // (« Mew » ne se reconnaît pas dans « Mewtwo ») et dans une langue où la carte est imprimée (pas sa traduction).
  // Si plusieurs cartes restent, on les départage dans cet ordre : le total du set lu sur la photo (« /82 »), puis les langues
  // que je suis (la carte indonésienne porte le même nom que l'anglaise), puis le nom le plus long (« Hitmonchan ex » se lit
  // aussi dans « Rocket's Hitmonchan ex »). Les autres candidates ne sont alors plus proposées. langs : les langues du nom lu.
  const plain = x => x.replace(/[^a-z0-9'-]+/g, ' ').trim(), tw = ' ' + plain(t) + ' ', ex = excluded();
  const names = c => { const r = (c.langs.length ? c.langs : Object.keys(c.n)).map(l => [l, c.n[l] ? plain(norm(c.n[l])) : '']).filter(x => x[1].length >= 3 && tw.includes(' ' + x[1] + ' ')); const j = jaOf(c); if (j) r.push([j.l, j.k]); return r; };
  const total = c => nums.some(([a, b]) => c.numN === a && (totN(c) === b.replace(/\D/g, '') || norm(totN(c)) === b));
  let both = scored.filter(([c]) => nums.some(([a]) => c.numN === a)).map(([c]) => [c, names(c)]).filter(x => x[1].length);
  if (both.length > 1) both = both.filter(([c]) => total(c));
  if (both.length > 1) both = both.map(([c, ns]) => [c, ns.filter(x => !ex.has(x[0]))]).filter(x => x[1].length);
  if (both.length > 1) { const len = x => Math.max(...x[1].map(y => y[1].length)), mx = Math.max(...both.map(len)); both = both.filter(x => len(x) === mx); }
  // Le total lu (« /146 ») ne va pas avec la carte trouvée alors qu'une autre carte a ce numéro ET ce total : pas sûre
  // (« Venusaur » 1/16 de Pokémon Rumble lu sur un « Venusaur EX » 1/146 dont le « EX » n'a pas été lu)
  if (both.length === 1 && !total(both[0][0]) && scored.some(([o]) => o !== both[0][0] && total(o))) both = [];
  if (both.length === 1) return { nums, results: [both[0][0]], sure: true, langs: both[0][1].map(x => x[0]) };
  // Le code du set et le numéro complet (« SV2a » et « 025/165 », « CRI FR 040/086 ») suffisent, même sans le nom
  const coded = scored.filter(([c]) => codeIn(c) && total(c));
  if (coded.length === 1) { const c = coded[0][0]; return { nums, results: [c], sure: true, langs: c.langs.slice(0, 1) }; }
  return { nums, results: scored.filter(x => x[1] >= Math.max(3, top * 0.6)).slice(0, 30).map(x => x[0]), sure: false, langs: [], atk, egal: scored.length > 1 && scored[1][1] === top, fort: fort.filter(c => !c.x).slice(0, 12) };
}
/* 2e lecture, quand la 1re ne suffit pas : on cherche la carte sur la photo et on la remet droite (redresse.js), puis on relit
   de plus près le bas (numéro, code du set) et le haut (le nom), en japonais sauf sur une carte occidentale (mots « Weakness »,
   « Faiblesse »… lus en 1re lecture). Carte pas trouvée sur la photo : toute la photo en japonais. On s'arrête dès que la carte est sûre.
   Réglages choisis sur 10 cartes japonaises en photo (27/11/2026) : le haut lu de deux façons (texte épars en 1 200 px, bloc en 900 px)
   donne le nom des 10, le bas en 2 000 px donne le numéro de 7. Une 3e lecture du haut (texte épars en 900 px) n'a trouvé aucune carte
   de plus sur 20 photos et coûtait 1 à 4 s : écartée. */
const WEST_WORDS = /\b(weakness|resistance|retreat|faiblesse|retraite|schwache|resistenz|ruckzug|debilidad|resistencia|retirada|debolezza|resistenza|ritirata|fraqueza|recuo)\b/;
async function scanCloser(file, st, base) {
  const ld = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const west = WEST_WORDS.test(norm(base));
  const jaP = west ? null : getOcrJa(); if (jaP) jaP.catch(() => {}); // le lecteur japonais se charge pendant les autres lectures
  let card = null; try { card = await carteDroite(file); } catch (e) { card = null; }
  // Bande de la carte redressée, de y0 à y1 (en part de sa hauteur), agrandie à la largeur voulue
  const cut = (y0, y1, width, filter) => { const W = card.naturalWidth, H = card.naturalHeight, k = width / W, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.max(8, Math.round((y1 - y0) * H * k)); const g = c.getContext('2d'); g.filter = filter; g.drawImage(card, 0, y0 * H, W, (y1 - y0) * H, 0, 0, c.width, c.height); return c; };
  const F14 = 'grayscale(1) contrast(1.4)', steps = [];
  if (card) steps.push(['eng', '11', () => cut(0.84, 1, 2000, 'grayscale(1) contrast(1.8)')]);
  if (west) { if (card) steps.push(['eng', '6', () => cut(0, 0.17, 1200, F14)]); }
  else if (card) steps.push(['jpn', '11', () => cut(0, 0.17, 1200, F14)], ['jpn', '6', () => cut(0, 0.17, 900, F14)]);
  else steps.push(['jpn', '3', () => prepImage(file)]);
  // « 200, 165 » : la barre du numéro est souvent lue comme une virgule
  const fix = x => x.replace(/\b(\d{3})\s*[,.]\s*(\d{3})\b/g, '$1/$2');
  let text = '', ja = '', m = null;
  // Les bandes partent toutes d'un coup (31/12/2026) et comptent dans l'ordre ; les deux du lecteur japonais, l'une après l'autre
  const lire = await lecteurDe(), vivant = scanVivant(); let sansJa = false;
  await lireEnOrdre(steps.length, steps.length, async (i, utile) => {
    const [lang, psm, src] = steps[i];
    try {
      if (lang === 'eng') return await lire(await src(), psm, '', () => utile() && vivant());
      const w = await jaP; return utile() && vivant() ? await litUne(w, await src(), psm) : '';
    } catch (e) { return null; }
  }, (r, i) => {
    const ang = steps[i][0] === 'eng';
    if (r === null) { if (!ang) sansJa = true; return sansJa; } // lecteur japonais indisponible (hors ligne) : on garde le reste
    if (ang) text += '\n' + r; else ja += '\n' + r;
    m = matchScan(base + '\n' + fix(text), ja);
    return m.sure;
  }, vivant);
  return { text: fix(text), ja, m };
}
/* Entonnoir, dernière étape (30/11/2026) : le dessin a trouvé la carte, mais la même illustration existe dans plusieurs éditions
   (Yu-Gi-Oh! réimprimé dans plusieurs sets, Magic, One Piece). Seule la petite zone du code imprimé les sépare : on ne lit
   qu'elle, agrandie, et on la compare aux quelques éditions possibles. Renvoie la carte si une seule édition y correspond. */
// Réimpressions au même dessin qui n'ont pas d'image dans la base (sets japonais récents : M2a, MC…) : même Pokémon (ou même nom
// pour un dresseur) et même illustrateur. Sans image, elles n'ont pas d'empreinte : le dessin seul ne peut pas les proposer (30/11/2026).
// Même carte dans une autre édition ou langue : même Pokémon (ou même nom) et même illustrateur
const sigCarte = c => c.i == null ? '' : (c.dex ? 'd' + c.dex : 'n' + norm((c.n && (c.n.en || c.nEn || c.n.ja || c.n.fr)) || '')) + '|' + c.i;
const memeCarte = (a, b) => !!sigCarte(a) && sigCarte(a) === sigCarte(b);
// La même carte en holo et en non holo dans le même set (Jungle, Fossile, Team Rocket, Neo Discovery, sets e-Card) : celle-ci d'abord
const JUMELLES_SETS = new Set(['base2', 'base3', 'base5', 'neo2', 'ecard1', 'ecard2', 'ecard3']);
function scanJumelles(c) {
  if (GAME !== 'pkm' || !c || !c.set || c.set.reg !== 'en' || !JUMELLES_SETS.has(c.set.id) || !sigCarte(c)) return [];
  const nom = norm(c.n && c.n.en || ''), xs = CARDS.filter(x => x !== c && x.set === c.set && !x.x && norm(x.n && x.n.en || '') === nom && memeCarte(x, c) && (x.f & 1) !== (c.f & 1));
  return xs.length ? [c, ...xs] : [];
}
function scanSoeurs(list) {
  if (GAME !== 'pkm' || !list || !list.length || typeof CARDS === 'undefined') return [];
  const sig = sigCarte;
  const want = new Set(list.map(sig).filter(Boolean)), have = new Set(list);
  return want.size ? CARDS.filter(c => !have.has(c) && !c.x && c.i != null && want.has(sig(c))).slice(0, 12) : [];
}
/* Les cartes impossibles ne sont plus proposées (23/12/2026, Dracaufeu italien 4/102 : « pq il me suggère des cartes
   qu'elles ne sont certainement pas ? »). « Même Pokémon, même illustrateur » (scanSoeurs) ramenait aussi d'autres dessins du même
   artiste (Tempête 103, EX Dragon 100).
   - photo reconnue (scanMemeDessin) : seulement cette carte dans ses éditions, sans celles dont l'image officielle montre un
     autre dessin (ctx.autres, voir scanAutresDessins) ;
   - ctx.vus : images officielles vraiment retrouvées dans la photo ; ctx.nonVus : cherchées, pas retrouvées, donc retirées ;
   - texte lu dans une langue occidentale : pas les japonaises, et l'inverse ;
   - réimpression anniversaire : pas sans son tampon, si l'original est proposé.
   ctx.garde : cartes jamais retirées (numéro lu, éditions à départager). S'il ne restait rien, la liste est rendue telle quelle. */
// Les cartes au dessin de la photo, d'après l'empreinte : dessin sûr, ou les 3 premières sont la même carte dans plusieurs éditions
/* Dessin « pas sûr » seulement parce que la même carte existe dans d'autres éditions ou langues, un peu plus loin que la règle de
   empreinte.js (31/12/2026 : Rayquaza VMAX anglaise à 26, japonaises à 26 et 36). Toutes les cartes proches sont la même (même
   Pokémon, même illustrateur) : l'illustration est connue, il ne reste que l'édition, comme pour un dessin sûr. */
function scanDessinSur(im) {
  if (GAME !== 'pkm' || !im || im.sure || im.how !== 'carte' || im.best > 44 || !im.list || !im.list.length) return;
  const c0 = im.list[0].c, k = im.list.findIndex(x => !memeCarte(x.c, c0)); if (k < 2) return;
  const gap = im.list[k].d - im.best; if (gap < 12) return;
  im.sure = true; im.weak = false; im.gap = gap; im.group = im.list.slice(0, k).map(x => x.c);
}
function scanMemeDessin(im) {
  if (!im || !im.list || !im.list.length) return [];
  if (im.sure) return im.group || [];
  const c0 = im.list[0].c, xs = im.list.slice(0, 3);
  return im.how === 'carte' && im.best <= DESSIN_NET && xs.length === 3 && xs.every(x => memeCarte(x.c, c0)) ? im.list.filter(x => x.d <= im.best + 16 && memeCarte(x.c, c0)).map(x => x.c) : [];
}
function scanPlausibles(list, im, ctx) {
  if (GAME !== 'pkm' || !list || list.length < 2) return list;
  const garde = new Set(ctx.garde || []), vus = ctx.vus || [], nonVus = new Set(ctx.nonVus || []), autres = ctx.autres || new Set();
  const tri = (xs, f) => { const ys = xs.filter(c => garde.has(c) || f(c)); return ys.length ? ys : xs; };
  let out = list; const g = ctx.memes || scanMemeDessin(im); // ctx.memes : relevé au départ, im.group s'allonge ensuite
  if (g.length) out = tri(out, c => g.includes(c) || vus.includes(c) || (!autres.has(c) && g.some(x => memeCarte(c, x))));
  if (vus.length) out = tri(out, c => vus.includes(c) || (!nonVus.has(c) && vus.some(v => memeCarte(c, v))));
  if (ctx.reg) out = tri(out, c => !c.set || c.set.reg === ctx.reg);
  if (ctx.sansTampon && out.some(c => c.set && !TAMPON_SETS.has(c.set.id))) out = tri(out, c => !c.set || !TAMPON_SETS.has(c.set.id));
  return out;
}
/* Parmi cands, les cartes dont l'image officielle montre un AUTRE dessin que celles de base. Les deux images sont propres et droites :
   on fait glisser le centre de l'illustration de l'une sur l'autre (tailles 0,8 à 1,25) et on garde la meilleure ressemblance. Mesuré
   le 23/12/2026 : même dessin 0,55 à 1 (cadre, langue, holo différents), autre dessin 0,22 à 0,50. De proche en proche : une carte
   reliée à une édition déjà admise l'est aussi (Dracaufeu holo de 1999 et Célébrations se ressemblent via la japonaise).
   Carte sans image : on ne sait pas, elle n'est pas écartée. */
const DESSIN_PAREIL = 0.54, artVus = new Map();
function artGris(c) {
  if (!artVus.has(c)) artVus.set(c, new Promise(ok => {
    let l = ''; try { l = imgOrder(c, prefLang(c))[0]; } catch (e) { l = ''; } if (!l) return ok(null);
    const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = () => { artVus.delete(c); ok(null); };
    i.onload = () => { try {
      const v = document.createElement('canvas'), n = 63 * 88, L = new Float32Array(n); v.width = 63; v.height = 88;
      const g = v.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 63, 88);
      const p = g.getImageData(0, 0, 63, 88).data; for (let k = 0; k < n; k++) L[k] = 0.3 * p[k * 4] + 0.59 * p[k * 4 + 1] + 0.11 * p[k * 4 + 2]; ok(L);
    } catch (e) { ok(null); } };
    i.src = imgUrl(c, l, 'low');
  }));
  return artVus.get(c);
}
function artRessemble(A, B) {
  const val = (s, dx, dy) => { let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 15; y < 37; y++) for (let x = 14; x < 50; x++) { const X = Math.round(32 + (x - 32) * s + dx), Y = Math.round(26 + (y - 26) * s + dy); if (X < 0 || Y < 0 || X > 62 || Y > 87) continue; const a = A[y * 63 + x], b = B[Y * 63 + X]; n++; sa += a; sb += b; aa += a * a; bb += b * b; ab += a * b; }
    return (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-6); };
  let m = [-1, 1, 0, 0];
  for (let s = 0.8; s <= 1.26; s += 0.09) for (let dy = -8; dy <= 8; dy += 2) for (let dx = -4; dx <= 4; dx += 2) { const v = val(s, dx, dy); if (v > m[0]) m = [v, s, dx, dy]; }
  const [, s0, x0, y0] = m;
  for (const s of [s0 - 0.045, s0, s0 + 0.045]) for (let dy = y0 - 1; dy <= y0 + 1; dy++) for (let dx = x0 - 1; dx <= x0 + 1; dx++) { const v = val(s, dx, dy); if (v > m[0]) m = [v, s, dx, dy]; }
  return m[0];
}
async function scanAutresDessins(base, cands) {
  const xs = [...new Set([...base, ...cands])].slice(0, 24), art = new Map(); await Promise.all(xs.map(async c => { art.set(c, await artGris(c)); }));
  const admis = base.filter(c => art.get(c)), reste = new Set(xs.filter(c => !base.includes(c) && art.get(c)));
  if (!admis.length) return new Set();
  for (let i = 0; i < admis.length; i++) for (const c of [...reste]) { if (artRessemble(art.get(admis[i]), art.get(c)) >= DESSIN_PAREIL) { reste.delete(c); admis.push(c); } }
  return reste;
}
/* Numéro lu en partie (idée du 25/12/2026 : « il pourrait procéder par élimination »). Les cartes d'un même nom sont
   comparées aux bouts de numéro lus dans plusieurs lectures (« 08/088 » pour 085/088). Pour chaque carte : fort = lectures où
   le numéro ET le total se retrouvent à un chiffre près ; faible = lectures où seul le numéro ou seul le total est lu en entier.
   Renvoie { rang : Map(carte → points), sure : la carte ou null }. Sûre : deux lectures fortes au moins, et aucune autre carte n'en
   a la moitié. Un bout seul ne fait que ranger. */
function scanMorceaux(lus, cands) {
  const rang = new Map(), forts = new Map();
  const lectures = lus.map(T => [...new Set(T.split(' ').flatMap(w => (w.match(/\d{2,4}\/?\d{0,3}/g) || []).map(x => x.replace('/', ''))).filter(x => x.length >= 3))]);
  for (const c of cands) {
    const a = String(c.numN || ''), b = totN(c); if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) continue; // promo sans total : trois chiffres seuls trompent (Germignon 104)
    const n = a.padStart(3, '0'), t = b.padStart(3, '0'); let fort = 0, faible = 0;
    for (const xs of lectures) {
      if (xs.some(x => x.length >= 5 && ecartMot(x, n + t, 1) <= 1)) fort++;
      else if (xs.some(x => x === n || x === t)) faible++;
    }
    if (fort || faible) rang.set(c, fort * 5 + faible);
    if (fort) forts.set(c, fort);
  }
  const xs = [...forts].sort((p, q) => q[1] - p[1]);
  return { rang, sure: xs.length && xs[0][1] >= 2 && (!xs[1] || xs[1][1] * 2 < xs[0][1]) ? xs[0][0] : null };
}
/* Le numéro cherché parmi les cartes du nom lu : lecture normale, puis en ne laissant au lecteur que des chiffres, puis par
   élimination avec les bouts lus. Renvoie { c : la carte ou null, rang }. */
async function scanNumeroNom(file, cands, opt) {
  const xs = cands.slice(0, 60), lus = [];
  if (xs.length < 2) return { c: null, rang: new Map() };
  const c = await scanCode(file, xs, { ...opt, lus }) || await scanCode(file, xs, { ...opt, lus, chiffres: true });
  if (c && /^\d+$/.test(totN(c))) return { c, rang: new Map() };
  const m = scanMorceaux(lus, xs); return { c: m.sure, rang: m.rang };
}
// Toutes les éditions de la 1re carte proposée (même Pokémon, même illustrateur), si une autre est aussi parmi les 6 premières
function scanEditions(list) {
  if (GAME !== 'pkm' || !list || list.length < 2 || typeof CARDS === 'undefined') return [];
  const c0 = list[0]; if (!c0 || !sigCarte(c0) || !list.slice(1, 6).some(c => memeCarte(c, c0))) return [];
  return [...new Set([c0, ...CARDS.filter(c => !c.x && memeCarte(c, c0))])].slice(0, 12);
}
const scanEstPromo = c => /(^|-)P$|promo/i.test(String(c && c.set && c.set.id || '')) || /プロモ|promo/i.test(Object.values((c && c.set && c.set.name) || {}).join(' '));
// Les versions 1re édition de la 1re carte proposée (même nom anglais, ou même Pokémon et même illustrateur) ; jamais une autre carte
function scanEd1Cartes(list) {
  const r0 = list && list[0]; if (!r0) return [];
  const nom = c => norm((c.n && c.n.en) || c.nEn || ''), n0 = nom(r0);
  return list.filter(c => c && (c.f & 2) && (c === r0 || memeCarte(c, r0) || (n0 && nom(c) === n0)));
}
// Promo en tête et même carte dans un set parmi les propositions : la carte du set passe devant (la promo juste après)
function scanPromoApres(list) {
  const c0 = list && list[0]; if (!c0 || !scanEstPromo(c0)) return list;
  const x = list.find(c => c !== c0 && !scanEstPromo(c) && memeCarte(c, c0));
  return x ? [x, ...list.filter(c => c !== x)] : list;
}
// Réimpressions à tampon anniversaire d'une carte : même nom anglais et même illustrateur dans une Collection Classique plus récente
const TAMPON_SETS = new Set(['cel25cc', '30th-c']);
let tamponIdx = null;
// La japonaise à tampon (30ᵉ Anniversaire, « Classic Collection »)
const tamponJa = c => !!(c && c.set && c.set.reg === 'ja' && rar(c) === 'Classic Collection');
function scanTampons(c) {
  if (GAME !== 'pkm' || !c || !c.set || TAMPON_SETS.has(c.set.id) || c.i == null || typeof CARDS === 'undefined') return [];
  if (tamponJa(c)) return []; // elle a déjà le tampon : la japonaise était remplacée par l'occidentale (10 sur 30, 31/12/2026)
  const nk = x => norm((x.n && x.n.en) || x.nEn || '').replace(/[^a-z0-9]/g, '') + '|' + x.i;
  if (!tamponIdx) { tamponIdx = new Map(); for (const x of CARDS) if (x.set && TAMPON_SETS.has(x.set.id) && x.i != null) { const k = nk(x); if (!tamponIdx.has(k)) tamponIdx.set(k, []); tamponIdx.get(k).push(x); } }
  return (tamponIdx.get(nk(c)) || []).filter(x => !c.set.date || !x.set.date || x.set.date > c.set.date);
}
// La même carte dans l'autre Collection Classique (Dracaufeu : Célébrations 25 ans et 30ᵉ Anniversaire), même région
function tamponFreres(c) {
  if (GAME !== 'pkm' || !c || !c.set || !TAMPON_SETS.has(c.set.id) || c.i == null) return [];
  const nk = x => norm((x.n && x.n.en) || x.nEn || '').replace(/[^a-z0-9]/g, '') + '|' + x.i;
  if (!tamponIdx) scanTampons({ set: { id: '' }, i: 0, n: { en: '' } });
  return ((tamponIdx && tamponIdx.get(nk(c))) || []).filter(x => x !== c && x.set.id !== c.set.id && x.set.reg === c.set.reg);
}
/* Le tampon anniversaire d'abord (29/12/2026, Lugia 30 ans : « il y a un Pikachu avec écrit 30 dessus, comment il peut se
   poser la question ? »). Il n'était cherché qu'en dernier, après toutes les lectures de texte : sur téléphone, la limite de 10 s
   (SCAN_MAX_MS) tombait avant, et la liste « Laquelle est-ce ? » montrait la carte d'origine en tête. Le chercher prend moins
   d'une seconde. Vu : c'est forcément une réimpression anniversaire, celle au dessin le plus proche parmi elles ; puis une seule
   petite lecture (le texte sous l'illustration) sépare l'occidentale de la japonaise et donne la langue.
   Renvoie { cartes, sure, text } ou null (tampon pas vu, ou dessin d'aucune réimpression : la lecture normale continue). */
const TAMPON_DESSIN = 44, TAMPON_ECART = 6;
let tamponTous = null;
async function scanTamponTot(file, run, im) {
  if (GAME !== 'pkm' || !im || !im.list || !window.CallItTampon || !CallItEmpreinte.parmi) return null;
  const est = c => c.set && TAMPON_SETS.has(c.set.id);
  // Dessin sûr d'une carte jamais réimprimée avec un tampon : rien à chercher
  if (im.sure && !im.list.slice(0, 10).some(x => est(x.c) || scanTampons(x.c).length)) return null;
  let vu = null, top = null, freres = [];
  if (!tamponTous) tamponTous = CARDS.filter(est);
  for (const o of [null, { sens: true }]) { // contour trouvé sur les bords d'abord ; dessin pas retrouvé dessus : contour vérifié par le dessin
    try { vu = await CallItTampon.vu(file, o); } catch (e) { vu = null; }
    run.vuTp = vu; run.vuFait = true;
    if (!vu || !(vu.score >= 1)) return null;
    const rang = vu.carte && vu.img ? CallItEmpreinte.parmi(vu.img, tamponTous) : [], pr = CallItEmpreinte.proche(im, tamponTous);
    if (pr) for (const [c, d] of pr) { const x = rang.find(r => r[0] === c); if (x) x[1] = Math.min(x[1], d); else rang.push([c, d]); }
    rang.sort((a, b) => a[1] - b[1]);
    top = rang[0] || null; freres = top ? tamponFreres(top[0]) : [];
    const autre = top && rang.find(x => x[0] !== top[0] && !freres.includes(x[0]));
    const ecart = top && autre ? autre[1] - top[1] : Infinity;
    // Jusqu'à 50 si l'écart est grand (31/12/2026, Lugia dans un étui rigide : 48, écart 12 ; faux tampons sur 169 photos : 52 au moins, écart 8 au plus)
    if (top && !(top[1] <= TAMPON_DESSIN && ecart >= TAMPON_ECART) && !(top[1] <= 50 && ecart >= 10)) top = null;
    if (top || !vu.brut) break;
  }
  if (!top) return null;
  // 25 ou 30 ans, quand la carte existe dans les deux
  let eds = [top[0], ...freres];
  if (freres.length) { const an = CallItTampon.quelAn(vu), de = c => c.set.id === 'cel25cc' ? 25 : 30; if (an && an.an) eds = eds.filter(c => de(c) === an.an); }
  // La même en japonais (30th Celebration, même tampon)
  const ja = eds.some(c => c.set.id === '30th-c') ? CARDS.filter(c => tamponJa(c) && memeCarte(c, top[0])) : [];
  run.tampons = [...eds, ...ja];
  if (!ja.length) return { cartes: eds, sure: eds.length === 1, fini: eds.length > 1, text: '' };
  if (scanState !== run) return null;
  /* Occidentale ou japonaise ? Le nom en haut de la carte, le bas (« Faiblesse », « Résistance ») et le début du texte se lisent en même temps :
     la première de ces petites lectures en lettres latines répond. Tout le texte, 3 s au téléphone, seulement si rien n'en sort (31/12/2026). */
  let text = '', ouest = false, japonaise = null;
  const D = [CallItEmpreinte.proche(im, run.tampons), vu.carte && vu.img ? new Map(CallItEmpreinte.parmi(vu.img, run.tampons)) : null].filter(Boolean);
  const loin = l => Math.min(...l.map(c => Math.min(...D.map(x => x.get(c) ?? Infinity)))); // distance du dessin à la plus proche de ces cartes
  const latin = t => scanRegion(t, '') === 'en' || !!langueTexte(t) || WEST_WORDS.test(norm(t)) || eds.some(c => attaqueLue(c, t) || attaqueOuest(c, t));
  const nom = t => { const x = ' ' + norm(t).replace(/[^a-z]+/g, ' ') + ' '; return Object.values(top[0].n || {}).some(n => { const m = norm(n).replace(/[^a-z]+/g, ' ').trim(); return m.length >= 5 && x.includes(' ' + m + ' '); }); };
  try {
    let src = vu.carte && vu.img ? vu.img : null, W, H, x0 = 0, y0, y1, cw;
    if (src) { W = src.naturalWidth; H = src.naturalHeight; y0 = 0.52 * H; y1 = 0.88 * H; cw = W; }
    else { // carte mal repérée : la place du texte d'après le tampon (joues écartées d'environ 8 % de la largeur de la carte)
      const u = URL.createObjectURL(file); src = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; }).finally(() => URL.revokeObjectURL(u));
      W = src.naturalWidth; H = src.naturalHeight; const l = vu.d * W / 0.08; x0 = Math.max(0, vu.x * W - l); cw = Math.min(W, vu.x * W + l) - x0; y0 = vu.y * H + 0.06 * l; y1 = Math.min(H, vu.y * H + 0.5 * l); }
    const k = 900 / cw, c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.max(8, Math.round((y1 - y0) * k));
    // toujours 900 px de large : une petite photo est agrandie, sinon rien ne se lit
    const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)'; g.drawImage(src, x0, y0, cw, y1 - y0, 0, 0, c.width, c.height);
    const [lire] = await Promise.all([lecteurDe(), chargerAttaques()]), vivant = scanVivant();
    if (run.vuDessin) run.vuDessin(SCAN_TAMPON_MS); // tampon trouvé : il ne manque que ce texte, 10 s au plus au lieu de 9
    if (vu.carte && vu.img) {
      const B = [[0.03, 0.1], [0.82, 0.92], [0.52, 0.68], [0.02, 0.12], [0.78, 0.96]], L = 600; // 600 px de large : aussi lisible que 900 ici, un tiers plus vite
      await lireEnOrdre(B.length, lire.n, (i, utile) => {
        const [a, b] = B[i], v = document.createElement('canvas'); v.width = L; v.height = Math.round((b - a) * H * L / W);
        const h = v.getContext('2d'); h.filter = 'grayscale(1) contrast(1.4)'; h.drawImage(src, 0, a * H, W, (b - a) * H, 0, 0, v.width, v.height);
        return lire(v, '6', '', () => utile() && vivant(), true);
      }, t => { if (t) text += '\n' + t; return ouest = latin(t || '') || nom(t || ''); }, vivant, true);
    }
    // Rien dans ces petites lectures, mais l'image d'une des deux versions est très proche (14 au plus) et l'autre nettement plus loin : c'est elle
    if (!ouest) { const e = loin(eds), j = ja.map(c => [c, loin([c])]).sort((x, y) => x[1] - y[1])[0]; if (e <= 14 && j[1] >= e + 10) ouest = true; else if (j[1] <= 14 && e >= j[1] + 10 && e < Infinity) japonaise = j[0]; }
    if (!ouest && !japonaise && vivant()) { const t = await lire(c, '6', '', vivant, true); text += '\n' + t; ouest = latin(t); }
  } catch (e) { text = ''; }
  if (ouest) { run.tampons = eds; run.regLu = 'en'; }
  else if (japonaise) run.tampons = [japonaise];
  else if (scanState === run) {
    /* Aucun mot occidental lu, et l'image japonaise nettement plus proche (écart de 10 ; mesuré : 14 à 40 sur les japonaises dont les
       deux images diffèrent) : c'est elle. Même image pour les deux : pas tranché ici. */
    const pres = ja.filter(c => loin([c]) + 10 <= loin(eds));
    if (pres.length === 1 && loin(eds) < Infinity) run.tampons = pres;
    // Même image : le lecteur japonais regarde le nom (en haut) puis les attaques ; le nom de la carte, ou assez de kana, répond
    else if (ja.length === 1 && vu.carte && vu.img) try {
      const w = await getOcrJa(), im1 = vu.img, W = im1.naturalWidth, H = im1.naturalHeight;
      for (const [a, b] of [[0.02, 0.15], [0.52, 0.72]]) {
        if (scanState !== run) return null;
        const v = document.createElement('canvas'); v.width = 900; v.height = Math.round((b - a) * H * 900 / W);
        const h = v.getContext('2d'); h.filter = 'grayscale(1) contrast(1.4)'; h.drawImage(im1, 0, a * H, W, (b - a) * H, 0, 0, v.width, v.height);
        const t = await litUne(w, v, '6'), S = jaSkel(t);
        if (jaHit(ja[0], S, new Set(S), false) || scanRegion('', t) === 'ja') { run.tampons = ja; break; }
      }
    } catch (e) { /* lecteur japonais indisponible : la question est posée */ }
  }
  // fini : 25 ou 30 ans, chiffres trop petits pour être lus. Même numéro, même texte : rien d'autre à lire, on le demande tout de suite
  return { cartes: run.tampons, sure: run.tampons.length === 1, fini: ouest && eds.length > 1, text };
}
// Langue de la carte d'après le texte lu : 'ja' (kana), 'en' (beaucoup de mots en lettres latines : textes d'attaque en anglais,
// français, allemand…), '' si on ne sait pas. Une carte japonaise a aussi un peu de latin (illustrateur, © Nintendo) : d'où le seuil.
const SCAN_KANA = 30, SCAN_MOTS_OUEST = /\b(weakness|resistance|retreat|faiblesse|retraite|schwache|resistenz|ruckzug|debilidad|resistencia|retirada|debolezza|resistenza|ritirata|fraqueza|recuo|damage|degats|schaden|danni|dano|energy|energie|energia|opponent|adversaire|gegner|avversario|rival|pokemon actif|active pokemon|benched|banc|evolves|evolue|stage|niveau|basic|attack|attaque)\b/g;
/* Texte de la carte pas lu (photo floue) : même dessin en anglais et en japonais, rien ne départage (relevé du 4/12/2026).
   1. Langues des cartes dans les réglages : japonais retiré → occidentale (sûre possible) ; seulement le japonais → japonaise.
   2. Sinon, la langue de la dernière carte choisie après un scan qui hésitait (mise devant, pas « sûre »). */
function scanRegionPref() {
  const ex = new Set(S.excluded || []), ouest = LANGS.map(l => l[0]).filter(c => !ASIA.has(c));
  if (ex.has('ja') && ouest.some(c => !ex.has(c))) return { reg: 'en', sur: true };
  if (!ex.has('ja') && ouest.every(c => ex.has(c))) return { reg: 'ja', sur: true };
  let r = ''; try { r = localStorage.getItem('scanRegion') || ''; } catch (e) {}
  return r === 'en' || r === 'ja' ? { reg: r, sur: false } : null;
}
function scanRegion(text, ja) {
  // Mots du texte des cartes occidentales (faiblesse, dégâts, énergie…) : le lecteur japonais, passé sur une carte anglaise,
  // « voit » aussi des kana, et le latin seul ne suffit pas (illustrateur, © Nintendo sur les cartes japonaises)
  const t = norm(text || ''), ouest = new Set(t.match(SCAN_MOTS_OUEST) || []).size;
  const kana = ((ja || '') + ' ' + (text || '')).match(/[\u3040-\u30ff]/g) || [];
  const mots = (String(text || '').match(/[A-Za-zÀ-ÿ]{4,}/g) || []).length;
  scanRegion.vu = ouest + '/' + mots + '/' + kana.length;
  if (ouest >= 2) return 'en';
  return !ouest && kana.length >= SCAN_KANA && mots <= 6 ? 'ja' : '';
}
/* Occidentale ou japonaise ? (30/12/2026, Ectoplasma VMAX français de Florian : à dessin identique, la japonaise passait devant,
   et les 10 s s'écoulaient avant que le texte soit lu.) Une seule lecture, celle du texte des attaques (bas de la carte, 1 000 px),
   faite seulement quand le même dessin existe dans les deux régions. Mesuré sur 103 photos : 26 japonaises sur 26 sans un mot
   occidental, 33 VMAX occidentales lues sur 39. Renvoie { reg : 'en' ou '', text } ; '' = pas lu, pas « japonaise ». */
async function scanRegionVite(file, bandesLues) {
  const card = await carteDroite(file); if (!card) return { reg: '', text: '' };
  /* D'abord trois petites bandes (le bas : « Faiblesse », « Résistance », « Retraite »), lues bien plus vite que tout le texte d'un
     coup, puis tout le texte (31/12/2026) : la première lecture où une langue occidentale se reconnaît suffit. Chacune est jugée
     seule : un mot lu deux fois ne compte pas double. bandesLues() : les trois bandes sont lues, sans rien d'occidental. */
  const lire = await lecteurDe(), vivant = scanVivant(), W = card.naturalWidth, H = card.naturalHeight, B = [[0.77, 0.95], [0.45, 0.65], [0.62, 0.8], [0.45, 0.95]], tout = B.length - 1;
  let text = '', n = 0;
  await lireEnOrdre(B.length, Math.max(1, lire.n - 1), (i, utile) => {
    const [y0, y1] = B[i], c = document.createElement('canvas'); c.width = 1000; c.height = Math.round((y1 - y0) * H * 1000 / W);
    const g = c.getContext('2d'); g.filter = 'grayscale(1)'; g.drawImage(card, 0, y0 * H, W, (y1 - y0) * H, 0, 0, c.width, c.height);
    return lire(c, '6', '', () => utile() && vivant());
  }, (t, i) => {
    const ouest = langueTexte(t) || ((i === tout || (scanState && scanState.reste)) && scanRegion(t, '') === 'en'); // Scanner : la langue exacte se lit après la réponse
    if (i === tout || ouest) text = t;
    if (!ouest && i !== tout && ++n === tout && bandesLues) bandesLues();
    return !!ouest;
  }, vivant, true);
  return { reg: scanRegion(text, '') === 'en' || langueTexte(text) ? 'en' : '', text };
}
// Les cartes au même dessin que la première, d'après l'empreinte : [{ c, d }]
function scanMemesImages(im) {
  if (!im || !im.list || !im.list.length) return [];
  const a = im.list[0], E = window.CallItEmpreinte, sur = new Set(im.sure ? im.group : []);
  // Des cartes japonaises (decks SI…) n'ont pas de n° de Pokédex dans la base : même illustrateur, et pas deux Pokémon différents
  const memeArt = c => c.i != null && c.i === a.c.i && !!(c.dex || a.c.dex) && (!c.dex || !a.c.dex);
  return im.list.filter(x => x === a || sur.has(x.c) || (x.d <= a.d + 20 && (memeCarte(x.c, a.c) || memeArt(x.c) || (E && E.memeDessin && E.memeDessin(a.c, x.c) === true))));
}
const deuxRegions = xs => xs.some(x => x.c.set && x.c.set.reg === 'en') && xs.some(x => x.c.set && x.c.set.reg === 'ja');
/* Carte pas sûre : à dessin identique, d'abord la langue lue sur la carte, sinon le dernier choix ou les réglages de la personne,
   sinon la langue de l'appli. Ce dernier indice est faible : il ne sert que si le dessin ne tranche pas (photo difficile, et écart
   de 4 au plus). Sur une photo nette, le dessin garde la main, sinon de vraies japonaises reculaient. */
function scanRegionDevant(list, im, run) {
  if (GAME !== 'pkm' || !list || list.length < 2 || !im) return list;
  const xs = scanMemesImages(im), tete = list[0], t = xs.find(x => x.c === tete); if (!t || !tete.set || !deuxRegions(xs)) return list;
  const pref = run.regLu ? null : scanRegionPref(), appli = String(UI || '').slice(0, 2);
  const reg = run.regLu || (pref && pref.reg) || (appli && !ASIA.has(appli) ? 'en' : ''), faible = !run.regLu && !pref;
  if (faible && t.d <= 24) return list;
  if (!reg || tete.set.reg === reg) return list;
  const dev = xs.filter(x => x.c.set && x.c.set.reg === reg && list.includes(x.c) && (!faible || x.d - t.d <= 4)).map(x => x.c);
  return dev.length ? [...dev, ...list.filter(c => !dev.includes(c))] : list;
}
