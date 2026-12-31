/* CallIt! · Scan, 4 : le parcours d'une photo, du bouton au résultat. */
'use strict';

/* Le texte lu (matchScan) et le dessin (empreinte.js, im) ensemble. Le dessin reconnaît la carte même quand le texte est
   illisible (reflet, carte penchée, petit numéro) ; le texte, lui, départage les réimpressions au même dessin (même carte dans
   un autre set ou une autre langue), que le dessin seul ne sépare pas. Carte sûre :
   - numéro et nom lus (comme avant) ;
   - ou dessin nettement plus proche que tout autre dessin (im.sure), et une seule carte a ce dessin, ou une seule de celles
     qui l'ont est aussi trouvée par le texte (numéro ou nom lu).
   Sinon : les cartes trouvées par les deux d'abord, puis celles du dessin, puis celles du texte. */
function fuseScan(m, im) { return nomJuge(fuseBrut(m, im), m.noms, im); }
/* Le nom lu dans le titre passe avant le dessin (25/12/2026) : plus aucune carte d'un autre nom n'est proposée ni ajoutée, et
   toutes celles de ce nom sont rangées par numéro lu, attaque lue, puis ressemblance du dessin (Estragon, « Tarragon », à l'ombre : 1re par
   le nom, 4e à l'arrivée, derrière trois cartes au hasard). Exceptions : numéro et nom lus ensemble, code imprimé lu, ou dessin
   presque identique à la carte et loin de toute autre. Un nom lu avec une lettre fausse ne contredit pas un dessin sûr. */
