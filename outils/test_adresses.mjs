// Adresses des écrans (adresses.js) : français dans le code, anglais dans la barre d'adresse, anciens liens acceptés. Sans navigateur.
//   node outils/test_adresses.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert';
const src = readFileSync(new URL('../adresses.js', import.meta.url), 'utf8');
function page(h) {
  const ecoute = {}, location = { h, get hash() { return this.h; }, set hash(x) { this.h = x[0] === '#' ? x : '#' + x; } };
  const history = { state: null, pushState(s, t, u) { location.h = '#' + String(u).split('#')[1]; }, replaceState(s, t, u) { location.h = '#' + String(u).split('#')[1]; } };
  const window = {}; runInNewContext(src, { window, location, history, addEventListener: (k, f) => { (ecoute[k] ||= []).push(f); }, setTimeout });
  return { ADR: window.ADR, location, history, change: x => { location.h = x; ecoute.hashchange.forEach(f => f()); } };
}
const COUPLES = [
  ['#/classeurs', '#/binders'], ['#/classeurs/nouveau', '#/binders/new'], ['#/classeurs/m1a/modifier', '#/binders/m1a/edit'],
  ['#/carte/en%3Abase4%3A4?img=fr', '#/card/en%3Abase4%3A4?img=fr'], ['#/recherche?t=scelles&q=carte%20texte', '#/search?t=sealed&q=carte%20texte'],
  ['#/reglages?compte=creer', '#/settings?account=create'], ['#/scanner?carte=en%3Acol1%3ASL7', '#/scanner?card=en%3Acol1%3ASL7'],
  ['#/illustrateur/nouveau', '#/illustrator/nouveau'], ['#/salles/p/12', '#/social/p/12'], ['#/sport/carte/x', '#/sport/card/x'],
  ['#/centrage?lien=abcde&face=recto', '#/centering?link=abcde&face=recto'], ['#/', '#/'], ['', ''], ['#/constructor', '#/constructor'], ['#/toString?valueOf=1', '#/toString?valueOf=1'], ['#access_token=x', '#access_token=x'],
];
for (const [f, e] of COUPLES) {
  const { ADR } = page('');
  assert.equal(ADR.en(f), e); assert.equal(ADR.fr(e), f); assert.equal(ADR.en(e), e); assert.equal(ADR.fr(f), f);
  for (const h of [f, e]) { const p = page(h); assert.equal(p.location.h, e, 'ouverture ' + h); assert.equal(p.ADR.hash, f); }
  if (f.startsWith('#/')) { const p = page('#/'); p.change(f); assert.equal(p.location.h, e); p.change('#/'); p.ADR.hash = f; assert.equal(p.location.h, e); p.history.replaceState(null, '', '/?l=fr' + f); assert.equal(p.location.h, e); }
}
assert.equal(page('').ADR.en('https://callitcards.com/?l=fr#/salles/p/3'), 'https://callitcards.com/?l=fr#/social/p/3');
// Un mot anglais ne sert qu'une fois et n'est pas déjà le nom d'un autre écran
const noms = [...src.match(/const ECRANS = \{([\s\S]*?)\n  \};/)[1].matchAll(/'?([\w-]+)'?: '([\w-]+)'/g)], en = noms.map(x => x[2]), fr = noms.map(x => x[1]);
assert.equal(new Set(en).size, en.length); assert.deepEqual(en.filter(x => fr.includes(x) || ['scan', 'scanner', 'collection', 'analyses', 'set', 'stats', 'messages', 'lives', 'live', 'quiz', 'guide', 'indices', 'style', 'sport', 'deck', 'decks'].includes(x)), []);
// L'appli ne lit plus l'adresse sans passer par ADR
const racine = new URL('../', import.meta.url), appli = [...readFileSync(new URL('index.html', racine), 'utf8').matchAll(/<script src="([^"?]+\.js)"/g)].map(m => m[1]).filter(f => !/^(vendor\/|adresses\.js|i18n\.js)/.test(f));
assert.deepEqual(appli.filter(f => /(?<![\w.])(window\.)?location\.hash\b/.test(readFileSync(new URL(f, racine), 'utf8'))), [], 'écrire ADR.hash au lieu de location.hash');
console.log('Adresses : ' + COUPLES.length + ' couples, ' + noms.length + ' écrans, ' + appli.length + ' fichiers lus, tout est bon.');
