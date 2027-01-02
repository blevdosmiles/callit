// La mise en ligne (cloudflare.yml) laisse passer devant elle « Numéro de version du site » (version.yml) pour certains fichiers.
// Les deux listes doivent être les mêmes : un fichier ignoré par l'une et absent de l'autre ne serait jamais mis en ligne.
// Usage : node outils/test_mise_en_ligne.mjs
import { readFileSync } from 'node:fs';

function chemins(fichier, cle) {
  const lignes = readFileSync(new URL('../.github/workflows/' + fichier, import.meta.url), 'utf8').split('\n');
  const debut = lignes.findIndex(l => l.trim() === cle + ':');
  if (debut < 0) throw new Error(`${fichier} : « ${cle}: » introuvable`);
  const liste = [];
  for (const l of lignes.slice(debut + 1)) {
    const m = l.match(/^\s+- '?([^'\s]+)'?\s*$/);
    if (!m) break;
    liste.push(m[1]);
  }
  return liste.sort();
}

const version = chemins('version.yml', 'paths'), ignores = chemins('cloudflare.yml', 'paths-ignore');
if (!version.length || version.join() !== ignores.join()) {
  console.error('Listes différentes :\n version.yml    ' + version.join(' ') + '\n cloudflare.yml ' + ignores.join(' '));
  process.exit(1);
}
console.log(`Mise en ligne : mêmes ${version.length} chemins dans version.yml et cloudflare.yml`);