function nomJuge(r, noms, im) {
  if (!noms || !noms.length || !r) return r;
  const va = c => nomVa(c, noms), tete = r.results[0];
  if (im && im.sure && !im.group.some(va) && (im.code || noms[0].k || (im.best <= 24 && im.gap >= 16))) return { ...r, noms: [] };
  if (r.sure && tete && (va(tete) || !im)) return { ...r, noms, results: r.results.filter(c => c === tete || va(c)) };
  if (im && im.sure && im.group.some(va)) return { ...r, noms, results: r.results.filter(va) };
  const memeNom = CARDS.filter(c => !c.x && nomConnu(c) && va(c));
  if (!memeNom.length) return r;
  const dd = im && window.CallItEmpreinte && CallItEmpreinte.proche ? CallItEmpreinte.proche(im, memeNom) : null;
  const num = c => (r.nums || []).some(([a, b]) => c.numN === a && totN(c) === b.replace(/\D/g, '')) ? 1 : 0;
  const atk = c => { const n = (r.atk && r.atk.get(c)) || 0; return n >= 3 ? n : 0; };
  const rang = new Map(r.results.map((c, i) => [c, i])), d = c => dd && dd.has(c) ? dd.get(c) : 999, o = c => rang.has(c) ? rang.get(c) : 99;
  const bouts = c => (im && im.bouts && im.bouts.get(c)) || 0; // numéro lu en partie (scanMorceaux)
  const xs = memeNom.sort((a, b) => num(b) - num(a) || bouts(b) - bouts(a) || atk(b) - atk(a) || d(a) - d(b) || o(a) - o(b));
  return { ...r, noms, results: xs.slice(0, 30), sure: false, autreNom: !!(im && im.sure) };
}
function fuseBrut(m, im) {
  if (!im || !im.list.length) return m;
  const txt = new Set(m.results), numOk = c => (m.nums || []).some(([a]) => c.numN === a);
  // Cartes vues par les deux : d'abord celles dont le numéro est lu (« 4/102 » sépare Base Set, Base Set 2, Legendary Collection…
  // qui ont le même dessin), puis par ressemblance du dessin
  const imC = im.list.map(x => x.c), both = imC.filter(c => txt.has(c) || numOk(c)).sort((a, b) => numOk(b) - numOk(a));
  const out = (results, sure, langs) => ({ nums: m.nums, results: [...new Set(results)].slice(0, 30), sure, langs: langs || [], via: 'dessin', fort: m.fort, atk: m.atk });
  if (m.sure) { // le texte suffit ; le dessin ne fait que ranger les autres propositions
    if (!im.sure || im.group.includes(m.results[0])) return m;
    // Dessin presque identique à une carte, loin de toutes les autres : il l'emporte sur un nom lu (terrain de base Magic,
    // nom commun à plusieurs cartes). Seuils mesurés sur photos simulées (30/11/2026).
    if (im.best <= 24 && im.gap >= 16) return out([...im.group, m.results[0], ...m.results], im.group.length === 1, []);
    return { ...m, sure: false, results: [...new Set([m.results[0], ...im.group, ...m.results])].slice(0, 30) }; // le texte et le dessin ne disent pas la même carte
  }
  /* Dessin qui hésite, mais deux indices lus (nom, attaque rare, n° du Pokédex) ne laissent que quelques cartes : le dessin
     les compare une à une, chacune dans le cadre où elle ressemble le plus (Metagross italienne dans une pochette, 13/12/2026 :
     « Meteorpugno » et « 0376 » lus, deux Metagross possibles, la bonne à 50, l'autre loin). Sûre si elle est nettement devant. */
  if (!im.sure && m.fort && m.fort.length && window.CallItEmpreinte && CallItEmpreinte.proche) {
    const dd = CallItEmpreinte.proche(im, m.fort);
    if (dd && dd.size) {
      const xs = [...dd].sort((a, b) => a[1] - b[1]), [c0, d0] = xs[0];
      const meme = x => x === c0 || CallItEmpreinte.memeDessin(c0, x) === true;
      const autre = xs.find(([c]) => !meme(c)), grp = xs.filter(([c]) => meme(c)).map(([c]) => c);
      if (d0 <= CallItEmpreinte.SURE_MAX + 10 && (!autre || autre[1] - d0 >= FORT_ECART)) {
        const r = out([...grp, ...m.results, ...imC.slice(0, 6)], grp.length === 1, m.results[0] === c0 ? m.langs : []);
        r.via = 'texte+dessin'; return r;
      }
    }
  }
  if (im.sure) {
    const g = im.group, gt = g.filter(c => txt.has(c) || numOk(c));
    // Un numéro lu qui va avec une autre carte trouvée par le texte, et pas avec celle du dessin : on ne tranche pas
    const conflict = c => (m.nums || []).length > 0 && !numOk(c) && m.results.some(o => o !== c && numOk(o));
    if (g.length === 1 && conflict(g[0])) return out([...m.results.filter(numOk), g[0], ...m.results], false);
    if (g.length === 1) return out([g[0], ...both, ...m.results, ...imC], true, m.results[0] === g[0] ? m.langs : []);
    if (gt.length === 1) return out([gt[0], ...g, ...m.results], true, m.results[0] === gt[0] ? m.langs : []);
    return out([...gt, ...g, ...both, ...m.results, ...imC.slice(0, 8)], false);
  }
  // Dessin pas sûr : la carte en tête du dessin et du texte à la fois, assez proche, suffit (pas si une autre carte a le même
  // score au texte : Base Set et Base Set 2 ont le même texte, seul le numéro les sépare)
  if (both.length && both[0] === imC[0] && im.best <= CallItEmpreinte.SURE_MAX + 10 && ((m.results[0] === imC[0] && !m.egal) || numOk(imC[0]))) return out([imC[0], ...both, ...m.results], true, m.results[0] === imC[0] ? m.langs : []);
  // Dessin trop loin de tout (im.weak) : il ne fait que ranger les cartes trouvées par le texte
  if (im.weak) return both.length ? { ...m, results: [...new Set([...both, ...m.results])].slice(0, 30) } : m;
  const close = im.list.filter(x => x.d <= im.best + 8).map(x => x.c).slice(0, 6);
  // Dessin flou et nom d'une attaque rare lu avec le nom de la carte : ces cartes passent devant celles du dessin
  const atk = m.atk ? m.results.filter(c => (m.atk.get(c) || 0) >= 3).slice(0, 3) : [];
  if (im.best > DESSIN_NET && atk.length) return out([...both, ...atk, ...close.slice(0, 4), ...m.results.slice(0, 4), ...close, ...m.results, ...imC.slice(0, 10)], false);
  /* Dessin flou (distance > 40 : reflet holo, carte tenue en main) : les 4 premières du texte lu viennent juste après les 4 du dessin.
     Sabrina's Gengar tenue en main (4/12/2026) : le texte lisait « Sabrina's Gengar », mais le nom n'était plus dans la liste. */
  if (im.best > DESSIN_NET && m.results.length) return out([...both, ...close.slice(0, 4), ...m.results.slice(0, 4), ...close, ...m.results, ...imC.slice(0, 10)], false);
  return out([...both, ...close, ...m.results, ...imC.slice(0, 10)], false);
}
const scanIaReady = () => !!(window.CallItIA && CallItIA.ready() && CallItIA.identify);
let scanFile = null; // la photo du dernier scan d'une carte : « Mesurer le centrage » la reprend telle quelle
// Dessin assez net pour répondre sans lire le texte : distance à la carte et écart avec toute autre illustration
const DESSIN_NET = 40, DESSIN_ECART = 16, DESSIN_DEVANT = 6, DESSIN_HOLO = 56, FORT_ECART = 10;
// Le lecteur de texte et l'index des dessins se préparent dès qu'un écran de scan s'ouvre, pas au premier scan
let scanPret = '';
function scanPrechauffe() {
  if (!/^#\/?(scanner|scan|live|ma-carte|recherche\?scan)/.test(location.hash) || scanPret === GAME) return;
  scanPret = GAME;
  // plusieurs lecteurs pour une carte seule ; l'album et le direct ont déjà les leurs (mémoire du téléphone)
  const go = () => { try { (/^#\/?(scan|live)\b/.test(location.hash) ? getOcr() : lecteurs()).catch(() => {}); chargerAttaques(); if (GAME !== 'sport' && window.CallItEmpreinte) CallItEmpreinte.load().catch(() => {}); } catch (e) { /* rien */ } };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 500);
}
window.addEventListener('hashchange', scanPrechauffe); setTimeout(scanPrechauffe, 1500);
/* Le scan ne tourne jamais sans fin (8/12/2026 : carte McDonald's 2026 d'un testeur, « ça scanne à l'infini ») :
   au bout de SCAN_MAX_MS, la lecture s'arrête et l'écran montre ce qu'elle a déjà trouvé, jamais comme « sûre » (« Laquelle
   est-ce ? »), ou « Aucune carte reconnue » avec la recherche par le nom et « Envoyer ce scan ». Rien n'est inventé : ce sont
   les cartes que le dessin ou le texte ont déjà proposées. Une lecture qui finit après coup est ignorée.
   Depuis le 31/12/2026 (« pourquoi 10 secondes ? »), 5,5 s de lecture une fois le dessin comparé (0,5 s, ou 3 s quand
   les bords de la carte sont mal vus), 9 s en tout au plus : sur les photos qui restaient incertaines, attendre de 5 à 10 s ne
   changeait pas la carte en tête. Carte à tampon parmi les plus proches : 10 s, comme avant (la recherche du tampon est longue). */
const SCAN_MAX_MS = 9000, SCAN_LIT_MS = 5500, SCAN_TAMPON_MS = 10000, SCAN_IA_MAX_MS = 20000;
// Lecture qui avance pendant que la personne cale ou mesure (parcours du Scanner) : ces écrans ne se redessinent pas à chaque
// étape, sinon le trait ou le coin tenu au doigt serait lâché ; scanner-carte.js les met à jour une fois la carte connue (26/12/2026)
const scanRend = () => { if (CTR.scan && scanState && scanState.reste && /^#\/?(centrage|analyse|analysis)\b/.test(location.hash)) return; render(); };
async function runScan(file, o) {
  scanFile = file;
  const run = scanState = { status: 'lecture', progress: 0, text: '', results: [], ...(o && o.reste ? { reste: true } : {}) };
  // o.reste : « Scanner une carte » (ma-carte.js) garde son écran ; la lecture se montre sur « Ma carte »
  if (o && o.reste) scanRend(); else if (!location.hash.startsWith('#/recherche')) location.hash = '#/recherche?scan=1'; else render();
  // Carte cadrée relue pendant que la 1re lecture finit encore : le lecteur de texte est le même, son temps ne compte que
  // quand il est libre (28/12/2026, sinon la Mew restait « pas sûre » un passage sur deux)
  if (file.callitQ) { try { await Promise.race([getOcr().then(w => w.setParameters({})), new Promise(ok => setTimeout(ok, SCAN_MAX_MS))]); } catch (e) { /* la lecture continue sans */ } if (scanState !== run) return; }
  let minuteur = 0;
  const lent = new Promise(ok => {
    minuteur = setTimeout(ok, SCAN_MAX_MS); const t0 = performance.now();
    run.vuDessin = (max = SCAN_MAX_MS, lit = SCAN_LIT_MS) => { clearTimeout(minuteur); minuteur = setTimeout(ok, Math.max(0, Math.min(lit, max - (performance.now() - t0)))); };
  });
  const lecture = runScanLecture(file, run);
  await Promise.race([lecture, lent]);
  // Tampon anniversaire vu, il ne reste que son petit texte à lire : 4 s de plus au lieu de poser une question inutile (29/12/2026)
  if (scanState === run && run.tampons && run.tampons.length > 1) await Promise.race([lecture, new Promise(ok => setTimeout(ok, 4000))]);
  clearTimeout(minuteur);
  if (scanState !== run) return; // lecture finie à temps (ou fermée, ou une autre carte scannée)
  let photo = null;
  try { photo = await Promise.race([run.phP || colorPhoto(file), new Promise(ok => setTimeout(() => ok(null), 1500))]); } catch (e) { photo = null; }
  if (scanState !== run) return;
  // Numéro déjà lu (scanCode) quand le temps est écoulé : la carte est connue, la suite n'était que des vérifications
  if (run.lu) run.partiel = [run.lu, ...(run.partiel || []).filter(c => c !== run.lu)];
  // Tampon vu : seulement ces réimpressions. Cherché et pas vu : pas de réimpression à tampon dans la liste
  if (run.tampons) run.partiel = run.tampons;
  if (run.ctx && run.vuFait) run.ctx.sansTampon = !!(run.im && run.im.how === 'carte' && !(run.vuTp && run.vuTp.score >= 0.7));
  if (run.ctx && run.regLu) run.ctx.reg = run.regLu; // texte occidental lu : pas les japonaises
  scanState = { status: 'fini', lent: true, text: '', results: scanPlausibles(run.lu ? run.partiel : scanRegionDevant((run.partiel || []).filter(Boolean), run.im, run), run.im, run.ctx || {}).slice(0, 30), nums: [], sure: !!run.lu && (run.vuFait || !scanTampons(run.lu).length), langs: [], photo, ...(run.reste ? { reste: true } : {}) };
  scanRend();
  scanReleve('lent', scanState.results, 'lent');
  if (scanState.photo && !scanState.results.length && scanIaReady() && CallItIA.auto && CallItIA.auto()) scanIa();
}
async function runScanLecture(file, run) {
  let photo = null;
  let res;
  try {
    // Le dessin de la carte (empreinte.js) se compare pendant que le texte se lit
    /* Entonnoir (30/11/2026), du plus rapide au plus lent :
       1. le dessin (moins de 0,2 s) : une seule carte, très nette et loin de toutes les autres → réponse tout de suite ;
       2. même illustration dans plusieurs éditions → on lit seulement la petite zone du code (scanCode) ;
       3. sinon la lecture du texte de toute la carte, puis de plus près (scanCloser). */
    /* Tout le texte de la photo, lu une seule fois. Il part d'avance dès que le dessin s'annonce difficile (bords de la carte pas
       trouvés du premier coup, ou dessin pas sûr), sur un autre lecteur que le numéro (31/12/2026). */
    let toutP = null, partie = null;
    const lireTout = () => {
      if (toutP) return toutP;
      let ok = null; partie = new Promise(o => { ok = o; }); const vivant = scanVivant();
      return toutP = (async () => {
        try {
          const [cv, lire] = await Promise.all([prepImage(file), lecteurDe()]);
          const p = lire(cv, '6', '', () => { setTimeout(ok); return vivant(); }); setTimeout(ok, 400); // parti : la comparaison du dessin peut reprendre
          const [t] = await Promise.all([p, chargerAttaques()]); return t;
        } finally { ok(); }
      })();
    };
    const imP = GAME !== 'sport' && window.CallItEmpreinte && CallItEmpreinte.on() ? CallItEmpreinte.match(file, { dur: () => { lireTout(); return partie; } }).catch(() => null) : Promise.resolve(null);
    const phP = run.phP = colorPhoto(file), im = await imP;
    if (im && im.list) run.partiel = im.list.map(x => x.c);
    if (scanState !== run) return;
    scanDessinSur(im);
    // Dessin pas sûr : le numéro et le texte se lisent tout de suite, pendant la recherche du tampon
    // (sauf si une carte à tampon est parmi les plus proches : la recherche du tampon passe alors seule, elle suffit à répondre)
    let tampon = PKM && im && im.list && im.list.slice(0, 10).some(x => x.c.set && (TAMPON_SETS.has(x.c.set.id) || scanTampons(x.c).length));
    // Dessin pas sûr : un regard rapide au tampon (0,4 s au téléphone) avant de lancer les longues lectures
    if (PKM && im && im.list && !im.sure && !tampon && window.CallItTampon) { try { const v = await CallItTampon.vu(file, { vite: true }); tampon = !!(v && v.score >= 1); } catch (e) { /* cherché plus loin */ } if (scanState !== run) return; }
    if (run.vuDessin) { if (tampon) run.vuDessin(SCAN_TAMPON_MS, SCAN_TAMPON_MS); else run.vuDessin(); }
    const libreP = PKM && im && im.list && !im.sure && !tampon ? scanNumLibre(file).catch(() => null) : null;
    if ((!im || !im.sure) && !tampon) { lireTout().catch(() => {}); await partie; }
    const ctx = run.ctx = { garde: [], vus: [], nonVus: [] }; run.im = im;
    // Pendant la lecture du numéro et du texte : les images des autres éditions possibles sont comparées (rien à attendre)
    const memes = GAME === 'pkm' ? scanMemeDessin(im) : [], artP = (ctx.memes = memes, memes.length) ? scanAutresDessins(memes, scanSoeurs(memes)).then(x => { ctx.autres = x; }).catch(() => {}) : null;
    let text = '', ja = '', mt = { nums: [], results: [], sure: false, langs: [] }, m = null, codeVu = false;
    const avecCode = c => ({ nums: [], ...m, results: [...new Set([c, ...((m && m.results) || []), ...im.list.map(x => x.c)])].slice(0, 30), sure: true, langs: [], via: 'dessin' });
    /* La même carte existe dans une autre région (japonaise / occidentale) parmi les dessins proches : le dessin seul ne dit pas
       laquelle. Le Dracolosse Fossile français était pris pour la japonaise PMCG3 depuis que son empreinte existe (13/12/2026,
       japonaise à 24, anglaise à 44 : le texte français l'éloigne de l'image anglaise). On lit le code, puis le texte. */
    const autreRegion = im && im.sure && im.group.length === 1 ? im.list.slice(1, 6).map(x => x.c).filter(c => c.set && im.group[0].set && c.set.reg !== im.group[0].set.reg && memeCarte(c, im.group[0])) : [];
    // Tampon anniversaire (Pikachu « 25 » ou « 30 ») : cherché avant toute lecture de texte
    let tot = null; try { tot = await scanTamponTot(file, run, im); } catch (e) { tot = null; }
    if (scanState !== run) return;
    if (tampon && !tot && run.vuDessin) run.vuDessin(); // tampon pas retrouvé : la limite courte des autres cartes
    if (tot) { run.partiel = tot.cartes; if (tot.sure) run.lu = tot.cartes[0]; }
    if (tot && tot.fini) {
      photo = await phP; if (scanState !== run) return;
      scanState = { status: 'fini', text: tot.text.replace(/\s+/g, ' ').trim().slice(0, 200), results: tot.cartes, nums: [], sure: false, langs: [], texte: tot.text.slice(0, 4000), via: 'dessin', photo, read: { text: tot.text, nums: [] }, editions: tot.cartes.length, tampon: true, ...(run.reste ? { reste: true } : {}) };
      scanRend(); scanReleve('propose', tot.cartes, 'dessin'); return;
    }
    // Gem Pack chinoise : son numéro se cherche d'abord, quel que soit le dessin (rien à lire sur les autres cartes)
    let gem = null; if (im && im.list && !(tot && tot.sure)) { try { gem = await scanGem(file, im); } catch (e) { gem = null; } }
    // Carte cadrée par la personne : son numéro cerné de blanc, parmi les cartes au dessin proche et leurs autres éditions
    if (!gem && !(tot && tot.sure) && file.callitQ && GAME === 'pkm' && im && im.list) { try { const px = im.list.slice(0, 20).map(x => x.c); gem = await scanGem(file, im, null, [...new Set([...px, ...scanSoeurs(px.slice(0, 3))])]); } catch (e) { gem = null; } }
    // Même dessin en occidental et en japonais : le texte de la carte tranche, avant de chercher le numéro
    let vite = null, parCode = null;
    if (GAME === 'pkm' && !gem && !tot && im && im.sure && !((scanRegionPref() || {}).reg === 'ja' && scanRegionPref().sur) && deuxRegions(scanMemesImages(im))) {
      /* Le numéro se lit en même temps (31/12/2026) : celui d'une édition occidentale, lu en entier, répond sans attendre le
         texte. Celui d'une japonaise attend que les bandes de texte soient lues sans un mot occidental (numéro de la carte voisine dans une
         pochette, 22/12/2026). */
      let rien = null; const bandesP = new Promise(ok => { rien = ok; }), regP = scanRegionVite(file, () => rien()).catch(() => null), eds = [...new Set([...im.group, ...autreRegion, ...scanSoeurs(im.group)])];
      const codeP = eds.length > 1 ? scanCode(file, eds, { strict: true }).catch(() => null) : Promise.resolve(null);
      parCode = await Promise.race([regP.then(() => null), codeP.then(c => !c ? new Promise(() => {}) : c.set.reg === 'en' ? c : bandesP.then(() => c))]);
      if (!parCode || !run.reste) vite = await regP;
      if (!parCode && !(vite && vite.reg)) lireTout().catch(() => {}); // rien lu dans ce texte : toute la photo, pendant que le numéro se cherche
      if (scanState !== run) return;
      if (vite && vite.reg) {
        run.regLu = ctx.reg = vite.reg; run.partiel = scanRegionDevant(run.partiel, im, run);
        { const g = [...im.group, ...autreRegion, ...scanMemesImages(im).map(x => x.c)].filter((c, i, l) => c.set && c.set.reg === 'en' && l.indexOf(c) === i); if (g.length) { im.group = g; autreRegion.length = 0; } }
      }
    }
    // Dessin sûr, texte occidental, une seule édition occidentale de ce dessin : c'est elle
    const seule = vite && vite.reg && im.sure && im.group.length === 1 && im.best <= DESSIN_NET && im.gap >= DESSIN_ECART && !scanSoeurs(im.group).some(c => c.set && c.set.reg === 'en' && !CallItEmpreinte.aImage(c.key)) ? im.group[0] : null;
    if (parCode) { codeVu = true; text = vite ? vite.text : ''; m = avecCode(parCode); ctx.garde = [parCode]; run.lu = parCode; if (parCode.set.reg === 'en') run.regLu = ctx.reg = 'en'; }
    else if (seule) { codeVu = true; text = vite.text; m = avecCode(seule); ctx.garde = [seule]; run.lu = seule; }
    else if (tot && tot.sure) { codeVu = true; text = tot.text; m = avecCode(tot.cartes[0]); ctx.garde = tot.cartes.slice(); }
    else if (gem) { codeVu = true; m = avecCode(gem); ctx.garde = [gem]; ctx.memes = [gem]; run.lu = gem; }
    else if (im && im.sure && im.group.length === 1 && !autreRegion.length && im.best <= DESSIN_NET && im.gap >= DESSIN_ECART) {
      /* Dessin net : le numéro est lu quand même (23/12/2026), parmi cette carte et ses autres éditions. Pas lu en 1,5 s : le dessin
         décide, comme avant. */
      let c = null; const c0 = im.group[0], eds = [c0, ...scanSoeurs([c0]).filter(x => x.set && x.set.reg === c0.set.reg)];
      if (eds.length > 1) { try { c = await scanCode(file, eds, { max: 1500 }); } catch (e) { c = null; } }
      m = avecCode(c || c0); if (c) ctx.garde = [c];
    }
    else if (im && im.sure && (im.group.length > 1 || autreRegion.length) && scanState === run) {
      codeVu = true;
      if (autreRegion.length) im.group = [...im.group, ...autreRegion];
      try { const c = await scanCode(file, [...im.group, ...scanSoeurs(im.group)], { total: true }); if (c) { m = avecCode(c); ctx.garde = [c]; run.lu = c; } } catch (e) { /* lecture du texte ensuite */ }
    }
    /* Dessin qui hésite : le numéro d'abord, dans toute la base (scanNumLibre). Sûre si le code du set est lu aussi, ou si
       l'image officielle se retrouve dans la photo ; sinon la lecture du texte continue, et cette carte reste devant. */
    let libre = null;
    if (!m && !codeVu && scanState === run && PKM && im && im.list) {
      try {
        libre = await (libreP || scanNumLibre(file));
        if (libre) {
          const c = libre.cartes[0]; if (libre.fois >= 2) ctx.garde = libre.cartes.slice(), run.partiel = [...libre.cartes, ...(run.partiel || []).filter(x => !libre.cartes.includes(x))];
          if (libre.cartes.length === 1) {
            run.libre = libre.num + ' ' + libre.fois + (libre.code ? ' code' : ''); // pour les essais
            if ((libre.code && !numeroDouteux(c, im)) || (await scanImageVue(file, c)) >= 0.6) { codeVu = true; m = avecCode(c); ctx.garde = [c]; ctx.memes = [c]; run.lu = c; }
          }
        }
      } catch (e) { libre = null; }
    }
    photo = await phP;
    if (!m && scanState === run) {
      text = await lireTout(); if (!run.regLu && (scanRegion(text, '') === 'en' || langueTexte(text))) run.regLu = 'en'; // langue sue même si les 10 s s'écoulent ensuite
      mt = matchScan(text); m = fuseScan(mt, im);
    }
    if (m) run.partiel = m.results;
    if (!m) m = fuseScan(mt, im);
    /* Pas sûre, mais les premières propositions sont la même carte dans plusieurs éditions (même Pokémon, même illustrateur) :
       leurs dessins sont presque identiques, alors le dessin n'est pas « sûr » et la lecture du code n'était jamais lancée.
       On lit tout de suite la petite zone du numéro en bas à gauche (11/12/2026 : Kirlia M2a 070/193 proposée en 5e,
       derrière la promo M-P 067 et M1S 041/63, alors que « M2a 070/193 » était bien visible). */
    if (!m.sure && !codeVu && scanState === run) {
      const eds = scanEditions(m.results);
      if (eds.length >= 2) {
        codeVu = true;
        try { const c = await scanCode(file, eds); if (c) { m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'code' }; ctx.garde = [c]; run.lu = c; } } catch (e) { /* lecture du texte ensuite */ }
        // Code pas lu : la carte d'un set passe devant la promo au même dessin (comme « Scanner mon album », 06/12/2026)
        if (!m.sure) m = { ...m, results: scanPromoApres(m.results) };
        run.partiel = m.results;
      }
    }
    /* Dessin qui hésite, numéro pas encore cherché : il est lu quand même, parmi les 40 cartes les plus ressemblantes (23/12/2026,
       « faut toujours lire le numéro ; sur les japonaises et les GEM c'est ultra important »). Trouvé : cette carte passe devant,
       sans être « sûre » (le dessin ne la confirme pas). */
    let parNum = null;
    if (!m.sure && !codeVu && scanState === run && GAME === 'pkm' && im && im.list.length > 1) {
      codeVu = true;
      const nomDit = !!libre && libre.cartes.length === 1 && nomDans(libre.cartes[0], text);
      if (libre && libre.cartes.length === 1 && (libre.fois >= 2 || nomDit)) parNum = libre.cartes[0];
      else try { parNum = await scanCode(file, im.list.map(x => x.c), { max: 2500, strict: true }); } catch (e) { parNum = null; }
      if (parNum && !nomVa(parNum, m.noms)) parNum = null; // numéro d'une carte d'un autre nom : mal lu
      // Numéro lu dans toute la base ET nom lu : les deux désignent cette carte
      if (parNum && nomDit) { m = { ...m, results: [parNum, ...m.results.filter(x => x !== parNum)].slice(0, 30), sure: true, via: 'code' }; run.lu = parNum; }
      if (parNum) { ctx.garde = [parNum]; run.partiel = [parNum, ...(run.partiel || []).filter(c => c !== parNum)]; }
    }
    // Pas sûre : 2e lecture, de plus près et en japonais (cartes japonaises, numéro trop petit, nom pas lu)
    if (!m.sure && scanState === run) {
      run.step = 2; scanRend();
      try {
        const more = await scanCloser(file, run, text), m2 = more.m;
        // Toujours pas sûre : les cartes de la 2e lecture d'abord, puis celles de la 1re (aucune n'est perdue)
        if (m2 && m2.sure) mt = m2;
        else if (m2 && m2.results.length) mt = { ...m2, results: [...new Set([...m2.results, ...mt.results])].slice(0, 30) };
        m = fuseScan(mt, im); run.partiel = m.results;
        text += '\n' + more.text; ja = more.ja;
      } catch (e) { /* on garde la 1re lecture */ }
    }
    // Nom lu, toujours pas sûre : le numéro, même lu en partie, départage les cartes de ce nom (scanNumeroNom)
    if (!m.sure && scanState === run && m.noms && m.noms.length && m.results.length > 1 && !(im && im.sure && !m.autreNom)) {
      try {
        const r = await scanNumeroNom(file, m.results, { max: 1200 });
        if (r.c) { m = { ...m, results: [r.c, ...m.results.filter(x => x !== r.c)], sure: true, via: 'code' }; ctx.garde = [r.c]; run.lu = r.c; }
        else if (r.rang.size) { const b = c => r.rang.get(c) || 0; m = { ...m, results: m.results.slice().sort((x, y) => b(y) - b(x)) }; }
      } catch (e) { /* on garde le nom et le dessin */ }
    }
    // Le dessin est sûr de l'illustration mais elle existe dans plusieurs éditions : on lit seulement la zone du code
    if (!m.sure && !codeVu && scanState === run && im && im.sure && im.group && im.group.length > 1) {
      try { const c = await scanCode(file, [...im.group, ...scanSoeurs(im.group)]); if (c) m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'dessin' }; } catch (e) { /* on garde le reste */ }
    }
    const shown = [text, ja].map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    // Pas sûre mais dessin sûr : ses éditions, puis les réimpressions sans image ; une édition dont le numéro est lu passe devant
    if (!m.sure && im && im.sure && im.group && im.group.length) {
      const eds = [...im.group, ...scanSoeurs(im.group)], lus = eds.filter(c => scanNumLu(c, text)); ctx.garde.push(...lus);
      m = { ...m, results: [...new Set([...lus, ...eds, ...m.results])].slice(0, 30) };
      if (lus.length === 1) m.sure = true, m.via = 'dessin';
      else {
        /* Numéro pas lu : la langue de la carte départage souvent (Noctali-ex anglaise 161 et japonaise 217 ont le même dessin).
           Beaucoup de mots en lettres latines lus sur la carte = carte occidentale ; des kana = japonaise (1/12/2026). */
        const lu = scanRegion(text, ja), pref = lu ? null : scanRegionPref(), reg = lu || (pref && pref.reg), dansReg = reg ? eds.filter(c => c.set && c.set.reg === reg) : [];
        // Texte pas lu : langue des cartes réglée (Japonais retiré = carte occidentale), sinon la langue choisie au dernier scan (devant, jamais « sûre »)
        if (dansReg.length === 1 && !m.autreNom && (lu || pref.sur) && im.best <= DESSIN_NET && im.gap >= DESSIN_ECART) m = { ...m, results: [dansReg[0], ...m.results.filter(x => x !== dansReg[0])], sure: true, via: 'dessin' };
        else { im.group = dansReg.length ? [...dansReg, ...eds.filter(c => !dansReg.includes(c))] : eds; if (dansReg.length) m = { ...m, results: [...new Set([...dansReg, ...m.results])].slice(0, 30) }; }
        run.region = (lu || (pref ? 'pref-' + reg : '?')) + ' ' + scanRegion.vu;
      }
    } else if (!m.sure && im && !im.weak && m.results.length) {
      // Dessin pas sûr : les éditions sans image des 2 premières cartes (Dracaufeu japonais du set de base…) dans les propositions
      const so = scanSoeurs(m.results.slice(0, 2));
      if (so.length) m = { ...m, results: [...new Set([...m.results.slice(0, 3), ...so.slice(0, 4), ...m.results])].slice(0, 30) };
    }
    /* Toujours pas sûre, langue pas lue : si la même carte existe dans l'autre langue parmi les 4 premières (même Pokémon, même
       illustrateur), celle de la langue préférée passe devant (réglages des langues, sinon le dernier choix ; 5/12/2026) */
    if (!m.sure && m.results.length > 1 && !scanRegion(text, ja)) {
      const pref = scanRegionPref(), c0 = m.results[0], j = pref && c0.set && c0.set.reg !== pref.reg ? m.results.slice(1, 4).findIndex(c => c.set && c.set.reg === pref.reg && memeCarte(c, c0)) : -1;
      if (j >= 0) { const c = m.results[j + 1]; m = { ...m, results: [c, ...m.results.filter(x => x !== c)] }; }
    }
    /* Toujours pas sûre, mais la 1re carte du dessin est nettement devant la 2e (même un autre set ou une autre langue au même
       dessin : leurs empreintes diffèrent par le cadre et le texte) : on la prend. Mesuré le 1/12/2026 sur 150 photos simulées :
       écart ≥ 6 et distance ≤ 40 → 94 cartes choisies, 0 erreur (écart ≥ 2 : 4 erreurs). */
    if (!m.sure && im && im.how === 'carte' && im.list.length > 1 && m.results[0] === im.list[0].c && im.list[0].d <= DESSIN_NET && im.list[1].d - im.list[0].d >= DESSIN_DEVANT) m = { ...m, sure: true, via: 'dessin' };
    /* Toujours pas sûre (reflets holo : dessin ressemblant mais au-delà de 40, texte abîmé ; Feunard V full art, 20/12/2026) :
       le dessin le plus proche est nettement devant tout AUTRE dessin, une attaque propre à cette carte est lue sur la photo, et
       la langue lue ne laisse qu'une carte parmi celles qui ont ce dessin (l'anglaise et la japonaise ont le même). */
    if (!m.sure && im && im.list.length > 1 && im.gap >= DESSIN_DEVANT && im.best <= DESSIN_HOLO && m.atk && im.group) {
      const lu = scanRegion(text, ja), g = lu ? im.group.filter(c => c.set && c.set.reg === lu) : [], c = g.length === 1 ? g[0] : null;
      if (c && (m.atk.get(c) || 0) >= 3) m = { ...m, results: [c, ...m.results.filter(x => x !== c)].slice(0, 30), sure: true, via: 'dessin' };
    }
    /* Toujours pas sûre (20/12/2026, Feunard V full art : selon l'appareil, les reflets donnent un autre texte et un autre
       classement des dessins) : on VÉRIFIE les premières propositions une à une, en cherchant l'image officielle de chacune
       dans la photo (contour-ref.js : points d'accord puis ressemblance de la carte remise à plat). La bonne carte sort à
       0,6 – 0,9, les autres ne sont pas trouvées du tout. Une seule trouvée = c'est elle ; plusieurs (même dessin dans
       deux sets) = elles passent devant, sans choisir. */
    if (!m.sure && scanState === run && window.CallItContourRef && (m.results.length || (im && im.list.length))) {
      try {
        const cands = [...new Set([...m.results.slice(0, 3), ...((im && im.list) || []).slice(0, 4).map(x => x.c), ...((im && im.group) || []).slice(0, 2)])].filter(c => c && c.key && nomVa(c, m.noms)).slice(0, 6);
        const charge = (src, co) => new Promise((ok, ko) => { const i = new Image(); if (co) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = ko; i.src = src; });
        const u = URL.createObjectURL(file); let ph = null; try { ph = await charge(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
        const vus = [], sansRef = []; // sansRef : image officielle pas chargée, carte jamais comparée
        for (const c of cands) {
          if (scanState !== run) break;
          let ref = null; try { const l = imgOrder(c, prefLang(c))[0]; ref = l && await charge(imgUrl(c, l, 'high'), true); } catch (e) { ref = null; }
          if (!ref) { sansRef.push(c); continue; }
          await new Promise(r => setTimeout(r, 0)); // l'écran respire entre deux cartes
          let r = null; try { r = CallItContourRef.trouver(ph, ref); } catch (e) { r = null; }
          (r && r.s >= 0.6 ? vus : ctx.nonVus).push(c);
        }
        // Même carte dans une autre édition, pas comparée : on ne tranche pas (Tarragon italienne donnée japonaise, 25/12/2026)
        if (vus.length === 1) vus.push(...sansRef.filter(c => memeCarte(c, vus[0])));
        if (vus.length === 1) m = { ...m, results: [vus[0], ...m.results.filter(x => x !== vus[0])].slice(0, 30), sure: true, via: 'dessin' };
        else if (vus.length > 1) m = { ...m, results: [...new Set([...vus, ...m.results])].slice(0, 30) };
        ctx.vus = vus; run.verif = vus.length + '/' + cands.length;
      } catch (e) { /* on garde les propositions */ }
    }
    /* Tampon anniversaire (30/11/2026) : les « Collection Classique » (Célébrations 25 ans, 30ᵉ Anniversaire) gardent le dessin
       et le numéro de l'originale (Lugia Aquapolis 149/147) ; seul le tampon Pikachu (joues « 25 » / « 30 ») les sépare */
    let tpEd = 0;
    const tp = m.results.length && !tamponJa(m.results[0]) ? [...new Set([m.results[0], ...((im && im.sure && im.group) || [])].flatMap(scanTampons))] : [];
    // Tampon vu, mais ni mot occidental ni japonais lu, et aucun numéro : la même image sert aux deux versions, on demande laquelle
    if (m.sure && !run.lu && run.tampons && run.tampons.length > 1 && tamponJa(m.results[0])) m = { ...m, results: [...new Set([...run.tampons, ...m.results])].slice(0, 30), sure: false };
    // Pas sûre, réimpression anniversaire en tête (même texte que l'originale) : sans tampon vu, l'originale passe devant (4/12/2026)
    const estTp = c => c && c.set && TAMPON_SETS.has(c.set.id), topTp = GAME === 'pkm' && !m.sure && estTp(m.results[0]) && m.results.some(x => !estTp(x));
    if ((tp.length || topTp) && scanState === run && window.CallItTampon) {
      let vu = run.vuTp || null; if (!run.vuFait) { try { vu = await CallItTampon.vu(file); } catch (e) { vu = null; } run.vuTp = vu; run.vuFait = true; }
      if (topTp && !(vu && vu.score >= 1)) {
        let o = m.results.filter(x => !estTp(x));
        const pref = !scanRegion(text, ja) && scanRegionPref(), o1 = pref && o[0].set.reg !== pref.reg && o.slice(1, 4).find(c => c.set && c.set.reg === pref.reg && memeCarte(c, o[0]));
        if (o1) o = [o1, ...o.filter(x => x !== o1)]; // même carte dans la langue préférée (texte pas lu)
        m = { ...m, results: [o[0], ...m.results.filter(estTp), ...o.slice(1)] };
      }
      else if (topTp) {
        // Tampon vu : la réimpression reste devant ; une seule réimpression anniversaire proposée et carte occidentale (texte en
        // lettres latines, pas de kana) : sûre (Lugia 30 ans en toploader, 4/12/2026)
        const reg = scanRegion(text, ja), [, mots, kana] = String(scanRegion.vu).split('/').map(Number);
        const tps = m.results.filter(estTp), ouest = reg === 'en' || (!reg && ((mots >= 8 && kana < SCAN_KANA) || (!kana && mots >= 3 && (WEST_WORDS.test(norm(text)) || String(ja || '').trim() || attaqueLue(tps[0], text)))));
        // (sans aucun kana : mot « Weakness », « Faiblesse »… lu, lecteur japonais passé sans en voir un seul, ou nom d'une attaque de la carte lu en lettres latines)
        if (tps.length === 1 && ouest && tps[0].set.reg === 'en') m = { ...m, results: [tps[0], ...m.results.filter(x => x !== tps[0])], sure: true, via: m.via || 'dessin' };
      }
      else if (vu && vu.score >= 1) { m = { ...m, results: [...tp, ...m.results.filter(x => !tp.includes(x))].slice(0, 30), sure: tp.length === 1, via: m.via || 'dessin' }; if (tp.length > 1) tpEd = tp.length; }
      else if (m.sure) m = { ...m, results: [...new Set([m.results[0], ...tp, ...m.results])].slice(0, 30) }; // pas de tampon vu : l'originale, la réimpression juste après
    }
    /* 25 ou 30 ans ? (21/12/2026 : « pq il choisit les 25 alors que c'est écrit 30 dans le pikachu ».) La carte en tête
       est une réimpression anniversaire qui existe aussi dans l'autre Collection Classique (Dracaufeu) : mêmes dessin, texte et
       numéro. On lit les chiffres des joues du tampon (tampon.js quelAn). Lus : la bonne passe devant. Pas lisibles (photo trop
       petite, tampon pas vu) : les deux sont proposées, à choisir, au lieu d'en affirmer une. */
    if (GAME === 'pkm' && estTp(m.results[0]) && scanState === run && window.CallItTampon && CallItTampon.quelAn) {
      const top = m.results[0], fr = tamponFreres(top);
      if (fr.length) {
        if (!run.vuFait) { try { run.vuTp = await CallItTampon.vu(file); } catch (e) { run.vuTp = null; } run.vuFait = true; }
        let an = null; try { an = CallItTampon.quelAn(run.vuTp); } catch (e) { an = null; }
        const de = c => c.set.id === 'cel25cc' ? 25 : 30, bon = an && an.an ? [top, ...fr].find(c => de(c) === an.an) : null;
        if (bon) { m = { ...m, results: [bon, ...m.results.filter(x => x !== bon)], sure: m.sure || !!tpEd }; tpEd = 0; }
        else { m = { ...m, results: [top, ...fr, ...m.results.filter(x => x !== top && !fr.includes(x))], sure: false }; tpEd = 1 + fr.length; }
        run.an = an ? an.an + ' ' + an.s25.toFixed(2) + '/' + an.s30.toFixed(2) : '';
      }
    }
    /* Prise pour la japonaise alors que le texte est occidental (22/12/2026, Mega-Airmure-ex italienne donnée « M3 099 » : même
       dessin, numéro de la carte voisine lu dans la pochette) : la même carte occidentale prend sa place, si une seule l'a. */
    if (PKM && m.sure && m.results[0] && m.results[0].set.reg === 'ja' && text.trim()) {
      const c0 = m.results[0], ouest = l => l.filter(c => c.set && c.set.reg === 'en' && memeCarte(c, c0)); let xs = ouest([...new Set([...m.results, ...((im && im.list) || []).map(x => x.c)])]);
      if (!xs.length) xs = ouest(scanSoeurs([c0])); // aucune parmi les dessins proches (Typhlosion Neo Genesis anglais donné japonais, 31/12/2026) : toute la base
      if (xs.length && (langueTexte(text) || xs.some(c => attaqueOuest(c, text)))) m = { ...m, results: [...xs, ...m.results.filter(x => !xs.includes(x))], sure: xs.length === 1 };
      // Aucune occidentale rattachée à cette japonaise (illustrateur inconnu dans la base) : le même Pokémon, au dessin le plus proche, à choisir
      else if (!xs.length && c0.dex && langueTexte(text)) {
        const l = CARDS.filter(c => !c.x && c.dex === c0.dex && c.set.reg === 'en'), d = im && CallItEmpreinte.proche(im, l);
        m = { ...m, results: [...(d ? [...d].sort((a, b) => a[1] - b[1]).map(x => x[0]) : l), c0].slice(0, 8), sure: false }; ctx.garde = m.results.slice();
      }
    }
    /* Holo ou non (22/12/2026, Ectoplasma Fossile italien 5/62 donné « 20/62 ») : dans ces sets, la même carte existe en holo et en
       non holo, même illustration, même texte ; le dessin seul prenait l'une des deux au hasard. Le numéro tranche ; pas lu
       (petite photo), on ne choisit pas : les deux sont proposées. */
    let jumelles = 0;
    if (m.sure && m.results[0] && scanState === run) {
      const c0 = m.results[0], duo = scanJumelles(c0);
      if (duo.length > 1 && !(m.nums || []).some(([a]) => duo.some(c => c.numN === a)) && duo.filter(c => scanNumLu(c, text)).length !== 1) {
        let c = null; try { c = await scanCode(file, duo); } catch (e) { c = null; }
        if (c) m = { ...m, results: [c, ...m.results.filter(x => x !== c)] };
        else { m = { ...m, results: [...duo, ...m.results.filter(x => !duo.includes(x))], sure: false }; jumelles = duo.length; }
      }
    }
    /* Gem Pack chinois : 5 ou 6 versions au même dessin (0901, 0903…), seul le numéro les sépare. Pas lu : on ne choisit pas à la
       place de l'utilisateur, les versions sont proposées (23/12/2026 : une 0903 en pochette était donnée 0901). */
    if (m.sure && !ctx.garde.length && m.results.length > 1 && m.results[0].tot && /^\d{4}$/.test(String(m.results[0].num || '')) && !scanNumLu(m.results[0], text)) m = { ...m, sure: false };
    /* Langue de l'exemplaire : carte trouvée au dessin seul (texte pas lu) et imprimée en plusieurs langues → on lit le texte
       pour ses attaques (« Destructive Roar » → anglais). 07/12/2026 : « c'est à moi de cliquer c'est débile ». */
    let langue = '';
    if (m.sure && m.results[0] && (m.results[0].langs.length > 1 || (m.results[0].set.reg === 'en' && text.trim())) && scanState === run) {
      // Au Scanner, la carte s'affiche tout de suite : sa langue est lue ensuite (langueChoisie, scanner-carte.js) (23/12/2026)
      const c0 = m.results[0]; if (PKM && !run.reste && c0.set.reg === 'en' && CODES_INT[c0.set.id]) await scanCadre(file);
      langue = langueCadre(c0, file); // écrite à côté du code du set (« CRI FR »)
      if (!langue && !text.trim() && !run.reste) try { text = await lireTout(); } catch (e) { /* sans texte : langue non trouvée */ }
      langue = langue || langueLue(c0, text);
    }
    if (!m.sure) m = { ...m, results: scanPromoApres(m.results) };
    // Tampon vu dès le départ, occidentale ou japonaise pas départagées : rien d'autre que ces réimpressions n'est possible
    if (run.tampons && !tot.sure) {
      const reg = scanRegion(text, ja), xs = reg ? run.tampons.filter(c => c.set.reg === reg) : [], c = xs.length === 1 ? xs[0] : m.sure && run.tampons.includes(m.results[0]) ? m.results[0] : null;
      tpEd = c ? 0 : run.tampons.filter(x => x.set.reg === run.tampons[0].set.reg).length; if (tpEd < 2) tpEd = 0;
      m = { ...m, results: c ? [c] : run.tampons, sure: !!c, via: 'dessin' }; ctx.garde = m.results.slice();
    }
    // Un nom lu dans le titre : aucune carte d'un autre nom (nomJuge)
    { const xs = m.sure ? [] : m.results.filter(c => nomVa(c, m.noms)); if (xs.length) m = { ...m, results: xs }; }
    if (parNum && !m.sure) m = { ...m, results: [parNum, ...m.results.filter(c => c !== parNum)] };
    // Les cartes impossibles sont retirées, la carte sûre et les éditions à départager gardées
    if (artP && !m.sure) await Promise.race([artP, new Promise(ok => setTimeout(ok, 1500))]);
    ctx.reg = scanRegion(text, ja) || (langueTexte(text) ? 'en' : '') || run.regLu || '';
    if (!m.sure && !parNum && !ctx.garde.length) m = { ...m, results: scanRegionDevant(m.results, im, run) };
    ctx.sansTampon = !!(run.vuFait && im && im.how === 'carte' && !(run.vuTp && run.vuTp.score >= 0.7));
    ctx.garde.push(...(m.sure ? [m.results[0]] : []), ...m.results.slice(0, jumelles || tpEd || 0));
    m = { ...m, results: scanPlausibles(m.results, im, ctx) };
    res = { status: 'fini', text: shown.map(x => x.slice(0, 200)).join(' · '), results: m.results, nums: m.nums, sure: m.sure, langs: langue ? [langue] : m.langs, langue, texte: text.slice(0, 4000), via: m.via, photo, ...(run.reste ? { reste: true } : {}),
      // Dessin sûr mais même illustration dans plusieurs éditions, code pas lu : on ne propose que ces éditions
      ...(!m.sure && !m.autreNom && im && im.sure && im.group && im.group.length > 1 ? { editions: Math.min(im.group.length, m.results.length) } : {}) };
    res.read = { text, nums: m.nums }; // pour les points à vérifier (scanCheck)
    if (run.region) res.region = run.region;
    if (jumelles) res.editions = jumelles, res.jumelles = true;
    if (tpEd) res.editions = tpEd, res.tampon = true; // tampon vu, plusieurs anniversaires possibles (Dracaufeu 25 et 30 ans)
    /* Tampon « Edition 1 » (4/12/2026), à gauche sous l'illustration, cherché seulement si la 1re carte proposée existe en
       1re édition (la même carte : même nom, ou même Pokémon et même illustrateur). Vu : la version 1re édition de cette carte
       passe devant (Dracaufeu : Set de Base oui, Base Set 2 et Legendary Collection non). Une seule : sûre.
       Avant le 12/12/2026, toutes les cartes 1re édition de la liste passaient devant, même d'un autre Pokémon : un faux tampon
       vu sur une Crapustule moderne (illustration chargée) mettait Noctali ★VS en tête, « Carte reconnue ». */
    const ed1C = PKM ? scanEd1Cartes(res.results || []) : [];
    if (ed1C.length && !res.tampon && !(tot && tot.sure) && window.CallItTampon && CallItTampon.ed1 && scanState === run) {
      let e1 = null; try { e1 = await CallItTampon.ed1(file); } catch (e) { e1 = null; }
      if (e1 && e1.score >= CallItTampon.ED1_MIN) {
        if (!res.sure && !res.jumelles && ed1C.length === 1) { res.sure = true; res.via = res.via || 'dessin'; delete res.editions; }
        res.results = [...new Set([...ed1C, ...res.results])];
        if (res.results[0].f & 2) res.ed1 = res.results[0].key;
      }
    }
  } catch (e) { res = { status: 'erreur', text: String(e && e.message || e), photo, ...(run.reste ? { reste: true } : {}) }; }
  if (scanState !== run) return; // fermé, ou une autre carte scannée entre-temps
  scanState = res; scanRend();
  scanReleve(res.status === 'erreur' ? 'erreur' : res.sure && res.results.length ? 'sure' : res.results.length ? 'propose' : 'rien', res.results, res.via);
  // Rien de reconnu (ou lecture ratée) : l'IA prend le relais tout de suite, seulement si ses lectures ne sont pas comptées
  // (clé de l'appareil). Avec les lectures offertes, le bouton « Lire la carte » attend un geste de l'utilisateur.
  if (scanState && scanState.photo && !(scanState.results || []).length && scanIaReady() && CallItIA.auto && CallItIA.auto()) scanIa();
}
// Lecture par l'IA de la photo du scan : remplace les propositions de la lecture gratuite
async function scanIa() {
  const st0 = scanState; if (!st0 || !st0.photo || !scanIaReady()) return;
  const run = scanState = Object.assign({}, st0, { status: 'ia' }); scanRend();
  // L'IA non plus ne tourne pas sans fin : au bout de SCAN_IA_MAX_MS, on rend la main avec un mot (8/12/2026)
  let minuteur = 0;
  const r = await Promise.race([CallItIA.identify(st0.photo).catch(e => ({ err: tr('La lecture n’a pas marché. Réessaie, ou cherche la carte par son nom.') })),
    new Promise(ok => { minuteur = setTimeout(() => ok({ err: tr('La lecture prend trop de temps. Réessaie, ou cherche la carte par son nom.'), lent: true }), SCAN_IA_MAX_MS); })]);
  clearTimeout(minuteur);
  if (scanState !== run) return; // fermé, ou une autre carte scannée entre-temps
  if (r.err) scanState = Object.assign({}, st0, { status: 'fini', iaErr: r.err });
  else if (r.none) scanState = Object.assign({}, st0, { status: 'fini', via: 'ia', results: [], sure: false, iaNone: r.none });
  else scanState = Object.assign({}, st0, { status: 'fini', via: 'ia', results: r.results, sure: r.sure, langs: r.lang ? [r.lang] : [], ia: r });
  scanRend();
  const fin = scanState;
  scanReleve(r.lent ? 'lent' : r.err ? 'erreur' : r.none ? 'rien-' + String(r.none).replace(/[^a-z]/g, '').slice(0, 12) : fin.sure && fin.results.length ? 'sure' : fin.results.length ? 'propose' : 'rien', fin.results, 'ia');
}
/* Relevé anonyme de chaque scan (30/11/2026, demandé) : ce que le scanner a vu, pour savoir quelles cartes il
   reconnaît mal. Un événement GoatCounter, sans photo, sans texte lu et sans compte : scan/<résultat>/<lecture>/<cartes>.
   Résultat : sure (reconnue), propose (pas sûre, cartes proposées), rien, erreur, choisie (la carte touchée par la personne
   après un scan pas sûr). Lecture : texte, dessin, ia… Cartes : les 3 premières proposées, par leur clé (en:ex14:100). */
function scanReleve(quoi, cartes, via) {
  try {
    if (!window.goatcounter || !window.goatcounter.count) return;
    const k = (cartes || []).map(c => c && (c.key || c)).filter(x => typeof x === 'string' && x).slice(0, 3).map(encodeURIComponent).join('+');
    const v = String(via || 'texte').replace(/[^a-z]/g, '').slice(0, 12) || 'texte';
    window.goatcounter.count({ path: ('scan/' + quoi + '/' + v + (k ? '/' + k : '')).slice(0, 300), title: '', event: true });
  } catch (e) { /* rien */ }
}
// Après un scan pas sûr (ou une carte reconnue mais « Ce n’est pas elle ? ») : la carte que la personne touche
let scanChoixVu = null;
// (choisie : parmi les cartes proposées ; cherchee : trouvée avec la recherche par nom de « Ma carte »)
function scanChoisie(key, cherchee) {
  const st = scanState; if (!st || st.status !== 'fini' || !key || scanChoixVu === st) return;
  if (st.sure && st.results && st.results[0] && st.results[0].key === key) return;
  scanChoixVu = st; scanReleve(cherchee ? 'cherchee' : 'choisie', [key], st.via);
  const c = BYKEY.get(key); if (c && c.set && (c.set.reg === 'en' || c.set.reg === 'ja')) try { localStorage.setItem('scanRegion', c.set.reg); } catch (e) {}
}
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a.scan-tile, button.mc-tile[data-key], button[data-act="agcard"]'); if (!a) return;
  const cherchee = a.dataset.act === 'agcard'; if (cherchee && !(scanState && scanState.reste && /^#\/?ma-carte/.test(location.hash))) return;
  const key = a.dataset.key || decodeURIComponent((a.getAttribute('href') || '').replace(/^#\/carte\//, ''));
  scanChoisie(key, cherchee);
}, true);
function scanPanel() {
  // Lecture faite par « Scanner une carte » (reste: true) : elle reste sur le Scanner, la Recherche ne la reprend pas (20/12/2026)
  if (!scanState || scanState.reste) return '';
  const st = scanState, done = st.status === 'fini';
  const ph = st.photo ? `<img class="scan-ph" src="${st.photo}" alt="${esc(tr('Ta photo'))}">` : '';
  let msg = '';
  if (st.status === 'lecture') msg = `<div class="sub">${st.step === 2 ? F('Lecture de plus près… (un peu plus longue la première fois)') : F('Lecture de la carte… (quelques secondes la première fois)')}</div><div class="lect-scan">${lectJauge()}</div>`;
  else if (st.status === 'ia') msg = `<div class="sub">${esc(tr('Lecture de la carte…'))}</div>`;
  else if (st.via === 'ia' && st.iaNone) msg = `<div class="sub">${esc(tr(st.iaNone === 'dos' ? 'C’est le dos de la carte : photographie la face.' : st.iaNone === 'scelle' ? 'C’est un produit scellé : cherche-le dans l’onglet Scellés.' : 'Aucune carte trouvée sur cette photo. Reprends-la plus nette, la carte en entier.'))}</div>`;
  else if (st.status === 'erreur') msg = `<div class="sub">${F('La lecture n’a pas marché. Réessaie avec une photo plus nette, ou tape le nom.')}</div>`;
  else if (!st.results.length) msg = oupsBloc(F('Aucune carte reconnue'), `<span class="sub">${F('Cadre la carte bien à plat, avec le numéro en bas (par exemple 65/82) net et lisible.')}</span>`);
  // Ce que l'IA a vu et qui change la cote, et le bouton pour lui demander quand la lecture gratuite n'est pas sûre
  const ia = st.via === 'ia' && st.ia;
  const iaNotes = ia ? [st.sure ? '' : tr('Vérifie que c’est la bonne version.'), ia.reverse ? tr('Version reverse vue sur la photo : choisis « Reverse » dans la fiche pour sa cote.') : '', ia.edition1 ? tr('Tampon « Edition 1 » vu sur la photo.') : '', ia.tampon ? F('Tampon vu sur la photo : {0}. La cote affichée est celle de la carte sans tampon.', ia.tampon) : '', ia.cartes >= 2 ? tr('Plusieurs cartes sur la photo : seule la plus visible est lue. Pour un lot, utilise le Mode Live.') : ''].filter(Boolean) : [];
  const iaLeft = scanIaReady() && CallItIA.compte ? CallItIA.compte() : ''; // « Lectures restantes : 28 sur 30 »
  const iaBtn = done && st.photo && st.via !== 'ia' && !st.sure && scanIaReady() ? `<div class="row scan-iarow"><button class="btn small primary" data-act="scania">✦ ${esc(tr('Lire la carte'))}</button>${iaLeft ? `<span class="small">${esc(iaLeft)}</span>` : ''}</div>` : '';
  const notes = (st.iaErr ? `<div class="small">${esc(st.iaErr)}</div>` : '') + (iaNotes.length ? `<div class="small scan-ianotes">${iaNotes.map(esc).join('<br>')}</div>` : '');
  const tile = c => { const p = price(c); return `<a class="scan-tile" href="#/carte/${encodeURIComponent(c.key)}"><span class="scan-art">${cimg(c)}</span><b>${esc(cardName(c))}</b><span class="small">${ed1 ? `<b>${numScan(c)}</b> · ${esc(setName(c.set))}` : `${esc(setName(c.set))} · ${numScan(c)}`}</span><span class="small num">${p != null ? eurC(p) : '—'}</span></a>`; };
  const ed1 = st.editions > 1; // éditions au même dessin : le numéro imprimé d'abord, c'est lui qu'on compare
  const head = `<div class="between scan-head"><b class="scan-title">${esc(tr(done && st.sure && st.results.length ? 'Carte reconnue' : done && st.results.length ? (st.editions > 1 ? 'Quelle édition ?' : 'Laquelle est-ce ?') : 'Scan de carte'))}</b><button class="iconbtn" data-act="scanclose" aria-label="${esc(tr('Fermer'))}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  const again = st.status !== 'lecture' && st.status !== 'ia' ? `<button class="btn small" data-act="scanagain">${icon('camera', 16)} ${F('Scanner une autre carte')}</button>` : '';
  const txt = st.text ? `<details class="small scan-txt"><summary>${F('Texte lu')}</summary>${esc(st.text)}</details>` : '';
  let body;
  if (done && st.sure && st.results.length) {
    // Carte reconnue : ta photo et la carte côte à côte, sa cote, et ce qu'on peut faire avec la même photo
    const c = st.results[0], p = price(c), low = pf(c, 'low'), k = encodeURIComponent(c.key);
    const check = st.read && st.via !== 'dessin' ? scanCheck(st.read.text, st.read.nums, c) : '';
    const rest = st.results.slice(1, 9);
    body = `<div class="scan-hero"><div class="scan-pics">${ph}<span class="scan-art">${cimg(c, { big: true, eager: true })}</span></div>
      <div class="scan-info"><div><div class="scan-name">${esc(cardName(c))}</div><div class="small">${esc(setName(c.set))} · ${numScan(c)} · ${esc(year(c.set))}</div></div>
      <div class="scan-px"><b class="num">${p != null ? eurC(p) : '—'}</b><span class="small">${p != null ? (low > 0 ? F('dès') + ' ' + eur(low) : F('cote Cardmarket')) : F('pas de cote')}</span></div>
      ${colExtra('scanAdd', st)}
      <div class="row scan-acts"><a class="btn small" href="#/carte/${k}">${F('Voir la fiche')}</a>${scanFile ? `<button class="btn small" data-act="scanana">✦ ${F('Analyser son état')}</button><button class="btn small" data-act="scanctr">${icon('ruler', 16)} ${F('Mesurer le centrage')}</button>` : ''}</div>
      ${check}${notes}</div></div>
      ${rest.length ? `<details class="scan-more"><summary>${F('Ce n’est pas elle ?')}</summary><div class="scan-tiles">${rest.map(tile).join('')}</div>${iaBtn}${scanEnvoiBtn()}${txt}</details>` : iaBtn + txt}`;
  } else if (done && st.results.length) {
    // Pas sûre : ta photo à côté des cartes possibles, la plus probable d'abord.
    // Même dessin dans plusieurs éditions (30/11/2026) : seulement ces éditions, avec le set et le numéro à comparer
    const ed = st.editions && st.editions > 1, liste = ed ? st.results.slice(0, Math.min(st.editions, 12)) : st.results.slice(0, 8);
    body = `<div class="scan-pick">${ph ? `<div class="scan-pics">${ph}</div>` : ''}<div class="stack" style="gap:10px;min-width:0"><div class="small">${ed ? (st.tampon ? F('Tampon anniversaire vu sur ta carte. Regarde le chiffre dans les joues du Pikachu, 25 ou 30, puis touche la bonne.') : F('Même illustration dans {0} éditions. Compare le set et le numéro imprimés sur ta carte, puis touche la bonne.', st.editions)) : F('Les plus probables d’abord. Touche la bonne carte.')}</div><div class="scan-tiles">${liste.map(tile).join('')}</div>${notes}${iaBtn}${st.photo ? scanEnvoiBtn() : ''}</div></div>`;
  } else {
    body = `<div class="scan-pick">${ph ? `<div class="scan-pics">${ph}</div>` : ''}<div class="stack" style="gap:10px;min-width:0">${msg}${notes}${iaBtn}${done && st.photo ? scanEnvoiBtn() : ''}</div></div>`;
  }
  return `<div class="pad" style="margin-top:12px"><div class="panel stack scan-res" style="gap:14px">${head}${body}
  ${done && st.sure && st.results.length ? '' : txt}
  ${again ? `<div class="row scan-foot">${again}</div>` : ''}</div></div>`;
}
