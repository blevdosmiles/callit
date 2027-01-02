// Aperçu du lien court de l'analyse (cloudflare/analyse.js) : Facebook relit l'adresse écrite dans og:url, l'aperçu doit
// donc rester dans la langue du lien partagé (?l=en), texte et image (22/12/2026).
// Usage : node outils/essai_apercu_lien.mjs (sans réseau).
import { analyse } from '../cloudflare/analyse.js';
const H = 3600e3, code = 'x5nv5', a = { v: 1, cree: Date.now(), exp: Date.now() + 48 * H, lang: 'fr', nom: 'Lugia', info: '', carte: '',
  recto: { lr: 50, tb: 50 }, verso: null, psa: 10, image: 111, imgs: { fr: 111, en: 222 }, faces: { recto: 1, verso: 1 } };
const env = { R2: { get: async k => k.endsWith(code + '.json') ? { json: async () => structuredClone(a) } : null, head: async () => null } };
const lire = async (adresse, al) => {
  const r = await analyse(new Request(adresse, { headers: al ? { 'accept-language': al } : {} }), env, new URL(adresse)), h = await r.text();
  const og = k => (h.match(new RegExp(`property="og:${k}" content="([^"]*)"`)) || [])[1];
  return { titre: og('title'), url: og('url'), image: og('image'), page: h.match(/<html lang="(..)"/)[1] };
};
const base = 'https://callitcards.com/' + code; let rate = 0;
const t = (n, vu, voulu) => { const ok = vu === voulu; if (!ok) rate++; console.log((ok ? 'OK   ' : 'RATÉ ') + n + (ok ? '' : ` : ${vu} au lieu de ${voulu}`)); };
const en = await lire((await lire(base + '?l=en')).url); // comme Facebook : l'adresse partagée, puis son og:url
t('?l=en : titre anglais', en.titre, 'Lugia · Card analysis');
t('?l=en : image anglaise', en.image, 'https://callitcards.com/a/x5nv5-en.jpg?v=222');
const it = await lire((await lire(base + '?l=it&p=ABCDE')).url);
t('?l=it : titre italien', it.titre, 'Lugia · Analisi della carta');
t('?l=it sans image italienne : image par défaut', it.image, 'https://callitcards.com/a/x5nv5.jpg?v=111');
const nu = await lire(base, 'en-US,en;q=0.9');
t('sans ?l= : aperçu dans la langue de celui qui partage', nu.titre, 'Lugia · Analyse de la carte');
t('sans ?l= : adresse courte', nu.url, base);
t('sans ?l= : page dans la langue du visiteur', nu.page, 'en');
t('?l= inconnu : ignoré', (await lire(base + '?l=xx')).url, base);
// Nom de la carte dans la langue de la page (30/12/2026) ; ancien lien sans « noms » : le nom enregistré
Object.assign(a, { nom: 'Ectoplasma obscur', noms: { it: 'Dark Gengar', fr: 'Ectoplasma obscur' } });
t('nom italien sur la page italienne', (await lire(base + '?l=it')).titre, 'Dark Gengar · Analisi della carta');
t('langue sans nom : le nom enregistré', (await lire(base + '?l=es')).titre, 'Ectoplasma obscur · Análisis de la carta');
// Page montrée dans un cadre (02/01/2027) : seulement par notre site et par notre appli, et ses messages ne partent que vers eux
const rc = await analyse(new Request(base), env, new URL(base)), pc = await rc.text();
t('cadre : notre site et notre appli seulement', (rc.headers.get('content-security-policy').match(/frame-ancestors ([^;]*)/) || [])[1], 'https://callitcards.com https://localhost capacitor://localhost');
t('cadre : aucun message à n’importe qui', /postMessage\([^)]*'\*'/.test(pc), false);
process.exit(rate ? 1 : 0);
