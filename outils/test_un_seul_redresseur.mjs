// Une photo de carte se redresse avec un seul outil : CallItRedresse.carteDe ou aPlat (redresse.js). Ce contrôle refuse tout
// fichier de l'appli qui cherche les bords d'une carte dans son coin : l'amélioration d'un écran doit servir à tous.
// Exceptions voulues, avec leur raison :
const PERMIS = {
  'redresse.js': 'l’outil lui-même',
  'empreinte.js': 'caméra en direct (plusieurs lectures par seconde) et recherche du sens, appelée par l’outil',
  'photo-guidee.js': 'caméra en direct ; la photo prise passe ensuite par l’outil',
};
import { readdirSync, readFileSync } from 'node:fs';
const racine = new URL('../', import.meta.url), fichiers = [];
for (const d of ['', 'app/']) { let l = []; try { l = readdirSync(new URL(d, racine)); } catch { /* dossier absent */ } fichiers.push(...l.filter(f => f.endsWith('.js')).map(f => d + f)); }
let ko = 0;
for (const f of fichiers) {
  if (PERMIS[f]) continue;
  readFileSync(new URL(f, racine), 'utf8').split('\n').forEach((l, i) => { if (/\.(detectCorners|findCard|frameCover)\s*\(/.test(l)) { ko++; console.error(`${f}:${i + 1} cherche les bords sans l'outil commun (CallItRedresse.carteDe ou aPlat) : ${l.trim().slice(0, 120)}`); } });
}
console.log(ko ? `${ko} endroit(s) à corriger` : `OK : ${fichiers.length} fichiers, un seul outil pour redresser les photos`);
process.exit(ko ? 1 : 0);
