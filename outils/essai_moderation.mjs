// Essai du contrôle automatique du Social (cloudflare/moderation.js), sans rien demander à l'extérieur :
//   node outils/essai_moderation.mjs
// La base et Sightengine sont imités ici. Le faux Sightengine refuse ce que le vrai refuse : identifiants absents, modèle
// inconnu, image sans « models », texte de plus de 10 000 signes (sa documentation, lue le 07/12/2026), et surtout une
// langue hors de la liste de ses modèles de texte (en, fr, it, pt, es, ru, tr). Ce dernier refus a été mesuré sur le vrai
// service le 07/12/2026 : la demande d'alors citait l'allemand, elle était refusée à chaque fois (erreur 609) et aucun
// texte n'était contrôlé en ligne, alors qu'un faux service qui acceptait tout laissait passer l'essai.
// Mesuré le même jour : un texte sans « models » est encore accepté ; une image donnée par son adresse dans le corps
// d'une demande POST aussi. Une demande refusée n'est pas comptée.
// Sortie : une ligne par point. Code de sortie 1 si un point échoue.
import { modererTout, routeModeration } from '../cloudflare/moderation.js';

let ok = 0, ko = 0;
function point(nom, cond, detail = '') {
  if (cond) { ok++; console.info('  ok  ' + nom); } else { ko++; console.info('  ÉCHEC  ' + nom + (detail ? '  →  ' + detail : '')); }
}
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const ENV = { SIGHTENGINE_USER: '123', SIGHTENGINE_SECRET: 'secret-essai', SUPABASE_SERVICE_KEY: 'cle-service-essai' };
const U = '11111111-1111-4111-8111-111111111111', ph = n => U + '/essai-' + n + '.jpg';
const T = Date.UTC(2026, 11, 7, 15, 10, 0), REPRISE = Date.UTC(2026, 11, 7, 16, 0, 0), MIN = 60000;
const il_y_a = (min, de = T) => new Date(de - min * MIN).toISOString();

/* ---------- Faux Sightengine ---------- */
const LANGUES_ML = ['en', 'fr', 'it', 'pt', 'es', 'ru', 'tr'], TEXTE_MAX = 10000;
const se = { demandes: [], operations: 0, panne: null };
const refus = (http, type, code, message) => J({ status: 'failure', request: { id: 'req_essai', operations: 0 }, error: { type, code, message } }, http);
async function sightengine(u, o) {
  const corps = o.body instanceof FormData || o.body instanceof URLSearchParams ? o.body : new URLSearchParams();
  const champ = k => corps.get(k) ?? u.searchParams.get(k);
  se.demandes.push({ chemin: u.pathname, methode: o.method || 'GET', adresse: u.href, texte: champ('text'), photo: champ('url'), lang: champ('lang'), models: champ('models'), mode: champ('mode') });
  if (se.panne === 'muet') { if (!(o.signal instanceof AbortSignal)) return new Promise(() => {}); throw new DOMException('essai : pas de réponse', 'TimeoutError'); } // la demande doit porter un délai
  if (champ('api_user') !== ENV.SIGHTENGINE_USER || champ('api_secret') !== ENV.SIGHTENGINE_SECRET) return refus(401, 'credentials_error', 1, 'Incorrect API user or API secret');
  if (se.panne === 'serveur') return refus(500, 'server_error', 950, 'Server error');
  if (se.panne === 'quota') return refus(400, 'usage_limit', 32, 'Free plan: daily usage limit reached');
  if (u.pathname === '/1.0/check.json') {
    if (!champ('url')) return refus(400, 'argument_error', 4, 'No media was provided in the request');
    if (!champ('models')) return refus(400, 'argument_error', 51, 'The models parameter is missing');
    if (champ('models') !== 'nudity-2.1') return refus(400, 'argument_error', 50, 'Unknown model name in the models parameter');
    const img = champ('url');
    if (img.includes('pas-une-image')) return refus(400, 'media_error', 10, 'Not an image or video, or format not supported');
    if (img.includes('introuvable')) return refus(400, 'media_error', 6, 'The media URL could not be downloaded');
    se.operations++;
    return J({ status: 'success', request: { operations: 1 }, nudity: { sexual_activity: 0.01, sexual_display: img.includes('douteuse') ? 0.9 : 0.01, erotica: 0.01, very_suggestive: 0.02, none: 0.9 } });
  }
  if (u.pathname === '/1.0/text/check.json') {
    if ((o.method || 'GET') !== 'POST') return refus(400, 'request_error', 0, 'POST only');
    if (!champ('lang')) return refus(400, 'argument_error', 602, 'Text moderation: the lang parameter is required');
    if (champ('mode') !== 'ml') return refus(400, 'argument_error', 0, 'essai : seul le mode ml est imité');
    if (champ('models') && champ('models') !== 'general') return refus(400, 'argument_error', 50, 'Unknown model name in the models parameter');
    const hors = champ('lang').split(',').find(l => !LANGUES_ML.includes(l));
    if (hors) return refus(400, 'argument_error', 609, `You have provided the language code '${hors}' but this language is not supported for ML-based text classification. You can use the 'rules' mode to analyze texts in this language.`);
    const t = champ('text') || '';
    if (t.length > TEXTE_MAX) return refus(400, 'argument_error', 604, 'Text moderation: the text exceeds the maximum length');
    se.operations++;
    return J({ status: 'success', request: { operations: 1 }, moderation_classes: { available: ['sexual', 'discriminatory', 'insulting', 'violent', 'toxic'], sexual: 0.01, discriminatory: 0.01, insulting: t.includes('insulte') ? 0.95 : 0.01, violent: 0.01, toxic: 0.01 } });
  }
  return refus(404, 'request_error', 404, 'This API path does not exist');
}

