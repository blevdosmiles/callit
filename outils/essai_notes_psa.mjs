// Prix par note PSA (cloudflare/ebay.js) : node outils/essai_notes_psa.mjs
import assert from 'node:assert';
import { noteTitre, prixParNote, REVERSE } from '../cloudflare/ebay.js';
for (const [t, num, attendu] of [
  ['Rayquaza Gold Star 107/107 PSA 3', '107/107', 3], ['PSA10 Lugia 9/111', '9/111', 10], ['PSA 1 Lugia 9/111', '9/111', 1],
  ['PSA 8.5 Lugia', '9/111', null], ['CGC 9 = PSA 9', null, null], ['PSA 9 vs PSA 10', null, null], ['Lugia 10/111 PSA 9', '9/111', null], ['Lot PSA 9', null, null],
]) assert.strictEqual(noteTitre(t, num), attendu, t);
const l = o => Object.entries(o).flatMap(([note, v]) => v.map(prix => ({ note: +note, prix, url: '' })));
// La PSA 10 rêvée (199 999) est écartée, les petites notes sont gardées
assert.deepStrictEqual(Object.keys(prixParNote(l({ 2: [515], 7: [700, 795, 800], 8: [1450, 1500, 1600], 9: [3399], 10: [199999] }))), ['2', '7', '8', '9']);
// Une note plus haute bien moins chère que celle du dessous n'est pas la même carte
assert.deepStrictEqual(Object.keys(prixParNote(l({ 3: [9000, 9500], 4: [4000], 5: [12000] }))), ['3', '5']);
// La reverse se vend à un autre prix : reconnue au mot du vendeur, ailleurs que dans « reserve » ou « Revavroom »
for (const [t, attendu] of [['Gengar 11/110 Reverse Holo PSA 4', true], ['Gengar LC Rev Holo PSA 4', true], ['Gengar 11/110 RH PSA 4', true], ['Gengar 11/110 Holo PSA 4', false], ['Revavroom 142 no reserve PSA 9', false]]) assert.strictEqual(REVERSE.test(t), attendu, t);
console.log('Prix par note PSA : OK');
