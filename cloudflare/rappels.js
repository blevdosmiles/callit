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
// Dans la langue du téléphone (17/12/2026 : le rappel partait en français pour tout le monde)
const RAPPEL = {
  fr: ['Demain : ', 'Sortie demain en magasin. Ouvre CallIt! pour voir les produits.'],
  en: ['Tomorrow: ', 'In stores tomorrow. Open CallIt! to see the products.'],
  de: ['Morgen: ', 'Ab morgen im Handel. Öffne CallIt!, um die Produkte zu sehen.'],
  es: ['Mañana: ', 'Mañana en tiendas. Abre CallIt! para ver los productos.'],
  it: ['Domani: ', 'Domani in negozio. Apri CallIt! per vedere i prodotti.']
};
export function texteRappel(nom, langue = 'fr') { const t = RAPPEL[langue] || RAPPEL.en; return { titre: t[0] + nom, texte: t[1] }; }

// Lecture d'une table page par page : Supabase ne rend que 1 000 lignes par demande, quel que soit « limit », et sans
// erreur. Au-delà, une partie des membres n'était plus prévenue (17/12/2026). chemin : sans limit ni offset.
export async function lireTout(env, chemin, max = 50000) {
  const out = [];
  for (let debut = 0; debut < max; debut += 1000) {
    const r = await fetch(`${SUPA}${chemin}${chemin.includes('?') ? '&' : '?'}limit=1000&offset=${debut}`, { headers: entetes(env) });
    if (!r.ok) { const e = new Error('Supabase ' + r.status); e.status = r.status; throw e; }
    const l = await r.json(); out.push(...l);
    if (l.length < 1000) break;
  }
  return out;
}
// Langue du téléphone de chaque compte (le premier appareil trouvé), par paquets de 100 comptes
async function languesDe(env, comptes) {
  const m = new Map();
  for (let i = 0; i < comptes.length; i += 100) {
    const l = await lireTout(env, `/rest/v1/appareils?select=user_id,langue&user_id=in.(${comptes.slice(i, i + 100).map(encodeURIComponent).join(',')})&order=user_id`).catch(() => []);
    for (const x of l) if (!m.has(x.user_id)) m.set(x.user_id, x.langue);
  }
  return m;
}

export async function envoyerRappels(env, maintenant = new Date(), forcer = false) {
  if (!env.SUPABASE_SERVICE_KEY) return 0;
  const { demain, heure } = paris(maintenant);
  if (heure !== 18 && !forcer) return 0;
  let lignes;
  try { lignes = await lireTout(env, `/rest/v1/rappels_sorties?select=user_id,sortie,nom&jour=eq.${demain}&envoye=is.false&order=user_id,sortie`); }
  catch (e) { console.log('rappels: lecture refusée', e.status, 'rappels_sorties'); return 0; }
  const lg = await languesDe(env, [...new Set(lignes.map(l => l.user_id))]);
  const parSortie = new Map();
  for (const l of lignes) {
    const langue = RAPPEL[lg.get(l.user_id)] ? lg.get(l.user_id) : (lg.has(l.user_id) ? 'en' : 'fr'); // sans téléphone connu : rien ne partira, la ligne est quand même cochée
    const k = l.sortie + '|' + l.nom + '|' + langue;
    if (!parSortie.has(k)) parSortie.set(k, { sortie: l.sortie, nom: l.nom, langue, comptes: [] }); parSortie.get(k).comptes.push(l.user_id);
  }
  let n = 0;
  for (const g of parSortie.values()) {
    const { titre, texte } = texteRappel(g.nom, g.langue);
    for (let i = 0; i < g.comptes.length; i += 100) { // 100 : la liste des comptes part dans l'adresse du « coché »
      const comptes = g.comptes.slice(i, i + 100);
      const e = await fetch(SUPA + '/functions/v1/notifier', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' }, body: JSON.stringify({ comptes, titre, texte, lien: '#/sorties' }) });
      if (!e.ok) continue; // pas coché : réessayé au passage suivant seulement si c'est encore 18 h, sinon perdu (rare)
      const ids = comptes.map(encodeURIComponent).join(',');
      await fetch(`${SUPA}/rest/v1/rappels_sorties?sortie=eq.${encodeURIComponent(g.sortie)}&user_id=in.(${ids})`, { method: 'PATCH', headers: { ...entetes(env), 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ envoye: true }) });
      n += comptes.length;
    }
  }
  return n;
}

