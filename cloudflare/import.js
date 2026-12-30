// Importer sa collection depuis une autre appli (13/12/2026, Jérémie : « faut qu'on puisse récupérer facilement les clients
// des autres applis ») : lecture d'une page de collection PUBLIQUE de PriceCharting, collée par son propriétaire dans CallIt!.
//
// Ce qui est lu : pour chaque ligne, le nom, le numéro, le set, l'état et la quantité. Leurs PRIX ne sont jamais lus ni
// renvoyés : leurs conditions (pricecharting.com/page/terms-of-service, « Price Data Acceptable Use », vérifiées le 13/12/2026)
// interdisent de reprendre leurs prix dans une autre appli sans accord écrit ; la lecture des pages n'est pas interdite
// (robots.txt : seuls /stripe-connect, /publish-offer et /buy le sont). Nos cotes viennent de Cardmarket, comme partout.
//
// GET /api/import/pricecharting?u=<adresse de la collection> → { lignes: [{ nom, num, set, etat, qte }], pages, tronque? }
// Pages suivantes : PriceCharting les donne par un formulaire « cursor » (POST sur la même adresse), 30 lignes environ par page.

const MAX_PAGES = 40; // ≈ 1 200 lignes : bien au-delà d'une grosse collection, sans laisser le Worker tourner sans fin

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', 'access-control-allow-origin': '*' },
});

// Adresse acceptée : une collection publique de pricecharting.com, rien d'autre (pas de lecture de n'importe quel site)
export function adressePC(brut) {
  let u; try { u = new URL(String(brut || '').trim()); } catch (e) { return null; }
  if (u.protocol !== 'https:' || !/^(www\.)?pricecharting\.com$/.test(u.hostname) || u.pathname !== '/offers') return null;
  const vendeur = u.searchParams.get('seller');
  if (!vendeur || !/^[a-z0-9]{6,64}$/i.test(vendeur) || !u.searchParams.getAll('status').includes('collection')) return null;
  return 'https://www.pricecharting.com/offers?status=collection&seller=' + vendeur;
}

const texte = s => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&#x27;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

// Une page de collection (HTML) → les lignes et le curseur de la page suivante. Le prix (td.price) n'est pas regardé.
export function lirePage(html) {
  const lignes = [];
  const re = /<tr[^>]*class="[^"]*\boffer\b[^"]*"[^>]*>([\s\S]*?)<\/tr>/g; let m;
  while ((m = re.exec(html)) && lignes.length < 200) {
    const tr = m[1];
    const t = tr.match(/<p[^>]*class="[^"]*\btitle\b[^"]*"[^>]*>([\s\S]*?)<\/p>/); if (!t) continue;
    const a = t[1].match(/<a\b[^>]*>([\s\S]*?)<\/a>/); if (!a) continue;
    const nomNum = texte(a[1]), set = texte(t[1].replace(a[0], ' '));
    const inc = tr.match(/<td[^>]*class="[^"]*\bincludes\b[^"]*"[^>]*>([\s\S]*?)<\/td>/);
    const i = inc ? texte(inc[1]) : '', q = i.match(/Qty:\s*(\d+)/i);
    const nn = nomNum.match(/^(.*?)\s+#\s*([A-Za-z0-9-]+)\s*$/);
    lignes.push({ nom: (nn ? nn[1] : nomNum).slice(0, 120), num: nn ? nn[2].slice(0, 16) : '', set: set.slice(0, 120), etat: i.replace(/Qty:\s*\d+/i, '').trim().slice(0, 40), qte: q ? Math.min(999, Math.max(1, +q[1])) : 1 });
  }
  const f = html.match(/<form[^>]*class="[^"]*\bnext_page\b[^"]*"[\s\S]*?<\/form>/);
  const c = f && (f[0].match(/name="cursor"[^>]*value="([^"]+)"/) || f[0].match(/value="([^"]+)"[^>]*name="cursor"/));
  return { lignes, suite: c ? c[1].replace(/&amp;/g, '&') : null };
}

async function pricecharting(request, env, url, tropDEnvois) {
  if (await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  const adresse = adressePC(url.searchParams.get('u'));
  if (!adresse) return json({ erreur: 'adresse' }, 400);
  const tete = { 'user-agent': 'CallIt/1.0 (+https://callitcards.com) import de collection', accept: 'text/html' };
  const lignes = []; let suite = null, pages = 0, tronque = false;
  try {
    do {
      const r = await fetch(adresse, suite
        ? { method: 'POST', headers: Object.assign({ 'content-type': 'application/x-www-form-urlencoded' }, tete), body: 'cursor=' + encodeURIComponent(suite) }
        : { headers: tete });
      if (!r.ok) { if (!pages) return json({ erreur: r.status === 404 ? 'introuvable' : 'site' }, 502); tronque = true; break; }
      const p = lirePage(await r.text()); pages++;
      if (!p.lignes.length) break;
      lignes.push(...p.lignes);
      suite = p.suite && p.suite !== suite ? p.suite : null;
    } while (suite && pages < MAX_PAGES);
    if (suite) tronque = true; // il restait des pages après la dernière lue
  } catch (e) { if (!lignes.length) return json({ erreur: 'site' }, 502); tronque = true; }
  // tronque : la lecture s'est arrêtée avant la fin (page refusée, coupure, plafond de pages) ; l'appli le dit
  return json(tronque ? { lignes, pages, tronque: true } : { lignes, pages });
}

export function routeImport(request, env, url, ctx, tropDEnvois) {
  if (url.pathname !== '/api/import/pricecharting') return null;
  if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET', 'access-control-max-age': '86400' } });
  if (request.method !== 'GET') return json({ erreur: 'méthode' }, 405);
  return pricecharting(request, env, url, tropDEnvois);
}
