// Écrit la scène dans un fichier texte simple, lu par cuire.cpp
import { writeFileSync } from 'node:fs';
import { BOITES, LUMIERES, MATIERES, MESURES, W, D, H, ZE, faces } from '../src/scene.js';
const noms = Object.keys(MATIERES), L = [];
L.push(`salle ${W} ${D} ${H} ${ZE}`, `matieres ${noms.length}`, ...noms.map(n => MATIERES[n].join(' ')));
// matière des 6 parois, dans l'ordre -x +x -y +y -z +z
L.push('parois ' + ['mur', 'mur', 'sol', 'plafond', 'mur', 'mur'].map(n => noms.indexOf(n)).join(' '));
L.push(`boites ${BOITES.length}`, ...BOITES.map(b => [noms.indexOf(b.m), ...b.a, ...b.b].join(' ')));
L.push(`lumieres ${LUMIERES.length}`, ...LUMIERES.map(l => {
  if (l.t === 'bande') return ['0', ...l.c, ...l.u, ...l.v, ...l.n, ...l.l, l.deux, 0, 0].join(' ');
  const d = l.cible.map((x, i) => x - l.p[i]), n = Math.hypot(...d);
  return ['1', ...l.p, l.r, 0, 0, 0, 0, 0, ...d.map(x => x / n), ...l.l, 0, Math.cos(l.dedans), Math.cos(l.dehors)].join(' ');
}));
const R = [...faces(), ...MESURES];
L.push(`faces ${R.length}`, ...R.map(f => [...f.o, ...f.u, ...f.v, ...f.n, f.nu, f.nv].join(' ')));
L.push(`mesures ${MESURES.length}`);
writeFileSync(process.argv[2], L.join('\n') + '\n');
const t = faces().reduce((s, f) => s + (f.nu + 4) * (f.nv + 4), 0);
console.log(faces().length, 'faces,', t, 'points,', MESURES.length, 'mesures');