// Nouvelle sortie annoncée (30/11/2026, demande de Jérémie) : quand une sortie Europe/États-Unis apparaît dans
// data/sorties.json (ajoutée à la main ou par la veille des annonces officielles), une notification part une seule
// fois sur les téléphones qui ont gardé le type « sorties » (Réglages de l'appli). La table public.sorties_annoncees
// garde les sorties déjà annoncées ; la toute première fois (table vide), on y range tout sans rien envoyer.
// Seulement Pokémon hors Japon (type « Sorties Pokémon ») : les autres jeux et le Japon restent dans le calendrier sans notification.
const ANNONCE = {
  fr: ['Nouvelle sortie annoncée', 'En magasin le {0}. Touche « Me prévenir » pour un rappel la veille.', 'fr-FR'],
  en: ['New release announced', 'In stores on {0}. Tap “Notify me” for a reminder the day before.', 'en-GB'],
  de: ['Neue Erscheinung angekündigt', 'Im Handel ab {0}. Tippe auf „Benachrichtige mich“ für eine Erinnerung am Vortag.', 'de-DE'],
  es: ['Nuevo lanzamiento anunciado', 'En tiendas el {0}. Toca «Avísame» para un aviso la víspera.', 'es-ES'],
  it: ['Nuova uscita annunciata', 'In negozio il {0}. Tocca «Avvisami» per un promemoria il giorno prima.', 'it-IT']
};
export function texteAnnonce(s, langue) {
  const t = ANNONCE[langue] || ANNONCE.en;
  const [a, m, j] = s.d.split('-').map(Number);
  const date = new Intl.DateTimeFormat(t[2], j ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, j || 1)));
  const nom = (s.n && (s.n[langue] || s.n.en || s.n.fr)) || '';
  return { titre: t[0] + (langue === 'fr' ? ' : ' : ': ') + nom, texte: t[1].replace('{0}', date) };
}
export async function annoncerSorties(env, maintenant = new Date()) {
  if (!env.SUPABASE_SERVICE_KEY || !env.ASSETS) return 0;
  const f = await env.ASSETS.fetch('https://callitcards.com/data/sorties.json');
  if (!f.ok) return 0;
  const { jour } = paris(maintenant);
  const toutes = ((await f.json()).sorties || []).filter(s => s && s.id && s.d);
  let deja;
  try { deja = await lireTout(env, '/rest/v1/sorties_annoncees?select=id&order=id'); }
  catch (e) { console.log('rappels: lecture refusée', e.status, 'sorties_annoncees'); return 0; }
  const vues = new Set(deja.map(x => x.id));
  const nouvelles = toutes.filter(s => !vues.has(s.id));
  if (!nouvelles.length) return 0;
  const ranger = ids => fetch(`${SUPA}/rest/v1/sorties_annoncees`, { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json', prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(ids.map(id => ({ id }))) });
  if (!vues.size) { await ranger(nouvelles.map(s => s.id)); return 0; } // première fois : rien n'est « nouveau »
  // à venir seulement (jour pas encore passé, ou mois pas encore passé) et hors Japon
  const aVenir = s => (s.jeu || 'pkm') === 'pkm' && s.zone !== 'jp' && (s.d.length === 10 ? s.d >= jour : s.d >= jour.slice(0, 7));
  let a;
  try { a = await lireTout(env, '/rest/v1/appareils?select=user_id,langue&types=cs.{sorties}&order=user_id,jeton'); }
  catch (e) { console.log('rappels: lecture refusée', e.status, 'appareils'); return 0; }
  const parLangue = new Map();
  for (const x of a) { const l = ANNONCE[x.langue] ? x.langue : 'en'; if (!parLangue.has(l)) parLangue.set(l, new Set()); parLangue.get(l).add(x.user_id); }
  let n = 0;
  for (const s of nouvelles) {
    // On range d'abord, on envoie ensuite : si le rangement échoue, rien ne part (réessayé au passage suivant). Dans
    // l'autre ordre, un rangement raté renvoyait la même annonce à tout le monde à chaque heure (17/12/2026).
    const r = await ranger([s.id]).catch(() => null);
    if (!r || !r.ok) { console.log('rappels: sortie pas rangée', s.id, r && r.status); continue; }
    if (aVenir(s)) for (const [langue, set] of parLangue) {
      const tous = [...set], { titre, texte } = texteAnnonce(s, langue);
      for (let i = 0; i < tous.length; i += 500) {
        const e = await fetch(SUPA + '/functions/v1/notifier', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' }, body: JSON.stringify({ comptes: tous.slice(i, i + 500), type: 'sorties', titre, texte, lien: '#/sorties' }) });
        if (e.ok) n++;
      }
    }
  }
  return n;
}
