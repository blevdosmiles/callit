// Change d'une annonce eBay dans une autre devise (18/12/2026, idée de Jérémie : montrer l'écart de taux entre une banque
// classique et Wise). Source : le comparatif public de Wise (api.wise.com/v4/comparisons), relevé par Wise auprès des
// banques et services de transfert. Gardé 6 h dans le cache Cloudflare.
//
// /api/wise/change?de=GBP&vers=EUR&montant=194.38&pays=FR
//   → { vrai: 1.1925, wise: { nom, taux, cout, date }, banques: [{ nom: 'BNP Paribas', taux: 1.2085, cout: 234.91, date }…], pays: 'FR' }
//   wise : coût du montant avec Wise, frais compris ;
//   banques : les banques du pays relevées par Wise, à LEUR TAUX du jour de relevé ; leurs frais fixes de virement ne
//   s'appliquent pas à un paiement par carte et ne sont pas comptés (les frais de carte, eux, ne sont pas publiés).

const API = 'https://api.wise.com/v4/comparisons/';
const DEV = /^[A-Z]{3}$/;
const json = (d, statut = 200, cache = 'no-store') => new Response(JSON.stringify(d), {
  status: statut,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'access-control-allow-origin': '*' },
});
const r2 = v => Math.round(v * 100) / 100;

// Calcul seul (testé à part) : d = réponse de Wise pour un envoi en devise de départ.
// Taux affiché = combien coûte 1 unité de la devise de l'annonce (ex. 1 £ = 1,19 €), comme sur un relevé de banque.
export function calculer(d, montant, pays) {
  const P = (d && d.providers) || [], q = p => p.quotes && p.quotes[0];
  const w = P.find(p => p.alias === 'wise'), wq = w && q(w);
  if (!wq || !wq.rate) return null;
  const banques = P.filter(p => p.type === 'bank' && q(p) && q(p).rate && p.alias !== 'monese');
  const ici = banques.filter(p => q(p).sourceCountry === pays), liste = ici.length ? ici : [];
  // Frais Wise : en pourcentage de l'envoi relevé, appliqué au montant de l'annonce
  const pctFrais = d.amount ? wq.fee / d.amount : 0;
  const ligne = (nom, rate, frais, date) => ({ nom, taux: Math.round(1e4 / rate) / 1e4, cout: r2(montant / rate / (1 - frais)), date: (date || '').slice(0, 10) });
  return {
    vrai: Math.round(1e4 / (wq.rate)) / 1e4, // Wise change au taux du marché (markup 0)
    wise: ligne('Wise', wq.rate, pctFrais, wq.dateCollected),
    banques: liste.map(p => ligne(p.name, q(p).rate, 0, q(p).dateCollected)).sort((x, y) => x.cout - y.cout),
    pays: ici.length ? pays : null,
  };
}

async function change(request, env, url, ctx) {
  const de = (url.searchParams.get('de') || '').toUpperCase(), vers = (url.searchParams.get('vers') || '').toUpperCase();
  const montant = parseFloat(url.searchParams.get('montant')), pays = (url.searchParams.get('pays') || '').toUpperCase().slice(0, 2);
  if (!DEV.test(de) || !DEV.test(vers) || de === vers || !(montant > 0 && montant < 1e6)) return json({ erreur: 'paramètres' }, 400);
  // Wise relève les prix pour un envoi donné : on demande toujours le même envoi (500 dans la devise de départ) pour profiter du cache
  const src = `${API}?sourceCurrency=${vers}&targetCurrency=${de}&sendAmount=500`;
  const cache = caches.default, cle = new Request(src);
  let r = await cache.match(cle);
  if (!r) {
    const f = await fetch(src, { headers: { accept: 'application/json' } }).catch(() => null);
    if (!f || !f.ok) return json({ erreur: 'Wise' }, 502);
    r = new Response(await f.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=21600' } });
    ctx.waitUntil(cache.put(cle, r.clone()));
  }
  const res = calculer(await r.json(), montant, pays);
  return res ? json(res, 200, 'public, max-age=3600') : json({ erreur: 'Wise' }, 502);
}

export function routeWise(request, env, url, ctx) {
  if (url.pathname === '/api/wise/change' && request.method === 'GET') return change(request, env, url, ctx);
  return null;
}
