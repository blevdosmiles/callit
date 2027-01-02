/* CallIt! · Importer sa collection depuis une autre appli (13/12/2026).
   « C'est vraiment important que quelqu'un puisse passer d'un outil à un autre » ; « comment tu veux appeler cet import »,
   puis « ranger tel quel, ou parmi ses classeurs ».
   - Sources : un fichier Excel (.xlsx) ou CSV (Collectr, Dex, Cardmarket, TCGplayer, son tableur…), un tableau collé, ou le
     lien d'une collection publique PriceCharting (lue par callitcards.com, cloudflare/import.js, SANS leurs prix).
   - Colonnes reconnues dans plusieurs langues (nom, set, numéro, quantité, état, langue, reverse, prix payé, n° Cardmarket).
   - Cartes retrouvées par n° Cardmarket, sinon set + numéro + nom ; « Classic Collection » rangée par certains sites dans le
     set principal avec l'ancien numéro (PriceCharting : Dracaufeu #4 dans « 30th Celebration ») : retrouvée par le nom.
   - Plusieurs cartes possibles : « À vérifier », la plus probable est déjà choisie, on touche une autre pour changer.
   - Ranger : tel quel dans un classeur au nom de l'import, trié par set dans des classeurs, ou seulement dans la collection.
   - Chaque exemplaire importé garde le n° de son import (champ imp) : « Annuler l'import » retire tout d'un coup.
   - Exporter en CSV (s'ouvre dans Excel) : on peut repartir avec ses cartes quand on veut.
   Ce que l'import ne fait pas : produits scellés (listés, à ajouter à la main), cartes d'un autre jeu que celui ouvert. */
