// Lives annoncés par les vendeurs (14/12/2026, outils/supabase/lives.sql, écran lives.js de l'appli).
// Toutes les 5 minutes (cron du Worker) :
//   1. Live tout juste publié : chaque membre qui a une de ses cartes dans ses envies reçoit « Ta carte passe en live »
//      (type « cartes » : coupé par ceux qui l'ont coupé dans leurs Réglages). Le vendeur n'est jamais prévenu lui-même.
//   2. Live qui commence : ceux qui ont touché « Me prévenir au début » (sans type : ils l'ont demandé) et, si le vendeur a
//      laissé « Rappel aux membres au début », les membres qui ont une de ses cartes en envie (type « cartes »).
// Jamais d'e-mail (règle du projet). Chaque texte part dans la langue du téléphone (table appareils, colonne langue).
// On coche d'abord la case du live (annonce_envoyee, debut_envoye), on envoie ensuite : deux passages ne doublent rien.

import { lireTout } from './rappels.js';
const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
const entetes = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY });
const NOM_PLATEFORME = { ebay: 'eBay Live', whatnot: 'Whatnot', tiktok: 'TikTok', autre: '' };
const LOCALES = { fr: 'fr-FR', en: 'en-GB', it: 'it-IT', de: 'de-DE', es: 'es-ES' };
const T = {
  fr: { annonce: 'Ta carte passe en live', annonceN: '{n} de tes cartes passent en live', chez: '{carte} chez {pseudo}, {quand}{sur}.', sur: ' sur {p}',
    debut: 'C’est parti chez {pseudo}', debutCarte: 'Le live a commencé, ton {carte} est au programme.', debutSimple: 'Le live « {titre} » a commencé.', vendeur: 'un vendeur' },
  en: { annonce: 'Your card is going live', annonceN: '{n} of your cards are going live', chez: '{carte} with {pseudo}, {quand}{sur}.', sur: ' on {p}',
    debut: '{pseudo} is live now', debutCarte: 'The live has started, your {carte} is on the list.', debutSimple: 'The live “{titre}” has started.', vendeur: 'a seller' },
  it: { annonce: 'La tua carta va in live', annonceN: '{n} delle tue carte vanno in live', chez: '{carte} da {pseudo}, {quand}{sur}.', sur: ' su {p}',
    debut: 'Si parte da {pseudo}', debutCarte: 'Il live è iniziato, la tua {carte} è in programma.', debutSimple: 'Il live «{titre}» è iniziato.', vendeur: 'un venditore' },
  de: { annonce: 'Deine Karte ist bald live', annonceN: '{n} deiner Karten sind bald live', chez: '{carte} bei {pseudo}, {quand}{sur}.', sur: ' auf {p}',
    debut: '{pseudo} ist jetzt live', debutCarte: 'Der Livestream hat begonnen, deine Karte {carte} ist dabei.', debutSimple: 'Der Livestream „{titre}“ hat begonnen.', vendeur: 'ein Verkäufer' },
  es: { annonce: 'Tu carta sale en directo', annonceN: '{n} de tus cartas salen en directo', chez: '{carte} con {pseudo}, {quand}{sur}.', sur: ' en {p}',
    debut: '{pseudo} ya está en directo', debutCarte: 'El directo ha empezado, tu {carte} está en el programa.', debutSimple: 'El directo «{titre}» ha empezado.', vendeur: 'un vendedor' }
};
const remplir = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
const langueOk = l => (T[l] ? l : 'en');

