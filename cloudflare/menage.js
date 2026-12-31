// Ménage de la nuit (31/12/2026) : ce que la page de confidentialité (outils/confidentialite/) promet d'effacer au bout d'un temps.
//   - dans la base, par public.menage_donnees (outils/supabase/menage.sql) : messages, scans, avis et gros plans envoyés depuis un an,
//     lives passés depuis 30 jours, adresses des testeurs 30 jours après la sortie publique de l'appli ;
//   - dans R2 : les listes de cadeaux sans mise à jour depuis un an (listes.js ne les effaçait que si quelqu'un rouvrait le lien).
// Une fois par jour, au premier passage horaire du Worker. La base ne répond pas : réessayé une heure après.
// Mémoire : R2, alertes/menage.json, avec le nombre de lignes parties au dernier passage.
import { jour } from './limites.js';

// LE JOUR DE LA SORTIE PUBLIQUE de l'appli dans un magasin, écrire ici sa date ('2027-03-01'). Tant que c'est vide, les adresses restent.
const SORTIE = { android: null, ios: null };

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co', ETAT = 'alertes/menage.json';
const LISTES = 'listes/', OFFRES = '-offres.json', JOUR = 864e5, AN = 365 * JOUR;

// Une liste : <code>.json, réécrit à chaque mise à jour, et <code>-offres.json (cadeaux réservés), qui part avec elle.
// Des réservations restées seules (écrites pendant que le propriétaire effaçait sa liste) partent le lendemain.
async function menageListes(env, t) {
  const listes = new Map(), offres = new Map(); let cursor;
  do {
    const l = await env.R2.list({ prefix: LISTES, cursor, limit: 1000 });
    for (const o of l.objects) (o.key.endsWith(OFFRES) ? offres : listes).set(o.key.slice(LISTES.length, -(o.key.endsWith(OFFRES) ? OFFRES : '.json').length), +new Date(o.uploaded));
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  const vieilles = [...listes].filter(([, d]) => d < t - AN).map(([c]) => c), seules = [...offres].filter(([c, d]) => !listes.has(c) && d < t - JOUR).map(([c]) => c);
  const cles = [...vieilles.flatMap(c => [LISTES + c + '.json', LISTES + c + OFFRES]), ...seules.map(c => LISTES + c + OFFRES)];
  for (let i = 0; i < cles.length; i += 1000) await env.R2.delete(cles.slice(i, i + 1000));
  return vieilles.length;
}

export async function menageDeNuit(env, t = Date.now(), sortie = SORTIE) {
  if (!env.SUPABASE_SERVICE_KEY) return null;
  const o = await env.R2.get(ETAT), etat = (o && await o.json().catch(() => null)) || {};
  if (etat.jour === jour(t)) return null;
  const r = await fetch(SUPA + '/rest/v1/rpc/menage_donnees', { method: 'POST', body: JSON.stringify({ p_android: sortie.android, p_ios: sortie.ios }),
    headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'content-type': 'application/json' } });
  if (!r.ok) { console.log('ménage : base', r.status); return null; }
  const partis = { ...await r.json(), listes: await menageListes(env, t) };
  await env.R2.put(ETAT, JSON.stringify({ jour: jour(t), partis }), { httpMetadata: { contentType: 'application/json' } });
  return partis;
}
