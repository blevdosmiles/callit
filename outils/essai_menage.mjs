// Ménage de la nuit (cloudflare/menage.js) : une fois par jour, la base puis les listes de cadeaux d'un an.
// Usage : node outils/essai_menage.mjs. Faux stockage en mémoire, faux Supabase : rien ne sort de la machine.
import { menageDeNuit } from '../cloudflare/menage.js';
let rates = 0; const t = (nom, ok, vu = '') => { if (!ok) rates++; console.log((ok ? '  ok  ' : 'RATÉ  ') + nom + (ok ? '' : '  → ' + JSON.stringify(vu))); };
const appels = []; let statut = 200;
globalThis.fetch = async (url, o = {}) => {
  if (new URL(url).pathname !== '/rest/v1/rpc/menage_donnees') throw new Error('demande inattendue ' + url);
  appels.push({ qui: o.headers.authorization, corps: JSON.parse(o.body) });
  return new Response(JSON.stringify({ messages: 2, lives: 1 }), { status: statut });
};
const T = Date.UTC(2027, 5, 10, 0, 23), H = 36e5, J = 24 * H, M = new Map();
const R2 = {
  async get(k) { return M.has(k) ? { json: async () => JSON.parse(M.get(k).v) } : null; },
  async put(k, v) { M.set(k, { v, d: T }); },
  async delete(l) { if ([].concat(l).length > 1000) throw new Error('trop de fichiers'); [].concat(l).forEach(k => M.delete(k)); },
  async list({ prefix, cursor, limit }) { const l = [...M.keys()].filter(k => k.startsWith(prefix)).sort(), i = +cursor || 0, n = Math.min(limit, 3); return { objects: l.slice(i, i + n).map(key => ({ key, uploaded: new Date(M.get(key).d) })), truncated: i + n < l.length, cursor: String(i + n) }; },
};
const env = { SUPABASE_SERVICE_KEY: 'cle-du-serveur', R2 }, met = (k, jours) => M.set(k, { v: '{}', d: T - jours * J });
met('listes/vieill.json', 366); met('listes/vieill-offres.json', 2); met('listes/recent.json', 364); met('listes/recent-offres.json', 400); met('listes/seule2-offres.json', 2); met('listes/seule3-offres.json', 0.5); met('analyses/abcd2.json', 900); met('comptes/x.json', 900);

t('sans la clé du serveur : ne fait rien', await menageDeNuit({ R2 }, T) === null && !appels.length);
statut = 503; t('la base ne répond pas : rien n’est noté', await menageDeNuit(env, T) === null && !M.has('alertes/menage.json') && appels.length === 1);
statut = 200; const r = await menageDeNuit(env, T + H);
t('réessayé une heure après, avec la clé du serveur', r && r.messages === 2 && appels.length === 2 && appels[1].qui === 'Bearer cle-du-serveur', r);
t('appli pas encore sortie : aucune date n’est envoyée', JSON.stringify(appels[1].corps) === '{"p_android":null,"p_ios":null}', appels[1].corps);
const reste = [...M.keys()].filter(k => k.startsWith('listes/')).sort().join();
t('la liste d’un an part avec ses réservations, les réservations seules aussi ; une liste tenue à jour garde les siennes', r.listes === 1 && reste === 'listes/recent-offres.json,listes/recent.json,listes/seule3-offres.json', reste);
t('rien d’autre ne part', M.has('analyses/abcd2.json') && M.has('comptes/x.json'));
t('une seule fois par jour', await menageDeNuit(env, T + 2 * H) === null && await menageDeNuit(env, T + 23 * H) === null && appels.length === 2);
await menageDeNuit(env, T + 24 * H, { android: '2027-05-01', ios: null });
t('le lendemain : de nouveau, avec la date de sortie', appels.length === 3 && appels[2].corps.p_android === '2027-05-01' && appels[2].corps.p_ios === null, appels[2]);
M.delete('listes/recent.json'); for (let i = 0; i < 1200; i++) met('listes/z' + i + '.json', 500);
t('beaucoup de listes : effacées par paquets', (await menageDeNuit(env, T + 48 * H)).listes === 1200 && ![...M.keys()].some(k => k.startsWith('listes/z')));
console.log(rates ? rates + ' raté(s)' : 'Tout est bon.'); process.exit(rates ? 1 : 0);