/* ---------- Fausse base ---------- */
const base = { posts: [], coms: [], groupes: [], salles: [], ecritures: [], lectures: [], lectureRefusee: false, ecritureRefusee: false };
const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', MEMBRE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const JETONS = { 'jeton-de-l-equipe-pour-l-essai': ADMIN, 'jeton-d-un-membre-pour-l-essai': MEMBRE };
async function supabase(u, o) {
  const p = u.pathname, q = u.searchParams, m = o.method || 'GET';
  if (p === '/auth/v1/user') { const id = JETONS[(o.headers.authorization || '').replace('Bearer ', '')]; return id ? J({ id }) : J({ message: 'invalid' }, 401); }
  if (o.headers.authorization !== 'Bearer ' + ENV.SUPABASE_SERVICE_KEY) return J({ message: 'clé de service attendue' }, 401);
  if (p === '/rest/v1/stats_admins') return J(q.get('user_id') === 'eq.' + ADMIN ? [{ user_id: ADMIN }] : []);
  for (const [table, cle] of [['sl_posts', 'posts'], ['sl_commentaires', 'coms'], ['sl_groupes', 'groupes']]) {
    if (p !== '/rest/v1/' + table) continue;
    if (m === 'GET') {
      base.lectures.push(table + ' ' + q.get('cree'));
      if (base.lectureRefusee) return J({ code: '42501' }, 403);
      const depuis = q.get('cree') ? Date.parse(q.get('cree').replace('gte.', '')) : -Infinity; // les groupes sont lus sans limite d'âge
      return J(base[cle].filter(x => x.controle == null && Date.parse(x.cree) >= depuis).sort((a, b) => a.id - b.id).slice(0, +q.get('limit')));
    }
    if (m === 'PATCH') {
      if (base.ecritureRefusee) return J({ code: '42501' }, 403);
      const l = base[cle].find(x => 'eq.' + x.id === q.get('id')), corps = JSON.parse(o.body);
      base.ecritures.push(table + ' ' + q.get('id') + ' ' + o.body); if (l) Object.assign(l, corps);
      return new Response(null, { status: 204 });
    }
  }
  if (p === '/rest/v1/sl_salles') {
    const s = base.salles.find(x => 'eq.' + x.user_id === q.get('user_id'));
    if (m === 'GET') return J(s ? [{ vignette: s.vignette }] : []);
    if (m === 'PATCH') { if (s) Object.assign(s, JSON.parse(o.body)); return new Response(null, { status: 204 }); }
  }
  return J([], 200);
}
const inconnus = [];
globalThis.fetch = async (adresse, o = {}) => {
  const u = new URL(String(adresse));
  if (u.hostname === 'api.sightengine.com') return sightengine(u, o);
  if (u.origin === SUPA) return supabase(u, o);
  inconnus.push(u.href); return new Response('essai : hôte non imité', { status: 599 });
};

