// Dos de la carte 3D du lien court (cloudflare/analyse.js) quand le verso n'est pas photographié : celui qui va avec la carte.
// Usage : node outils/essai_dos_lien.mjs (sans réseau).
import { analyse } from '../cloudflare/analyse.js';
const code = 'x5nv5', INTL = '/img/dos-pokemon.webp', JP = '/img/dos-pokemon-jp.webp'; let rate = 0;
async function dos(plus) {
  const a = { v: 1, cree: Date.now(), exp: Date.now() + 48 * 3600e3, lang: 'fr', nom: 'Carte', info: '', recto: { lr: 50, tb: 50 }, verso: null, psa: 9, image: 1, faces: { recto: 1 }, ...plus };
  const env = { R2: { get: async k => k.endsWith(code + '.json') ? { json: async () => structuredClone(a) } : null, head: async () => null } };
  const h = await (await analyse(new Request('https://callitcards.com/' + code), env, new URL('https://callitcards.com/' + code))).text();
  const m = /<div class="c3f c3b[^>]*>/.exec(h)[0], img = /url\('([^']+)'\)/.exec(m);
  return { quoi: img ? img[1] : 'dessiné', dit: h.includes('L’arrière n’est pas photographié') };
}
async function t(nom, plus, voulu, dit = true) { const r = await dos(plus), ok = r.quoi === voulu && r.dit === dit; if (!ok) rate++; console.log((ok ? 'OK   ' : 'RATÉ ') + nom + (ok ? '' : ` : ${JSON.stringify(r)} au lieu de ${voulu}`)); }
await t('Dracaufeu Set de Base, lien d’avant', { carte: 'en:base1:4' }, INTL);
await t('carte japonaise récente, lien d’avant', { carte: 'ja:SV2a:006' }, JP);
await t('carte japonaise de 1996, lien d’avant', { carte: 'ja:PMCG1:006' }, 'dessiné');
await t('même set en coréen', { carte: 'ja:SV2a:006', dos: 'intl' }, INTL);
await t('dos dessiné demandé par l’appli', { carte: 'en:base1:4', dos: '' }, 'dessiné');
await t('One Piece', { carte: 'op:OP-10:001' }, 'dessiné');
await t('carte inconnue', { carte: '' }, 'dessiné');
await t('verso photographié : sa photo, sans l’étiquette', { carte: 'en:base1:4', faces: { recto: 1, verso: 2 } }, `/a/${code}-verso.jpg?v=2`, false);
process.exit(rate ? 1 : 0);
