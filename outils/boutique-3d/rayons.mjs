// Choisit ce qui est posé dans les rayons de la Boutique CallIt! : les produits scellés les plus récents qui ont une photo et une
// cote, un par extension, puis les anciens en vitrine. Jamais de booster à l'unité (Jérémie, 25/12/2026 : « les gens les pèsent ») :
// seulement des produits que l'on peut garder scellés. Écrit boutique3d/rayons.json. À relancer quand une extension sort :
//   node outils/boutique-3d/rayons.mjs && python3 outils/boutique-3d/planches.py
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const R = join(dirname(fileURLToPath(import.meta.url)), '../..'), lire = f => readFileSync(join(R, f), 'utf8'), json = f => JSON.parse(lire(f));
vm.runInThisContext(lire('ou-acheter.js'), { filename: 'ou-acheter.js' });
const T = globalThis.CallItTitres, db = json('data/cards.json'), S = json('data/sealed.json'), PHOTOS = json('salle3d/boites/index.json').p;
const JOUR = process.argv[2] || new Date().toISOString().slice(0, 10);
const ASIE = /\b(japanese|jp|chinese|korean|thai|indonesian|simplified|traditional)\b|^(cs|csv|cbb)\d/i;
// Lots de revendeur, versions réservées à un pays, produits à l'unité d'un présentoir : pas dans une boutique
const NON = /\bcase\b|costco|sam's club|us version|\bpallet\b|\bset of\b|\blot\b|promos?\b|\bempty\b|\bdisplay \(|half booster|enhanced|\bjumbo\b|bundle display|mini tins? display|sleeved booster/i;
const base = T.preparer(db.sets.filter(x => x.reg === 'en'), T.especes(db.cards));
const noms = db.sets.filter(s => s.reg === 'en' && !s.x && s.name && s.name.en && s.name.en.length > 3 && !/promo/i.test(s.name.en)).map(s => [s.name.en.toLowerCase(), s]).sort((a, b) => b[0].length - a[0].length);
function extension(nom) { // la même règle que sealSet() dans app.js
  const n = ' ' + nom.toLowerCase().replace(/[’']/g, "'") + ' '; if (/^ 151\b/.test(n)) return db.sets.find(s => s.id === 'sv03.5');
  const f = t => noms.find(([k]) => { const i = t.indexOf(k); return i === 1 && !/[a-z0-9]/.test(t[i + k.length]); }), m = f(n) || f(n.replace(/^ (ex|pokémon tcg|pokémon|pokemon) /, ' ')); return m ? m[1] : null;
}
// Photos à ne pas montrer : la boîte est ouverte ou prise d'en haut, elle ne peut pas tenir debout sur une planche (relues à l'œil le 26/12/2026)
const RATEES = new Set([523010, 784540, 570907, 670732, 412289, 670809, 804347, 271931, 271890]);
// En dessous, la cote d'un produit rare n'est pas crédible (une vente isolée à quelques euros)
const PLANCHER = { display: 60, etb: 25, bundle: 15, upc: 60, coffret: 10, tin: 10, deck: 30, blister: 4, bb: 10, spc: 60 };
const tous = [];
for (const [id, name, c, added, low, trend, , , asie] of S.items) {
  const f = PHOTOS[id], prix = trend || low; if (!f || f[3] === 't' || asie || ASIE.test(name) || NON.test(name) || RATEES.has(id)) continue;
  const st = extension(name), e = T.exigences({ id, name, cat: S.cats[c].replace('Pokémon ', '') }, st && st.id, base); if (!e || e.type === 'booster' || !(prix >= (PLANCHER[e.type] || 5))) continue;
  const date = st ? st.date : added > '2008' ? added : ''; if (!date || date > JOUR || !low && date > '2003') continue; // sans aucune offre, la cote d'un produit récent n'est qu'une vente isolée
  const [, ra, rc, mode, pli] = f;
  tous.push({ id, name, type: e.type === 'spc' ? 'upc' : e.type, pc: !!e.pc, st, date, prix, f: f[0], ra: Math.round(ra * 1000) / 1000, rc, mode, pli: pli || 0 });
}
tous.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.id - b.id);
const unParExt = l => { const vu = new Set(); return l.filter(x => vu.has(x.st.id) ? false : vu.add(x.st.id)); };
const de = (...t) => tous.filter(x => t.includes(x.type)), ext = x => x.st, recent = x => x.date >= '2016';
const nouveau = de('display').find(ext).st.id;
// tins vues de face et coffrets : seulement ceux dont la face est entière ; les plus récents d'abord, sans remplir un rayon d'une même série
const varier = (l, n) => { const vu = {}; return l.filter(x => { const k = x.name.split(':')[0].replace(/^(Mega|Tera) /, ''); return (vu[k] = (vu[k] || 0) + 1) <= n; }); };
const large = x => x.ra > 1, an = new Date(Date.parse(JOUR) - 366 * 864e5).toISOString().slice(0, 10);
const LISTES = {
  table: tous.filter(x => x.st && x.st.id === nouveau),
  displays: unParExt(de('display').filter(ext)).filter(recent).slice(0, 17),
  bundles: unParExt(de('bundle').filter(ext)).slice(0, 6),
  etb: de('etb').filter(x => x.st && recent(x) && !x.pc).slice(0, 16),
  tins: varier(de('tin').filter(x => recent(x) && !large(x)), 2).slice(0, 5),
  upc: de('upc').filter(x => x.mode !== 'd' || !x.pli).slice(0, 5),
  coffrets: varier(de('coffret').filter(x => recent(x) && x.mode === 'b' && x.ra > .85), 1).slice(0, 7),
  // au mur : deux ou trois boosters et une carte sous plastique, un par extension. Sans extension connue, seulement ceux d'il y a plus d'un an : les autres ne sont pas encore sortis
  blisters: varier(de('blister').filter(x => (x.st || x.date < an) && x.ra > 1.03 && x.ra < 1.16 && /\b[23]-Pack Blister|Tech Sticker/.test(x.name) && x.prix > 12), 1).slice(0, 36),
  vitrine: de('display').filter(x => x.date < '2003' && x.prix > 1000).reverse(),
  decks: de('deck').filter(x => x.date < '2003' && /theme deck/i.test(x.name)).reverse(),
  decks2: de('deck').filter(x => x.date > '2003' && x.date < '2007' && /theme deck/i.test(x.name)).reverse(),
};
// sous la table des nouveautés : les autres sorties de l'année, prises dans les rayons (aucune photo de plus à charger)
{ const de1an = l => l.filter(x => x.date >= an && (x.st || {}).id !== nouveau), L = LISTES; L.ilot = [...de1an(L.upc), ...de1an(L.coffrets)].slice(0, 4); }
const p = {}; for (const l of Object.values(LISTES)) for (const x of l) p[x.id] ||= { f: x.f, ra: x.ra, rc: x.rc, m: x.mode, pli: x.pli, t: x.type };
// Le coin Japon et Chine (Jérémie, 26/12/2026) : cinq planches chacun, de haut en bas, choisies à la main. Un produit sans photo ou sans cote est sauté
const PAR = new Map(S.items.map(x => [x[0], x])), manque = id => { console.log('SAUTÉ', id, (PAR.get(id) || [])[1]); return false; };
const garder = (l, t) => l.filter(id => { const x = PAR.get(id), f = PHOTOS[id]; if (!x || !f || !(x[5] || x[4]) || x[2] === 0) return manque(id); p[id] ||= { f: f[0], ra: Math.round(f[1] * 1000) / 1000, rc: f[2], m: f[3], pli: f[4] || 0, t: t || { 1: 'display', 2: 'deck', 4: 'tin', 5: 'etb' }[x[2]] || 'coffret' }; return true; });
const JAPON = [garder([895668, 891464, 845910], 'djp'), garder([718514, 564175, 719790], 'djp'), garder([891473, 821705, 570887], 'cjp'), garder([823793, 823792, 789976], 'djp'), garder([551791, 550356, 551821], 'djp')];
// Chine : pas encore de photo de ces boîtes. Ce sont des emballages dessinés (des : 1), avec le nom chinois du set : salle3d/boites/cn-<produit>.webp.
// Les Gem Pack montrent leurs vrais sachets. L'appli le dit sur la fiche ; dès qu'une vraie photo est dans index.json, elle prend la place du dessin.
const dessin = (l, t, ra, rc) => l.filter(id => { const x = PAR.get(id); if (PHOTOS[id]) return garder([id], t).length; if (!x || !(x[5] || x[4])) return manque(id); p[id] = { f: 'cn-' + id, ra, rc, m: t === 'gcn' ? 'd' : 'b', pli: 0, t, des: 1 }; return true; });
const CHINE = [dessin([918517, 898585, 880331], 'gcn', .891, 0), dessin([866295, 845908, 821700], 'gcn', .891, 0), dessin([918521, 918518, 908934], 'dcn', .801, .41), dessin([889724, 885520, 873184], 'dcn', .801, .41), dessin([895487, 829958, 829956], 'dcn', 1.055, .41)];
// Trois boîtes mises en avant sur la table, un thème par jour (boutique.js choisit celui du jour ; les noms sont dans boutique-3d.js)
const sortie = LISTES.table, THEMES = [
  { nom: 'offrir', boites: garder([878504, 903955, 894473]) },
  { nom: 'nouveautes', boites: [sortie.find(x => x.type === 'etb'), sortie.find(x => x.type === 'display'), sortie.filter(x => x.type === 'etb')[1]].filter(Boolean).map(x => x.id) },
  { nom: 'evoli', boites: garder([895746, 675849, 606788]) },
  { nom: 'dracaufeu', boites: garder([862173, 725585, 745555]) },
  { nom: 'japon', boites: garder([895668, 570887, 564175], 'djp') },
  { nom: 'pikachu', boites: garder([605849, 496270, 526080]) },
  { nom: 'vintage', boites: garder([271824, 286492, 286576]) },
].filter(t => t.boites.length > 1);
writeFileSync(join(R, 'boutique3d/rayons.json'), JSON.stringify({ jour: JOUR, r: { ...Object.fromEntries(Object.entries(LISTES).map(([k, l]) => [k, l.map(x => x.id)])), japon: JAPON, chine: CHINE, themes: THEMES }, p }));
for (const t of THEMES) console.log(('jour ' + t.nom).padEnd(16), t.boites.map(i => PAR.get(i)[1]).join(' | '));
for (const [k, l] of Object.entries(LISTES)) console.log(k.padEnd(9), String(l.length).padStart(3), l.map(x => x.id).join(' '));
console.log(Object.keys(p).length, 'produits');