/* ---------- Outils ---------- */
const journal = [];
async function passage(quand = T, env = ENV) {
  const avant = console.log; console.log = (...a) => journal.push(a.join(' '));
  try { await modererTout(env, quand); } finally { console.log = avant; }
}
function remise(posts = [], coms = [], salles = [], groupes = []) {
  Object.assign(base, { posts, coms, salles, groupes, ecritures: [], lectures: [], lectureRefusee: false, ecritureRefusee: false });
  Object.assign(se, { demandes: [], operations: 0, panne: null }); journal.length = 0;
}
const post = (id, o = {}) => ({ id, user_id: U, kind: 'carte', carte: null, texte: null, a_valider: false, cache: false, controle: null, cree: il_y_a(2), ...o });
const retenu = (id, o = {}) => post(id, { a_valider: true, cache: true, carte: { photos: [ph('saine-' + id)] }, ...o });
const etatDe = id => { const x = base.posts.find(y => y.id === id); return (x.controle || 'sans résultat') + (x.cache ? ' masquée' : ' visible') + (x.a_valider ? ' à valider' : ''); };
const va = (o = {}) => routeModeration(new Request('https://callitcards.com/api/moderation', o), o.env || ENV, new URL('https://callitcards.com/api/moderation'), async () => !!o.trop);

/* ====================== 1. Le faux Sightengine refuse bien une demande mal écrite ====================== */
console.info('\n1. Le faux Sightengine refuse ce que le vrai refuse');
{
  const id = { api_user: ENV.SIGHTENGINE_USER, api_secret: ENV.SIGHTENGINE_SECRET };
  const demande = async champs => { const r = await sightengine(new URL('https://api.sightengine.com/1.0/text/check.json'), { method: 'POST', body: new URLSearchParams({ text: 'Bonjour', mode: 'ml', ...id, ...champs }) }); return r.status + ' ' + (((await r.json()).error || {}).code || ''); };
  point('texte qui cite une langue hors de la liste (la demande du 07/12/2026, avec l’allemand) : refusé, erreur 609', await demande({ lang: 'fr,en,it,es,de' }) === '400 609');
  point('… même avec « models »', await demande({ lang: 'fr,en,it,es,de', models: 'general' }) === '400 609');
  point('texte bien demandé : accepté', await demande({ lang: 'fr,en,it,es', models: 'general' }) === '200 ');
  const image = await sightengine(new URL('https://api.sightengine.com/1.0/check.json'), { method: 'POST', body: new URLSearchParams({ url: 'https://exemple.invalid/a.jpg', ...id }) });
  point('image sans « models » : refusée', image.status === 400);
  se.demandes.length = 0; se.operations = 0;
}

