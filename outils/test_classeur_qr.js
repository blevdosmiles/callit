// Le QR code d'un classeur se relit exactement, et un code coupé ou abîmé est refusé. node outils/test_classeur_qr.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const racine = path.join(__dirname, '..'), Q = require(path.join(racine, 'classeur-qr.js'));
const lis = f => JSON.parse(fs.readFileSync(path.join(racine, f)));
let n = 0;
for (const [jeu, f] of [['pkm', 'data/cards.json'], ...['ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg', 'mtg'].map(g => [g, `data/jeux/${g}.json`])]) {
  const d = lis(f), cles = d.cards.map(c => `${jeu === 'pkm' ? d.sets[c.s].reg : jeu}:${d.sets[c.s].id}:${c.num}`);
  for (let i = 0; i < cles.length; i += 40) { // toutes les cartes de la base, par paquets
    const cartes = cles.slice(i, i + 40).map((k, j) => ({ k, l: ['fr', 'en', 'ja'][j % 3], e: j % 9 ? 'NM' : 'EX', rev: j % 11 === 0, g: '', n: '', q: j % 13 ? 1 : 3 }));
    cartes[0].e = ''; cartes[0].g = 'AP Grading'; cartes[0].n = '9.5';
    const t = Q.ecrire({ nom: 'Été « 30 ans » 🎴', couleur: 3, jeu, cartes }), r = Q.lire(t);
    assert.ok(JSON.stringify(r) === JSON.stringify({ jeu, couleur: 3, nom: 'Été « 30 ans » 🎴', cartes }), 'relecture différente : ' + jeu + ' ' + cartes[0].k); n += cartes.length;
    if (i % 4000 === 0) { assert.equal(Q.lire(t.slice(0, -10)), null); assert.equal(Q.lire(t.slice(0, 50) + ((+t[50] + 1) % 10) + t.slice(51)), null); }
  }
}
for (const x of ['', 'abc', '0'.repeat(40), '9'.repeat(40), undefined]) assert.equal(Q.lire(x), null);
console.log(n + ' cartes écrites et relues, codes abîmés refusés');
