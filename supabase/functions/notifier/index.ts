// CallIt! · Fonction Supabase « notifier » : envoie une notification sur les téléphones d'un ou plusieurs comptes.
// Appelée par les autres fonctions du serveur (alertes « J'ai trouvé ton Bulbizarre ! », prix visé atteint…),
// jamais par l'appli : il faut la clé de service de Supabase.
//
// Corps : { "comptes": ["uuid", …], "type": "cartes", "titre": "J'ai trouvé ton Bulbizarre !", "texte": "42 € · cote 55 € · ⏱ 4 min", "lien": "#/carte/…" }
// type (cartes, avis, nouveautes) : seuls les téléphones qui ont gardé ce type de notification la reçoivent (Réglages de l'appli).
// Secret à mettre dans Supabase (Edge Functions → Secrets) : FIREBASE_COMPTE_SERVICE = le fichier JSON du compte de
// service Firebase (Paramètres du projet → Comptes de service → Générer une clé). Il ne va jamais dans le dépôt.
// Déploiement : supabase functions deploy notifier
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'; // version figée : cette fonction a la clé du serveur

const URL_SB = Deno.env.get('SUPABASE_URL')!;
// Clé de service, fournie d'office aux fonctions : une liste JSON rangée par nom (« default »). L'ancienne variable, que Supabase
// retire début 2027, ne sert que si la liste manque. Même fonction dans ia-relais/index.ts.
export function cleSupabase(liste: string, ancienne: string): string {
  try {
    const cle = JSON.parse(Deno.env.get(liste) || '{}').default;
    if (typeof cle === 'string' && cle.trim()) return cle.trim();
  } catch { /* liste illisible : l'ancienne variable */ }
  return (Deno.env.get(ancienne) || '').trim();
}
const CLE_SERVICE = cleSupabase('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');
const sb = createClient(URL_SB, CLE_SERVICE);

// Jeton d'accès Google (valable 1 h) signé avec la clé du compte de service
let acces: { jeton: string; fin: number } | null = null;
const b64 = (b: ArrayBuffer | Uint8Array | string) => {
  const u = typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...u)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
};
async function jetonGoogle(sa: { client_email: string; private_key: string }) {
  if (acces && acces.fin > Date.now() + 60_000) return acces.jeton;
  const now = Math.floor(Date.now() / 1000);
  const tete = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corps = b64(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const cle = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cle, new TextEncoder().encode(tete + '.' + corps));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${tete}.${corps}.${b64(sig)}` }) });
  const j = await r.json(); if (!j.access_token) throw new Error('Google refuse la clé du compte de service');
  acces = { jeton: j.access_token, fin: Date.now() + (j.expires_in || 3600) * 1000 };
  return acces.jeton;
}

const PAQUET = 100;
// Un téléphone n'est retiré de la liste que si Firebase dit que CE téléphone n'existe plus : appli désinstallée (404,
// UNREGISTERED) ou jeton qui n'en est pas un (400 qui parle du « registration token »). Tout autre 400 vient du message
// lui-même : il échoue pareil pour tous, et on effaçait alors tous les téléphones visés (17/12/2026).
export function jetonMort(statut: number, corps: string): boolean {
  if (statut === 404) return true;
  if (statut !== 400) return false;
  return /UNREGISTERED|registration token|message\.token/i.test(corps);
}

// La clé reçue est-elle celle du serveur ? Deux écritures existent (« service_role », puis « secret ») : la fonction n'en connaît
// qu'une, le Worker peut avoir l'autre. Supabase tranche : cette page ne s'ouvre qu'avec une vraie clé du serveur, jamais avec
// le jeton d'un membre ni la clé publique (28/12/2026). Même fonction dans ia-relais/index.ts.
async function cleServeur(cle: string): Promise<boolean> {
  if (!cle) return false;
  if (cle === CLE_SERVICE) return true;
  try {
    const r = await fetch(`${URL_SB}/auth/v1/admin/users?page=1&per_page=1`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` } });
    await r.body?.cancel();
    return r.ok;
  } catch { return false; }
}

Deno.serve(async req => {
  if (req.method !== 'POST') return new Response('POST seulement', { status: 405 });
  if (!(await cleServeur((req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim()))) return new Response('Réservé au serveur', { status: 401 });
  const brut = Deno.env.get('FIREBASE_COMPTE_SERVICE');
  if (!brut) return new Response('Firebase pas encore configuré', { status: 503 });
  const sa = JSON.parse(brut);
  let d: any; try { d = await req.json(); } catch { return new Response('JSON attendu', { status: 400 }); }
  const { lien, type } = d || {};
  // Une notification mal formée est refusée ici, avant Firebase : sinon Firebase la refuse pour chaque téléphone (17/12/2026)
  const comptes: string[] = Array.isArray(d?.comptes) ? [...new Set(d.comptes.filter((c: unknown) => typeof c === 'string' && /^[0-9a-f-]{36}$/i.test(c)))] as string[] : [];
  if (!comptes.length || comptes.length > 5000 || typeof d.titre !== 'string' || !d.titre.trim()) return new Response('comptes et titre obligatoires', { status: 400 });
  if ((d.texte != null && typeof d.texte !== 'string') || (lien != null && typeof lien !== 'string') || (type != null && typeof type !== 'string')) return new Response('texte, lien et type : du texte', { status: 400 });
  const titre = d.titre.trim().slice(0, 120), texte = (d.texte || '').slice(0, 400);
  if (lien && lien.length > 300) return new Response('lien trop long', { status: 400 });

  // Les appareils sont lus par paquets de 100 comptes : la liste part dans l'adresse de la demande, et 500 identifiants
  // d'un coup la rendaient trop longue (17/12/2026)
  const apps: { user_id: string; jeton: string; types: string[] | null }[] = [];
  for (let i = 0; i < comptes.length; i += PAQUET) {
    const { data, error } = await sb.from('appareils').select('user_id, jeton, types').in('user_id', comptes.slice(i, i + PAQUET));
    if (error) return new Response(error.message, { status: 500 });
    apps.push(...(data || []));
  }
  const jeton = await jetonGoogle(sa);
  let envoyees = 0; const perimes: string[] = [];
  for (const a of apps.filter(a => !type || !a.types || a.types.includes(type))) {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token: a.jeton, notification: { title: titre, body: texte }, data: lien ? { lien } : {}, android: { priority: 'high' } } })
    });
    if (r.ok) { envoyees++; continue; }
    if (jetonMort(r.status, await r.text().catch(() => ''))) perimes.push(a.jeton);
  }
  for (let i = 0; i < perimes.length; i += PAQUET) await sb.from('appareils').delete().in('jeton', perimes.slice(i, i + PAQUET));
  return Response.json({ envoyees, retirees: perimes.length });
});
