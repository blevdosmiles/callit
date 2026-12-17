// Essai local des notifications du serveur du site (cloudflare/rappels.js, cloudflare/lives.js) et de la règle
// « téléphone à retirer » de la fonction notifier. Supabase est remplacé par un faux : aucune demande ne sort.
// Usage : node outils/essai_notifications.mjs
import { readFileSync } from 'node:fs';
import { envoyerRappels, annoncerSorties, lireTout, texteRappel } from '../cloudflare/rappels.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const uid = i => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
let tables = {}, appels = [], rangementOk = true;
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const u = new URL(url), methode = o.method || 'GET';
  appels.push({ url, methode, corps: o.body ? JSON.parse(o.body) : null });
  if (url.length > 8000) return J({ message: 'URI too long' }, 414); // comme la vraie passerelle
  if (u.pathname === '/functions/v1/notifier') return J({ envoyees: 1 });
  const table = u.pathname.replace('/rest/v1/', '');
  if (methode === 'GET') {
    let l = tables[table] || [];
    const dans = u.searchParams.get('user_id'); if (dans && dans.startsWith('in.(')) { const s = new Set(dans.slice(4, -1).split(',')); l = l.filter(x => s.has(x.user_id)); }
    const debut = +(u.searchParams.get('offset') || 0), limite = Math.min(1000, +(u.searchParams.get('limit') || 1000)); // 1 000 lignes au plus, comme Supabase
    return J(l.slice(debut, debut + limite));
  }
  if (methode === 'POST' && table === 'sorties_annoncees') { if (!rangementOk) return J({ message: 'refus' }, 500); tables.sorties_annoncees.push(...JSON.parse(o.body)); return new Response(null, { status: 201 }); }
  return new Response(null, { status: 204 });
};
const bilan = [];
const v = (nom, bon, detail) => { bilan.push(!!bon); console.log((bon ? 'OK    ' : 'ÉCHEC ') + nom + (bon || detail === undefined ? '' : '\n        obtenu : ' + JSON.stringify(detail))); };
const env = { SUPABASE_SERVICE_KEY: 'cle-d-essai', ASSETS: { fetch: async () => J({ sorties: tables.__sorties }) } };
const notifs = () => appels.filter(a => a.url.endsWith('/functions/v1/notifier'));

console.log('— Lecture page par page —');
tables = { appareils: Array.from({ length: 2350 }, (_, i) => ({ user_id: uid(i), langue: 'fr' })) };
v('2 350 lignes lues en entier (3 demandes)', (await lireTout(env, '/rest/v1/appareils?select=user_id')).length === 2350 && appels.length === 3, appels.length);

console.log('— Rappel de la veille d’une sortie —');
v('texte dans les 5 langues, anglais sinon', texteRappel('X', 'de').titre === 'Morgen: X' && texteRappel('X', 'it').titre === 'Domani: X' && texteRappel('X', 'es').titre === 'Mañana: X' && texteRappel('X', 'ja').titre === 'Tomorrow: X' && texteRappel('X').titre === 'Demain : X');
const langues = ['fr', 'de', 'it', 'pt'];
tables = { rappels_sorties: Array.from({ length: 1300 }, (_, i) => ({ user_id: uid(i), sortie: 'me03', nom: 'Poings Fluides' })),
  appareils: Array.from({ length: 1300 }, (_, i) => ({ user_id: uid(i), langue: langues[i % 4] })) };
appels = [];
const n = await envoyerRappels(env, new Date('2026-12-17T17:30:00Z'), true);
const titres = [...new Set(notifs().map(a => a.corps.titre))].sort();
v('1 300 demandes de rappel : toutes traitées (au-delà des 1 000 lignes d’une page)', n === 1300, n);
v('chaque membre reçoit sa langue (fr, de, it ; portugais → anglais)', JSON.stringify(titres) === JSON.stringify(['Demain : Poings Fluides', 'Domani: Poings Fluides', 'Morgen: Poings Fluides', 'Tomorrow: Poings Fluides']), titres);
v('aucune adresse trop longue, paquets de 100 comptes au plus', appels.every(a => a.url.length < 8000) && notifs().every(a => a.corps.comptes.length <= 100), Math.max(...appels.map(a => a.url.length)));
v('chaque paquet envoyé est coché', appels.filter(a => a.methode === 'PATCH').length === notifs().length);

console.log('— Annonce d’une nouvelle sortie —');
const sortie = id => ({ id, d: '2027-02-06', n: { fr: 'Poings Fluides', en: 'Fluid Fists' } });
tables = { sorties_annoncees: [{ id: 'ancienne' }], appareils: [{ user_id: uid(1), langue: 'fr' }, { user_id: uid(2), langue: 'en' }], __sorties: [sortie('ancienne'), sortie('nouvelle')] };
appels = []; rangementOk = false;
await annoncerSorties(env, new Date('2026-12-17T10:00:00Z'));
v('rangement refusé : aucune notification ne part', notifs().length === 0, notifs().length);
appels = []; await annoncerSorties(env, new Date('2026-12-17T11:00:00Z'));
v('une heure après, toujours refusé : toujours rien (plus d’annonce répétée chaque heure)', notifs().length === 0);
appels = []; rangementOk = true; await annoncerSorties(env, new Date('2026-12-17T12:00:00Z'));
v('rangement accepté : une annonce par langue', notifs().length === 2 && notifs().map(a => a.corps.titre).sort().join('|') === 'New release announced: Fluid Fists|Nouvelle sortie annoncée : Poings Fluides', notifs().map(a => a.corps.titre));
appels = []; await annoncerSorties(env, new Date('2026-12-17T13:00:00Z'));
v('passage suivant : plus rien', notifs().length === 0);

console.log('— Téléphone à retirer de la liste (fonction notifier) —');
const src = readFileSync(new URL('../supabase/functions/notifier/index.ts', import.meta.url), 'utf8');
const m = src.match(/export function jetonMort\(statut: number, corps: string\): boolean \{([\s\S]*?)\n\}/);
const jetonMort = new Function('statut', 'corps', m[1]);
v('appli désinstallée (404) : retiré', jetonMort(404, '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}') === true);
v('jeton qui n’en est pas un (400) : retiré', jetonMort(400, '{"error":{"code":400,"message":"The registration token is not a valid FCM registration token","status":"INVALID_ARGUMENT"}}') === true);
v('message refusé pour sa taille (400) : le téléphone reste', jetonMort(400, '{"error":{"code":400,"message":"Android message is too big","status":"INVALID_ARGUMENT"}}') === false);
v('champ mal écrit (400) : le téléphone reste', jetonMort(400, '{"error":{"code":400,"message":"Invalid value at \'message.data[0].value\' (TYPE_STRING), 12","status":"INVALID_ARGUMENT"}}') === false);
v('Firebase en panne (500, 503) ou trop de demandes (429) : le téléphone reste', !jetonMort(500, '') && !jetonMort(503, '') && !jetonMort(429, ''));

console.log(`\n${bilan.filter(Boolean).length} points bons sur ${bilan.length}` + (bilan.every(Boolean) ? '' : ' — DES ÉCHECS'));
process.exit(bilan.every(Boolean) ? 0 : 1);
