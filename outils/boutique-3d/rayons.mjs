// Choisit ce qui est posé dans les rayons de la Boutique CallIt! : les produits scellés les plus récents qui ont une photo et une
// cote, un par extension, puis les anciens en vitrine. Écrit boutique3d/rayons.json. À relancer quand une extension sort :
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
const NON = /\bcase\b|costco|sam's club|us version|\bpallet\b|\bset of\b|\blot\b|promos?\b|\bempty\b|\bdisplay \(|half booster|enhanced|\bjumbo\b|bundle display/i;
const base = T.preparer(db.sets.filter(x => x.reg === 'en'), T.especes(db.cards));
const noms = db.sets.filter(s => s.reg === 'en' && !s.x && s.name && s.name.en && s.name.en.length > 3 && !/promo/i.test(s.name.en)).map(s => [s.name.en.toLowerCase(), s]).sort((a, b) => b[0].length - a[0].length);
function extension(nom) { // la même règle que sealSet() dans app.js
  const n = ' ' + nom.toLowerCase().replace(/[’']/g, "'") + ' '; if (/^ 151\b/.test(n)) return db.sets.find(s => s.id === 'sv03.5');
  const f = t => noms.find(([k]) => { const i = t.indexOf(k); return i === 1 && !/[a-z0-9]/.test(t[i + k.length]); }), m = f(n) || f(n.replace(/^ (ex|pokémon tcg|pokémon|pokemon) /, ' ')); return m ? m[1] : null;
}
// Photos à ne pas montrer (boîte mal redressée, fond blanc resté autour, photo d'un autre produit), vues à l'œil le 23/12/2026
const RATEES = new Set([366886, 784963, 761221, 776329, 798924, 745565, 666176, 672334, 784540, 523010, 570907, 670732, 412289, 895553, 895557, 895558, 895747, 867792, 850128, 849758, 849775, 848361, 838384, 841988, 894469, 894470, 894472, 895745, 895746, 804347, 670809, 903947, 271931, 271890, 271918, 286493, 286501, 286500, 286499, 286498, 286567, 286573, 286572, 286511, 286510, 286508, 286568]);
// Photos où le côté est en fait la suite de la face avant : la photo entière est la face avant
const ENTIERES = new Set([864106, 864107, 864108, 864109, 853904, 848362, 838385, 873312]);
// En dessous, la cote d'un produit rare n'est pas crédible (une vente isolée à quelques euros)
const PLANCHER = { booster: 2, display: 60, etb: 25, bundle: 15, upc: 60, coffret: 10, tin: 10, deck: 30, blister: 4, bb: 10 };
const tous = [];
for (const [id, name, c, added, low, trend, , , asie] of S.items) {
  const f = PHOTOS[id], prix = trend || low; if (!f || f[3] === 't' || asie || ASIE.test(name) || NON.test(name) || RATEES.has(id)) continue;
  const st = extension(name), e = T.exigences({ id, name, cat: S.cats[c].replace('Pokémon ', '') }, st && st.id, base); if (!e || !(prix >= (PLANCHER[e.type] || 5))) continue;
  const date = st ? st.date : added > '2008' ? added : ''; if (!date || date > JOUR || !low && date > '2003') continue; // sans aucune offre, la cote d'un produit récent n'est qu'une vente isolée
  let [, ra, rc, mode, pli] = f; if (ENTIERES.has(id)) { ra += rc; rc = 0; } else if (mode === 'b' && rc > .52 * ra) continue; // côté trop large : photo mal coupée
  tous.push({ id, name, type: e.type, pc: !!e.pc, st, date, prix, f: f[0], ra: Math.round(ra * 1000) / 1000, rc, mode, pli: pli || 0 });
}
tous.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : a.id - b.id);
const unParExt = l => { const vu = new Set(); return l.filter(x => vu.has(x.st.id) ? false : vu.add(x.st.id)); };
const de = (...t) => tous.filter(x => t.includes(x.type)), ext = x => x.st, recent = x => x.date >= '2016';
const nouveau = de('display').find(ext).st.id;
// tins vues de face et coffrets : seulement ceux dont la face est entière ; les plus récents d'abord, sans remplir un rayon d'une même série
const varier = (l, n) => { const vu = {}; return l.filter(x => { const k = x.name.split(':')[0].replace(/^(Mega|Tera) /, ''); return (vu[k] = (vu[k] || 0) + 1) <= n; }); };
const large = x => x.ra > 1;
const LISTES = {
  table: tous.filter(x => x.st && x.st.id === nouveau && !(x.type === 'booster' && x.mode !== 'p')),
  displays: unParExt(de('display').filter(ext)).filter(recent).slice(0, 30),
  bundles: unParExt(de('bundle').filter(ext)).slice(0, 12),
  etb: de('etb').filter(x => x.st && recent(x) && !x.pc).slice(0, 34),
  tins: varier(de('tin').filter(x => recent(x) && !large(x)), 2).slice(0, 8),
  upc: de('upc').filter(x => x.mode !== 'd' || !x.pli).slice(0, 8),
  coffrets: varier(de('coffret').filter(x => recent(x) && x.mode === 'b' && x.ra > .85), 1).slice(0, 12),
  tins2: varier(de('tin').filter(x => recent(x) && large(x)), 2).slice(0, 6),
  boosters: unParExt(de('booster').filter(ext)).slice(0, 84),
  vitrine: de('display').filter(x => x.date < '2003' && x.prix > 1000).reverse(),
  anciens: unParExt(de('booster').filter(x => x.st && x.date < '2003-06')).reverse(),
  decks: de('deck').filter(x => x.date < '2003' && /theme deck/i.test(x.name)).reverse(),
};
// sous la table des nouveautés : les autres sorties de l'année, prises dans les rayons (aucune photo de plus à charger)
{ const an = new Date(Date.parse(JOUR) - 366 * 864e5).toISOString().slice(0, 10), de1an = l => l.filter(x => x.date >= an && (x.st || {}).id !== nouveau), L = LISTES;
  const tins = varier(de1an(L.tins), 2), petits = de1an(L.bundles); L.ilot = tins.slice(0, 4).flatMap((t, i) => [t, petits[i]].filter(Boolean)); L.ilot2 = [...de1an(L.upc), ...de1an(L.coffrets)]; }
const p = {}; for (const l of Object.values(LISTES)) for (const x of l) p[x.id] ||= { f: x.f, ra: x.ra, rc: x.rc, m: x.mode, pli: x.pli, t: x.type };
writeFileSync(join(R, 'boutique3d/rayons.json'), JSON.stringify({ jour: JOUR, r: Object.fromEntries(Object.entries(LISTES).map(([k, l]) => [k, l.map(x => x.id)])), p }));
for (const [k, l] of Object.entries(LISTES)) console.log(k.padEnd(9), String(l.length).padStart(3), l.map(x => x.id).join(' '));
console.log(Object.keys(p).length, 'produits');
