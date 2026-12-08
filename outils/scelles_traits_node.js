// CallIt! · appelé par outils/scelles_traits.py : calcule les points de chaque face avec scelles-traits.js (le code de l'appli)
// node outils/scelles_traits_node.js <dossier des .g> <points par face> <fichier .bin>
const fs = require('fs'), path = require('path');
const T = require(path.join(__dirname, '..', 'scelles-traits.js'));
const [dir, pts, sortie] = process.argv.slice(2);
const noms = fs.readFileSync(path.join(dir, 'liste.txt'), 'utf8').split('\n').filter(Boolean);
const debut = new Uint32Array(noms.length + 1), morceaux = [];
let N = 0;
noms.forEach((n, i) => {
  const b = fs.readFileSync(path.join(dir, n + '.g')), W = b.readUInt32LE(0), H = b.readUInt32LE(4);
  const t = T.traits(new Uint8Array(b.buffer, b.byteOffset + 8, W * H), W, H, +pts);
  debut[i] = N; N += t.n; morceaux.push(Buffer.from(t.d.buffer, t.d.byteOffset, t.n * 32));
});
debut[noms.length] = N;
const tete = new Uint32Array([noms.length, N]);
fs.writeFileSync(sortie, Buffer.concat([Buffer.from(tete.buffer), Buffer.from(debut.buffer), ...morceaux]));
console.log(sortie, noms.length, 'faces', N, 'points', (fs.statSync(sortie).size / 1e6).toFixed(1), 'Mo');
