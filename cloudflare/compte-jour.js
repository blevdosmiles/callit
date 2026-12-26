// Compteurs du jour de l'accueil (26/12/2026) : combien ont trouvé la question du jour, et le vote « Laquelle préfères-tu ? ».
//   GET  /api/jour?c=<clé>          → { a: 12, b: 58 }
//   POST /api/jour { c: <clé>, v: "a" | "b" } → le nouveau total
// Clé : q-2026-12-26-pkm-1x9k2f (question : a = juste, b = faux) ou v-… (vote : a = première carte, b = seconde) ; la fin désigne les
// deux cartes montrées. Rien sur la personne n'est gardé : un total par question, et la marque anonyme du jour de limites.js pour qu'un
// même réseau ne compte pas plus de 5 fois. Rangé dans limites/<jour>/, effacé tout seul après 2 jours (menage).
// Les copies de test (*.workers.dev) partagent le même stockage : elles comptent à part.

import { ajouter, lire, jour, marque } from './limites.js';

const CLE = /^[qv]-(\d{4}-\d{2}-\d{2})-[a-z]{2,6}-[a-z0-9]{4,8}$/, PAR_RESEAU = 5;
const json = (d, statut = 200, cache = 'no-store') => new Response(JSON.stringify(d), {
  status: statut,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
});

export function routeJour(request, env, url, trop) {
  if (url.pathname !== '/api/jour') return null;
  const nom = /\.workers\.dev$/.test(url.hostname) ? 'accueil-essai' : 'accueil';
  const total = async c => { const [a, b] = await Promise.all([lire(env, nom, c + '-a'), lire(env, nom, c + '-b')]); return { a, b }; };
  const valable = c => { const m = CLE.exec(c || ''); return !!m && m[1] === jour(); };
  if (request.method === 'GET') {
    const c = url.searchParams.get('c');
    return valable(c) ? total(c).then(t => json(t, 200, 'public, max-age=60')) : json({ erreur: 'clé' }, 400);
  }
  if (request.method !== 'POST') return json({ erreur: 'méthode' }, 405);
  return (async () => {
    if (await trop(env, request)) return json({ erreur: 'trop' }, 429);
    let d = null; try { d = JSON.parse((await request.text()).slice(0, 200)); } catch (e) { /* refusé juste après */ }
    if (!d || !valable(d.c) || (d.v !== 'a' && d.v !== 'b')) return json({ erreur: 'clé' }, 400);
    const n = await ajouter(env, nom + '-qui', d.c + '-' + await marque(request, d.c));
    if (n != null && n <= PAR_RESEAU) await ajouter(env, nom, d.c + '-' + d.v);
    return json(await total(d.c));
  })();
}