/* ====================== 2. Ce qui est sain est publié, ce qui est douteux est retenu ====================== */
console.info('\n2. Publications et commentaires');
remise([
  retenu(1, { texte: 'Test de la revue, supprimé dans quelques minutes.' }),               // le cas du 07/12/2026
  post(2, { texte: 'Une carte sans photo' }),
  retenu(3, { carte: { photos: [ph('saine'), ph('douteuse')] }, texte: 'Autre carte' }),
  post(4, { texte: 'Une insulte ici', carte: { photos: [ph('jamais-demandee')] } }),
  retenu(5, { texte: null }),
  post(6, { carte: { photos: 'pas une liste' }, texte: { pas: 'un texte' } }),
  retenu(7, { kind: 'salle', carte: null, texte: 'Ma salle' }),
  post(8, { texte: 'Ein deutscher Text über meine Karte' }),
  post(9, { texte: 'x'.repeat(1500) }),
], [
  { id: 1, texte: 'Commentaire de test.', controle: null, cree: il_y_a(1) },
  { id: 2, texte: 'Une insulte ici', controle: null, cree: il_y_a(1) },
  { id: 3, texte: null, controle: null, cree: il_y_a(1) },
], [{ user_id: U, vignette: ph('vignette') }]);
await passage();
point('publication retenue, texte et photo sains : contrôlée et rendue visible', etatDe(1) === 'ok visible', etatDe(1));
point('… par une écriture qui lève aussi la retenue', base.ecritures.includes('sl_posts eq.1 {"controle":"ok","cache":false,"a_valider":false}'), base.ecritures[0]);
point('publication déjà visible, saine : seulement notée « ok »', base.ecritures.includes('sl_posts eq.2 {"controle":"ok"}'));
point('photo douteuse : la publication reste masquée, à valider par l’équipe', etatDe(3) === 'refuse masquée à valider' && base.posts[2].suspect === true, etatDe(3));
point('texte douteux : la publication est masquée, à valider', etatDe(4) === 'refuse masquée à valider', etatDe(4));
point('… sans qu’aucune de ses photos soit demandée', !se.demandes.some(d => (d.photo || '').includes('jamais-demandee')));
point('publication retenue sans texte : contrôlée sur sa photo et rendue visible', etatDe(5) === 'ok visible', etatDe(5));
point('publication de forme inattendue : notée sans arrêter les suivantes', etatDe(6) === 'ok visible', etatDe(6));
point('salle : contrôlée sur sa vignette, et la salle suit', etatDe(7) === 'ok visible' && base.salles[0].controle === 'ok' && base.salles[0].a_valider === false && se.demandes.some(d => (d.photo || '').includes('essai-vignette')), etatDe(7) + ' ' + JSON.stringify(base.salles[0]));
point('texte en allemand : la demande reste acceptée', etatDe(8) === 'ok visible', etatDe(8));
point('texte le plus long permis (1 500 signes) : envoyé en entier', etatDe(9) === 'ok visible' && se.demandes.some(d => (d.texte || '').length === 1500), etatDe(9));
point('commentaires : le sain reste, le douteux est masqué, le vide passe', base.coms[0].controle === 'ok' && !base.coms[0].cache && base.coms[1].controle === 'refuse' && base.coms[1].cache === true && base.coms[2].controle === 'ok', JSON.stringify(base.coms));
point('le texte passe avant les photos', se.demandes[0].chemin === '/1.0/text/check.json' && se.demandes[1].chemin === '/1.0/check.json');
point('la demande de texte suit la documentation : modèle « general », mode « ml », seulement des langues que le service lit', se.demandes.filter(d => d.chemin === '/1.0/text/check.json').every(d => d.models === 'general' && d.mode === 'ml' && d.lang === 'fr,en,it,es'), JSON.stringify(se.demandes[0]));
point('les identifiants ne sont jamais dans une adresse', se.demandes.length > 10 && se.demandes.every(d => d.methode === 'POST' && !/api_secret|api_user|secret-essai/.test(d.adresse)));
point('rien dans le journal quand tout va bien', journal.length === 0, journal.join(' | '));
const vus = se.demandes.length; await passage(T + 5 * MIN);
point('passage suivant : plus rien à contrôler, aucune demande de plus', se.demandes.length === vus, vus + ' → ' + se.demandes.length);

/* ====================== 2 bis. Nom tapé à la main : carte sans fiche, classeur (31/12/2026) ====================== */
console.info('\n2 bis. Noms tapés à la main');
remise([
  post(1, { carte: { photos: [ph('a')], nom: 'Une insulte ici' } }),
  post(2, { carte: { photos: [ph('b')], nom: 'Dracaufeu', info: 'une insulte là' }, texte: 'Ma carte' }),
  post(3, { kind: 'classeur', carte: { photos: [ph('c')], cle: 'swsh3-136', nom: 'Classeur insulte' } }),
  post(4, { kind: 'analyse', carte: { photos: [ph('d')], cle: 'mtg-1', nom: 'Nom officiel (insulte)', info: 'Son set' } }),
  post(5, { carte: { photos: [ph('e')], nom: { pas: 'un texte' }, info: 12 } }),
  post(6, { carte: { photos: [ph('f')], nom: 'x'.repeat(2000), info: 'y'.repeat(1500) }, texte: 'z'.repeat(1490) + ' insulte' }),
  post(7, { carte: { photos: [ph('g')], nom: 'Dracaufeu', info: 'Set de base' }, texte: 'Trouvée au grenier' }),
  post(8, { carte: { photos: [ph('h')], cle: 'sport:abc123', nom: 'Joueur insulte', info: 'Topps · 2024' } }),
]);
await passage();
point('nom douteux d’une carte sans fiche : masquée, à valider', etatDe(1) === 'refuse masquée à valider', etatDe(1));
point('précision douteuse : pareil', etatDe(2) === 'refuse masquée à valider', etatDe(2));
point('nom douteux d’un classeur : pareil', etatDe(3) === 'refuse masquée à valider', etatDe(3));
point('nom d’une carte de la base : pas envoyé au contrôle', etatDe(4) === 'ok visible' && !se.demandes.some(d => (d.texte || '').includes('officiel')), etatDe(4));
point('carte de sport (nom tapé par le membre) : contrôlée comme une carte sans fiche', etatDe(8) === 'refuse masquée à valider', etatDe(8));
point('nom qui n’est pas un texte : ignoré, la publication est contrôlée', etatDe(5) === 'ok visible', etatDe(5));
point('un nom très long ne pousse pas le message hors du contrôle', etatDe(6) === 'refuse masquée à valider', etatDe(6));
point('message, nom et précision partent ensemble, en une demande', se.demandes.filter(d => (d.texte || '').startsWith('Trouvée')).map(d => d.texte).join('|') === 'Trouvée au grenier\nDracaufeu\nSet de base' && etatDe(7) === 'ok visible', se.demandes.map(d => (d.texte || '').slice(0, 60)).join(' | '));

