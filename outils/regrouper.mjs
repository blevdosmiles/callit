// Regroupe les feuilles de style et les scripts de l'appli en quelques fichiers, pour ouvrir plus vite (29/12/2026).
// Fait seulement sur la copie de la mise en ligne, après rendre_illisible.sh, jamais enregistré dans le dépôt : on continue
// d'écrire dans styles.css, app.js, quiz.js… comme avant, et d'ajouter un fichier par une ligne dans index.html.
// - Même ordre que dans index.html. Chaque script garde son propre espace : une erreur dans l'un n'arrête pas les suivants.
// - Un script qui partage ses noms avec les autres (app.js, i18n.js) reste un fichier à part.
// - Les fichiers d'origine restent en ligne. index-appli.html garde la liste complète : c'est elle que lisent les applis des
//   stores (mobile/natif/chargeur.js, qui cherche app.js et a sa copie de secours fichier par fichier), voir cloudflare/worker.js.
// Rien n'est écrit avant la fin : en cas d'erreur, le site part avec ses fichiers séparés.
// Usage : node outils/regrouper.mjs [dossier du site]
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const site = resolve(process.argv[2] || '.'), lire = f => readFileSync(join(site, f), 'utf8');
const outils = mkdtempSync(join(tmpdir(), 'regrouper-'));
execFileSync('npm', ['i', '--silent', '--no-audit', '--no-fund', '--prefix', outils, 'esbuild@0.28.2', 'acorn@8.15.0'], { stdio: 'inherit' });
const besoin = createRequire(join(outils, 'x.js')), esbuild = besoin('esbuild'), acorn = besoin('acorn');
const sortie = new Map();
const html = lire('index.html');
if (/paquet-/.test(html)) throw new Error('index.html est déjà regroupé');
const local = '(?!https?:|\\/|vendor\\/)([^"?]+';

// Feuilles de style : une seule, sans commentaires ni espaces. Une accolade oubliée à la fin de l'une est
// refermée (comme le fait le navigateur, fichier par fichier) et signalée, elle ne mange pas la suivante.
const reC = new RegExp(`<link rel="stylesheet" href="${local}\\.css)">\\n?`, 'g');
const feuilles = [...html.matchAll(reC)].map(m => m[1]);
if (feuilles.length < 2) throw new Error('index.html : feuilles de style introuvables');
const css = feuilles.map(f => {
  const src = lire(f);
  if (/@import|@charset|@namespace/.test(src)) throw new Error(f + ' : @import, @charset et @namespace ne se regroupent pas');
  const r = esbuild.transformSync(src, { loader: 'css', minifyWhitespace: true, legalComments: 'none', charset: 'utf8', logLevel: 'silent' });
  for (const w of r.warnings) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}${f}:${w.location && w.location.line} : ${w.text}`);
  return r.code.trim();
}).join('\n');
sortie.set('paquet-styles.css', css);
let n = 0, page = html.replace(reC, () => n++ ? '' : '<link rel="stylesheet" href="paquet-styles.css">\n');

// Scripts : ceux qui se suivent et ne déclarent rien pour les autres vont dans le même fichier.
function partage(code, f) {
  const nom = { VariableDeclaration: 1, FunctionDeclaration: 1, ClassDeclaration: 1 };
  let oui = false;
  const voir = x => { // une « var » dans un bloc est visible partout, un « const » non
    if (!x || typeof x !== 'object' || oui) return;
    if (Array.isArray(x)) return x.forEach(voir);
    if (/Function/.test(x.type || '') || x.type === 'ClassBody') return;
    if (x.type === 'VariableDeclaration' && x.kind === 'var') { oui = true; return; }
    for (const k in x) if (k !== 'type') voir(x[k]);
  };
  const arbre = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
  if (arbre.body.some(x => nom[x.type])) return true;
  voir(arbre.body);
  return oui;
}
const emballe = code => `try{(function(){${code}\n}).call(window)}catch(e){setTimeout(()=>{throw e})}`;
const reS = new RegExp(`<script src="${local}\\.js)"( defer)?></script>\\n?`, 'g');
const scripts = [...html.matchAll(reS)].map(m => ({ f: m[1], defer: !!m[2], code: lire(m[1]) }));
if (!scripts.some(s => s.f === 'app.js')) throw new Error('index.html : app.js introuvable');
const place = new Map(); // script → balise qui le remplace ('' : déjà dans le paquet d'avant)
let paquet = null, np = 0;
for (const s of scripts) {
  if (partage(s.code, s.f)) { paquet = null; place.set(s.f, null); continue; }
  if (!paquet || paquet.defer !== s.defer) {
    paquet = { nom: `paquet-${++np}.js`, defer: s.defer };
    sortie.set(paquet.nom, ''); place.set(s.f, `<script src="${paquet.nom}"${s.defer ? ' defer' : ''}></script>\n`);
  } else place.set(s.f, '');
  sortie.set(paquet.nom, sortie.get(paquet.nom) + emballe(s.code) + '\n');
}
page = page.replace(reS, (balise, f) => place.get(f) ?? balise);
for (const [f, code] of sortie) if (f.endsWith('.js')) acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' });
sortie.set('index-appli.html', html);
sortie.set('index.html', page);
for (const [f, code] of sortie) writeFileSync(join(site, f), code);
console.log(`${feuilles.length} feuilles de style → 1, ${scripts.length} scripts → ${(page.match(reS) || []).length} : ${[...sortie.keys()].join(', ')}`);
