// Contrôle de l'identité sur les lignes de style AJOUTÉES (l'existant n'est jamais signalé) :
//   node outils/identite/controle.mjs [base]     base = origin/main par défaut ; compte aussi ce qui n'est pas encore enregistré
//   CIBLE=HEAD node outils/identite/controle.mjs HEAD^1     seulement entre deux commits (GitHub, identite.yml)
// « refus » : toujours une erreur, sortie 1. « à voir » : à justifier ou à corriger, sans bloquer.
// Une exception voulue se dit sur la même ligne : /* identité : la raison */
import { execFileSync } from 'node:child_process';
import { TEXTES, ARRONDIS, ECARTS, POLICES, NEON } from './regles.mjs';
const base = process.argv[2] || 'origin/main', cible = process.env.CIBLE;
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const depart = cible ? base : git('merge-base', base, 'HEAD').trim();
const diff = git('diff', '-U0', '--no-color', depart, ...(cible ? [cible] : []), '--', '*.css', 'cloudflare/*.js', ':!vendor', ':!mobile');
// Un fichier de style tout neuf, pas encore ajouté à git, compte aussi
const neufs = cible ? [] : git('ls-files', '--others', '--exclude-standard', '--', '*.css').split('\n').filter(Boolean);
const lignes = []; let f = '', n = 0;
for (const l of diff.split('\n')) {
  if (l.startsWith('+++ ')) f = l.slice(6);
  else if (l.startsWith('@@')) n = +l.match(/\+(\d+)/)[1];
  else if (l.startsWith('+')) lignes.push([f, n++, l.slice(1)]);
}
const { readFileSync } = await import('node:fs');
for (const x of neufs) readFileSync(x, 'utf8').split('\n').forEach((l, i) => lignes.push([x, i + 1, l]));
const px = v => [...v.replace(/(calc|max|min|clamp|env|var)\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/(?<![\w.#-])(\d*\.?\d+)px/g)].map(m => +m[1]);
const sorties = [];
for (const [fic, num, brute] of lignes) {
  if (/identité\s*:/.test(brute)) continue;
  const l = brute.replace(/\/\*.*?\*\//g, ''), dit = (niveau, quoi) => sorties.push([niveau, fic, num, quoi]), css = fic.endsWith('.css');
  const decl = [...l.matchAll(/(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+)/g)].map(m => [m[1], m[2].trim()]);
  for (const [p, v] of decl) {
    if (p === 'font-family' || (p === 'font' && /px|em/.test(v))) {
      const fam = p === 'font' ? (v.match(/(?:px|em|%)(?:\/[\d.]+(?:px)?)?\s+(.+)$/) || [])[1] : v;
      const un = fam && fam.split(',')[0].replace(/["'\\!]|important/g, '').trim();
      if (un && !/^(var\(--(serif|sans)|inherit|\$)/.test(un) && ![...POLICES, ...NEON].includes(un)) dit('refus', `police « ${un} » : Fraunces (titres, var(--serif)) ou Geist (le reste)`);
    }
    if (p === 'text-transform' && /uppercase/.test(v)) dit('refus', 'texte tout en majuscules');
    if (p === 'transition' && /^all\b|,\s*all\b/.test(v)) dit('refus', '« transition: all » : nommer transform, opacity ou la couleur');
    if (p === 'transition' && /(^|,)\s*(width|height|top|left|right|bottom|margin|padding)\b/.test(v)) dit('à voir', `animation de « ${v.match(/(width|height|top|left|right|bottom|margin|padding)/)[1]} » : elle saccade, prendre transform`);
    if (!css) continue;
    if (p === 'font-size') for (const t of px(v)) if (![...TEXTES, 16].includes(t)) dit('à voir', `texte de ${t} px : ${TEXTES.join(', ')}`);
    if (p === 'border-radius') for (const r of px(v)) if (r > 4 && r < 99 && !ARRONDIS.includes(r)) dit('à voir', `arrondi de ${r} px : 12 (champ), 18 (bloc) ou pilule (bouton)`);
    if (/^(margin|padding|gap|row-gap|column-gap)(-|$)/.test(p)) for (const e of px(v)) if (!ECARTS.includes(e) && e < 60) dit('à voir', `écart de ${e} px : 4, 8, 12, 16, 24, 32`);
  }
  if (css && /:active/.test(l) && /scale\(\s*0?\.\d/.test(l)) dit('refus', 'bouton qui rétrécit sous le doigt');
}
const vus = new Set(), net = sorties.filter(s => { const k = s.join('|'); return !vus.has(k) && vus.add(k); }), ko = net.filter(s => s[0] === 'refus').length;
for (const [niveau, fic, num, quoi] of net) console.log(process.env.GITHUB_ACTIONS ? `::${niveau === 'refus' ? 'error' : 'warning'} file=${fic},line=${num}::${quoi}` : `${niveau.padEnd(6)} ${fic}:${num}  ${quoi}`);
console.log(net.length ? `${ko} refus, ${net.length - ko} à voir (règles : outils/identite/IDENTITE.md)` : `OK : ${lignes.length} lignes de style ajoutées, toutes dans l'identité`);
process.exit(ko ? 1 : 0);