/* ====================== 3. Quand le contrôle ne peut pas se faire ====================== */
console.info('\n3. Sightengine ne répond pas, ou refuse');
remise([retenu(1, { texte: 'Ma carte' }), retenu(2, { texte: 'Autre carte' })], [{ id: 1, texte: 'Un mot', controle: null, cree: il_y_a(1) }]);
se.panne = 'serveur'; await passage();
point('service en panne : rien n’est noté', base.ecritures.length === 0 && etatDe(1) === 'sans résultat masquée à valider', etatDe(1));
point('… le passage s’arrête à la première demande, sans contrôler de photo', se.demandes.length === 1 && se.operations === 0, se.demandes.length + ' demandes');
point('… et la raison est dans le journal, sans le contenu', journal.length === 1 && journal[0] === 'moderation: pas de résultat pour texte sl_posts 1 : 500 server_error 950', journal.join(' | '));
remise([retenu(1, { texte: 'Ma carte' })], [{ id: 1, texte: 'Un mot', controle: null, cree: il_y_a(1) }]);
se.panne = 'quota'; await passage();
point('limite du jour atteinte chez Sightengine : rien n’est noté, une seule demande, la raison est dans le journal', base.ecritures.length === 0 && se.demandes.length === 1 && /400 usage_limit 32$/.test(journal[0] || ''), journal.join(' | '));
se.panne = null; await passage(T + 5 * MIN);
point('au passage suivant, service revenu : tout est contrôlé', etatDe(1) === 'ok visible' && base.coms[0].controle === 'ok', etatDe(1));
remise([retenu(1, { texte: 'Ma carte' }), retenu(2, { texte: 'Autre carte' })]);
se.panne = 'muet'; await passage();
point('service qui ne répond pas : la demande est abandonnée après un délai, rien n’est noté, c’est dans le journal', base.ecritures.length === 0 && se.demandes.length === 1 && journal[0] === 'moderation: pas de résultat pour texte sl_posts 1 : 0 reseau 0', journal.join(' | '));
remise([], [{ id: 1, texte: 'Un mot', controle: null, cree: il_y_a(1) }, { id: 2, texte: 'Deux mots', controle: null, cree: il_y_a(1) }]);
se.panne = 'serveur'; await passage();
point('commentaires, service en panne : une seule demande, rien de noté, raison dans le journal', se.demandes.length === 1 && base.ecritures.length === 0 && journal[0] === 'moderation: pas de résultat pour texte sl_commentaires 1 : 500 server_error 950', journal.join(' | '));
remise([retenu(1, { texte: 'Ma carte' })]);
await passage(T, { ...ENV, SIGHTENGINE_SECRET: 'mauvais' });
point('identifiants refusés : rien n’est noté, la raison est dans le journal', base.ecritures.length === 0 && /401 credentials_error 1$/.test(journal[0] || ''), journal.join(' | '));
remise([retenu(1, { texte: 'Ma carte' })]);
await passage(T, { ...ENV, SIGHTENGINE_SECRET: '' });
point('sans les secrets : aucune demande, ni à la base ni à Sightengine', se.demandes.length === 0 && base.lectures.length === 0);
remise([retenu(1, { texte: 'Ma carte' })]); base.lectureRefusee = true; await passage();
point('lecture refusée par la base : rien n’est demandé à Sightengine, c’est dans le journal', se.demandes.length === 0 && journal.some(l => l.startsWith('moderation: lecture refusée 403 sl_posts')), journal.join(' | '));
remise([retenu(1, { texte: 'Ma carte' }), retenu(2, { texte: 'Autre carte' })]); base.ecritureRefusee = true; await passage();
point('écriture refusée par la base : le passage s’arrête à la première publication', se.demandes.length === 2 && journal.some(l => l.startsWith('moderation: écriture refusée 403 sl_posts')), se.demandes.length + ' demandes');

