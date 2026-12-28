// Liste de cadeaux partagée (26/12/2026) : callitcards.com/liste-ab3cd4.
// L'appli envoie un dossier de « Mes envies » (liste.js), reçoit un code et une clé. Le lien ouvre l'appli sur #/liste/<code>, sans compte.
// Un proche qui prend un cadeau le réserve : les autres proches voient « Offert par Marie » (« Déjà pris » sans prénom), le propriétaire ne voit rien (sa demande porte sa
// clé : le serveur ne lui envoie pas les réservations).
//
// Rangement : R2 (bucket callit-site). listes/<code>.json : prénom écrit par le propriétaire, nom du dossier, clés des cartes, Pokémon et
// illustrateurs suivis, et parmi leurs cartes celles qu'il a déjà. listes/<code>-offres.json : cadeau → empreinte du téléphone qui l'a réservé
// et heure, avec le prénom qu'il a écrit s'il l'a voulu (montré aux autres proches, jamais au propriétaire). Aucune adresse. Effacé quand le propriétaire arrête le partage, ou un an après sa dernière mise à jour.
import { tropDEnvois } from './analyse.js';

const DOSSIER = 'listes/', AN = 365 * 864e5;
const SANS_REPONSE = 3 * 864e5; // réservé sans dire « acheté » : le cadeau redevient libre après 3 jours
const LETTRES = 'abcdefghjkmnpqrstuvwxyz23456789';
export const LISTE = /^\/liste-([a-hj-km-np-z2-9]{6})\/?$/;
const API = /^\/api\/liste(?:\/([a-hj-km-np-z2-9]{6})(\/offre)?)?$/;
const CLE = /^[^\s<>"'&\\]{2,70}$/; // clé d'une carte, d'un scellé (sealed:123) ou d'un objet (objet:etb)
const JEUX = ['pkm', 'mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg'], LANGUES = ['fr', 'en', 'it', 'es', 'de'];
const CORS = { 'access-control-allow-origin': '*' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const texte = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const hasard = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTRES[b % LETTRES.length]).join('');
async function empreinte(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
const cles = (t, n) => [...new Set((Array.isArray(t) ? t : []).filter(k => typeof k === 'string' && CLE.test(k)))].slice(0, n);
const langue = l => (typeof l === 'string' && /^[a-z]{2}(-[a-z]{2})?$/.test(l) ? l : '');

// Ce que l'appli envoie, relu champ par champ
function propre(d) {
  const vus = new Set(), envies = [];
  for (const x of Array.isArray(d.envies) ? d.envies : []) {
    if (!x || typeof x.k !== 'string' || !CLE.test(x.k) || vus.has(x.k)) continue;
    vus.add(x.k); envies.push(langue(x.l) ? { k: x.k, l: x.l } : { k: x.k }); if (envies.length === 200) break;
  }
  const p = d.plus || {};
  return {
    nom: texte(d.nom, 24), dossier: texte(d.dossier, 40), jeu: JEUX.includes(d.jeu) ? d.jeu : 'pkm', lang: LANGUES.includes(d.lang) ? d.lang : 'fr',
    cartes: langue(d.cartes), langues: [...new Set((Array.isArray(d.langues) ? d.langues : []).map(langue).filter(Boolean))].slice(0, 20),
    envies, pkm: (Array.isArray(d.pkm) ? d.pkm : []).map(x => String(x)).filter(x => /^\d{1,5}$/.test(x)).slice(0, 12),
    art: (Array.isArray(d.art) ? d.art : []).map(x => texte(x, 60)).filter(Boolean).slice(0, 12), eues: cles(d.eues, 3000),
    plus: { figurines: p.figurines === true, peluches: p.peluches === true, protections: p.protections === true },
  };
}
async function lireListe(env, code) {
  const o = await env.R2.get(DOSSIER + code + '.json'); if (!o) return null;
  const a = await o.json().catch(() => null); if (!a) return null;
  if (a.maj + AN < Date.now()) { await effacer(env, code); return null; }
  return a;
}
const ecrire = (env, code, a) => env.R2.put(DOSSIER + code + '.json', JSON.stringify(a), { httpMetadata: { contentType: 'application/json' } });
const effacer = (env, code) => env.R2.delete([DOSSIER + code + '.json', DOSSIER + code + '-offres.json']);
const encore = o => o.a || o.t + SANS_REPONSE > Date.now();

// Change les réservations : l'écriture ne passe que si personne d'autre n'a écrit entre la lecture et elle (deux proches en même temps)
async function changerOffres(env, code, changer) {
  const c = DOSSIER + code + '-offres.json';
  for (let essai = 0; essai < 8; essai++) {
    if (essai) await new Promise(r => setTimeout(r, Math.random() * 25 * essai));
    const o = await env.R2.get(c), l = (o && await o.json().catch(() => null)) || {};
    for (const k in l) if (!encore(l[k])) delete l[k];
    const refus = changer(l); if (refus) return refus;
    if (await env.R2.put(c, JSON.stringify(l), { httpMetadata: { contentType: 'application/json' }, onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) })) return null;
  }
  return 'réessaie';
}
async function corps(request, max) {
  const brut = await request.text(); if (brut.length > max) return null;
  try { const d = JSON.parse(brut); return d && typeof d === 'object' ? d : null; } catch (e) { return null; }
}

export async function routeListe(request, env, url) {
  const r = API.exec(url.pathname); if (!r) return null;
  const [, code, offre] = r, m = request.method;
  if (m === 'OPTIONS') return new Response(null, { headers: { ...CORS, 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  if (m !== 'GET' && await tropDEnvois(env, request)) return json({ erreur: 'trop' }, 429);
  if (!code) {
    if (m !== 'POST') return json({ erreur: 'méthode' }, 405);
    const d = await corps(request, 150000); if (!d) return json({ erreur: 'illisible' }, 400);
    const a = propre(d); if (!a.envies.length && !a.pkm.length && !a.art.length) return json({ erreur: 'liste vide' }, 400);
    const cle = hasard(24); let neuf = '';
    for (let n = 0; n < 6 && !neuf; n++) { const c = hasard(6); if (!(await env.R2.head(DOSSIER + c + '.json'))) neuf = c; }
    if (!neuf) return json({ erreur: 'réessaie' }, 503);
    await ecrire(env, neuf, { v: 1, cree: Date.now(), maj: Date.now(), cle: await empreinte(cle), ...a });
    return json({ code: neuf, cle, url: 'https://callitcards.com/liste-' + neuf });
  }
  const a = await lireListe(env, code); if (!a) return json({ erreur: 'introuvable' }, 404);
  if (offre) {
    if (m !== 'POST') return json({ erreur: 'méthode' }, 405);
    const d = await corps(request, 1000);
    if (!d || typeof d.k !== 'string' || !CLE.test(d.k) || typeof d.jeton !== 'string' || !/^[a-z0-9]{16,40}$/.test(d.jeton)) return json({ erreur: 'illisible' }, 400);
    const j = await empreinte(d.jeton), refus = await changerOffres(env, code, l => {
      const o = Object.hasOwn(l, d.k) ? l[d.k] : null;
      if (o && o.j !== j) return 'pris';
      if (d.quoi === 'annule') { delete l[d.k]; return null; }
      if (!o && Object.keys(l).length >= 300) return 'trop';
      const n = typeof d.nom === 'string' ? texte(d.nom, 24) : (o && o.n) || '';
      l[d.k] = { j, ...(n ? { n } : {}), t: o ? o.t : Date.now(), ...(d.quoi === 'achete' || (o && o.a) ? { a: 1 } : {}) };
      return null;
    });
    return refus ? json({ erreur: refus }, refus === 'pris' ? 409 : 503) : json({ ok: true });
  }
  if (m === 'GET') {
    const { cle, v, cree, ...pub } = a, sienne = url.searchParams.has('cle') && await empreinte(url.searchParams.get('cle')) === cle;
    if (sienne) return json({ ...pub, sienne: true }); // le propriétaire : ses cadeaux réservés restent une surprise
    const o = await env.R2.get(DOSSIER + code + '-offres.json'), l = (o && await o.json().catch(() => null)) || {};
    const jeton = url.searchParams.get('j'), j = jeton ? await empreinte(jeton) : '', offres = {}, par = {};
    for (const k in l) if (encore(l[k])) { offres[k] = l[k].j === j ? (l[k].a ? 'achete' : 'moi') : 'pris'; if (l[k].n && offres[k] === 'pris') par[k] = l[k].n; }
    return json({ ...pub, offres, par });
  }
  if (await empreinte(url.searchParams.get('cle') || '') !== a.cle) return json({ erreur: 'introuvable' }, 404);
  if (m === 'DELETE') { await effacer(env, code); return json({ ok: true }); }
  if (m !== 'PUT') return json({ erreur: 'méthode' }, 405);
  const d = await corps(request, 150000); if (!d) return json({ erreur: 'illisible' }, 400);
  await ecrire(env, code, { v: 1, cree: a.cree, maj: Date.now(), cle: a.cle, ...propre(d) });
  return json({ ok: true });
}

// Aperçu du lien dans WhatsApp, Messenger… : « La liste de Lucas », dans la langue de celui qui partage
const TITRES = { fr: ['La liste de {0}', 'Liste de cadeaux', 'Choisis un cadeau, ça reste secret. Sans compte.'], en: ['{0}’s wishlist', 'Gift list', 'Pick a gift, it stays a secret. No account needed.'],
  it: ['La lista di {0}', 'Lista dei regali', 'Scegli un regalo, resta un segreto. Senza account.'], es: ['La lista de {0}', 'Lista de regalos', 'Elige un regalo, será un secreto. Sin cuenta.'], de: ['Wunschliste von {0}', 'Geschenkeliste', 'Such ein Geschenk aus, es bleibt geheim. Ohne Konto.'] };
export async function pageListe(env, url, reponse) {
  const code = (LISTE.exec(url.pathname) || [])[1], a = code && await lireListe(env, code), T = TITRES[(a && a.lang) || 'fr'];
  const titre = a && a.nom ? T[0].replace('{0}', () => a.nom) : T[1], met = v => ({ element(e) { e.setAttribute('content', v); } });
  return new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(titre + ' · CallIt!'); } })
    .on('head', { element(e) { e.append('<meta name="robots" content="noindex">', { html: true }); } })
    .on('meta[property="og:title"]', met(titre + (a && a.dossier ? ' · ' + a.dossier : ''))).on('meta[property="og:description"]', met(T[2])).on('meta[name="description"]', met(T[2]))
    .on('meta[property="og:url"]', met('https://callitcards.com/liste-' + (code || ''))).on('link[rel="canonical"]', { element(e) { e.remove(); } })
    .transform(reponse);
}