// Date du live dans la langue du téléphone, à l'heure de Paris (l'Europe d'abord ; le fuseau du téléphone n'est pas connu)
export function quandTexte(debut, langue) {
  const d = new Date(debut);
  try {
    const loc = LOCALES[langue] || 'en-GB';
    const j = new Intl.DateTimeFormat(loc, { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    const h = new Intl.DateTimeFormat(loc, { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(d);
    return langue === 'fr' ? j + ' à ' + h.replace(':', ' h ') : j + ', ' + h;
  }
  catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
}
const nomCarte = (c, langue) => (c && c.n && (c.n[langue] || c.n.en || c.n.fr)) || '';

// Textes exportés pour les essais. cartes = les cartes du live qui sont dans les envies de ce membre.
export function texteAnnonce(live, pseudo, cartes, langue) {
  const t = T[langueOk(langue)], p = NOM_PLATEFORME[live.plateforme];
  const titre = cartes.length > 1 ? remplir(t.annonceN, { n: cartes.length }) : t.annonce;
  const carte = cartes.length > 1 ? cartes.slice(0, 2).map(c => nomCarte(c, langue)).join(', ') + (cartes.length > 2 ? '…' : '') : nomCarte(cartes[0], langue);
  return { titre, texte: remplir(t.chez, { carte, pseudo: pseudo || t.vendeur, quand: quandTexte(live.debut, langueOk(langue)), sur: p ? remplir(t.sur, { p }) : '' }) };
}
export function texteDebut(live, pseudo, cartes, langue) {
  const t = T[langueOk(langue)];
  return { titre: remplir(t.debut, { pseudo: pseudo || t.vendeur }),
    texte: cartes.length ? remplir(t.debutCarte, { carte: nomCarte(cartes[0], langue) }) : remplir(t.debutSimple, { titre: live.titre }) };
}

async function lire(env, chemin) {
  const r = await fetch(SUPA + chemin, { headers: entetes(env) });
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + chemin.split('?')[0]);
  return r.json();
}
const cocher = (env, id, champ) => fetch(`${SUPA}/rest/v1/lives?id=eq.${id}&${champ}=is.false`, { method: 'PATCH',
  headers: { ...entetes(env), 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ [champ]: true }) }).then(r => r.ok ? r.json() : []).then(l => l.length > 0);
const liste = a => a.map(x => '"' + String(x).replace(/["\\]/g, '') + '"').join(',');

// Membres qui ont une des cartes en envie : Map(user → [cartes du live])
async function envieux(env, live) {
  const cartes = Array.isArray(live.cartes) ? live.cartes.filter(c => c && typeof c.k === 'string') : [];
  const m = new Map(); if (!cartes.length) return m;
  const parCle = new Map(cartes.map(c => [c.k, c]));
  const l = await lireTout(env, `/rest/v1/collection_items?select=user_id,cle:data->>key&kind=eq.wish&deleted=is.false&data->>key=in.(${encodeURIComponent(liste([...parCle.keys()]))})&order=user_id,id`);
  for (const r of l) { if (r.user_id === live.user_id || !parCle.has(r.cle)) continue; if (!m.has(r.user_id)) m.set(r.user_id, []); const a = m.get(r.user_id); if (!a.includes(parCle.get(r.cle))) a.push(parCle.get(r.cle)); }
  return m;
}
async function pseudoDe(env, uid) {
  try { const l = await lire(env, `/rest/v1/sl_profils?select=pseudo&user_id=eq.${uid}`); return (l[0] && l[0].pseudo) || ''; } catch (e) { return ''; }
}
// Langue du téléphone de chaque compte (le premier appareil trouvé)
async function langues(env, comptes) {
  const m = new Map();
  for (let i = 0; i < comptes.length; i += 100) {
    const l = await lireTout(env, `/rest/v1/appareils?select=user_id,langue&user_id=in.(${comptes.slice(i, i + 100).join(',')})&order=user_id`).catch(() => []);
    for (const r of l) if (!m.has(r.user_id)) m.set(r.user_id, r.langue);
  }
  return m;
}
// Une notification par compte (texte propre à chacun : ses cartes, sa langue) ; seulement les comptes qui ont un téléphone
async function envoyer(env, live, dest, type, faire) {
  const comptes = [...dest.keys()]; if (!comptes.length) return 0;
  const lg = await langues(env, comptes), pseudo = await pseudoDe(env, live.user_id);
  // On regroupe ceux qui recevront exactement le même texte : un appel à « notifier » par groupe
  const groupes = new Map();
  for (const u of comptes) {
    if (!lg.has(u)) continue; // pas de téléphone avec l'appli : rien à envoyer
    const { titre, texte } = faire(live, pseudo, dest.get(u), lg.get(u));
    const k = titre + '\n' + texte; if (!groupes.has(k)) groupes.set(k, { titre, texte, comptes: [] }); groupes.get(k).comptes.push(u);
  }
  let n = 0;
  for (const g of groupes.values()) {
    for (let i = 0; i < g.comptes.length; i += 500) {
      const corps = { comptes: g.comptes.slice(i, i + 500), titre: g.titre, texte: g.texte, lien: '#/lives/' + live.id, ...(type ? { type } : {}) };
      const r = await fetch(SUPA + '/functions/v1/notifier', { method: 'POST', headers: { ...entetes(env), 'content-type': 'application/json' }, body: JSON.stringify(corps) }).catch(() => null);
      if (r && r.ok) n += corps.comptes.length;
    }
  }
  return n;
}

export async function verifierLives(env, maintenant = Date.now()) {
  if (!env.SUPABASE_SERVICE_KEY) return;
  const ici = new Date(maintenant).toISOString();
  const champs = 'id,user_id,plateforme,titre,debut,cartes,rappel';
  // 1. Annonces : live publié il y a plus de 2 minutes (le vendeur a le temps de corriger une faute), pas encore commencé
  let nouveaux = [];
  try { nouveaux = await lire(env, `/rest/v1/lives?select=${champs}&annonce_envoyee=is.false&annule=is.false&masque=is.false&debut=gt.${ici}&cree=lt.${new Date(maintenant - 120000).toISOString()}&order=cree&limit=20`); }
  catch (e) { console.log('lives:', String(e)); return; } // table absente (lives.sql pas encore lancé) : rien
  for (const live of nouveaux) {
    try { if (await cocher(env, live.id, 'annonce_envoyee')) await envoyer(env, live, await envieux(env, live), 'cartes', texteAnnonce); }
    catch (e) { console.log('lives: annonce', live.id, String(e)); }
  }
  // 2. Début : entre l'heure annoncée et 30 minutes après (plus tard, on n'envoie plus : le live est peut-être fini)
  let debuts = [];
  try { debuts = await lire(env, `/rest/v1/lives?select=${champs}&debut_envoye=is.false&annule=is.false&masque=is.false&debut=lte.${ici}&debut=gt.${new Date(maintenant - 1800000).toISOString()}&limit=20`); }
  catch (e) { return; }
  for (const live of debuts) {
    try {
      if (!(await cocher(env, live.id, 'debut_envoye'))) continue;
      const env1 = live.rappel ? await envieux(env, live) : new Map();
      const demandes = await lireTout(env, `/rest/v1/lives_rappels?select=user_id&live_id=eq.${live.id}&order=user_id`).catch(() => []);
      // Ceux qui l'ont demandé : sans type (jamais filtré) ; les autres : type « cartes »
      const dem = new Map(demandes.filter(r => r.user_id !== live.user_id).map(r => [r.user_id, env1.get(r.user_id) || []]));
      for (const u of dem.keys()) env1.delete(u);
      await envoyer(env, live, dem, null, texteDebut);
      await envoyer(env, live, env1, 'cartes', texteDebut);
    } catch (e) { console.log('lives: début', live.id, String(e)); }
  }
}