/* ====================== 4. Une photo que Sightengine ne peut pas lire ====================== */
console.info('\n4. Photo illisible ou introuvable');
remise([
  retenu(1, { carte: { photos: [ph('pas-une-image')] } }),
  retenu(2, { carte: { photos: [ph('introuvable')] } }),
  retenu(3, { texte: 'Après les deux autres' }),
]);
await passage();
point('fichier qui n’est pas une image : la publication va à l’équipe, sans nouvel essai', etatDe(1) === 'refuse masquée à valider' && base.posts[0].suspect === true, etatDe(1));
point('photo introuvable, publication récente : rien n’est noté, on réessaiera', etatDe(2) === 'sans résultat masquée à valider', etatDe(2));
point('… et les publications suivantes sont contrôlées quand même', etatDe(3) === 'ok visible', etatDe(3));
point('… la raison est dans le journal', journal.includes('moderation: pas de résultat pour photo sl_posts 2 : 400 media_error 6'), journal.join(' | '));
remise([
  retenu(1, { carte: { photos: [ph('introuvable')] }, cree: il_y_a(50, REPRISE) }),
  post(2, { carte: { photos: [ph('introuvable')] }, cree: il_y_a(50, REPRISE) }),
]);
await passage(REPRISE);
point('photo toujours introuvable après 30 minutes, publication retenue : elle va à l’équipe', etatDe(1) === 'refuse masquée à valider', etatDe(1));
point('photo introuvable, publication déjà visible : jamais masquée pour cela', etatDe(2) === 'sans résultat visible', etatDe(2));

/* ====================== 5. Rythme des essais ====================== */
console.info('\n5. Rythme des essais');
remise([retenu(1, { texte: 'Ancienne', cree: il_y_a(45) }), retenu(2, { texte: 'Récente', cree: il_y_a(10) })]);
se.panne = 'serveur'; await passage();
point('passage ordinaire : seules les lignes de moins de 30 minutes sont lues', base.lectures[0] === 'sl_posts gte.' + il_y_a(30), base.lectures[0]);
se.panne = null; await passage(T + 5 * MIN);
point('… la récente est contrôlée, l’ancienne attend', etatDe(2) === 'ok visible' && etatDe(1) === 'sans résultat masquée à valider', etatDe(1) + ' / ' + etatDe(2));
base.lectures.length = 0; await passage(REPRISE);
point('premier passage de l’heure : les lignes des 3 derniers jours sont reprises', base.lectures[0] === 'sl_posts gte.' + il_y_a(3 * 24 * 60, REPRISE) && etatDe(1) === 'ok visible', base.lectures[0] + ' ' + etatDe(1));
remise([retenu(1, { texte: 'Très ancienne', cree: il_y_a(4 * 24 * 60, REPRISE) })]); await passage(REPRISE);
point('au-delà de 3 jours : plus d’essai', se.demandes.length === 0 && etatDe(1) === 'sans résultat masquée à valider');
remise([retenu(1, { texte: 'Récente' })]); await passage(undefined);
point('sans heure donnée : l’heure du moment est prise, sans erreur', base.lectures.length >= 1);

