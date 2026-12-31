// Petits compteurs du jour, gardés dans R2 (dossier limites/).
// Ils servent à ce qu'un seul visiteur n'épuise pas ce que tout le monde partage : les appels à eBay
// (cloudflare/ebay.js) et les mails automatiques des testeurs (cloudflare/invitations.js).
//
// Un visiteur est reconnu par une marque de 5 signes, tirée de son adresse de connexion et du jour. Elle change
// chaque jour, des milliers d'adresses donnent la même, et l'adresse elle-même n'est jamais gardée.
// Rangement : limites/<jour>/<nom>/<qui>, dont le contenu est le nombre (ou une liste de signes courts, pour placePour).
// Effacé après 2 jours (menage, chaque heure).

const DOSSIER = 'limites/';
export const jour = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

// Adresse de connexion ramenée à ce qui désigne une box ou un téléphone : une IPv4 entière, une IPv6 réduite à ses
// 4 premiers groupes (un abonné reçoit tout un bloc d'IPv6 et peut en changer à volonté à l'intérieur).
export function reseau(ip) {
  ip = String(ip || '').trim().toLowerCase();
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)$/); // aussi une IPv4 écrite à la façon d'une IPv6 (::ffff:1.2.3.4)
  if (v4) return v4[1];
  if (!ip.includes(':')) return ip;
  const [avant, apres] = ip.split('::');
  const a = avant ? avant.split(':') : [], b = apres ? apres.split(':') : [];
  const groupes = ip.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return groupes.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':');
}

// Marque d'un visiteur pour un usage donné (« sel » : le nom de l'usage, avec le jour ou le lien concerné)
export async function marque(request, sel) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sel + '|' + reseau(request.headers.get('cf-connecting-ip'))));
  return Array.from(new Uint8Array(h, 0, 3), b => b.toString(16).padStart(2, '0')).join('').slice(0, 5);
}
export const marqueDuJour = (request, nom) => marque(request, nom + '|' + jour());

const cle = (nom, qui) => DOSSIER + jour() + '/' + nom + '/' + qui;
const nombre = async o => o ? parseInt(await o.text(), 10) || 0 : 0;

export async function lire(env, nom, qui) {
  return nombre(await env.R2.get(cle(nom, qui)));
}

// Ajoute k au compteur (k négatif : rend une place) et renvoie le nouveau total. Deux ajouts faits en même temps ne se
// perdent pas : l'écriture ne passe que si le fichier n'a pas changé depuis sa lecture ; sinon on attend un court
// instant tiré au hasard (pour ne pas retomber ensemble), on relit et on recommence. null = 10 essais perdus de suite,
// rien n'a été compté.
export async function ajouter(env, nom, qui, k = 1) {
  const c = cle(nom, qui);
  for (let essai = 0; essai < 10; essai++) {
    if (essai) await new Promise(r => setTimeout(r, Math.random() * 15 * essai));
    const o = await env.R2.get(c);
    const n = Math.max(0, await nombre(o) + k);
    const ecrit = await env.R2.put(c, String(n), { onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) });
    if (ecrit) return n;
  }
  return null;
}

// Au plus « max » appareils différents par visiteur, par jour et par usage. Un appareil déjà compté passe toujours.
// true : il a sa place ; false : plus de place ; null : 10 essais perdus de suite (envois en même temps), comme ajouter.
export async function placePour(env, nom, qui, signe, max) {
  const c = cle(nom, qui);
  for (let essai = 0; essai < 10; essai++) {
    if (essai) await new Promise(r => setTimeout(r, Math.random() * 15 * essai));
    const o = await env.R2.get(c), l = o ? (await o.text()).split(' ').filter(Boolean) : [];
    if (l.includes(signe)) return true;
    if (l.length >= max) return false;
    if (await env.R2.put(c, [...l, signe].join(' '), { onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) })) return true;
  }
  return null;
}

// Chaque heure : efface les compteurs des jours passés (on garde aujourd'hui et hier)
export async function menage(env) {
  const garde = new Set([jour(), jour(Date.now() - 86400e3)]);
  const jours = await env.R2.list({ prefix: DOSSIER, delimiter: '/' });
  let n = 0;
  for (const p of jours.delimitedPrefixes || []) {
    if (garde.has(p.slice(DOSSIER.length, -1))) continue;
    let cursor;
    do {
      const l = await env.R2.list({ prefix: p, cursor, limit: 1000 });
      if (l.objects.length) { await env.R2.delete(l.objects.map(o => o.key)); n += l.objects.length; }
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
  }
  return n;
}
