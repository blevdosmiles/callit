// Liste de cadeaux partagée (cloudflare/listes.js) et ses annonces eBay (cloudflare/ebay.js). Usage : node outils/essai_liste.mjs (sans réseau).
import { routeListe } from '../cloudflare/listes.js';
import { routeEbay, annoncesCadeau, DECOR } from '../cloudflare/ebay.js';
let rate = 0; const t = (n, vu, voulu) => { const a = JSON.stringify(vu), b = JSON.stringify(voulu); if (a !== b) rate++; console.log((a === b ? 'OK   ' : 'RATÉ ') + n + (a === b ? '' : ` : ${a} au lieu de ${b}`)); };
const F = new Map(); let e = 0;
const R2 = { get: async k => { await null; const o = F.get(k); return o ? { etag: o.e, text: async () => o.v, json: async () => JSON.parse(o.v) } : null; }, head: async k => F.get(k) || null, delete: async k => [].concat(k).forEach(x => F.delete(x)),
  put: async (k, v, o = {}) => { const a = F.get(k), c = o.onlyIf; if (c && (c.etagMatches ? !a || a.e !== c.etagMatches : a)) return null; F.set(k, { v, e: 'e' + ++e }); return {}; } };
const env = { R2 }, api = async (m, chemin, corps) => { const u = new URL('https://callitcards.com/api/liste' + chemin), r = await routeListe(new Request(u, { method: m, ...(corps ? { body: JSON.stringify(corps) } : {}) }), env, u); return { s: r.status, ...(await r.json()) }; };
const L = { nom: 'Lucas <b>', dossier: 'Noël', envies: [{ k: 'en:sv03.5:175', l: 'fr' }, { k: 'en:sv03.5:175' }, { k: '<script>' }, { k: 'sealed:12' }], pkm: ['54', 'x'], art: ['Naoki Saito'], eues: ['en:base3:53'], plus: { peluches: 'oui', figurines: true } };
t('liste vide refusée', (await api('POST', '', { envies: [] })).s, 400);
const c = await api('POST', '', L), A = 'a'.repeat(20), B = 'b'.repeat(20);
const vu = await api('GET', `/${c.code}?j=${A}`);
t('envies relues', vu.envies, [{ k: 'en:sv03.5:175', l: 'fr' }, { k: 'sealed:12' }]); t('prénom sans balise', vu.nom, 'Lucas b'); t('seulement ce qui est coché', vu.plus, { figurines: true, peluches: false, protections: false });
t('la clé ne sort jamais', 'cle' in vu, false);
t('réserver', (await api('POST', `/${c.code}/offre`, { k: 'sealed:12', jeton: A })).s, 200);
t('déjà pris par un autre', (await api('POST', `/${c.code}/offre`, { k: 'sealed:12', jeton: B })).s, 409);
t('un autre ne peut pas annuler', (await api('POST', `/${c.code}/offre`, { k: 'sealed:12', jeton: B, quoi: 'annule' })).s, 409);
t('vu par celui qui offre', (await api('GET', `/${c.code}?j=${A}`)).offres, { 'sealed:12': 'moi' }); t('vu par un autre', (await api('GET', `/${c.code}?j=${B}`)).offres, { 'sealed:12': 'pris' });
t('caché au propriétaire', 'offres' in (await api('GET', `/${c.code}?cle=${c.cle}`)), false);
const clef = `listes/${c.code}-offres.json`, vieillir = () => { const o = JSON.parse(F.get(clef).v); for (const k in o) o[k].t -= 4 * 864e5; F.set(clef, { v: JSON.stringify(o), e: 'v' + ++e }); };
vieillir(); t('libre après 3 jours sans réponse', (await api('GET', `/${c.code}?j=${B}`)).offres, {});
await api('POST', `/${c.code}/offre`, { k: 'sealed:12', jeton: B, quoi: 'achete' }); vieillir(); t('acheté : reste pris', (await api('GET', `/${c.code}?j=${A}`)).offres, { 'sealed:12': 'pris' });
const deux = await Promise.all([A, B].map(jeton => api('POST', `/${c.code}/offre`, { k: 'en:sv03.5:175', jeton }))); t('deux proches en même temps : un seul l’a', deux.map(x => x.s).sort(), [200, 409]);
t('mise à jour sans la clé refusée', (await api('PUT', `/${c.code}?cle=faux`, L)).s, 404); t('mise à jour', (await api('PUT', `/${c.code}?cle=${c.cle}`, { ...L, envies: [{ k: 'sealed:12' }] })).s, 200);
t('envie retirée', (await api('GET', `/${c.code}`)).envies.length, 1);
t('arrêter sans la clé refusé', (await api('DELETE', `/${c.code}`)).s, 404); await api('DELETE', `/${c.code}?cle=${c.cle}`); t('plus rien de gardé', F.size, 0);

