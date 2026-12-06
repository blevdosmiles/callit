// Images repassées à l'appli depuis un hébergeur autorisé : copie d'une image de carte (cloudflare/worker.js,
// /api/image) et photo d'une annonce eBay (cloudflare/ebay.js, /api/ebay/photo).

// Seulement de vraies images : pas de SVG (il peut contenir du code) ni d'autre type, quoi qu'annonce l'hébergeur
export const TYPES_IMAGES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/avif', 'image/gif']);
export const typeDe = r => (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

// Renvoie la réponse de l'hébergeur si c'est bien une image de la liste, sinon null
export async function lireImage(u, options = {}) {
  const r = await fetch(u.href, options);
  return r.ok && TYPES_IMAGES.has(typeDe(r)) ? r : null;
}
