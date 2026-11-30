// « Me prévenir » des sorties (30/11/2026, écran #/sorties, sorties.js) : la veille d'une sortie, vers 18 h à Paris,
// une notification part sur les téléphones de chaque personne qui l'a demandé (table public.rappels_sorties),
// par la fonction Supabase « notifier » (sans type : la personne l'a demandé elle-même). Ensuite la ligne est cochée
// envoye = true, pour ne jamais l'envoyer deux fois. Appelé par le cron horaire du Worker (worker.js) ; rien à 17 h 23,
// 19 h 23… : seul le passage de 18 h (heure de Paris) envoie.

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const entetes = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY });

// Date et heure à Paris (exportées pour les essais)
export function paris(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  const jour = `${p.year}-${p.month}-${p.day}`;
  const demain = new Date(Date.UTC(+p.year, +p.month - 1, +p.day + 1)).toISOString().slice(0, 10);
  return { jour, demain, heure: +p.hour };
}
export function texteRappel(nom) { return { titre: 'Demain : ' + nom, texte: 'Sortie demain en magasin. Ouvre CallIt! pour voir les produits.' }; }

export async function envoyerRappels(env, maintenant = new Date(), forcer = false) {
  if (!env.SUPABASE_SERVICE_KEY) return 0;
  const { demain, heure } = paris(maintenant);
  if (heure !== 18 && !forcer) return 0;
  const r = await fetch(`${SUPA}/rest/v1/rappels_sorties?select=user_id,sortie,nom&jour=eq.${demain}&envoye=is.false&limit=5000`, { headers: entetes(env) });
  if (!r.ok) return 0;
  const lignes = await r.json();
  const parSortie = new Map();
  for (const l of lignes) { const k = l.sortie + '|' + l.nom; if (!parSortie.has(k)) parSortie.set(k, { sortie: l.sortie, nom: l.nom, comptes: [] }); parSortie.get(k).comptes.push(l.user_id); }
  let n = 0;
  for (const g of parSortie.values()) {
    const { titre, texte } = texteRappel(g.nom);
    for (let i = 0; i < g.comptes.length; i += 500) {
      const comptes = g.comptes.slice(i, i + 500);
      const e = await fetch(SUPA + '/functions/v1/notifier', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' }, body: JSON.stringify({ comptes, titre, texte, lien: '#/sorties' }) });
      if (!e.ok) continue; // pas coché : réessayé au passage suivant seulement si c'est encore 18 h, sinon perdu (rare)
      const ids = comptes.map(encodeURIComponent).join(',');
      await fetch(`${SUPA}/rest/v1/rappels_sorties?sortie=eq.${encodeURIComponent(g.sortie)}&user_id=in.(${ids})`, { method: 'PATCH', headers: { ...entetes(env), 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ envoye: true }) });
      n += comptes.length;
    }
  }
  return n;
}
