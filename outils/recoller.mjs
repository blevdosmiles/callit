// Recolle les fichiers de app/ et app.js en un seul app.js, pour la mise en ligne : le site et les applis des stores
// ne téléchargent qu'un fichier, comme avant le rangement par sujet. Seulement sur la copie de la mise en ligne,
// jamais dans le dépôt : lancé par cloudflare.yml et cloudflare-test.yml, avant outils/rendre_illisible.sh.
// L'ordre est celui des balises d'index.html. Au moindre doute, tout s'arrête et l'ancien site reste en ligne.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Script } from 'node:vm';

if (!process.env.CI) throw new Error('À lancer seulement sur la copie de la mise en ligne : app/ y est effacé');
const html = readFileSync('index.html', 'utf8');
const balises = [...html.matchAll(/<script src="app\/([\w-]+)\.js" defer><\/script>\n/g)], noms = balises.map(b => b[1]);
const bloc = balises.map(b => b[0]).join(''), fin = '<script src="app.js" defer></script>';
if (!noms.length || !html.includes(bloc + fin)) throw new Error('index.html : les fichiers de app/ doivent se suivre, app.js juste après');
const oublies = readdirSync('app').filter(f => !noms.includes(f.replace(/\.js$/, '')));
if (oublies.length || new Set(noms).size !== noms.length) throw new Error('app/ et index.html ne disent pas la même chose : ' + oublies.join(', '));
const lire = f => { const t = readFileSync(f, 'utf8'); if (!t.includes("\n'use strict';\n")) throw new Error(f + " : il manque la ligne 'use strict';"); return t; };
const tout = "'use strict';\n" + [...noms.map(n => 'app/' + n + '.js'), 'app.js'].map(f => lire(f).replace("\n'use strict';\n", '\n')).join('\n');
new Script(tout, { filename: 'app.js' }); // deux fichiers qui déclarent le même nom, ou une faute de frappe : arrêt ici
writeFileSync('app.js', tout);
writeFileSync('index.html', html.replace(bloc + fin, fin));
rmSync('app', { recursive: true });
console.log(`${noms.length + 1} fichiers recollés dans app.js`);