/* ====================== 5 bis. Groupes de fans (13/12/2026) ====================== */
console.info('\n5 bis. Groupes de fans');
const groupe = (id, o = {}) => ({ id, nom: 'Fans de Psykokwak', texte: null, cache: false, controle: null, cree: il_y_a(5 * 24 * 60), ...o });
remise([], [], [], [groupe(1), groupe(2, { nom: 'Groupe insulte' }), groupe(3, { nom: 'Fans de Gengar', texte: 'Des cartes spectres' })]);
await passage();
point('groupes : lus sans limite d’âge (un nom modifié repasse au contrôle)', base.lectures.includes('sl_groupes null'), base.lectures.join(' | '));
point('nom normal : contrôlé, reste visible', base.groupes[0].controle === 'ok' && !base.groupes[0].cache, JSON.stringify(base.groupes[0]));
point('nom douteux : masqué', base.groupes[1].controle === 'refuse' && base.groupes[1].cache === true, JSON.stringify(base.groupes[1]));
point('nom et description envoyés ensemble, une demande par groupe', se.demandes.length === 3 && se.demandes[2].texte === 'Fans de Gengar\nDes cartes spectres', se.demandes.map(d => d.texte).join(' | '));
remise([], [], [], [groupe(1), groupe(2)]); se.panne = 'serveur'; await passage();
point('groupes, service en panne : rien de noté, raison dans le journal', base.ecritures.length === 0 && journal.includes('moderation: pas de résultat pour texte sl_groupes 1 : 500 server_error 950'), journal.join(' | '));

/* ====================== 6. L'équipe vérifie que le contrôle répond ====================== */
console.info('\n6. Vérification par l’équipe (/api/moderation)');
remise();
const equipe = { headers: { authorization: 'Bearer jeton-de-l-equipe-pour-l-essai' } };
let r = await va(); point('sans compte : refusé', r.status === 403 && se.demandes.length === 0, String(r.status));
r = await va({ headers: { authorization: 'Bearer jeton-d-un-membre-pour-l-essai' } }); point('membre hors de l’équipe : refusé, rien n’est demandé à Sightengine', r.status === 403 && se.demandes.length === 0, String(r.status));
r = await va({ headers: { authorization: 'Bearer jeton-inconnu-pour-l-essai-000' } }); point('jeton inconnu : refusé', r.status === 403, String(r.status));
r = await va(equipe); let d = await r.json();
point('équipe : le texte et la photo d’essai sont contrôlés', r.status === 200 && d.pret === true && d.texte.ok === true && d.texte.douteux === false && d.photo.ok === true && d.photo.douteux === false, JSON.stringify(d));
point('… avec deux demandes, sans rien lire ni écrire dans le Social', se.demandes.length === 2 && base.lectures.length === 0 && base.ecritures.length === 0);
point('… réponse jamais gardée en mémoire par le navigateur, lisible depuis l’appli', r.headers.get('cache-control') === 'no-store' && r.headers.get('access-control-allow-origin') === '*');
se.panne = 'quota'; r = await va(equipe); d = await r.json();
point('équipe, limite du jour atteinte : la raison est donnée', d.pret === true && d.texte.ok === false && d.texte.type === 'usage_limit' && d.texte.code === 32 && d.texte.http === 400, JSON.stringify(d.texte));
se.panne = null; const avantSecrets = se.demandes.length; r = await va({ ...equipe, env: { ...ENV, SIGHTENGINE_SECRET: '' } }); d = await r.json();
point('équipe, secrets absents : « pas prêt », aucune demande à Sightengine', d.pret === false && se.demandes.length === avantSecrets, JSON.stringify(d));
r = await va({ ...equipe, trop: true }); point('trop de demandes : 429', r.status === 429, String(r.status));
r = await va({ method: 'POST', ...equipe }); point('autre méthode que GET : 405', r.status === 405, String(r.status));
r = await va({ method: 'OPTIONS' }); point('OPTIONS : l’appli peut envoyer son jeton', r.status === 200 && /authorization/.test(r.headers.get('access-control-allow-headers') || ''), String(r.status));
point('une autre adresse n’est pas pour cette route', routeModeration(new Request('https://callitcards.com/api/autre'), ENV, new URL('https://callitcards.com/api/autre'), async () => false) === null);

console.info('\n7. Rien n’est sorti de la machine');
point('aucune demande vers un hôte non imité', inconnus.length === 0, inconnus.slice(0, 3).join(' | '));

console.info('\n' + ok + ' points réussis, ' + ko + ' en échec');
process.exit(ko ? 1 : 0);