const an = (title, prix, plus = {}) => ({ title, price: { value: String(prix), currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/1', seller: { username: title, feedbackPercentage: '99', feedbackScore: 60 }, conditionId: '4000', buyingOptions: ['FIXED_PRICE'], ...plus });
const envoi = { shippingOptions: [{ shippingCost: { value: '4.5', currency: 'EUR' }, minEstimatedDeliveryDate: '2026-12-29T00:00:00Z', maxEstimatedDeliveryDate: '2026-12-31T00:00:00Z' }] }, carte = { t: 'carte', q: 'Psykokwak 175/165', l: 'en', n: '' };
const noms = (l, c2) => annoncesCadeau({ itemSummaries: l }, c2).map(x => x.u);
t('carte : langue, numéro et objets', noms([an('Psyduck 175/165 English', 45), an('Psyduck 175/165 Japanese', 19), an('Psyduck 175/165 Binder Insert', 5), an('Psyduck 054/165', 9), an('PSA 9 Psyduck 175/165', 90), an('Psyduck 175/165', 50, { conditionId: '2750' })], carte), ['Psyduck 175/165 English']);
t('décors écartés', ['Psyduck 193/182 Extended Art Binder Insert | 3x3 9-Pocket', 'Venusaur EX XY123 Promos Punta Binder Art Avanzata', 'Vulpix & Ninetales Connecting Art Binder Einsatz', 'Psyduck 226/217 Print A4 Card Display Mount'].filter(x => !DECOR.test(x)), []);
t('vraies cartes gardées', ['Carte Pokémon : Florizarre EX XY123 XY Promo Coffret Génération Français', 'Mew V - 251/264 - Pokemon Fusion Strike Alternate Art NM', 'Pokemon Psyduck 175/165 Full Art'].filter(x => DECOR.test(x)), []);
const x = annoncesCadeau({ itemSummaries: [an('Psyduck 175/165', 45, envoi)] }, carte)[0]; t('port et date la plus tardive', [x.port, x.a2.slice(0, 10)], [4.5, '2026-12-31']);
t('figurine du bon Pokémon', noms([an('Funko Pop Psyduck 781', 20), an('Funko Pop Pikachu', 15), an('Psyduck figure', 5)], { t: 'funko', q: 'x', l: '', n: 'psykokwak|psyduck' }), ['Funko Pop Psyduck 781']);
t('protection pour ETB', noms([an('Boîtier acrylique ETB Pokémon', 18), an('ETB Pokémon Règne Delta', 60)], { t: 'etb', q: 'x', l: '', n: '' }), ['Boîtier acrylique ETB Pokémon']);
// Langue sans annonce sur eBay.fr : ni les vendeurs des autres langues, ni un prix faux
const G = new Map(); globalThis.caches = { default: { match: async r => G.get(r.url)?.clone(), put: async (r, v) => { G.set(r.url, v); } } };
let appels = 0;
globalThis.fetch = async u => { u = String(u); if (/oauth2/.test(u)) return Response.json({ access_token: 'x', expires_in: 7200 }); appels++;
  return Response.json({ total: 1, itemSummaries: [an('ピカチュウ 173/165', 19)], refinement: { aspectDistributions: [{ localizedAspectName: 'Langue', aspectValueDistributions: [{ localizedAspectValue: 'Japonais', matchCount: 1 }] }] } }); };
const envE = { R2, EBAY_CLIENT_ID: 'x', EBAY_CLIENT_SECRET: 'x' }, ctx = { waitUntil: p => p }, lire = async s => { const u = new URL('https://callitcards.com/api/ebay/' + s); return (await routeEbay(new Request(u), envE, u, ctx, async () => false)).json(); };
t('annonces : pas de vendeur d’une autre langue', (await lire('annonces?q=pikachu+173/165&m=fr&l=en')).vendeurs, []);
t('cadeau : rien en anglais', (await lire('cadeau?m=fr&p=FR&t=carte&q=pikachu+173/165&l=en')).lots, [{ n: 0, annonces: [] }]);
t('cadeau : japonais', (await lire('cadeau?m=fr&p=FR&t=carte&q=pikachu+173/165&l=ja')).lots[0].n, 1);
appels = 0; await lire('cadeau?m=fr&p=FR&t=carte&q=raichu+12/165&l=ja'); t('cadeau : un seul appel à eBay par carte une fois la langue connue', appels, 1);
process.exit(rate ? 1 : 0);