(function () {
  'use strict';
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s);
  const e = s => esc(s);
  const cleImports = () => 'callit-imports' + (typeof GAME === 'string' && GAME !== 'pkm' ? '-' + GAME : '');
  const MAX_LIGNES = 20000;
  const aujourdhui = () => new Date().toISOString().slice(0, 10);
  const jjmm = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
  const plat = s => norm(String(s == null ? '' : s)).replace(/[^a-z0-9]+/g, '');

  /* ---------- Lire un fichier ---------- */
  // CSV / TSV / point-virgule : séparateur deviné sur les premières lignes, guillemets gérés
  function lireCSV(t) {
    t = String(t).replace(/^﻿/, '');
    const debut = t.split(/\r?\n/).slice(0, 5).join('\n');
    const compte = c => { let n = 0, q = false; for (const ch of debut) { if (ch === '"') q = !q; else if (!q && ch === c) n++; } return n; };
    const sep = [',', ';', '\t', '|'].sort((a, b) => compte(b) - compte(a))[0];
    const rangs = []; let rang = [], champ = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += ch; continue; }
      if (ch === '"' && champ === '') q = true;
      else if (ch === sep) { rang.push(champ); champ = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; rang.push(champ); champ = ''; if (rang.some(x => x.trim())) rangs.push(rang); rang = []; if (rangs.length > MAX_LIGNES) break; }
      else champ += ch;
    }
    rang.push(champ); if (rang.some(x => x.trim())) rangs.push(rang);
    return rangs.map(r => r.map(x => x.trim()));
  }

  // un CSV enregistré par Excel en français n'est souvent pas en UTF-8 : ses accents (« Numéro ») seraient perdus
  function texteDe(buf) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (er) { return new TextDecoder('windows-1252').decode(buf); }
  }

  // Excel .xlsx : un zip (lu avec DecompressionStream, sans bibliothèque) ; première feuille, textes partagés
  async function lireXLSX(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    let fin = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
    if (fin < 0) throw new Error('zip');
    const n = v.getUint16(fin + 10, true); let p = v.getUint32(fin + 16, true); const fichiers = {};
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const meth = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), lx = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), loc = v.getUint32(p + 42, true);
      fichiers[new TextDecoder().decode(u8.subarray(p + 46, p + 46 + ln))] = { meth, taille, loc };
      p += 46 + ln + lx + lc;
    }
    async function lire(nom) {
      const f = fichiers[nom]; if (!f) return null;
      const d = f.loc + 30 + v.getUint16(f.loc + 26, true) + v.getUint16(f.loc + 28, true), brut = u8.subarray(d, d + f.taille);
      if (f.meth === 0) return new TextDecoder().decode(brut);
      const flux = new Blob([brut]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(flux).text();
    }
    const xml = s => new DOMParser().parseFromString(s, 'application/xml');
    const partages = []; const ss = await lire('xl/sharedStrings.xml');
    if (ss) for (const si of xml(ss).getElementsByTagName('si')) partages.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
    // la première feuille dans l'ordre du classeur (pas forcément sheet1.xml)
    let feuille = 'xl/worksheets/sheet1.xml';
    try {
      const wb = xml(await lire('xl/workbook.xml')), rels = xml(await lire('xl/_rels/workbook.xml.rels'));
      const s1 = wb.getElementsByTagName('sheet')[0], rid = s1 && (s1.getAttribute('r:id') || s1.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
      const rel = [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid);
      if (rel) { const cible = rel.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, ''); if (fichiers['xl/' + cible]) feuille = 'xl/' + cible; }
    } catch (er) { /* sheet1.xml */ }
    const s = await lire(feuille); if (!s) throw new Error('feuille');
    const col = r => { let c = 0; for (const ch of r.replace(/\d+/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
    const rangs = [];
    for (const row of xml(s).getElementsByTagName('row')) {
      const r = [];
      for (const c of row.getElementsByTagName('c')) {
        const t = c.getAttribute('t'), vv = c.getElementsByTagName('v')[0], ref = c.getAttribute('r');
        let val = '';
        if (t === 's') val = partages[+(vv && vv.textContent)] || '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else val = vv ? vv.textContent : '';
        r[ref ? col(ref) : r.length] = String(val).trim();
      }
      for (let i = 0; i < r.length; i++) if (r[i] == null) r[i] = '';
      if (r.some(Boolean)) rangs.push(r);
      if (rangs.length > MAX_LIGNES) break;
    }
    return rangs;
  }

  /* ---------- Comprendre les colonnes ---------- */
  const CHAMPS = [
    ['nom', 'Carte', ['name', 'cardname', 'productname', 'card', 'nom', 'nomdelacarte', 'carte', 'nome', 'nombre', 'product', 'item', 'title', 'karte', 'kartenname', 'englishname', 'nameen', 'pokemon', 'nomdupokemon', 'cartepokemon', 'macarte', 'nomcarte', 'designation', 'libelle', 'nomfr', 'nomfrancais', 'nomen', 'nomanglais']],
    ['set', 'Set', ['set', 'setname', 'expansion', 'expansionname', 'edition', 'extension', 'serie', 'series', 'console', 'consolename', 'espansione', 'expansion name', 'setcode', 'edicion']],
    ['num', 'Numéro', ['number', 'cardnumber', 'no', 'num', 'numero', 'collectornumber', 'nr', 'nummer', 'setnumber', 'cardno', 'numerocarte', 'n', 'numerodecarte', 'cardnumero', 'numero', 'numerodanslaserie']],
    ['qte', 'Quantité', ['quantity', 'qty', 'count', 'quantite', 'quantita', 'cantidad', 'anzahl', 'amount', 'copies', 'nb', 'exemplaires', 'havequantity', 'totalquantity', 'combien', 'nbexemplaires', 'quantitepossedee', 'stock', 'qte', 'qt', 'nombre']],
    ['etat', 'État', ['condition', 'etat', 'cond', 'etatdelacarte', 'qualite', 'stato', 'estado', 'zustand', 'conditionname']],
    ['note', 'Gradée', ['grade', 'graded', 'gradingcompany', 'grader', 'gradation', 'grading', 'gradee', 'notepsa', 'gradeepar', 'slab']],
    ['langue', 'Langue', ['language', 'langue', 'lang', 'lingua', 'idioma', 'sprache']],
    ['rev', 'Reverse', ['foil', 'isfoil', 'reverse', 'reverseholo', 'holo', 'finish', 'printing', 'variant', 'version', 'isreverseholo']],
    ['paye', 'Prix payé', ['purchaseprice', 'pricepaid', 'prixdachat', 'cost', 'costbasis', 'paid', 'prixpaye', 'acquisto', 'prezzodiacquisto', 'buyprice', 'averagecostpaid', 'precio de compra', 'preciodecompra', 'einkaufspreis']],
    ['cm', 'N° Cardmarket', ['idproduct', 'cardmarketid', 'cardmarketproductid', 'cmid']]
  ];
  // indice de colonne de chaque champ (−1 : absent) d'après la ligne d'en-tête
  // « Card # », « N° », « Nº de carte » : le signe veut dire numéro (plat() l'efface)
  const titre = x => plat(String(x == null ? '' : x).replace(/\bn[°º]|#|№/gi, ' numero '));
  function colonnes(tete) {
    const h = tete.map(titre), m = {}, pris = new Set();
    // 1) titres exacts d'abord, 2) puis titres qui contiennent un des mots (« Nom de la carte », « Prix d'achat (€) »)
    // « Nombre » est le nom en espagnol, mais la quantité en français : il ne sert de nom que si aucune autre colonne ne le donne
    const noms = CHAMPS[0][2].map(plat).filter(x => x !== 'nombre'), nombreQte = h.some(x => noms.includes(x));
    for (const [k, , mots] of CHAMPS) { const ok = mots.map(plat).filter(x => x !== 'nombre' || k !== 'nom' || !nombreQte); m[k] = h.findIndex((x, j) => ok.includes(x) && !pris.has(j)); if (m[k] >= 0) pris.add(m[k]); }
    for (const [k, , mots] of CHAMPS) {
      if (m[k] >= 0 || k === 'note') continue;
      const ok = mots.map(plat).filter(w => w.length > 3);
      m[k] = h.findIndex((x, j) => x && !pris.has(j) && ok.some(w => x.includes(w))
        && !(k === 'nom' && /numero|number|set|serie|extension|langue|language/.test(x))
        && !(k === 'num' && /cardmarket|tcgplayer|idproduct/.test(x)));
      if (m[k] >= 0) pris.add(m[k]);
    }
    if (m.note === m.etat) m.note = -1;
    return m;
  }
  const aDesColonnes = m => m.nom >= 0 || m.cm >= 0;
  // tableau sans ligne d'en-tête (copié d'Excel) : 1re colonne de texte = nom, 2e = set ; 1re colonne de nombres = numéro, 2e = quantité
  function sansTete(rangs) {
    const n = Math.max(...rangs.slice(0, 50).map(r => r.length)); if (n < 2) return {};
    const nombre = i => rangs.slice(0, 50).every(r => !r[i] || /^#?[A-Za-z]{0,4}\d{1,4}[a-z]?(\s*\/\s*\d{1,4})?$/.test(String(r[i]).trim()));
    const textes = [], nombres = []; for (let i = 0; i < n; i++) (nombre(i) ? nombres : textes).push(i);
    if (!textes.length) return {};
    const m = { nom: textes[0], set: textes.length > 1 ? textes[1] : -1, num: nombres.length ? nombres[0] : -1, qte: nombres.length > 1 ? nombres[1] : -1, etat: -1, note: -1, langue: -1, rev: -1, paye: -1, cm: -1 };
    return m;
  }

  // une ligne de texte libre : « 2x Dracaufeu 4/102 Set de Base », « Charizard #4 30th Celebration »
  function ligneLibre(s) {
    s = String(s).replace(/\s+/g, ' ').trim(); if (!s) return null;
    let qte = 1; const q = s.match(/^(\d{1,3})\s*[x×]\s+|\s+[x×]\s*(\d{1,3})$|^(\d{1,3})\s+(?=\D)/i);
    if (q) { qte = +(q[1] || q[2] || q[3]); s = s.replace(q[0], ' ').trim(); }
    const n = s.match(/(?:^|\s)#?\s*([A-Za-z]{0,5}\d{1,4}[a-z]?)(?:\s*\/\s*[A-Za-z]{0,4}\d{1,4})?(?=\s|$)/);
    if (!n) return { nom: s, num: '', set: '', qte };
    return { nom: s.slice(0, n.index).trim(), num: n[1], set: s.slice(n.index + n[0].length).trim(), qte };
  }

  // tableau (rangs) → lignes { nom, num, set, qte, etat, note, langue, rev, paye, cm }
  function versLignes(rangs, m) {
    if (!aDesColonnes(m)) return rangs.map(r => ligneLibre(r.filter(Boolean).join(' '))).filter(Boolean);
    const v = (r, k) => (m[k] >= 0 ? String(r[m[k]] || '').trim() : '');
    return rangs.map(r => {
      let nom = v(r, 'nom'), num = v(r, 'num');
      if (!num) { const x = nom.match(/^(.*?)\s*[#№]\s*([A-Za-z0-9-]+)\s*$/) || nom.match(/^(.*\S)\s+([A-Za-z]{0,4}\d{1,4})\s*\/\s*[A-Za-z]{0,4}\d{1,4}\s*$/); if (x) { nom = x[1]; num = x[2]; } } // « Charizard #4 », « Pikachu 25/165 »
      const q = parseInt(v(r, 'qte').replace(/[^\d]/g, ''), 10);
      return { nom, num, set: v(r, 'set'), qte: q > 0 ? Math.min(999, q) : 1, etat: v(r, 'etat'), note: v(r, 'note'), langue: v(r, 'langue'), rev: v(r, 'rev'), paye: v(r, 'paye'), cm: v(r, 'cm') };
    }).filter(l => l.nom || l.cm);
  }

  /* ---------- Retrouver les cartes ---------- */
  const LANGUES = { en: ['english', 'anglais', 'inglese', 'ingles', 'englisch', 'en', 'eng', '1'], fr: ['french', 'francais', 'francese', 'frances', 'franzosisch', 'fr', 'fra', '2'], de: ['german', 'allemand', 'tedesco', 'aleman', 'deutsch', 'de', 'ger', '3'], es: ['spanish', 'espagnol', 'spagnolo', 'espanol', 'spanisch', 'es', 'spa', '4'], it: ['italian', 'italien', 'italiano', 'italienisch', 'it', 'ita', '5'], 'zh-cn': ['simplifiedchinese', 'chinesesimplified', 'schinese', '6'], ja: ['japanese', 'japonais', 'giapponese', 'japones', 'japanisch', 'ja', 'jp', 'jpn', '7'], pt: ['portuguese', 'portugais', 'portoghese', 'portugues', 'pt', 'por', '8'], ko: ['korean', 'coreen', 'coreano', 'koreanisch', 'ko', 'kr', 'kor', '10'], 'zh-tw': ['traditionalchinese', 'chinesetraditional', 'tchinese', 'chinese', 'chinois', '11'] };
  const langueDe = s => { const p = plat(s); if (!p) return ''; for (const [k, l] of Object.entries(LANGUES)) if (l.includes(p)) return k; return ''; };
  function etatDe(etat, note) {
    const s = norm(etat + ' ' + note), g = s.match(/\b(psa|cgc|bgs|beckett|pca|ap grading|sgc|tag|ace)\b\s*(?:grade\s*)?(\d{1,2}(?:[.,]5)?)?/);
    if (g) { const nom = { psa: 'PSA', cgc: 'CGC', bgs: 'BGS', beckett: 'BGS', pca: 'PCA', 'ap grading': 'AP Grading' }[g[1]] || 'Autre'; return { cond: 'NM', grader: nom, grade: (g[2] || '').replace(',', '.') }; }
    const p = plat(etat);
    const cond = /^(mt|mint|m|gemmint|neuf)$/.test(p) ? 'MT' : /^(nm|nearmint|nmmint|ungraded|loose|raw|brut|brute|quasineuf|nuovo)/.test(p) || !p ? 'NM'
      : /^(ex|excellent|lightlyplayed|lp|slightlyplayed|sp|tresbon)/.test(p) ? (/^(lp|lightly|slightly|sp)/.test(p) ? 'LP' : 'EX')
      : /^(gd|good|bon|bonetat|buono)/.test(p) ? 'GD' : /^(pl|played|moderatelyplayed|mp|joue)/.test(p) ? 'PL'
      : /^(po|poor|damaged|dmg|hp|heavilyplayed|abime)/.test(p) ? 'PO' : 'NM';
    return { cond, grader: '', grade: '' };
  }
  const SCELLE = /\b(elite trainer box|etb|booster|display|box|coffret|collection|tin|blister|bundle|deck|pack|case|premium|coffret dresseur)\b/i;
  const MOTS_JEU = /\b(pok[eé]mon|magic( the gathering)?|mtg|yu-?gi-?oh!?|one piece|lorcana|tcg|cards?|card game|jcc)\b/gi;
  // nom de la carte ramené à l'essentiel pour comparer (régions, suffixes ex/GX/V… retirés)
  const coeur = s => plat(String(s).replace(/\b(alolan|galarian|hisuian|paldean|d'alola|de galar|de hisui|de paldea|mega|méga|ex|gx|v|vmax|vstar|v-union|break|lv\.?\s*x|prime|legend|star|δ|delta species|shining|radiant|full art|reverse holo|holo)\b/gi, ' '));
  let index = null; // pour le jeu ouvert : ensembles de sets par nom, cartes par set
  function indexer() {
    if (index && index.cards === CARDS) return index;
    const sets = new Map(), parSet = new Map(), parNom = new Map();
    for (const c of CARDS) {
      if (!c || !c.set || c.x) continue;
      let l = parSet.get(c.set); if (!l) { l = []; parSet.set(c.set, l); }
      l.push(c);
      const noms = new Set(Object.values(c.n || {}).filter(Boolean).map(coeur)); if (c.nEn) noms.add(coeur(c.nEn));
      for (const nn of noms) if (nn) { let x = parNom.get(nn); if (!x) { x = []; parNom.set(nn, x); } x.push(c); }
    }
    for (const s of parSet.keys()) {
      const noms = new Set([...Object.values(s.name || {}), s.id, typeof setCode === 'function' ? setCode(s) : '', codeImprime(s), codeCourt(s)].filter(Boolean).map(plat));
      for (const nn of noms) if (nn) { let x = sets.get(nn); if (!x) { x = []; sets.set(nn, x); } if (!x.includes(s)) x.push(s); }
    }
    return (index = { cards: CARDS, sets, parSet, parNom, tousSets: [...parSet.keys()] });
  }
  const numPlat = s => String(s || '').split('/')[0].replace(/^#/, '').trim().toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
  const nomOk = (c, nom) => { const a = coeur(nom); if (!a) return true; return Object.values(c.n || {}).concat(c.nEn || []).some(x => { const b = coeur(x); return b && (b === a || (a.length > 3 && b.includes(a)) || (b.length > 3 && a.includes(b))); }); };
  // sets possibles pour le texte du fichier, par paliers (le plus sûr d'abord) : nom exact, puis noms contenus l'un dans l'autre
  function setsDe(txt, ix) {
    let t = String(txt || ''); const ja = /\b(japanese|japan|japonais|jap|jp)\b/i.test(t), zh = /\b(chinese|chinois)\b/i.test(t), ko = /\b(korean|coréen|coreen)\b/i.test(t);
    t = t.replace(MOTS_JEU, ' ').replace(/\b(japanese|japan|japonais|jap|jp|chinese|chinois|korean|coréen|coreen|english|anglais)\b/gi, ' ')
      .replace(/^\s*(sv|swsh|sm|xy|bw|dp|me|ex|hgss|pop)\s*\d*\s*[:\-–]\s*/i, ' '); // préfixes de TCGplayer / Collectr : « SV: », « SWSH07: », « SM - »
    const p = plat(t); if (!p) return { paliers: [], ja, zh, ko };
    const reg = ja ? 'ja' : zh ? 'zh' : ko ? 'ko' : null;
    const filtre = l => { if (reg) { const r = l.filter(s => String(s.reg || '').startsWith(reg)); return r.length ? r : l; } const occ = l.filter(s => s.reg !== 'ja'); return occ.length ? occ : l; };
    const paliers = [];
    if (ix.sets.get(p)) paliers.push(filtre(ix.sets.get(p)));
    if (p.length >= 3) {
      const sc = new Map();
      for (const [k, l] of ix.sets) { if (k.length < 3 || k === p) continue; const v = p.includes(k) ? k.length / p.length : k.includes(p) ? p.length / k.length : 0; if (v > 0) for (const s of l) sc.set(s, Math.max(sc.get(s) || 0, v)); }
      const tri = [...sc.entries()].sort((a, b) => b[1] - a[1]); let k = 0;
      while (k < tri.length && paliers.length < 6) { const v = tri[k][1], pal = []; while (k < tri.length && tri[k][1] === v) pal.push(tri[k++][0]); paliers.push(filtre(pal)); }
    }
    return { paliers, ja, zh, ko };
  }
  // sets « frères » : Classic Collection et sous-sets sortis avec le set (même série, nom qui commence pareil)
  const freres = (sets, ix) => ix.tousSets.filter(s => !sets.includes(s) && sets.some(b => s.reg === b.reg && (plat(setName(s, 'en')).startsWith(plat(setName(b, 'en')).slice(0, 4)) && s.serie === b.serie)));
  // une ligne → { c (la plus probable), autres: [..] (à vérifier), raison } ou null
  function trouver(l, ix) {
    if (l.cm) { const c = BYKEY.get('cm:' + String(l.cm).replace(/\D/g, '')); if (c) return { c, autres: [] }; }
    const num = numPlat(l.num), { paliers, ja } = setsDe(l.set, ix), lg = langueDe(l.langue);
    const exact = c => { const a = plat(l.nom); return !!a && [cardName(c, 'en'), c.nEn].concat(Object.values(c.n || {})).some(x => x && plat(x) === a); };
    const choix = (cs, pref) => {
      cs = [...new Set(cs)]; if (!cs.length) return null;
      if (cs.length > 1) { const jp = lg ? lg === 'ja' : ja; const r = cs.filter(c => jp === (c.set.reg === 'ja')); if (r.length) cs = r; }
      if (pref && cs.length > 1) { const r = cs.filter(pref); if (r.length) cs = r; }
      if (cs.length > 1 && l.nom) { const r = cs.filter(exact); if (r.length) cs = r; }
      return { c: cs[0], autres: cs.slice(1, 4) };
    };
    for (const sets of paliers) {
      const dans = sets.flatMap(s => ix.parSet.get(s) || []);
      if (num) {
        const parNum = dans.filter(c => numPlat(c.num) === num);
        const bons = parNum.filter(c => nomOk(c, l.nom));
        if (bons.length) return choix(bons);
        if (parNum.length && !l.nom) return choix(parNum);
      }
    }
    // set reconnu, numéro absent ou différent : par le nom exact, dans le set puis ses sets frères (Classic Collection…), puis le nom approché
    if (l.nom && paliers.length) {
      const sets = paliers[0], dans = sets.flatMap(s => ix.parSet.get(s) || []), fr = freres(sets, ix).flatMap(s => ix.parSet.get(s) || []);
      // Numéro donné qui n'est pas celui de la carte du set : c'est la réimpression de la Collection Classique, rangée par
      // PriceCharting dans le set principal avec son ANCIEN numéro (Lugia « 30th Celebration #149 » = Lugia d'Aquapolis 149,
      // réimprimé en 30th-c 029 ; il était pris pour le Lugia 121 du set, 14/12/2026). Les frères passent alors devant.
      const exD = dans.filter(exact), exF = fr.filter(exact), numOk = c => numPlat(c.num) === num;
      const groupes = num && exF.length && !exD.some(numOk) ? [exF, exD] : [exD, exF];
      for (const groupe of [...groupes, dans.filter(c => nomOk(c, l.nom))]) if (groupe.length) return choix(groupe, num ? numOk : null);
    }
    // pas de set reconnu : nom + numéro dans toute la base, sinon le nom seul (à vérifier)
    if (l.nom) {
      const tous = (ix.parNom.get(coeur(l.nom)) || []).slice().sort((a, b) => (b.set.date || '').localeCompare(a.set.date || ''));
      const parNum = num ? tous.filter(c => numPlat(c.num) === num) : [];
      if (parNum.length) { const r = choix(parNum); if (r && paliers.length) r.doute = true; return r; }
      if (tous.length && tous.length <= 60) { const r = choix(tous); if (r) { r.doute = true; return r; } }
    }
    return null;
  }

  /* ---------- Produits scellés : retrouvés dans notre catalogue (Mes scellés) ---------- */
  // 13/12/2026 : « pourquoi 4 produits scellés pas reconnus alors qu'on les a ? ». PriceCharting écrit
  // « Elite Trainer Box » + set « Pokemon Chaos Rising » ; Cardmarket « Chaos Rising Elite Trainer Box ».
  const catalogue = () => (PKM && typeof SEALED !== 'undefined' && SEALED ? SEALED : null);
  const motsScelle = t => norm(String(t || '').replace(/pok[eé]mon\s+center/ig, ' pokemoncenter ').replace(/\betb\b/ig, ' elite trainer box ')).replace(/[^a-z0-9]+/g, ' ')
    .split(' ').filter(w => w && !/^(pokemon|tcg|the|of|and|x|en|english|sealed)$/.test(w));
  function trouverScelle(l) {
    const S = catalogue(); if (!S) return null;
    const set = motsScelle(String(l.set || '').replace(/^pok[eé]mon\s+/i, '')), nom = motsScelle(l.nom);
    const voulu = new Set(set.concat(nom)); if (voulu.size < 2) return null;
    let best = null, bs = -1e9;
    for (const x of S.items) {
      if (x.asia) continue;
      const w = motsScelle(x.name); if (set.length && !set.every(m => w.includes(m))) continue;
      const pris = w.filter(m => voulu.has(m)).length, enTrop = w.length - pris, manque = [...voulu].filter(m => !w.includes(m)).length;
      if (pris < 2) continue;
      const sc = pris * 2 - enTrop * 1.5 - manque;
      if (sc > bs) { bs = sc; best = x; }
    }
    return best && bs > 0 ? best : null;
  }

  /* ---------- L'état de l'import en cours ---------- */
  let E = null; // { etape, source, fichier, nom, rangs, tete, m, lignes, res, rangement, sansTete }
  const reset = () => { E = { etape: 'source', rangement: 'classeur' }; };
  function analyser() {
    const ix = indexer(); const res = { ok: [], doute: [], absent: [], scelles: [], produits: [] };
    E.lignes.forEach((l, i) => {
      if (!l.num && !l.cm && SCELLE.test(l.nom)) { const p = trouverScelle(l); (p ? res.produits : res.scelles).push(p ? { l, p } : l); return; }
      const r = trouver(l, ix);
      if (!r) { res.absent.push(l); return; }
      const x = { i, l, c: r.c, autres: r.autres || [], choix: r.c };
      if (x.autres.length || r.doute) res.doute.push(x); else res.ok.push(x);
    });
    E.res = res;
  }
  const retenues = () => E.res.ok.concat(E.res.doute).filter(x => x.choix);
  const nbCartes = xs => xs.reduce((s, x) => s + (x.l.qte || 1), 0);
  const nbProduits = () => nbCartes((E.res && E.res.produits) || []);
  const langueX = x => langueDe(x.l.langue) || (ANGLAIS.has(E.source) && x.choix.set.reg === 'en' ? 'en' : prefLang(x.choix));
  // Prix payé (24/12/2026) : « 1 234,56 € », « 1.234,56 », « $1,234.56 ». Le dernier signe sépare les centimes, sauf devant trois chiffres
  // quand c'est le signe des milliers de celui qui a écrit le fichier (virgule en anglais, point en italien, allemand et espagnol).
  function montant(txt) {
    const t = String(txt || '').replace(/[^\d.,-]/g, ''), d = Math.max(t.lastIndexOf(','), t.lastIndexOf('.')); if (d < 0) return parseFloat(t);
    const avant = t.slice(0, d), fin = t.slice(d + 1);
    const signe = /\.xlsx$/i.test(E.fichier || '') ? '' : ANGLAIS.has(E.source) || UI === 'en' ? ',' : UI === 'fr' ? '' : '.';
    const milliers = avant.includes(t[d]) || (t[d] === signe && /^-?[1-9]\d{0,2}$/.test(avant) && fin.length === 3);
    return parseFloat(avant.replace(/[.,]/g, '') + (milliers ? '' : '.') + fin);
  }
  // Ce qui sera rangé dans la collection pour cette ligne. Sert aussi à sa valeur : le même prix à l'import et dans Ma collection
  function exemplaire(x) {
    const c = x.choix, st = etatDe(x.l.etat, x.l.note), paye = montant(x.l.paye);
    const revTxt = plat(x.l.rev), rev = !!revTxt && !/^(no|non|nein|false|faux|0|normale?|nonfoil|nonholo|regular|standard|aucune?|classique|simple|unlimited|1stedition|edition1|(1re|1ere|1|premiere)edition|(unlimited|1stedition)?holo(foil|graphique)?)$/.test(revTxt);
    return { key: c.key, lang: langueDe(x.l.langue) || (c.set.reg === 'ja' ? 'ja' : ANGLAIS.has(E.source) && c.set.reg === 'en' ? 'en' : prefLang(c)), cond: st.cond, rev: PKM ? rev : false, grader: st.grader, grade: st.grade, val: null, qty: Math.max(1, x.l.qte || 1), paid: paye > 0 ? paye : null, cur: userCur() };
  }
  function valeurUn(x) { const o = ownValue(exemplaire(x), x.choix); return o && o.u ? o.u : 0; }
  function valeur(xs) { return xs.reduce((v, x) => v + valeurUn(x) * (x.l.qte || 1), 0); }

  async function chargerFichier(f) {
    if (!f) return;
    const nom = f.name || 'fichier';
    E.essai = { fichier: nom.slice(0, 120), taille: f.size, type: f.type || '' };
    if (f.size > 25e6) { souci('fichier trop gros'); toast(T('Ce fichier est trop gros (25 Mo au plus).')); return; }
    try {
      let rangs;
      if (/\.xlsx$/i.test(nom) || f.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') rangs = await lireXLSX(await f.arrayBuffer());
      else if (/\.(xls|numbers|ods)$/i.test(nom)) { souci('format ' + nom.split('.').pop()); toast(T('Enregistre ce fichier en .xlsx ou en .csv, puis réessaie.')); return; }
      else if (/\.json$/i.test(nom)) { if (typeof importCol === 'function') importCol(f); return; } // une sauvegarde CallIt!
      else rangs = lireCSV(texteDe(await f.arrayBuffer()));
      prendreTableau(rangs, nom, deviner(nom, rangs));
    } catch (er) { souci('fichier illisible : ' + String(er && er.message || er).slice(0, 200)); toast(T('Ce fichier ne s’ouvre pas. Essaie en .csv.')); }
  }
  // d'où vient le fichier (pour le nom proposé) : d'après son nom et ses colonnes
  function deviner(nom, rangs) {
    const n = norm(nom), h = plat((rangs[0] || []).join(' '));
    if (/collectr/.test(n) || /portfolioname/.test(h)) return 'Collectr';
    if (/pokecardex/.test(n) || E.appli === 'PokéCardex') return 'PokéCardex'; // à tester avant le suivant ; ses cartes sont dans la langue de la personne
    if (/dex/.test(n)) return 'Dex';
    if (/cardmarket|mkm/.test(n) || /idproduct/.test(h)) return 'Cardmarket';
    if (/tcgplayer/.test(n) || /tcgplayerid/.test(h)) return 'TCGplayer';
    if (/manabox/.test(n)) return 'ManaBox';
    if (/pricecharting/.test(n) || /consolename/.test(h)) return 'PriceCharting';
    if (/callit/.test(n)) return 'CallIt!';
    return '';
  }
  function prendreTableau(rangs, fichier, source) {
    rangs = (rangs || []).filter(r => r && r.some(x => String(x).trim()));
    if (!rangs.length) { souci('rien à lire'); toast(T('Rien à lire dans ce fichier.')); return; }
    E.essai = Object.assign(E.essai || {}, { exemple: rangs.slice(0, 4).map(r => r.map(x => String(x).slice(0, 60)).join(' | ')) }); E.souci = '';
    // la ligne des titres n'est pas toujours la 1re (titre du tableau, lignes vides au-dessus) : on la cherche dans les 10 premières
    let h = 0, m = colonnes(rangs[0]);
    const force = mm => Object.values(mm).filter(i => i >= 0).length;
    for (let i = 0; i < Math.min(10, rangs.length - 1); i++) { const mi = colonnes(rangs[i]); if (aDesColonnes(mi) && force(mi) >= 2) { h = i; m = mi; break; } }
    const tete = aDesColonnes(m);
    E.fichier = fichier; E.source = source || ''; E.tete = tete ? rangs[h] : null; E.rangs = tete ? rangs.slice(h + 1) : rangs; E.m = tete ? m : sansTete(rangs);
    E.nom = E.nom || ((source ? T('Ma collection {0}', source) : T('Import du {0}', jjmm()))).slice(0, 28);
    E.etape = 'nom'; rendre();
  }
  async function chargerLien(adresse) {
    const u = String(adresse || '').trim();
    if (!/pricecharting\.com\/offers/i.test(u) || !/seller=/i.test(u)) { toast(T('Colle le lien de ta collection PriceCharting (pricecharting.com/offers?…seller=…).')); return; }
    E.attente = true; rendre();
    const site = window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'https://callitcards.com' : '';
    try {
      const r = await fetch(site + '/api/import/pricecharting?u=' + encodeURIComponent(u));
      const j = await r.json().catch(() => ({}));
      E.attente = false;
      if (!r.ok || !Array.isArray(j.lignes)) { souci('PriceCharting : ' + (j.erreur || r.status)); toast(T(j.erreur === 'trop' ? 'Trop d’essais d’un coup. Réessaie dans une minute.' : 'Cette collection ne s’ouvre pas. Vérifie qu’elle est publique.')); rendre(); return; }
      if (!j.lignes.length) { toast(T('Cette collection est vide.')); rendre(); return; }
      E.fichier = T('Collection PriceCharting'); E.source = 'PriceCharting'; E.tete = null; E.m = {}; E.rangs = null;
      E.lignes = j.lignes.map(l => ({ nom: l.nom, num: l.num, set: l.set, qte: l.qte || 1, etat: l.etat || '', note: '', langue: '', rev: '', paye: '', cm: '' }));
      E.nom = E.nom || T('Ma collection {0}', 'PriceCharting').slice(0, 28);
      E.etape = 'nom'; rendre();
      if (j.tronque) toast(T('Lecture arrêtée avant la fin : {0} cartes lues. Vérifie qu’il n’en manque pas.', j.lignes.length));
    } catch (er) { E.attente = false; toast(T('Pas de connexion. Réessaie.')); rendre(); }
  }

  // appli ou site américain : sans colonne Langue, ses cartes sont en anglais (pas dans la langue de l'interface)
  const ANGLAIS = new Set(['PriceCharting', 'Collectr', 'TCGplayer', 'Dex', 'ManaBox']);
  /* ---------- Importer ---------- */
  function importer() {
    const xs = retenues(), prods = E.res.produits || []; if (!xs.length && !prods.length) return;
    const id = 'i' + Date.now().toString(36), avant = new Set(collection.map(x => String(x.id)));
    const nouveaux = [];
    xs.forEach((x, k) => {
      const it = Object.assign({ id: (Date.now() + k).toString(36) + Math.random().toString(36).slice(2, 6) }, exemplaire(x), { date: aujourdhui(), note: '', imp: id });
      while (avant.has(it.id)) it.id += 'x';
      avant.add(it.id); collection.push(aQui(it)); nouveaux.push({ it, c: x.choix });
    });
    saveCol(); if (typeof recordHistory === 'function') recordHistory();
    // produits scellés : dans Mes scellés (pas dans un classeur)
    if (prods.length && typeof sealedCol !== 'undefined') {
      prods.forEach((x, k) => {
        const paye = montant(x.l.paye);
        const dans = sealedLangs(x.p), lg = langueDe(x.l.langue) || [ANGLAIS.has(E.source) ? 'en' : S.nameLang, 'en', dans[0]].find(l => dans.includes(l)); // un produit japonais n'existe pas en anglais
        sealedCol.push(aQui({ id: (Date.now() + 5000 + k).toString(36) + Math.random().toString(36).slice(2, 6), pid: x.p.id, lang: lg, qty: Math.max(1, x.l.qte || 1), paid: paye > 0 ? paye : null, cur: userCur(), date: aujourdhui(), imp: id }));
      });
      saveSealed();
    }
    // ranger
    const cls = [], CC = window.CallItClasseurs;
    if (CC && CC.creer && E.rangement !== 'col') {
      const libres = CC.libres();
      if (E.rangement === 'classeur' && libres > 0) {
        for (let k = 0; k < nouveaux.length && cls.length < libres; k += 1000) {
          const part = nouveaux.slice(k, k + 1000), nom = (E.nom || T('Mon import')).slice(0, k ? 24 : 28) + (k ? ' (' + (k / 1000 + 1) + ')' : '');
          const cid = CC.creer({ nom, format: '3x3', cartes: part.map(n => String(n.it.id)) }); if (cid) cls.push(cid);
        }
      } else if (E.rangement === 'sets' && libres > 0) {
        const g = new Map(); for (const n of nouveaux) { const k = n.c.set; if (!g.has(k)) g.set(k, []); g.get(k).push(n); }
        const ordre = [...g.entries()].sort((a, b) => b[1].length - a[1].length);
        const seuls = ordre.length <= libres ? ordre : ordre.slice(0, libres - 1), reste = ordre.slice(seuls.length).flatMap(x => x[1]);
        for (const [s, ns] of seuls) { const cid = CC.creer({ nom: setName(s).slice(0, 28), format: '3x3', cartes: ns.sort((a, b) => (parseInt(a.c.num, 10) || 0) - (parseInt(b.c.num, 10) || 0)).slice(0, 1000).map(n => String(n.it.id)) }); if (cid) cls.push(cid); }
        if (reste.length) { const cid = CC.creer({ nom: T('Autres sets'), format: '3x3', cartes: reste.slice(0, 1000).map(n => String(n.it.id)) }); if (cid) cls.push(cid); }
      }
    }
    const liste = imports(); liste.unshift({ id, nom: E.nom || T('Mon import'), date: aujourdhui(), n: nbCartes(xs), lignes: nouveaux.length, src: E.source || '', cls });
    try { localStorage.setItem(cleImports(), JSON.stringify(liste.slice(0, 30))); } catch (er) { /* la liste sert seulement à annuler */ }
    const n = nbCartes(xs), np = nbProduits(), nom = E.nom; reset();
    toast(np ? T('{0} cartes et {1} produits scellés importés dans « {2} »', n, np, nom) : T('{0} cartes importées dans « {1} »', n, nom));
    ADR.hash = !xs.length && np ? '#/collection' : cls.length === 1 ? '#/classeurs/' + cls[0] : cls.length ? '#/classeurs' : '#/collection';
  }
  function imports() { try { const l = JSON.parse(localStorage.getItem(cleImports()) || '[]'); return Array.isArray(l) ? l.filter(x => x && /^i[0-9a-z]+$/.test(x.id)) : []; } catch (er) { return []; } }
  function annuler(id) {
    const l = imports(), im = l.find(x => x.id === id); if (!im) return;
    const n = collection.filter(it => it.imp === id).length, ns = typeof sealedCol !== 'undefined' ? sealedCol.filter(it => it.imp === id).length : 0;
    ask(ns ? T('Retirer les {0} cartes et {1} produits scellés de « {2} » de ta collection ?', n, ns, im.nom) : T('Retirer les {0} cartes de « {1} » de ta collection ?', n, im.nom), T('Annuler l’import'), () => {
      if (ns) { for (let i = sealedCol.length - 1; i >= 0; i--) if (sealedCol[i].imp === id) { if (typeof markDeleted === 'function') markDeleted(sealedCol[i].id, 'sealed'); sealedCol.splice(i, 1); } saveSealed(); }
      for (let i = collection.length - 1; i >= 0; i--) if (collection[i].imp === id) { if (typeof markDeleted === 'function') markDeleted(collection[i].id, 'card'); collection.splice(i, 1); }
      saveCol(); if (typeof recordHistory === 'function') recordHistory();
      if (im.cls && im.cls.length && window.CallItClasseurs && CallItClasseurs.supprimer) CallItClasseurs.supprimer(im.cls);
      try { localStorage.setItem(cleImports(), JSON.stringify(l.filter(x => x.id !== id))); } catch (er) { /* rien */ }
      toast(T('Import « {0} » annulé', im.nom)); render();
    });
  }

  /* ---------- Exporter en CSV (Excel) ---------- */
  function exporterCSV() {
    const q = v => { const s = v == null ? '' : String(v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const tete = ['Name', 'Name (local)', 'Set', 'Number', 'Language', 'Condition', 'Reverse', 'Grader', 'Grade', 'Quantity', 'Purchase price', 'Currency', 'Date added', 'CallIt! price (EUR)', 'Cardmarket ID'];
    const lignes = [tete.map(q).join(',')];
    for (const it of colVue()) {
      const c = BYKEY.get(it.key); if (!c) continue;
      const v = ownValue(it, c);
      lignes.push([cardName(c, 'en') || cardName(c), cardName(c), setName(c.set, 'en') || setName(c.set), c.num, it.lang || '', (CONDS.find(x => x[0] === it.cond) || ['', it.cond || ''])[1], it.rev ? 'yes' : '', it.grader || '', it.grade || '', it.qty || 1, it.paid != null ? it.paid : '', it.paid != null ? it.cur || '' : '', it.date || '', v && v.v ? v.v.toFixed(2) : '', c.cm || ''].map(q).join(','));
    }
    const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'callit-collection-' + aujourdhui() + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  /* ---------- Écrans ---------- */
  /* ---------- « Envoie-nous le problème » (13/12/2026 : « si l'import marche pas, propose de nous envoyer les bugs ») ----------
     Rien ne part sans son geste. Table « retours » (kind « bug », texte commençant par « Import pas réussi ») : titres des colonnes,
     les 4 premières lignes du fichier et les lignes pas reconnues, jamais le reste de la collection. */
  function souci(motif) { E.souci = motif; if (E.etape === 'source' || E.etape === 'nom') setTimeout(rendre, 0); }
  // petit dessin à nous (13/12/2026 : « un petit meme pour dire qu'il y a un problème ») : une carte qui agite le drapeau blanc
  const OUPS = typeof oupsSvg === 'function' ? oupsSvg() : '';
  const lienSouci = (q, gros) => gros ? `<div class="ic-oups"><span class="ic-oups-img">${OUPS}</span><span class="ic-t"><b>${e(T('Ce fichier nous résiste'))}</b><span class="sub">${e(T(q))} <button type="button" class="lien" data-ic="souci">${e(T('Envoie-nous le problème'))}</button></span></span></div>`
    : `<p class="sub ic-note ic-souci">${e(T(q))} <button type="button" class="lien" data-ic="souci">${e(T('Envoie-nous le problème'))}</button></p>`;
  function envoyerSouci() {
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = `<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">${e(T('Envoie-nous le problème'))}</b>
      <div class="small">${e(T('On regardera pourquoi l’import n’a pas marché, pour le corriger. On reçoit les titres des colonnes, les premières lignes du fichier et les lignes pas reconnues, jamais le reste de ta collection.'))}</div>
      <label class="stack" style="gap:6px"><b style="font-size:var(--t-m)">${e(T('Qu’est-ce qui ne va pas ? (facultatif)'))}</b><textarea name="t" class="fld" rows="3" maxlength="1000" placeholder="${e(T('L’appli d’où vient le fichier, la carte qui manque…'))}"></textarea></label>
      <div class="btns"><button class="btn" value="cancel" formnovalidate>${e(T('Annuler'))}</button><button class="btn primary" value="ok">${e(T('Envoyer'))}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', async () => {
      const t = (d.querySelector('textarea[name=t]').value || '').trim(); d.remove();
      if (d.returnValue !== 'ok') return;
      const es = E.essai || {}, r = E.res, lg = l => [l.nom, l.num, l.set, l.langue].filter(Boolean).join(' · ');
      const texte = ['Import pas réussi', E.souci ? 'Problème : ' + E.souci : '', 'Source : ' + (E.source || '—') + (E.lien ? ' (lien PriceCharting)' : ''),
        es.fichier ? 'Fichier : ' + es.fichier + ' (' + Math.round((es.taille || 0) / 1024) + ' Ko, ' + (es.type || '?') + ')' : '',
        E.tete ? 'Titres : ' + E.tete.map(x => String(x).slice(0, 40)).join(' | ') : (E.rangs ? 'Sans ligne de titres' : ''),
        E.m ? 'Colonnes comprises : ' + CHAMPS.map(([k, n]) => n + '=' + (E.m[k] >= 0 ? (E.tete ? String(E.tete[E.m[k]]).slice(0, 30) : E.m[k] + 1) : '—')).join(', ') : '',
        es.exemple ? 'Début du fichier :\n' + es.exemple.join('\n') : '',
        r ? 'Résultat : ' + (r.ok.length + r.doute.length) + ' reconnues, ' + r.doute.length + ' à vérifier, ' + r.absent.length + ' pas trouvées, ' + r.scelles.length + ' scellés pas trouvés, sur ' + E.lignes.length : '',
        r && r.absent.length ? 'Pas trouvées :\n' + r.absent.slice(0, 40).map(lg).join('\n') : '',
        r && r.scelles.length ? 'Scellés pas trouvés :\n' + r.scelles.slice(0, 15).map(lg).join('\n') : '',
        r && r.doute.length ? 'À vérifier :\n' + r.doute.slice(0, 20).map(x => lg(x.l) + ' → ' + (x.choix ? x.choix.key : 'aucune')).join('\n') : '',
        t ? 'Selon la personne : ' + t : '', 'Jeu : ' + (typeof GAME !== 'undefined' ? GAME : '?')].filter(Boolean).join('\n');
      try {
        const c = typeof supa === 'function' ? await supa() : null; if (!c) throw new Error('hors ligne');
        const { error } = await c.from('retours').insert({ kind: 'bug', texte: texte.slice(0, 3000), capture: null, page: '#/importer', langue: typeof UI !== 'undefined' ? UI : '', appareil: navigator.userAgent.slice(0, 300) });
        if (error) throw error;
        toast(T('Merci, c’est bien reçu !'));
      } catch (er) { toast(T('Pas envoyé : vérifie ta connexion et réessaie.')); }
    });
    d.showModal();
  }
  /* 14/12/2026 : « très moche, ça ne traîne pas par la main ». Le premier écran demande d'abord d'où vient
     la collection (une ligne par appli), puis montre seulement les étapes de cette appli et la seule action utile. */
  const GUIDE = {
    PriceCharting: { sous: 'Avec le lien de ta collection', etapes: ['Ouvre ta collection sur PriceCharting.', 'Mets-la en public.', 'Copie l’adresse de la page et colle-la ici.'], action: 'lien' },
    Collectr: { sous: 'Avec un fichier CSV', etapes: ['Dans Collectr, ouvre ton Profil.', 'Touche Exporter la collection (il faut Collectr Pro).', 'Choisis ici le fichier CSV reçu.'], action: 'fichier' },
    Dex: { sous: 'Avec un fichier CSV', etapes: ['Dans Dex, ouvre Réglages, puis Données.', 'Touche Exporter la collection (il faut Dex+).', 'Choisis ici le fichier CSV reçu.'], action: 'fichier' },
    'PokéCardex': { sous: 'Avec un fichier CSV', etapes: ['Sur pokecardex.com, connecte-toi et ouvre ton Profil.', 'Touche le bouton d’export de ta collection : tu reçois un fichier CSV.', 'Choisis ce fichier ici.'], action: 'fichier' },
    Cardmarket: { sous: 'Avec un fichier CSV', etapes: ['Sur Cardmarket, ouvre ton Stock.', 'Touche Exporter : tu reçois un fichier CSV.', 'Choisis ce fichier ici.'], action: 'fichier' },
    TCGplayer: { sous: 'Avec un fichier CSV', etapes: ['Exporte ta collection en fichier CSV depuis TCGplayer.', 'Choisis ce fichier ici.'], action: 'fichier' },
    ManaBox: { sous: 'Avec un fichier CSV', etapes: ['Exporte ta collection en fichier CSV depuis ManaBox.', 'Choisis ce fichier ici.'], action: 'fichier' },
    'Ton tableur': { sous: 'Excel, Google Sheets, CSV', etapes: ['Une ligne par carte, avec au moins le nom, et si possible le set et le numéro.', 'Choisis le fichier, ou copie les lignes et colle-les ici.'], action: 'tableur' }
  };
  const ORDRE = ['PriceCharting', 'Collectr', 'Dex', 'PokéCardex', 'Cardmarket', 'TCGplayer', 'ManaBox', 'Ton tableur'];
  /* Les étapes en images (01/01/2027 : « des petites animations pour faciliter la compréhension ») : une seule scène qui se suit. On touche
     les deux boutons du site, le fichier (ou le lien) passe dans CallIt!, les cartes arrivent ; le numéro de l'étape en cours s'entoure.
     Dessin simplifié, pas une copie des autres sites. Les mouvements sont dans import-collection.css ; sans animation, on voit la fin. */
  const FILM = { PriceCharting: ['Ma collection', 'Publique'], Collectr: ['Profil', 'Exporter'], Dex: ['Données', 'Exporter'], 'PokéCardex': ['Profil', 'Exporter'], Cardmarket: ['Stock', 'Exporter'], TCGplayer: ['Ma collection', 'Exporter'], ManaBox: ['Ma collection', 'Exporter'], 'Ton tableur': ['Mes cartes', 'Enregistrer'] };
  function film(a) {
    const [b1, b2] = FILM[a], lien = GUIDE[a].action === 'lien', doigt = '<i class="ic-doigt"></i>';
    const ks = PKM ? ['en:base1:58', 'en:base1:4', 'en:base1:2'].map(k => BYKEY.get(k)).filter(Boolean) : typeof vrCartes === 'function' ? vrCartes(3).filter(Boolean) : [];
    return `<div class="ic-film" aria-hidden="true">
      <div class="ic-fen"><b>${e(T(a))}</b><span class="ic-b ic-b1">${e(T(b1))}${doigt}</span><span class="ic-b ic-b2">${e(T(b2))}${doigt}</span></div>
      <div class="ic-fen"><b data-noi18n>Call<u>It!</u></b><div class="ic-trois">${ks.slice(0, 3).map((c, i) => `<span style="--k:${i}">${cimg(c, { eager: true })}</span>`).join('')}</div></div>
      <div class="ic-vol"><span>${lien ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/></svg>' : 'CSV'}</span></div>
    </div>`;
  }
  const CHEV = '<svg class="ic-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const marque = a => `<span class="ic-marque" aria-hidden="true">${a === 'Ton tableur' ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16"/></svg>' : e(a[0])}</span>`;
  const btnFichier = (cl) => `<label class="btn ${cl || 'primary'} ic-fich">${e(T('Choisir le fichier'))}<input type="file" accept=".csv,.tsv,.txt,.xlsx,.json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-ic-fichier></label>`;
  function vueSource() {
    const g = E.appli && GUIDE[E.appli];
    if (!g) return `<div class="pad ic">
      ${E.souci ? lienSouci('On regarde pourquoi si tu nous l’envoies.', true) : ''}
      <h2 class="ic-h ic-h1">${e(T('D’où vient ta collection ?'))}</h2>
      <div class="ic-bloc">${ORDRE.map(a => `<button type="button" class="ic-l ic-app" data-ic="appli" data-appli="${e(a)}">${marque(a)}<span class="ic-t"><b>${e(T(a))}</b>${GUIDE[a].action === 'fichier' ? '' : `<span class="sub">${e(T(GUIDE[a].sous))}</span>`}</span>${CHEV}</button>`).join('')}</div>
      <p class="sub ic-note">${e(T('Rien n’est ajouté avant que tu aies vu tes cartes.'))}</p>
    </div>`;
    const action = g.action === 'lien' ? `<div class="ic-champ"><input id="ic-lien" class="fld" type="url" inputmode="url" autocomplete="off" placeholder="https://www.pricecharting.com/offers?…" value="${e(E.lien || '')}"><button type="button" class="btn primary" data-ic="lien"${E.attente ? ' disabled' : ''}>${bi(E.attente, e(T('Lire')), e(T('Lecture…')))}</button></div>`
      : g.action === 'fichier' ? `<div>${btnFichier()}</div>`
      : `<div>${btnFichier()}</div><textarea id="ic-colle" class="fld ic-colle" rows="3" placeholder="${e(T('Ou colle tes lignes ici'))}">${e(E.colle || '')}</textarea><div><button type="button" class="btn" data-ic="colle">${e(T('Lire les lignes'))}</button></div>`;
    return `<div class="pad ic">
      ${E.souci ? lienSouci('On regarde pourquoi si tu nous l’envoies.', true) : ''}
      <div class="ic-bloc ic-guide">
        <div class="ic-guide-tete">${marque(E.appli)}<span class="ic-t"><b>${e(T(E.appli === 'Ton tableur' ? 'Depuis ton tableur' : 'Depuis {0}', E.appli))}</b><span class="sub">${e(T(g.sous))}</span></span><button type="button" class="lien" data-ic="autre-appli">${e(T('Changer'))}</button></div>
        ${film(E.appli)}
        <ol class="ic-etapes ic-e${g.etapes.length}">${g.etapes.map(t => `<li>${e(T(t))}</li>`).join('')}</ol>
        <div class="ic-action">${action}</div>
      </div>
    </div>`;
  }
  function vueNom() {
    const n = E.lignes ? E.lignes.length : E.rangs.length;
    const champs = E.tete ? CHAMPS.filter(([k]) => E.corriger || E.m[k] >= 0) : [];
    const mapping = E.tete ? `<h2 class="ic-h">${e(T('Ce qu’on a compris du fichier'))}</h2>
      <div class="ic-bloc ic-cols">${champs.map(([k, l]) => `<div class="ic-colrow"><span class="sub">${e(T(l))}</span>${E.corriger
        ? `<select data-icm="${k}" aria-label="${e(T(l))}"><option value="-1">${e(T('Aucune'))}</option>${E.tete.map((h, i) => `<option value="${i}"${E.m[k] === i ? ' selected' : ''}>${e(h || T('Colonne {0}', i + 1))}</option>`).join('')}</select>`
        : `<b>${e(E.tete[E.m[k]])}</b>`}</div>`).join('')}</div>
      ${E.corriger ? '' : `<p class="sub ic-note">${e(T('Une colonne mal comprise ?'))} <button type="button" class="lien" data-ic="corriger">${e(T('Corriger'))}</button></p>`}` : '';
    return `<div class="pad ic">
      <div class="ic-fichier"><span class="ic-ico" aria-hidden="true">${E.source === 'PriceCharting' && !E.tete ? 'PC' : /\.xlsx$/i.test(E.fichier || '') ? 'XLS' : 'CSV'}</span><span class="ic-t"><b>${e(E.fichier || '')}</b><span class="sub">${e(T(n === 1 ? '1 ligne' : '{0} lignes', n))}${E.source ? ' · <span class="ic-ok">' + e(T('format {0} reconnu', E.source)) + '</span>' : ''}</span></span><button type="button" class="lien" data-ic="changer">${e(T('Changer'))}</button></div>
      <h2 class="ic-h"><label for="ic-nom">${e(T('Comment veux-tu appeler cet import ?'))}</label></h2>
      <input id="ic-nom" class="fld" maxlength="28" autocomplete="off" value="${e(E.nom || '')}">
      <p class="sub ic-note">${e(T('Ce nom te sert à retrouver ces cartes, ou à annuler l’import.'))}</p>
      ${E.souci ? lienSouci('On regarde pourquoi si tu nous l’envoies.', true) : ''}
      ${mapping}
    </div>
    <div class="mc-pied ic-pied"><span class="sub">${e(T(n === 1 ? '1 ligne à lire' : '{0} lignes à lire', n))}</span><button type="button" class="btn primary" data-ic="charger">${e(T('Charger les cartes'))}</button></div>`;
  }
  const vignette = (c, on, i, j) => `<button type="button" class="ic-prop${on ? ' on' : ''}" data-ic="choisir" data-i="${i}" data-j="${j}" aria-pressed="${on}" title="${e(setName(c.set) + ' · ' + numLabel(c))}">${cimg(c)}</button>`;
  function vueVerif() {
    const r = E.res, xs = retenues(), n = nbCartes(xs), total = E.lignes.length, v = valeur(xs);
    const pct = total ? Math.round(100 * (r.ok.length + r.doute.length + r.produits.length) / total) : 0;
    /* 14/12/2026 : « c'est pas très beau, faudrait une animation et montrer les cartes et scellés ».
       Les cartes reconnues en images, les plus chères d'abord, posées une à une (sans dos de carte : « vraiment pas
       beau », 14/12) ; les scellés avec leur photo, triés par valeur, glissent ensuite. Animation jouée une seule fois, à l'arrivée sur l'écran. */
    const triees = xs.map(x => [x, valeurUn(x)]).sort((a, b) => b[1] - a[1]);
    const maxC = E.toutes ? triees.length : 24;
    const cartes = triees.length ? `<h2 class="ic-h">${e(T('Tes cartes'))} <span class="sub">${e(T('les plus chères d’abord'))}</span></h2>
      <div class="ic-cartes">${triees.slice(0, maxC).map(([x, u], k) => `<div class="ic-c" style="--i:${Math.min(k, 23)}" title="${e(cardName(x.choix) + ' · ' + setName(x.choix.set) + ' · ' + numLabel(x.choix))}"><span class="ic-k"><span class="ic-f">${cimg(x.choix, { lang: langueX(x), eager: k < 24 })}${(x.l.qte || 1) > 1 ? `<b class="ic-q">${e((x.l.qte || 1) + '×')}</b>` : ''}</span></span>${u >= 0.5 ? `<span class="ic-px num">${e(moneyR(u, userCur()))}</span>` : ''}</div>`).join('')}</div>
      ${triees.length > maxC ? `<div class="ic-plus"><button type="button" class="lien" data-ic="toutes">${e(T('Tout voir'))}</button></div>` : ''}` : '';
    const nAnim = Math.min(triees.length, maxC, 24);
    const prods = r.produits.length ? `<h2 class="ic-h">${e(T('Produits scellés'))} <span class="sub">${e(T('ils vont dans Mes scellés'))}</span></h2>
      <div class="ic-bloc">${r.produits.map(x => [x, typeof sPrice === 'function' ? sPrice(x.p) || 0 : 0]).sort((a, b) => b[1] * (b[0].l.qte || 1) - a[1] * (a[0].l.qte || 1)).map(([x, pu], k) => `<div class="ic-l ic-s" style="--i:${nAnim + k}"><span class="thumb seal ic-st">${typeof sealPic === 'function' ? sealPic(x.p, 26) : ''}</span><span class="ic-t"><b>${e(x.p.name)}</b><span class="sub">${e([x.p.catFr, x.l.set].filter(Boolean).join(' · '))}</span></span><span class="ic-sd"><span class="sub">${e((x.l.qte || 1) + ' ×')}</span>${pu ? `<span class="sub num">${e(eur(pu))}</span>` : ''}</span></div>`).join('')}</div>` : '';
    const doute = r.doute.length ? `<h2 class="ic-h">${e(T('À vérifier'))} <span class="sub">${e(T('la plus probable est choisie, touche une autre pour changer'))}</span></h2>
      <div class="ic-bloc">${r.doute.slice(0, E.tout ? 400 : 12).map((x, i) => { const cs = [x.c].concat(x.autres); return `<div class="ic-l ic-col"><div class="ic-t"><b>${e(x.l.nom)}${x.l.num ? ' · ' + e(x.l.num) : ''}${x.l.set ? ' · ' + e(x.l.set) : ''}</b><span class="sub">${e(T('Laquelle as-tu ?'))} ${e(setName(x.choix.set))} · ${e(numCode(x.choix))}</span></div><div class="ic-props">${cs.map((c, j) => vignette(c, c === x.choix, r.doute.indexOf(x), j)).join('')}<button type="button" class="ic-prop ic-aucune${x.choix ? '' : ' on'}" data-ic="aucune" data-i="${r.doute.indexOf(x)}" aria-pressed="${!x.choix}">${e(T('Aucune'))}</button></div></div>`; }).join('')}
      ${r.doute.length > 12 && !E.tout ? `<div class="ic-l"><button type="button" class="lien" data-ic="tout">${e(T('Voir les {0} cartes à vérifier', r.doute.length))}</button></div>` : ''}</div>` : '';
    const absents = r.absent.length || r.scelles.length ? `<h2 class="ic-h">${e(T('Pas ajoutées'))}</h2><div class="ic-bloc">
      ${r.absent.length ? `<div class="ic-l ic-col"><div class="ic-t"><b>${e(T(r.absent.length === 1 ? '1 carte pas trouvée dans notre base' : '{0} cartes pas trouvées dans notre base', r.absent.length))}</b><span class="sub">${e(r.absent.slice(0, 6).map(l => [l.nom, l.num, l.set].filter(Boolean).join(' ')).join(' · '))}${r.absent.length > 6 ? ' …' : ''}</span></div></div>` : ''}
      ${r.scelles.length ? `<div class="ic-l ic-col"><div class="ic-t"><b>${e(T(r.scelles.length === 1 ? '1 produit scellé' : '{0} produits scellés', r.scelles.length))}</b><span class="sub">${e(r.scelles.slice(0, 4).map(l => [l.nom, l.set].filter(Boolean).join(' · ')).join(' / '))} · ${e(T('pas trouvés dans notre catalogue'))}</span></div></div>` : ''}</div>` : '';
    return `<div class="pad ic${E.anim ? ' ic-anim' : ''}">
      <div class="ic-bloc ic-resume"><div><b class="ic-gros">${e(T(n > 1 ? '{0} cartes reconnues' : n ? '1 carte reconnue' : 'Aucune carte reconnue', n))}</b> <span class="sub">${e(T('{0} lignes sur {1}', r.ok.length + r.doute.length + r.produits.length, total))}${r.produits.length ? ' · ' + e(T(nbProduits() === 1 ? '+ 1 produit scellé' : '+ {0} produits scellés', nbProduits())) : ''}${v ? ' · ' + e(T('valeur {0}', moneyR(v, userCur()))) : ''}</span></div>
        <div class="ic-barre" aria-hidden="true"><i style="width:${pct}%"></i></div>
        ${r.doute.length ? `<span class="sub"><b class="ic-att">${e(T('{0} à vérifier', r.doute.length))}</b> : ${e(T('plusieurs cartes possibles.'))}</span>` : `<span class="sub">${e(T('Tout est clair.'))}</span>`}</div>
      ${cartes}${doute}${prods}${absents}
      <p class="sub ic-note">${e(T('Rien n’est encore ajouté : tu choisis où ranger ces cartes juste après.'))}</p>
      ${lienSouci(r.absent.length || r.scelles.length || r.doute.length ? 'Des cartes manquent ou sont mal reconnues ?' : 'Un souci avec cet import ?')}
    </div>
    <div class="mc-pied ic-pied"><button type="button" class="lien" data-ic="retour-nom">${e(T('Retour'))}</button><button type="button" class="btn primary" data-ic="ranger"${xs.length || r.produits.length ? '' : ' disabled'}>${e(T('Continuer'))}</button></div>`;
  }
  function vueRanger() {
    const xs = retenues(), n = nbCartes(xs), CC = window.CallItClasseurs, libres = CC && CC.libres ? CC.libres() : 0;
    const sets = [...new Set(xs.map(x => x.choix.set))];
    if (!libres && E.rangement !== 'col') E.rangement = 'col';
    const opt = (k, titre, sous, extra, off) => `<label class="ic-choix${off ? ' off' : ''}"><input type="radio" name="ic-r" value="${k}"${E.rangement === k ? ' checked' : ''}${off ? ' disabled' : ''}><span class="ic-t"><b>${e(T(titre))}</b><span class="sub">${sous}</span>${extra || ''}</span></label>`;
    const mini = (nom, coul) => `<span class="ic-mini" style="--cl:${coul}"><em>${e(nom)}</em></span>`;
    const coul = ['#24406e', '#8e2b2b', '#1f4a3a', '#42306a', '#a4456b', '#575a61', '#1b1c20'];
    const parSet = sets.slice(0, Math.min(3, sets.length)).map((s, i) => mini(setName(s), coul[(i + 1) % coul.length])).join('') + (sets.length > 3 ? mini('+ ' + (sets.length - 3), coul[4]) : '');
    const plein = libres ? '' : ' · ' + e(T('tu as déjà 21 classeurs'));
    return `<div class="pad ic">
      <div class="ic-bloc">
        ${opt('classeur', 'Telles quelles dans un classeur', e(T('Un classeur « {0} », dans l’ordre du fichier.', E.nom || T('Mon import'))) + plein, `<span class="ic-minis">${mini(E.nom || '', coul[0])}</span>`, !libres)}
        ${opt('sets', 'Triées par set dans des classeurs', e(T(sets.length === 1 ? 'Un classeur pour ce set, rangé par numéro.' : 'Un classeur par set ({0} sets), rangé par numéro.', sets.length)) + (libres && sets.length > libres ? ' · ' + e(T('les plus petits ensemble dans « Autres sets »')) : '') + plein, `<span class="ic-minis">${parSet}</span>`, !libres)}
        ${opt('col', 'Seulement dans ma collection', e(T('Sans classeur. Tu pourras en faire plus tard.')))}
      </div>
      <p class="sub ic-note">${nbProduits() ? e(T(nbProduits() === 1 ? 'Le produit scellé va dans Mes scellés.' : 'Les {0} produits scellés vont dans Mes scellés.', nbProduits())) + ' ' : ''}${e(T('Tu peux annuler cet import en entier depuis le menu ⋯ de Ma collection.'))}</p>
    </div>
    <div class="mc-pied ic-pied"><button type="button" class="lien" data-ic="retour-verif">${e(T('Retour'))}</button><span class="ic-pied-d"><span class="sub">${e(T(n === 1 ? '1 carte' : '{0} cartes', n))}</span><button type="button" class="btn primary" data-ic="importer">${e(T('Importer'))}</button></span></div>`;
  }
  const TITRES = { source: 'Importer ma collection', nom: 'Importer ma collection', verif: '', ranger: '' };
  function view() {
    if (!E) reset();
    const titre = E.etape === 'verif' ? E.nom || T('Mon import') : E.etape === 'ranger' ? T('Ranger tes {0} cartes', nbCartes(retenues())) : T(TITRES[E.etape]);
    const retour = E.etape === 'source' && !E.appli ? '#/collection' : '';
    const corps = E.etape === 'nom' ? vueNom() : E.etape === 'verif' ? vueVerif() : E.etape === 'ranger' ? vueRanger() : vueSource();
    return `<div class="top">${retour ? backBtn(retour) : `<button class="iconbtn" data-ic="precedent" data-back aria-label="${e(T('Retour'))}">${icon('back')}</button>`}<h1 class="title">${e(titre)}</h1></div>${corps}`;
  }
  /* Les cartes attendent, pas encore posées, que leurs images soient prêtes (700 ms au plus), puis se retournent une à une :
     sans ça, les premières se retournaient sur un cadre vide pendant le chargement. */
  function distribuer() {
    const z = document.querySelector('.ic-anim'); if (!z) return;
    const imgs = [...z.querySelectorAll('.ic-c img')].slice(0, 12);
    const pret = Promise.all(imgs.map(im => im.decode ? im.decode().catch(() => null) : null));
    Promise.race([pret, new Promise(r => setTimeout(r, 700))]).then(() => z.classList.add('ic-go'));
  }
  const ici = () => app && app.dataset.r === 'importer';
  function rendre() { if (ici()) { render(); window.scrollTo(0, 0); } }
  const lireNom = () => { const n = document.getElementById('ic-nom'); if (n) E.nom = n.value.trim().slice(0, 28) || E.nom; };

  document.addEventListener('click', ev => {
    if (!ici() || !E) return;
    const t = ev.target.closest('[data-ic]'); if (!t) return;
    const a = t.dataset.ic;
    if (a === 'precedent' && E.etape === 'source') { E.appli = ''; E.souci = ''; rendre(); return; }
    if (a === 'precedent') { lireNom(); E.etape = E.etape === 'ranger' ? 'verif' : E.etape === 'verif' ? 'nom' : 'source'; rendre(); return; }
    if (a === 'lien') { const i = document.getElementById('ic-lien'); E.lien = i ? i.value : ''; chargerLien(E.lien); return; }
    if (a === 'colle') { const i = document.getElementById('ic-colle'); E.colle = i ? i.value : ''; if (!E.colle.trim()) { toast(T('Colle d’abord tes lignes.')); return; } prendreTableau(lireCSV(E.colle), T('Tableau collé'), ''); return; }
    if (a === 'changer') { E.etape = 'source'; E.lignes = null; E.rangs = null; E.nom = ''; E.source = ''; E.corriger = false; rendre(); return; }
    if (a === 'souci') { envoyerSouci(); return; }
    if (a === 'appli') { E.appli = t.dataset.appli; rendre(); return; }
    if (a === 'autre-appli') { E.appli = ''; rendre(); return; }
    if (a === 'corriger') { E.corriger = true; rendre(); return; }
    if (a === 'charger') {
      lireNom(); if (!E.nom) { toast(T('Donne un nom à cet import.')); return; }
      if (E.rangs) E.lignes = versLignes(E.rangs, E.m);
      if (!E.lignes || !E.lignes.length) { souci('aucune carte lue'); toast(T('Aucune carte lue. Vérifie la colonne du nom.')); return; }
      const go = () => { analyser(); E.etape = 'verif'; E.tout = false; E.toutes = false; E.anim = true; rendre(); E.anim = false; distribuer(); };
      const veutCatalogue = PKM && typeof loadSealed === 'function' && !catalogue() && E.lignes.some(l => !l.num && !l.cm && SCELLE.test(l.nom));
      // Les vraies photos des boîtes (salle3d/boites) : sans elles, sealPic() montrait le logo du set (14/12/2026)
      const veutPhotos = typeof loadBoites === 'function' && typeof BOITES !== 'undefined' && !BOITES && E.lignes.some(l => !l.num && !l.cm && SCELLE.test(l.nom));
      if (veutCatalogue || veutPhotos) { t.disabled = true; Promise.all([veutCatalogue ? Promise.resolve(loadSealed()).catch(() => null) : null, veutPhotos ? Promise.resolve(loadBoites()).catch(() => null) : null]).then(go); } else go();
      return;
    }
    if (a === 'choisir') { const x = E.res.doute[+t.dataset.i]; if (x) { x.choix = [x.c].concat(x.autres)[+t.dataset.j] || x.c; const y = scrollY; render(); scrollTo(0, y); } return; }
    if (a === 'aucune') { const x = E.res.doute[+t.dataset.i]; if (x) { x.choix = null; const y = scrollY; render(); scrollTo(0, y); } return; }
    if (a === 'toutes') { E.toutes = true; const y = scrollY; render(); scrollTo(0, y); return; }
    if (a === 'tout') { E.tout = true; const y = scrollY; render(); scrollTo(0, y); return; }
    if (a === 'retour-nom') { E.etape = 'nom'; rendre(); return; }
    if (a === 'ranger') { E.etape = 'ranger'; rendre(); return; }
    if (a === 'retour-verif') { E.etape = 'verif'; rendre(); return; }
    if (a === 'importer') { importer(); return; }
  });
  document.addEventListener('change', ev => {
    if (!ici() || !E) return;
    const t = ev.target;
    if (t.matches('[data-ic-fichier]') && t.files[0]) { const f = t.files[0]; t.value = ''; chargerFichier(f); return; }
    if (t.matches('[data-icm]')) { E.m[t.dataset.icm] = +t.value; return; }
    if (t.name === 'ic-r') { E.rangement = t.value; return; }
  });
  document.addEventListener('input', ev => {
    if (!ici() || !E) return;
    if (ev.target.id === 'ic-nom') E.nom = ev.target.value.slice(0, 28);
    if (ev.target.id === 'ic-lien') E.lien = ev.target.value;
    if (ev.target.id === 'ic-colle') E.colle = ev.target.value;
  });
  document.addEventListener('keydown', ev => { if (ici() && ev.key === 'Enter' && ev.target.id === 'ic-lien') { ev.preventDefault(); E.lien = ev.target.value; chargerLien(E.lien); } });

  // Les imports déjà faits (menu ⋯ de Ma collection) : nom, nombre de cartes, « Annuler l'import »
  function listeImports() {
    const aImp = im => collection.some(it => it.imp === im.id) || (typeof sealedCol !== 'undefined' && sealedCol.some(it => it.imp === im.id));
    const l = imports().filter(aImp); if (!l.length) return '';
    return `<div class="ic-faits">${l.slice(0, 5).map(im => `<div class="ic-fait"><span class="ic-t"><b>${e(im.nom)}</b><span class="sub">${e(T('{0} cartes · le {1}', collection.filter(it => it.imp === im.id).reduce((s, it) => s + (it.qty || 1), 0), im.date.split('-').reverse().slice(0, 2).join('/')))}</span></span><button type="button" class="lien" data-icx="${e(im.id)}">${e(T('Annuler l’import'))}</button></div>`).join('')}</div>`;
  }
  document.addEventListener('click', ev => { const t = ev.target.closest('[data-icx]'); if (t) { const d = t.closest('dialog'); if (d) d.close(); annuler(t.dataset.icx); } const x = ev.target.closest('[data-act="export-csv"]'); if (x) exporterCSV(); const nv = ev.target.closest('[data-act="import-nouveau"]'); if (nv) { reset(); if (nv.dataset.appli) E.appli = nv.dataset.appli; } });

  window.CallItImport = { view, listeImports };
})();
