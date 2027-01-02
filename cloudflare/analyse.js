// Lien court d'une analyse partagée (27/11/2026) : callitcards.com/zu42g, valable 7 jours (48 h jusqu'au 29/11/2026).
// Depuis le 29/11/2026 : l'onglet « Analyse publique » (avis des visiteurs,
// cloudflare/avis.js) s'ajoute quand le propriétaire le demande. L'onglet « Analyse CallIt! » reste la page d'avant.
// L'appli envoie les mesures (POST /api/analyse), reçoit le code, dessine l'image avec le lien en haut à droite,
// puis envoie l'image (PUT /api/analyse/<code>/image). La page du lien montre l'image, le résumé, le choix de la
// langue et l'invitation à analyser sa carte. Lien expiré ou inconnu : retour à l'accueil (« Analyse ta carte
// gratuitement »), car l'image reste sur Facebook bien après 48 h.
// Rangement : R2 (bucket callit-site), dossier analyses/. Rien de personnel : la photo de la carte et ses mesures.
// Effacement : chaque heure (scheduled, wrangler.jsonc), tout ce qui a passé 7 jours, avis des visiteurs compris,
// sauf les analyses gardées dans un compte (cloudflare/comptes.js : 50 dernières, effacées avec le compte).
import { routesAvis, traits, TA } from './avis.js';
import { routesPoints, PREMIERE } from './points.js';
import { compteDe, vivante, estGardee, nbDefs, usureDe, langueEx, garder, renommer, codesGardes, routesCompte, jetonDe } from './comptes.js';

const DUREE = 7 * 24 * 3600 * 1000;
const DOSSIER = 'analyses/';
// Sans 0/o, 1/l/i : un code se recopie sans erreur. Toujours au moins un chiffre : jamais un mot comme « icons ».
const LETTRES = 'abcdefghjkmnpqrstuvwxyz', CHIFFRES = '23456789', TOUT = LETTRES + CHIFFRES;
export const CODE = /^\/((?=[a-z]*[2-9])[a-hj-km-np-z2-9]{5})\/?$/;
const CARTE = /^[\w:.\-]{1,60}$/;
const IMAGE_MAX = 1500 * 1024;
const LANGUES = ['fr', 'en', 'it', 'es', 'de'];

const T = {
  fr: { sauve: 'Sauvegarder cette analyse', sauveS: 'Dans ton compte gratuit.', fond: 'Fond de la carte', neb: 'Avec nébuleuse', sans: 'Sans nébuleuse', orig: 'Photo originale', dosNon: 'L’arrière n’est pas photographié', verif: 'Défauts vérifiés par le propriétaire', corr: 'Corrigée par le propriétaire, note de l’appli : {0}', titre: 'Analyse de la carte', recto: 'Avant', verso: 'Arrière', auMieux: 'au mieux', cta: 'Analyse ta carte gratuitement', scan: 'Scanner ma collection', compte: 'Créer mon compte gratuit', expire: 'Lien valable jusqu’au {0}', note: 'Avis sur photo, à 1 ou 2 points près.', desc: 'Centrage mesuré avec CallIt! : avant, arrière et note estimée.', colT: 'Toute ta collection', colS: 'Scanne tes cartes une par une ou tout un classeur : CallIt! les reconnaît et suit leur cote.', barS: 'Une photo suffit.', tourne: 'Touche ou fais glisser pour la retourner, reste appuyé pour zoomer et inspecter', langue: 'Langue' },
  en: { sauve: 'Save this analysis', sauveS: 'In your free account.', fond: 'Card background', neb: 'With nebula', sans: 'No nebula', orig: 'Original photo', dosNon: 'Back not photographed', verif: 'Flaws checked by the owner', corr: 'Corrected by the owner, app grade: {0}', titre: 'Card analysis', recto: 'Front', verso: 'Back', auMieux: 'at best', cta: 'Analyze your card for free', scan: 'Scan my collection', compte: 'Create my free account', expire: 'Link valid until {0}', note: 'Opinion based on a photo, within 1 or 2 points.', desc: 'Centering measured with CallIt!: front, back and estimated grade.', colT: 'Your whole collection', colS: 'Scan your cards one by one or a whole binder: CallIt! recognizes them and tracks their value.', barS: 'One photo is enough.', tourne: 'Tap or drag to turn it over, press and hold to zoom in and inspect', langue: 'Language' },
  it: { sauve: 'Salva questa analisi', sauveS: 'Nel tuo account gratuito.', fond: 'Sfondo della carta', neb: 'Con nebulosa', sans: 'Senza nebulosa', orig: 'Foto originale', dosNon: 'Retro non fotografato', verif: 'Difetti verificati dal proprietario', corr: 'Corretta dal proprietario, voto dell’app: {0}', titre: 'Analisi della carta', recto: 'Fronte', verso: 'Retro', auMieux: 'al massimo', cta: 'Analizza la tua carta gratis', scan: 'Scansiona la mia collezione', compte: 'Crea il mio account gratuito', expire: 'Link valido fino al {0}', note: 'Parere su foto, con 1 o 2 punti di margine.', desc: 'Centratura misurata con CallIt!: fronte, retro e voto stimato.', colT: 'Tutta la tua collezione', colS: 'Scansiona le tue carte una per una o un intero raccoglitore: CallIt! le riconosce e ne segue il valore.', barS: 'Basta una foto.', tourne: 'Tocca o trascina per girarla, tieni premuto per ingrandire e ispezionare', langue: 'Lingua' },
  es: { sauve: 'Guardar este análisis', sauveS: 'En tu cuenta gratuita.', fond: 'Fondo de la carta', neb: 'Con nebulosa', sans: 'Sin nebulosa', orig: 'Foto original', dosNon: 'Reverso no fotografiado', verif: 'Defectos verificados por el propietario', corr: 'Corregida por el propietario, nota de la app: {0}', titre: 'Análisis de la carta', recto: 'Frente', verso: 'Reverso', auMieux: 'como máximo', cta: 'Analiza tu carta gratis', scan: 'Escanear mi colección', compte: 'Crear mi cuenta gratuita', expire: 'Enlace válido hasta el {0}', note: 'Opinión sobre foto, con 1 o 2 puntos de margen.', desc: 'Centrado medido con CallIt!: frente, reverso y nota estimada.', colT: 'Toda tu colección', colS: 'Escanea tus cartas una a una o un archivador entero: CallIt! las reconoce y sigue su valor.', barS: 'Basta una foto.', tourne: 'Toca o desliza para darle la vuelta, mantén pulsado para ampliar e inspeccionar', langue: 'Idioma' },
  de: { sauve: 'Diese Analyse speichern', sauveS: 'In deinem kostenlosen Konto.', fond: 'Hintergrund der Karte', neb: 'Mit Nebel', sans: 'Ohne Nebel', orig: 'Originalfoto', dosNon: 'Rückseite nicht fotografiert', verif: 'Mängel vom Besitzer geprüft', corr: 'Vom Besitzer korrigiert, Note der App: {0}', titre: 'Kartenanalyse', recto: 'Vorderseite', verso: 'Rückseite', auMieux: 'höchstens', cta: 'Analysiere deine Karte kostenlos', scan: 'Meine Sammlung scannen', compte: 'Kostenloses Konto erstellen', expire: 'Link gültig bis {0}', note: 'Einschätzung anhand eines Fotos, auf 1 bis 2 Punkte genau.', desc: 'Zentrierung gemessen mit CallIt!: Vorder- und Rückseite und geschätzte Note.', colT: 'Deine ganze Sammlung', colS: 'Scanne deine Karten einzeln oder einen ganzen Ordner: CallIt! erkennt sie und verfolgt ihren Wert.', barS: 'Ein Foto genügt.', tourne: 'Tippe oder ziehe zum Umdrehen, halte gedrückt zum Zoomen und Prüfen', langue: 'Sprache' },
};
/* Drapeaux des langues, les mêmes que dans l'appli (LANG_FLAG d'app/reglages.js). Avant le 29/12/2026 : FR, EN, IT… (« pq y a pas les drapeaux ? ») */
const DR = (() => { const F = b => `<svg viewBox="0 0 30 20" aria-hidden="true">${b}</svg>`, R = (x, w, f, y = 0, h = 20) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  return { fr: F(R(0, 10, '#002654') + R(10, 10, '#fff') + R(20, 10, '#CE1126')), it: F(R(0, 10, '#009246') + R(10, 10, '#fff') + R(20, 10, '#CE2B37')),
    en: F('<rect width="30" height="20" fill="#012169"/><path d="M0 0L30 20M30 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/><path d="M15 0V20M0 10H30" stroke="#fff" stroke-width="6"/><path d="M15 0V20M0 10H30" stroke="#C8102E" stroke-width="3.4"/>'),
    es: F(R(0, 30, '#AA151B') + R(0, 30, '#F1BF00', 5, 10)), de: F(R(0, 30, '#000', 0, 7) + R(0, 30, '#DD0000', 6.6, 6.8) + R(0, 30, '#FFCE00', 13.3, 6.7)) }; })();
const NOMS = { fr: 'Français', en: 'English', it: 'Italiano', es: 'Español', de: 'Deutsch' };
const LOCALE = { fr: 'fr-FR', en: 'en-GB', it: 'it-IT', es: 'es-ES', de: 'de-DE' };

// Corrections du propriétaire montrées sur la page (29/11/2026) : textes dans les 5 langues
const CORR_K = ['coins', 'bords', 'surface'];
const CORR_P = { coins: { fr: 'Coins', en: 'Corners', it: 'Angoli', es: 'Esquinas', de: 'Ecken' }, bords: { fr: 'Bords', en: 'Edges', it: 'Bordi', es: 'Bordes', de: 'Kanten' }, surface: { fr: 'Surface', en: 'Surface', it: 'Superficie', es: 'Superficie', de: 'Oberfläche' } };
const CORR_V = { mv: { fr: 'repère déplacé', en: 'marker moved', it: 'segno spostato', es: 'marca movida', de: 'Markierung verschoben' }, no: { fr: 'défaut retiré', en: 'defect removed', it: 'difetto tolto', es: 'defecto quitado', de: 'Mangel entfernt' }, ok: { fr: 'défaut confirmé', en: 'defect confirmed', it: 'difetto confermato', es: 'defecto confirmado', de: 'Mangel bestätigt' }, add: { fr: 'défaut ajouté', en: 'defect added', it: 'difetto aggiunto', es: 'defecto añadido', de: 'Mangel hinzugefügt' } };
const CORR_TAG = {
  rayure: { fr: 'rayure', en: 'scratch', it: 'graffio', es: 'rayón', de: 'Kratzer' }, pli: { fr: 'pli', en: 'crease', it: 'piega', es: 'pliegue', de: 'Knick' },
  tache: { fr: 'tache', en: 'stain', it: 'macchia', es: 'mancha', de: 'Fleck' }, coin_blanchi: { fr: 'coin blanchi', en: 'whitened corner', it: 'angolo sbiancato', es: 'esquina blanqueada', de: 'weiße Ecke' },
  coin_arrondi: { fr: 'coin arrondi', en: 'rounded corner', it: 'angolo arrotondato', es: 'esquina redondeada', de: 'runde Ecke' }, bord_blanchi: { fr: 'bord blanchi', en: 'whitened edge', it: 'bordo sbiancato', es: 'borde blanqueado', de: 'weiße Kante' },
  eclat: { fr: 'éclat au bord', en: 'edge chip', it: 'scheggiatura sul bordo', es: 'astilla en el borde', de: 'Kantenausbruch' },
  rien: { fr: 'il n’y avait rien', en: 'there was nothing', it: 'non c’era niente', es: 'no había nada', de: 'da war nichts' },
  cheveu: { fr: 'c’était un cheveu', en: 'it was a hair', it: 'era un capello', es: 'era un pelo', de: 'es war ein Haar' }, poussiere: { fr: 'c’était de la poussière', en: 'it was dust', it: 'era polvere', es: 'era polvo', de: 'es war Staub' },
  reflet: { fr: 'c’était un reflet', en: 'it was a reflection', it: 'era un riflesso', es: 'era un reflejo', de: 'es war eine Spiegelung' }, dessin: { fr: 'c’était le dessin de la carte', en: 'it was the card’s artwork', it: 'era il disegno della carta', es: 'era el dibujo de la carta', de: 'es war das Motiv der Karte' },
  pochette: { fr: 'c’était la pochette', en: 'it was the sleeve', it: 'era la bustina', es: 'era la funda', de: 'es war die Hülle' }, doigt: { fr: 'c’était une trace de doigt', en: 'it was a fingerprint', it: 'era un’impronta', es: 'era una huella', de: 'es war ein Fingerabdruck' },
  points_blancs: { fr: 'points blancs', en: 'white spots', it: 'punti bianchi', es: 'puntos blancos', de: 'weiße Punkte' }, coin_abime: { fr: 'coin abîmé', en: 'damaged corner', it: 'angolo rovinato', es: 'esquina dañada', de: 'beschädigte Ecke' },
  autre: { fr: 'autre', en: 'other', it: 'altro', es: 'otro', de: 'anderes' }
};
const corrTxt = (c, l) => { const p = (CORR_P[c.k] || {})[l] || CORR_P[c.k].en, v = CORR_V[c.v][l] || CORR_V[c.v].en, g = c.tag && CORR_TAG[c.tag] ? CORR_TAG[c.tag][l] || CORR_TAG[c.tag].en : '';
  return `${p} : ${v}${g ? ` (${g})` : ''}`.replace(' : ', l === 'fr' ? ' : ' : ': '); };
/* Défauts de l'analyse sur la page du lien (31/12/2026 : ouvrir chaque défaut, le contester ou en pointer un, « comme le
   centrage »). Places en % de la carte ; num : le numéro écrit sur l'image. L'écran lui-même est celui de l'appli (#/defauts?lien=…). */
const DEF_T = { degat: 1, usure: 1, pli: 1, ray: 1, tache: 1, doute: 1 };
const defauts = l => (Array.isArray(l) ? l : []).slice(0, 48).map(z => { const p = v => Number.isFinite(v) && v >= -4 && v <= 104 ? v : null;
  return z && CORR_K.includes(z.k) && (z.f === 'recto' || z.f === 'verso') && p(z.x) != null && p(z.y) != null ? { k: z.k, ty: DEF_T[z.ty] ? z.ty : '', f: z.f, x: z.x, y: z.y, t: Math.max(3, Math.min(30, +z.t || 6)), g: z.g === true, c: z.c === true, n: Math.max(0, Math.min(99, Math.round(+z.n) || 0)), q: parLangue(z.q, 90) } : null; }).filter(Boolean);
const TD = {
  fr: { n: '{0} défauts repérés', n1: '1 défaut repéré', ouvre: 'Ouvrir le défaut {0}' },
  en: { n: '{0} flaws found', n1: '1 flaw found', ouvre: 'Open flaw {0}' },
  it: { n: '{0} difetti rilevati', n1: '1 difetto rilevato', ouvre: 'Apri il difetto {0}' },
  es: { n: '{0} defectos detectados', n1: '1 defecto detectado', ouvre: 'Abrir el defecto {0}' },
  de: { n: '{0} Mängel gefunden', n1: '1 Mangel gefunden', ouvre: 'Mangel {0} öffnen' },
};
// Gros plan d'un défaut : la photo de la face en fond, agrandie autour de sa place (même cadrage que l'écran de l'appli)
function grosPlan(z, src, m) {
  const T100 = 100 + 2 * m, l = 2 * Math.max(5, z.t * 1.3) / T100, W = 1 / l, H = W * 88 / 63, p = (v, k) => (((v + m) / T100 * k - .5) / (k - 1) * 100).toFixed(2);
  return `background-image:url('${src}');background-size:${(W * 100).toFixed(1)}% ${(H * 100).toFixed(1)}%;background-position:${p(z.x, W)}% ${p(z.y, H)}%`;
}
// Un défaut vu des deux côtés (01/01/2027) : un seul numéro, la photo de l'avant collée à celle de l'arrière
const parNum = l => { const M = new Map(); l.forEach(z => { const c = z.n || 'i' + z.i; M.has(c) ? M.get(c).push(z) : M.set(c, [z]); }); return [...M.values()]; };
function blocDefauts(a, code, lang, fr, fv) {
  const src = { recto: fr, verso: fv }, m = a.marge ? 4 : 0, l = (a.defs || []).map((z, i) => ({ ...z, i })).filter(z => src[z.f]); if (!l.length) return '';
  const td = TD[lang], n = new Set(l.map(z => z.n || 'i' + z.i)).size;
  return `<section class="df" id="t-def"><div class="df-t"><h2>${esc(n > 1 ? td.n.replace('{0}', n) : td.n1)}</h2><p hidden></p></div>${CORR_K.map(k => { const g = l.filter(z => z.k === k); return g.length ? `<div class="df-g"><h3>${esc(CORR_P[k][lang])}</h3><div class="df-l">${parNum(g).map(p => { const t = p.map(z => `<a href="/#/defauts?lien=${code}&n=${z.i}&lang=${lang}" data-df="${z.i}" aria-label="${esc(td.ouvre.replace('{0}', z.n || z.i + 1))}${z.q[lang] ? ' : ' + esc(z.q[lang]) : ''}" style="${grosPlan(z, src[z.f], m)}"><b>${z.n || z.i + 1}</b></a>`).join(''); return p.length > 1 ? `<div class="df-2">${t}</div>` : t; }).join('')}</div></div>` : ''; }).join('')}<div class="df-b"></div></section>`;
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Un texte par langue (nom de la carte, set et numéro) : la page le montre dans la langue du visiteur (30/12/2026)
const parLangue = (o, n) => Object.fromEntries(LANGUES.map(l => [l, texte(o && o[l], n)]).filter(x => x[1]));
const nomDe = (a, l) => (a.noms || {})[l] || a.nom || '', infoDe = (a, l) => (a.infos || {})[l] || a.info || '';
const texte = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const pct = x => Number.isFinite(+x) && +x >= 0 && +x <= 100 ? Math.round(+x * 10) / 10 : null;
const note = x => Number.isFinite(+x) && +x >= 0 && +x <= 10 ? +x : null;
const hasard = (n, jeu) => { const a = crypto.getRandomValues(new Uint8Array(n)); return Array.from(a, b => jeu[b % jeu.length]).join(''); };
function nouveauCode() {
  const c = hasard(4, TOUT).split(''); c.splice(hasard(1, '01234')[0] | 0, 0, hasard(1, CHIFFRES)); return c.join('');
}
async function empreinte(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
}
const face = f => f && typeof f === 'object' && pct(f.lr) != null && pct(f.tb) != null ? { lr: pct(f.lr), tb: pct(f.tb), ...(traits(f.l) ? { l: traits(f.l) } : {}) } : null;

async function lire(env, code) {
  const o = await env.R2.get(DOSSIER + code + '.json');
  if (!o) return null;
  const a = await o.json().catch(() => null);
  return vivante(a) ? a : null; // gardée dans un compte : pas de date de fin (cloudflare/comptes.js)
}

// Change la fiche d'un lien. Les photos, l'image et la demande d'avis arrivent souvent en même temps : si un autre envoi l'a changée
// entre-temps, on la relit, pour n'effacer ni ses dates ni son choix (02/01/2027)
async function changerFiche(env, code, fn) {
  const k = DOSSIER + code + '.json';
  for (let n = 0; n < 8; n++) {
    const o = await env.R2.get(k); if (!o) return false;
    const a = await o.json(); fn(a);
    if (await env.R2.put(k, JSON.stringify(a), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) }, onlyIf: { etagMatches: o.etag } })) return true;
  }
  return false;
}

// Trop d'envois depuis la même adresse : refusé (règle Cloudflare « ratelimits », wrangler.jsonc)
export async function tropDEnvois(env, request) {
  if (!env.LIMITE) return false;
  const ip = request.headers.get('cf-connecting-ip') || 'inconnu';
  try { const { success } = await env.LIMITE.limit({ key: ip }); return !success; } catch (e) { return false; }
}
// Les envois d'un partage ont leur propre compte (revue du 23/12/2026) : un partage en fait 8 à 10 d'un coup (lien, deux faces,
// une image par langue, photos originales) et partageait ses 20 par minute avec les recherches eBay de la même personne.
async function tropDePartages(env, request) {
  if (!env.LIMITE_PARTAGE) return tropDEnvois(env, request);
  const ip = request.headers.get('cf-connecting-ip') || 'inconnu';
  try { const { success } = await env.LIMITE_PARTAGE.limit({ key: ip }); return !success; } catch (e) { return false; }
}

// Notes et corrections envoyées par l'appli, vérifiées (création d'un lien et analyse refaite)
const resultat = d => ({
    psa: note(d.psa), bgs: d.bgs === 0 ? 0 : note(d.bgs), cgc: d.cgc === 0 ? 0 : note(d.cgc), tag: d.tag === 0 ? 0 : note(d.tag),
    // Défauts validés ou retirés par celui qui partage (29/11/2026) : la note de l'appli, dite à côté de la note corrigée
    appli: d.appli == null ? null : note(d.appli),
    // … et la liste de ses corrections (partie, retiré / confirmé / ajouté, ce que c'était), pour que les visiteurs les voient
    corr: Array.isArray(d.corr) ? d.corr.slice(0, 12).filter(c => c && CORR_K.includes(c.k) && ['no', 'ok', 'add', 'mv'].includes(c.v)).map(c => ({ k: c.k, v: c.v, tag: CORR_TAG[c.tag] ? c.tag : '' })) : [],
});

/* Dos montré quand le verso n'est pas photographié (24/12/2026) : celui qui va avec la carte choisie. L'appli l'envoie
   (dos : 'intl' ou 'jp', règle dosDe d'attente-analyse.js) ; pour les liens d'avant, il se déduit de la clé de la carte.
   Japonais d'avant juillet 2001, autres jeux, carte inconnue : dos dessiné, à la couleur du jeu. */
const DOS_IMG = { intl: '/img/dos-pokemon.webp', jp: '/img/dos-pokemon-jp.webp' };
const DOS_JEU = { mtg: ['Magic', '#4a3426'], ygo: ['Yu-Gi-Oh!', '#5b3a1c'], op: ['One Piece', '#2b2b30'], lor: ['Lorcana', '#3a2f52'], fab: ['Flesh and Blood', '#3b2a24'], rb: ['Riftbound', '#1f3346'], gun: ['Gundam', '#2a3446'], dg: ['Digimon', '#3a2d1e'] };
const DOS_VIEUX_JP = /^ja:(PMCG\d|neo\d|CoroCoro-P|MP):/;
const dosOk = d => typeof d === 'string' ? (DOS_IMG[d] ? d : '') : undefined; // '' : dos dessiné ; absent : lien d'avant
const dosDuLien = a => a.dos != null ? a.dos : (/^en:/.test(a.carte) ? 'intl' : /^ja:/.test(a.carte) && !DOS_VIEUX_JP.test(a.carte) ? 'jp' : '');
function dosCarte(a, t) {
  const d = dosDuLien(a); if (d) return `<div class="c3f c3b" style="background-image:url('${DOS_IMG[d]}')"></div><span class="c3n">${esc(t.dosNon)}</span>`;
  const [nom, teinte] = DOS_JEU[(a.carte || '').split(':')[0]] || ['', ''];
  return `<div class="c3f c3b c3dos"${teinte ? ` style="--dos:${teinte}"` : ''}><div>${nom ? `<b>${esc(nom)}</b>` : ''}<span>${esc(t.dosNon)}</span></div></div>`;
}

/* « Sauvegarder » une analyse reçue par lien (31/12/2026 : « les analyses que je produis pour les gens, ils peuvent la récupérer
   sur leur compte »). La lecture (traits, défauts, corrections), en % de la carte photographiée avec 4 % de marge, est rangée à côté du
   lien : analyses/<code>-lecture.json, effacée avec lui. Chacun en garde sa copie dans son compte (app/analyses-gardees.js, lienPrendre).
   Elle sera affichée chez quelqu'un d'autre : rien que des nombres et des textes sans balise ni guillemet, sur une profondeur bornée. */
const neutre = (o, n = 0) => typeof o === 'number' ? (Number.isFinite(o) ? o : null) : typeof o === 'boolean' ? o
  : typeof o === 'string' ? o.replace(/[<>"`\\\u0000-\u001f\u007f]/g, ' ').replace(/'/g, '’').slice(0, 600)
  : !o || typeof o !== 'object' || n > 8 ? null : Array.isArray(o) ? o.slice(0, 80).map(x => neutre(x, n + 1))
  : Object.fromEntries(Object.entries(o).filter(([k]) => /^[a-zA-Z0-9]\w{0,40}$/.test(k)).slice(0, 80).map(([k, v]) => [k, neutre(v, n + 1)]));
const huit = l => Array.isArray(l) && l.length === 8 && l.every(v => Number.isFinite(v) && v >= -20 && v <= 120) ? l : null;
function lecture(d) {
  if (!d || typeof d !== 'object') return null;
  const o = { lang: /^[a-z-]{2,8}$/.test(d.lang) ? d.lang : '', first: d.first === true, ...(d.rev === true ? { rev: true } : {}), type: /^[a-z]{2,12}$/.test(d.type) ? d.type : '' };
  for (const k of ['recto', 'verso']) { const f = d[k], L = f && huit(f.L); if (L) o[k] = { L, ia: f.ia && typeof f.ia === 'object' ? neutre(f.ia) : null, corr: f.corr && typeof f.corr === 'object' ? neutre(f.corr) : null }; }
  return o.recto || o.verso ? o : null;
}
const cleLecture = code => DOSSIER + code + '-lecture.json';
const rangerLecture = (env, code, l, exp) => l ? env.R2.put(cleLecture(code), JSON.stringify(l), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(exp) } }) : env.R2.delete(cleLecture(code));
// Peut être sauvegardée par qui a le lien : lecture rangée avec lui, ou centrage seul (ses traits suffisent, liens d'avant compris)
const aPrendre = a => !((a.signImg || 0) >= 3) && !!(a.lect || (a.pub && a.marge && ((a.recto || {}).l || (a.verso || {}).l)));
async function donnerLecture(env, code) {
  const a = await lire(env, code); if (!a || !aPrendre(a)) return json({ erreur: 'introuvable' }, 404);
  const o = a.lect ? await env.R2.get(cleLecture(code)).catch(() => null) : null, M = 4, l = o ? await o.json().catch(() => null) : { lang: '', first: false, type: '' };
  if (!l) return json({ erreur: 'introuvable' }, 404);
  if (!o) for (const k of ['recto', 'verso']) if ((a[k] || {}).l) l[k] = { L: a[k].l.map(v => (v + M) / (100 + 2 * M) * 100), ia: null, corr: null };
  const h = await Promise.all(['recto', 'verso'].map(k => env.R2.head(DOSSIER + code + '-' + k + '.jpg').catch(() => null)));
  return json({ carte: a.carte, nom: a.nom, info: a.info, noms: a.noms || {}, infos: a.infos || {}, psa: a.psa, def: nbDefs(a), lecture: l, faces: ['recto', 'verso'].filter((k, i) => h[i] && l[k]) });
}

async function creer(request, env) {
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const brut = await request.text();
  if (brut.length > 140000) return json({ erreur: 'trop gros' }, 413); // jusqu'à 48 défauts, leur phrase en 5 langues, et la lecture
  let d; try { d = JSON.parse(brut); } catch (e) { return json({ erreur: 'illisible' }, 400); }
  // Compte (facultatif, décision du 29/11/2026, 14 h) : le lien se crée sans compte ; avec un compte, il lui est rattaché.
  // Le compte sert au propriétaire pour suivre les avis des visiteurs (écran de l'appli, étape 2 : garder, prévenir).
  const uid = d.jeton ? await compteDe(d.jeton) : null;
  const recto = face(d.recto), verso = face(d.verso);
  if (!recto && !verso) return json({ erreur: 'aucune mesure' }, 400);
  const a = {
    v: 1, cree: Date.now(), exp: Date.now() + DUREE,
    lang: LANGUES.includes(d.lang) ? d.lang : 'fr',
    carte: typeof d.carte === 'string' && CARTE.test(d.carte) ? d.carte : '',
    nom: texte(d.nom, 80), info: texte(d.info, 120), noms: parLangue(d.noms, 80), infos: parLangue(d.infos, 120), dos: dosOk(d.dos), recto, verso,
    ...resultat(d),
    image: false,
    // Code d'invitation de celui qui partage (parrainage, credits.js) : gardé ici pour que le lien reste court, sans ?p=
    p: typeof d.p === 'string' && /^[A-Za-z0-9]{5,12}$/.test(d.p) ? d.p.toUpperCase() : '',
    // Centrage seul, sans analyse de l'état (29/12/2026) : la page montre les traits et demande « Ce centrage te paraît juste ? »
    seul: d.seul === true && d.pub === true && !!(recto || verso).l,
    cseul: d.cseul === true, // aucune analyse de l'état, avis demandé ou non : « Mes analyses » montre ses chiffres (31/12/2026)
    usure: d.cseul === true ? usureDe(d.usure) : null, // et l'usure vue sur ses bordures
    langue: langueEx(d.langue), // celle de la carte en main (« lang » : celle de la page)
    marge: d.marge === true, // photo envoyée avec 4 % autour de la carte : le bord de la carte se voit (30/12/2026)
    defs: defauts(d.defs),
    uid, pub: d.pub === true, // pub : le propriétaire demande l'avis des visiteurs (onglet « Analyse publique »)
    lect: false,
    garde: !!uid, // avec un compte : gardée dans le compte (50 dernières), sinon effacée après 7 jours
  };
  const cle = hasard(24, TOUT);
  a.cle = await empreinte(cle);
  const lect = a.marge ? lecture(d.lecture) : null; a.lect = !!lect;
  let code = '';
  for (let n = 0; n < 6 && !code; n++) { const c = nouveauCode(); if (!(await env.R2.head(DOSSIER + c + '.json'))) code = c; }
  if (!code) return json({ erreur: 'réessaie' }, 503);
  await env.R2.put(DOSSIER + code + '.json', JSON.stringify(a), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });
  if (lect) await rangerLecture(env, code, lect, a.exp);
  if (uid) await garder(env, uid, code, a, typeof d.sid === 'string' ? d.sid : ''); // sid : déjà sauvegardée, même ligne dans « Mes analyses »
  // Copie de test d'une PR (….workers.dev) : le lien s'ouvre sur elle, sinon il montrerait la page du vrai site
  const h = new URL(request.url); return json({ code, url: (/\.workers\.dev$/.test(h.hostname) ? h.origin : 'https://callitcards.com') + '/' + code, cle, exp: a.exp, garde: !!uid });
}

async function mettreImage(request, env, code, face = '') { // face : '' (image de partage), 'recto' ou 'verso' (photo recadrée pour la carte 3D)
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const a = await lire(env, code);
  const url = new URL(request.url);
  if (!a || a.cle !== await empreinte(url.searchParams.get('cle') || '')) return json({ erreur: 'introuvable' }, 404);
  const buf = await request.arrayBuffer();
  const b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
  if (buf.byteLength > IMAGE_MAX || buf.byteLength < 1000 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return json({ erreur: 'image refusée' }, 400);
  const lang = url.searchParams.get('lang');
  if (face && buf.byteLength > 1100 * 1024) return json({ erreur: 'image refusée' }, 400);
  // Image de partage : une par langue (« code-en.jpg »…), pour que la page montre celle du visiteur.
  // La langue choisie par celui qui partage (« main=1 ») est aussi l'image par défaut (« code.jpg », aperçu Facebook).
  const ml = !face && LANGUES.includes(lang), main = !face && (!ml || url.searchParams.get('main') !== '0');
  const meta = { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { exp: String(a.exp) } };
  if (face) { await env.R2.put(DOSSIER + code + '-' + face + '.jpg', buf, meta); await env.R2.delete(DOSSIER + code + '-fine-' + face + '.jpg'); } // la version fine de l'ancienne photo ne va plus avec elle
  else await Promise.all([ml ? env.R2.put(DOSSIER + code + '-' + lang + '.jpg', buf, meta) : null, main ? env.R2.put(DOSSIER + code + '.jpg', buf, meta) : null]);
  const ok = await changerFiche(env, code, a => {
    if (face) { (a.faces = a.faces || {})[face] = Date.now(); return; }
    if (ml) (a.imgs = a.imgs || {})[lang] = Date.now();
    if (main) { a.image = Date.now(); if (ml) a.lang = lang; }
  });
  return ok ? json({ ok: true }) : json({ erreur: 'réessaie' }, 503);
}

// Photo originale (23/12/2026) : la photo entière, avant recadrage. Envoyée seulement si le propriétaire l'a demandé, effacée dès
// qu'il change d'avis. Rien n'est noté dans la fiche : le fichier présent ou non fait foi (deux envois en même temps s'écrasent).
const ORIGINES = ['origine-recto', 'origine-verso'];
async function origine(request, env, code, quoi) {
  if (request.method === 'PUT' && await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429); // effacer n'est jamais refusé
  const a = await lire(env, code);
  if (!a || a.cle !== await empreinte(new URL(request.url).searchParams.get('cle') || '')) return json({ erreur: 'introuvable' }, 404);
  if (request.method === 'DELETE') { await env.R2.delete(ORIGINES.map(k => DOSSIER + code + '-' + k + '.jpg')); return json({ ok: true }); }
  const buf = await request.arrayBuffer(), b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
  if (buf.byteLength > IMAGE_MAX || buf.byteLength < 1000 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return json({ erreur: 'image refusée' }, 400);
  await env.R2.put(DOSSIER + code + '-' + quoi + '.jpg', buf, { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { exp: String(a.exp) } });
  return json({ ok: true });
}

// Version fine d'une face (01/01/2027) : même cadrage que « recto » et « verso », 2 520 px de large au lieu de 1 260. Envoyée à la
// création du lien seulement, et lue seulement quand on zoome sur un défaut. Absente (ancien lien, petite photo) : la photo d'avant reste.
const FINE_MAX = 3e6;
async function fine(request, env, code, quoi) {
  if (+(request.headers.get('content-length') || 0) > FINE_MAX) return json({ erreur: 'image refusée' }, 400);
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const a = await lire(env, code);
  // La clé du lien (l'appareil qui l'a créé) ou le compte du propriétaire (« Photo plus nette », depuis n'importe quel appareil)
  const cle = new URL(request.url).searchParams.get('cle') || '', j = cle ? '' : jetonDe(request);
  if (!a || !((cle && a.cle === await empreinte(cle)) || (j && a.uid && a.uid === await compteDe(j)))) return json({ erreur: 'introuvable' }, 404);
  const buf = await request.arrayBuffer(), b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength));
  if (buf.byteLength > FINE_MAX || buf.byteLength < 1000 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return json({ erreur: 'image refusée' }, 400);
  await env.R2.put(DOSSIER + code + '-' + quoi + '.jpg', buf, { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { exp: String(a.exp) } });
  return json({ ok: true });
}

// Mauvaise carte reconnue (Gengar 20/62 au lieu du 5/62, 22/12/2026) : le propriétaire corrige la carte d'un lien déjà
// partagé, sans changer de lien. Seule l'identité change (carte, nom, set et numéro) ; mesures, note et défauts restent.
async function changerCarte(request, env, code) {
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const a = await lire(env, code);
  if (!a || a.cle !== await empreinte(new URL(request.url).searchParams.get('cle') || '')) return json({ erreur: 'introuvable' }, 404);
  const brut = await request.text();
  if (brut.length > 2000) return json({ erreur: 'trop gros' }, 413);
  let d; try { d = JSON.parse(brut); } catch (e) { return json({ erreur: 'illisible' }, 400); }
  const carte = d && typeof d.carte === 'string' && CARTE.test(d.carte) ? d.carte : '', nom = texte(d && d.nom, 80);
  if (!carte || !nom) return json({ erreur: 'carte' }, 400);
  a.carte = carte; a.nom = nom; a.info = texte(d.info, 120); a.noms = parLangue(d.noms, 80); a.infos = parLangue(d.infos, 120); a.dos = dosOk(d.dos);
  await env.R2.put(DOSSIER + code + '.json', JSON.stringify(a), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });
  if (a.uid) await renommer(env, a.uid, code, a);
  return json({ ok: true });
}

// « Demander l'avis des visiteurs » coupé ou remis (02/01/2027) : sur le même lien, pour qu'une mesure garde une seule ligne dans
// « Mes analyses ». Les avis déjà donnés restent rangés, et reviennent avec la demande.
async function changerAvis(request, env, code) {
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const a = await lire(env, code);
  if (!a || a.cle !== await empreinte(new URL(request.url).searchParams.get('cle') || '')) return json({ erreur: 'introuvable' }, 404);
  const brut = await request.text(); if (brut.length > 200) return json({ erreur: 'trop gros' }, 413);
  let d; try { d = JSON.parse(brut) || {}; } catch (e) { return json({ erreur: 'illisible' }, 400); }
  const ok = await changerFiche(env, code, a => { a.pub = d.pub === true; a.seul = a.pub && d.seul === true && !!(a.recto || a.verso).l; });
  return ok ? json({ ok: true }) : json({ erreur: 'réessaie' }, 503);
}

// Analyse refaite (22/12/2026 : « relancer l'analyse et actualiser ») : le propriétaire remplace les mesures, la note
// et ses corrections sur le même lien. L'image et les photos se renvoient à part ; les avis des visiteurs restent.
async function changerMesures(request, env, code) {
  if (await tropDePartages(env, request)) return json({ erreur: 'trop' }, 429);
  const a = await lire(env, code);
  if (!a || a.cle !== await empreinte(new URL(request.url).searchParams.get('cle') || '')) return json({ erreur: 'introuvable' }, 404);
  const brut = await request.text();
  if (brut.length > 140000) return json({ erreur: 'trop gros' }, 413);
  let d; try { d = JSON.parse(brut) || {}; } catch (e) { return json({ erreur: 'illisible' }, 400); }
  const recto = face(d.recto), verso = face(d.verso);
  if (!recto && !verso) return json({ erreur: 'aucune mesure' }, 400);
  Object.assign(a, { recto, verso }, resultat(d)); a.seul = d.seul === true && a.pub && !!(recto || verso).l; a.marge = d.marge === true; a.defs = defauts(d.defs);
  const lect = a.marge ? lecture(d.lecture) : null; a.lect = !!lect; await rangerLecture(env, code, lect, a.exp); // l'ancienne lecture ne va plus avec ces mesures
  await env.R2.put(DOSSIER + code + '.json', JSON.stringify(a), { httpMetadata: { contentType: 'application/json' }, customMetadata: { exp: String(a.exp) } });
  return json({ ok: true });
}

async function servirImage(request, env, code, face = '') {
  const o = await env.R2.get(DOSSIER + code + (face ? '-' + face : '') + '.jpg');
  if (!o || (+(o.customMetadata || {}).exp < Date.now() && !(await estGardee(env, code)))) return new Response('Lien expiré', { status: 404 });
  // Signalée par 3 visiteurs : l'image n'est plus montrée (seul le compteur signImg, que le propriétaire ne peut pas remettre à zéro)
  const an = await lire(env, code).catch(() => null);
  if (an && (an.signImg || 0) >= 3) return new Response('Image retirée', { status: 404 });
  // access-control (01/01/2027) : l'appli du téléphone tourne sur https://localhost ; sans lui elle ne pouvait pas lire la photo et disait « Lecture impossible »
  return new Response(request.method === 'HEAD' ? null : o.body, { headers: { 'access-control-allow-origin': '*', 'content-type': 'image/jpeg', 'cache-control': ORIGINES.includes(face) ? 'private, no-store' : 'public, max-age=3600', etag: o.httpEtag } });
}

function langueDe(request, url, a) {
  const q = url.searchParams.get('l');
  if (LANGUES.includes(q)) return q;
  // La langue du visiteur d'abord (un post anglais lu par un Anglais), puis celle de l'image partagée
  const al = (request.headers.get('accept-language') || '').toLowerCase().split(',').map(x => x.trim().slice(0, 2)).find(x => LANGUES.includes(x));
  if (al) return al;
  return a && a.lang ? a.lang : 'fr';
}


// Aperçu du lien (Facebook, WhatsApp…) : Facebook relit l'adresse écrite dans og:url, elle garde donc le ?l= du lien partagé,
// sinon un lien ?l=en s'affiche en français. Sans ?l= : la langue choisie par celui qui partage, comme l'image par défaut.
function apercu(a, code, choisie) {
  const lang = choisie || (LANGUES.includes(a.lang) ? a.lang : 'fr'), t = T[lang], il = choisie && (a.imgs || {})[choisie];
  const nom = nomDe(a, lang), titre = nom ? `${nom} · ${t.titre}` : t.titre, base = 'https://callitcards.com/';
  const img = il ? `${base}a/${code}-${choisie}.jpg?v=${il}` : a.image ? `${base}a/${code}.jpg?v=${a.image}` : '';
  return `<meta property="og:type" content="website"><meta property="og:site_name" content="CallIt!"><meta property="og:title" content="${esc(titre)}"><meta property="og:description" content="${esc(t.desc)}"><meta property="og:url" content="${base}${code}${choisie ? '?l=' + choisie : ''}">
${img ? `<meta property="og:image" content="${img}"><meta property="og:image:width" content="1080"><meta property="og:image:height" content="1350"><meta name="twitter:card" content="summary_large_image">` : ''}`;
}

// Règle de sécurité de la page du lien (31/12/2026) : seuls s'exécutent les fichiers de ce site et les scripts écrits ci-dessous,
// reconnus à un signe tiré au hasard à chaque réponse (« nonce »). Un nouveau <script> dans page() doit le porter aussi.
// Seuls notre site et notre appli (Android, puis iPhone) peuvent montrer cette page dans un cadre, et recevoir ses messages (02/01/2027).
const CADRES = ['https://callitcards.com', 'https://localhost', 'capacitor://localhost'];
const SUPA = 'gumeodpxjyjtkihynnsu.supabase.co', VISITES = 'https://callit.goatcounter.com';
const regles = n => `default-src 'none'; script-src 'self' 'nonce-${n}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: ${VISITES}; font-src 'self'; connect-src 'self' https://${SUPA} wss://${SUPA} ${VISITES}; base-uri 'none'; form-action 'none'; frame-ancestors ${CADRES.join(' ')}`;

// La page ouverte dans l'appli du téléphone (lien-appli.js, 01/01/2027) : elle est dans un cadre, sans la mémoire de l'appli, qui lui donne
// après « #appli= » son thème et ce qui revient de ses écrans, puis, par message, le compte connecté (callit-compte). Ses liens sont ouverts par l'appli ; les invitations à ouvrir CallIt! s'en vont.
const DANS_APPLI = n => `<script nonce="${n}">(()=>{if(parent===window||!location.hash.startsWith('#appli='))return;let o;try{o=JSON.parse(decodeURIComponent(location.hash.slice(7)))}catch(e){return}
const h=document.documentElement,met=(s,k,v)=>{if(v&&typeof v==='string')try{s().setItem(k,v)}catch(e){}};h.dataset.appli='';if(o.mien===true)h.dataset.mien='';if(o.theme==='dark'||o.theme==='light')h.dataset.theme=o.theme;
met(()=>localStorage,'callit.appareil',o.appareil);met(()=>sessionStorage,'callit.defautsLien',o.defauts);met(()=>sessionStorage,'callit.centrageLien',o.centrage);history.replaceState(null,'',location.pathname+location.search);
const lui=(location.ancestorOrigins||[])[0],chez=${JSON.stringify(CADRES)}.filter(x=>!lui||x===lui),dire=m=>chez.forEach(x=>parent.postMessage(m,x));window.CallItAller=u=>{let moi='';try{moi=sessionStorage.getItem('callit.defautsMoi')||''}catch(e){}dire({type:'callit-lien-aller',href:new URL(u,location.href).href,moi})};
addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href]');if(a&&!e.defaultPrevented){e.preventDefault();window.CallItAller(a.href)}});window.CallItJeton=new Promise(ok=>{addEventListener('message',e=>{const m=e.data||{};if(e.source===parent&&/^(https|capacitor):\\/\\/localhost$/.test(e.origin)&&m.type==='callit-compte')ok(typeof m.jeton==='string'?m.jeton:'')});setTimeout(ok,8000,'')});dire({type:'callit-lien-pret'})})()</script><style>[data-appli] main{padding-top:0}[data-appli] .top,[data-appli] .cta,[data-appli] .bar,[data-appli] .thb,[data-mien] .sv{display:none}</style>`;

function page(a, code, lang, choisie, nonce) { // choisie : langue écrite dans le lien (?l=), sinon vide
  const t = T[lang], ta = TA[lang], fmt = (n, ...v) => n.replace(/\{(\d)\}/g, (m, i) => v[+i]);
  const nb = x => lang === 'en' ? String(x) : String(x).replace('.', ',');
  const mes = f => `${nb(f.lr)}/${nb(Math.round((100 - f.lr) * 10) / 10)} · ${nb(f.tb)}/${nb(Math.round((100 - f.tb) * 10) / 10)}`;
  const fin = new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(a.exp));
  const nom = nomDe(a, lang), titre = nom ? `${nom} · ${t.titre}` : t.titre;
  const il = (a.imgs || {})[lang], img = il ? `/a/${code}-${lang}.jpg?v=${il}` : a.image ? `/a/${code}.jpg?v=${a.image}` : '';
  const fc = a.faces || {}, fr = fc.recto ? `/a/${code}-recto.jpg?v=${fc.recto}` : '', fv = fc.verso ? `/a/${code}-verso.jpg?v=${fc.verso}` : '';
  // Fond au choix de celui qui regarde (23/12/2026) : avec nébuleuse, sans, ou la photo originale si elle est partagée
  const og = a.orig || {}, fo = ['recto', 'verso'].filter(k => og[k]).map(k => `/a/${code}-origine-${k}.jpg?v=${og[k]}`);
  const fonds = ['neb', 'sans', ...(fo.length ? ['orig'] : [])];
  // Carte 3D : les vraies photos recto et verso, à faire tourner du doigt (CSS seul, rien à télécharger en plus)
  // Photo envoyée avec 4 % autour de la carte : la carte 3D n'en montre que la carte
  const faceC = (u, c) => a.marge ? `<div class="c3f${c}"><img class="c3m" src="${u}" alt="" draggable="false"><i class="sh"></i></div>` : `<div class="c3f${c}" style="background-image:url('${u}')"><i class="sh"></i></div>`;
  const c3d = fr || fv ? `<div class="scene" id="scene"><div class="nb" id="nb" aria-hidden="true"></div><div class="c3" id="c3" aria-label="${esc(t.tourne)}"><div class="c3c" id="c3c">${faceC(fr || fv, '')}${fv ? faceC(fv, ' c3b') : dosCarte(a, t)}</div></div>${fo.length ? `<div class="c3o" id="c3o" hidden><img alt="${esc(t.orig)}" draggable="false"></div>` : ''}</div><div class="fonds" role="group" aria-label="${esc(t.fond)}">${fonds.map(k => `<button type="button" data-fond="${k}" aria-pressed="false">${esc(t[k])}</button>`).join('')}</div><div class="small c3t">${esc(t.tourne)}</div>` : '';
  // Confirmer les défauts n'est pas corriger (revue du 23/12/2026) : « Corrigée » seulement si un défaut a été retiré, ajouté,
  // déplacé ou nommé, ou si la note a changé ; des défauts seulement confirmés tiennent en une ligne.
  const cs = Array.isArray(a.corr) ? a.corr : [], vraies = cs.filter(c => c.v !== 'ok' || c.tag);
  const corrige = a.appli != null && (vraies.length > 0 || nb(a.appli) !== nb(a.psa));
  const notes = [a.psa != null ? `<span><b>PSA ${nb(a.psa)}</b> ${esc(t.auMieux)}</span>` : '', a.bgs ? `<span><b>BGS ${nb(a.bgs)}</b></span>` : '', a.cgc ? `<span><b>CGC ${nb(a.cgc)}</b></span>` : '', a.tag ? `<span><b>TAG ${nb(a.tag)}</b></span>` : '',
    corrige ? `<span class="m">✎ ${esc(fmt(t.corr, nb(a.appli)))}</span>` : cs.length ? `<span class="m">✓ ${esc(t.verif)}</span>` : ''].filter(Boolean).join('');
  const corrs = corrige && vraies.length ? `<ul class="corrs">${vraies.map(c => `<li>${esc(corrTxt(c, lang))}</li>`).join('')}</ul>` : '';
  const langues = LANGUES.map(l => `<a href="?l=${l}" class="dr${l === lang ? ' on' : ''}" hreflang="${l}" lang="${l}" title="${NOMS[l]}" aria-label="${NOMS[l]}"${l === lang ? ' aria-current="true"' : ''}>${DR[l]}</a>`).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titre)} · CallIt!</title><meta name="description" content="${esc(t.desc)}"><meta name="robots" content="noindex">
${apercu(a, code, choisie)}
<script nonce="${nonce}">(()=>{let t='';try{t=localStorage.getItem('callit.lienTheme')||'';if(!t){const s=JSON.parse(localStorage.getItem('callit.v1.settings')||'{}');t=s.theme==='sombre'?'dark':s.theme==='clair'?'light':''}}catch(e){}if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t})()</script>
<script nonce="${nonce}">try{const p=new URLSearchParams(location.search).get('p')||${JSON.stringify(/^[A-Z0-9]{5,12}$/.test(a.p || '') ? a.p : '')};if(p&&/^[A-Za-z0-9]{5,12}$/.test(p)&&!localStorage.getItem('callit.parrain'))localStorage.setItem('callit.parrain',JSON.stringify({c:p.toUpperCase(),t:Date.now()}))}catch(e){}</script>
${DANS_APPLI(nonce)}
${a.pub ? '<link rel="stylesheet" href="/lien-avis.css?v=14">' : ''}<link rel="icon" href="/icons/icon-192.png"><link rel="preload" href="/polices/fraunces-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>
@font-face{font-family:Fraunces;font-weight:400 700;font-display:swap;src:url(/polices/fraunces-latin.woff2) format("woff2")}
:root{--bg:#ebebe8;--surface:#fff;--ink:#16161a;--muted:#5c5c56;--line:#e6e6e2;--chip:#dcdcd8;--gain:#0a7a44;--on:#fff;--blue:#2563eb;--blue-bg:#e6eefe;color-scheme:light}
:root[data-theme=dark]{--bg:#18181b;--surface:#232327;--ink:#ececea;--muted:#a3a39b;--line:#303035;--chip:#303035;--gain:#4cc98a;--on:#16161a;--blue:#7aa2ff;--blue-bg:#1f2a44;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.4 Fraunces, system-ui, sans-serif}
a{color:inherit}main{max-width:560px;margin:0 auto;padding:max(14px,env(safe-area-inset-top)) 16px 32px;display:flex;flex-direction:column;gap:14px}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}
.logo{display:flex;align-items:center;gap:8px;text-decoration:none;font:700 22px Fraunces,Georgia,serif}.logo span{width:30px;height:30px;border-radius:7px;background:url(/icons/icon-192.png) center/30px 30px no-repeat}.logo i{font-style:normal;color:var(--gain)}
.chips{display:flex;margin-right:-8px}.dr{display:grid;place-items:center;width:40px;height:44px}.dr svg{width:24px;height:16px;border-radius:2px;box-shadow:0 0 0 1px var(--line)}.dr.on svg{box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--gain)}.chip{min-width:38px;padding:7px 10px;border-radius:999px;background:var(--chip);text-decoration:none;font-weight:600;font-size:13px;text-align:center}.chip.on{background:var(--ink);color:var(--on)}
h1{font:700 24px/1.15 Fraunces,Georgia,serif;margin:0}.sub{color:var(--muted);font-size:14px;margin-top:2px}
.shot{background:var(--surface);border-radius:16px;overflow:hidden}.shot img{display:block;width:100%;height:auto;max-height:78vh;object-fit:contain}
.res{background:var(--surface);border-radius:16px;padding:12px 14px;display:flex;flex-wrap:wrap;gap:6px 16px;font-variant-numeric:tabular-nums}.res span{white-space:nowrap}.res .m{color:var(--muted)}.res .corrs{flex-basis:100%;margin:0;padding:0 0 0 18px;color:var(--muted);font-size:14px}.res .corrs li{margin:2px 0}
.sv{display:flex;align-items:center;gap:12px}.sv[hidden]{display:none}.sv .btn{flex:none}
.cta{background:var(--surface);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px}
.cta b{font-size:17px}.cta p{margin:0;color:var(--muted);font-size:14px}.btns{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.btn{display:inline-flex;align-items:center;gap:6px;padding:11px 16px;border-radius:12px;background:var(--chip);text-decoration:none;font-weight:600;font-size:15px}.btn.p{background:var(--gain);color:#fff}
:root[data-theme=dark] .btn.p{color:#0d1f15}
.c3{perspective:1100px;display:flex;justify-content:center;padding:8px 0 4px;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none}
.c3c{position:relative;width:min(64vw,300px);aspect-ratio:63/88;transform-style:preserve-3d;transition:transform .5s cubic-bezier(.2,.8,.2,1)}.c3c.drag{transition:none}
.c3f{position:absolute;inset:0;border-radius:4.6%/3.3%;background:#ccc center/cover;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 26px 40px -18px rgba(0,0,0,.55);overflow:hidden}.c3b{transform:rotateY(180deg)}.c3n{position:absolute;left:0;right:0;top:100%;margin-top:8px;text-align:center;font-size:11px;line-height:1.3;color:var(--muted);transform:rotateY(180deg);backface-visibility:hidden;-webkit-backface-visibility:hidden}.scene[data-fond=neb] .c3n{color:rgba(255,255,255,.72)}.c3dos{background:radial-gradient(120% 90% at 50% 40%,color-mix(in srgb,var(--dos,#1d3c8c) 78%,#fff) 0%,var(--dos,#1d3c8c) 62%,color-mix(in srgb,var(--dos,#1d3c8c) 70%,#000) 100%);padding:6%}.c3dos>div{height:100%;border:1.5px solid rgba(255,255,255,.28);border-radius:6px;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;text-align:center;color:#fff;font-size:13px;opacity:.85;padding:0 8%}.c3dos b{font:600 24px Fraunces,Georgia,serif}
.c3m{position:absolute;left:-4%;top:-4%;width:108%;height:108%;max-width:none;display:block}
.df{background:var(--surface);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:16px}.df-t h2{font:700 20px/1.2 Fraunces,Georgia,serif;margin:0}.df-t p{margin:4px 0 0;font-size:14px;color:var(--muted)}
.df-g h3{font:600 15px/1.2 Fraunces, system-ui, sans-serif;margin:0 0 8px}.df-l{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.df-l a,.df-l button{position:relative;display:block;aspect-ratio:1;border-radius:12px;background:#111 no-repeat;cursor:pointer;border:0;padding:0}.df-l a>b,.df-l button>b{position:absolute;left:4px;top:4px;min-width:24px;height:24px;padding:0 4px;box-sizing:border-box;border-radius:12px;background:rgba(20,20,24,.82);border:2px solid #fff;color:#fff;font:700 12px/20px Fraunces, system-ui, sans-serif;text-align:center}
.df-l a>span,.df-l button>span{position:absolute;right:4px;bottom:4px;padding:0 8px;height:24px;border-radius:12px;background:#fff;color:#16161a;font:600 12px/24px Fraunces, system-ui, sans-serif}.df-l .moins{box-shadow:0 0 0 2px var(--surface),0 0 0 4px #b4472f}.df-l button>b{background:#2563eb}.df-2{grid-column:span 2;display:grid;grid-template-columns:1fr 1fr;gap:2px}.df-2 a:first-child{border-radius:12px 0 0 12px}.df-2 a:last-child{border-radius:0 12px 12px 0}.df-2 a{aspect-ratio:1.04}.df-2 a+a>b{display:none}
.df-b{display:flex;flex-direction:column;gap:12px}.df-b:empty{display:none}.df-b .btn{border:0;font-family:inherit;cursor:pointer;color:var(--ink)}.df-b .btn.p{color:#fff}:root[data-theme=dark] .df-b .btn.p{color:#0d1f15}.df-b .lnk{align-self:center;min-height:44px}
.sh{position:absolute;inset:-40%;background:linear-gradient(115deg,transparent 38%,rgba(255,255,255,.38) 48%,rgba(255,255,255,0) 58%);transform:translateX(var(--sx,0%));pointer-events:none;mix-blend-mode:screen}
.c3t{text-align:center;margin-top:-6px}
.scene{position:relative;border-radius:16px;overflow:hidden;isolation:isolate}.scene .c3{padding:26px 0 30px}
.nb{position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(60% 50% at 50% 45%,hsl(var(--aa-h1,270) 40% 18%),#09090c 75%)}.nb canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.scene:not([data-fond=neb]) .nb{display:none}.scene[data-fond=orig] .c3{visibility:hidden}
.c3o{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;cursor:pointer}.c3o[hidden]{display:none}.c3o img{max-width:100%;max-height:100%;border-radius:12px;display:block}
.fonds{align-self:center;max-width:100%;display:flex;background:var(--chip);border-radius:12px;padding:3px;gap:3px}
.fonds button{appearance:none;border:0;background:none;color:var(--ink);font:600 13px Fraunces, system-ui, sans-serif;padding:0 11px;min-height:38px;border-radius:9px;cursor:pointer;white-space:nowrap}.fonds button[aria-pressed=true]{background:var(--surface)}
@media(max-width:419px){.fonds{align-self:stretch}.fonds button{flex:1 1 auto;padding:0}}@media(max-width:359px){.fonds{gap:0}.fonds button{font-size:12px;letter-spacing:-.01em}}
.ttl{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.thb{flex:none;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;font:16px/1 Fraunces,system-ui;width:40px;height:40px;padding:0;border-radius:50%}.small{font-size:13px;color:var(--muted)}.stack14{display:flex;flex-direction:column;gap:14px}.bar{position:sticky;bottom:0;margin:0 -16px -32px;padding:12px 16px max(12px,env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line);display:flex;align-items:center;gap:8px}.bar .btn{flex:none}.bar .small{letter-spacing:-.015em}.foot{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
</style></head><body><main>
<div class="top"><a class="logo" href="/"><b>Call<i>It!</i></b></a><nav class="chips" aria-label="${esc(t.langue)}">${langues}</nav></div>
<div class="ttl"><div><h1>${esc(nom || t.titre)}</h1><div class="sub">${esc([nom ? (a.seul ? ta.ctg : t.titre) : '', infoDe(a, lang)].filter(Boolean).join(' · '))}</div></div><button type="button" class="chip thb" id="thb" aria-label="${esc(ta.sombre)}">☾</button></div>
${a.seul ? '<section id="t-vote" class="stack14"></section><section id="t-pub" class="stack14" hidden></section>' : a.pub ? `<div class="tabs" role="tablist"><button type="button" role="tab" class="on" aria-selected="true" data-tab="app">${esc(ta.app).replace('CallIt!', 'Call<i class="it">It!</i>')}</button><button type="button" role="tab" aria-selected="false" data-tab="pub">${esc(ta.pub)}</button></div><section id="t-pub" class="stack14" hidden></section><section id="t-app" class="stack14">` : ''}
${a.seul ? '' : c3d}
${img && !(a.seul && (fr || fv)) ? `<div class="shot"><img src="${img}" width="1080" height="1350" alt="${esc(titre)}"></div>` : ''}
${aPrendre(a) && (fr || fv) ? `<div class="sv" id="sv"><a class="btn" href="/?ref=lien-analyse#/analyses?garder=${code}">${esc(t.sauve)}</a><span class="small">${esc(t.sauveS)}</span></div><script nonce="${nonce}">try{if((JSON.parse(localStorage.getItem('callit.v1.liensAvis')||'[]')||[]).some(x=>x.code==='${code}'&&x.cle))document.getElementById('sv').hidden=true}catch(e){}</script>` : ''}
${a.seul ? '' : blocDefauts(a, code, lang, fr, fv)}
${a.seul ? '' : `<div class="res">${a.recto ? `<span><span class="m">${esc(t.recto)}</span> <b>${mes(a.recto)}</b></span>` : ''}${a.verso ? `<span><span class="m">${esc(t.verso)}</span> <b>${mes(a.verso)}</b></span>` : ''}${notes}${corrs}</div>`}
${a.pub && !a.seul ? '</section>' : ''}
<div class="cta"><b>${esc(t.colT)}</b><p>${esc(t.colS)}</p><div class="btns"><a class="btn" href="/?ref=lien-analyse#/scan">${esc(t.scan)}</a><a class="small" href="/?ref=lien-analyse#/reglages?compte=creer">${esc(t.compte)}</a></div></div>
<div class="foot small"><span>${esc(t.note)}</span>${a.garde ? '' : `<span>${esc(fmt(t.expire, fin))}</span>`}</div>
<div class="bar"><a class="btn${a.seul ? '' : ' p'}" href="/?ref=lien-analyse#/analyse">${esc(t.cta)}</a><span class="small">${esc(t.barS)}</span></div>
</main><script nonce="${nonce}">window.goatcounter={path:'/lien-analyse'}</script><script data-goatcounter="https://callit.goatcounter.com/count" async src="/vendor/goatcounter/count.js"></script>${c3d && !a.seul ? `<script nonce="${nonce}">
(()=>{const z=document.getElementById('c3'),c=document.getElementById('c3c');let ry=-18,rx=6,x0=null,y0,r0,q0,moved=0,t;
const put=()=>{c.style.transform='rotateX('+rx+'deg) rotateY('+ry+'deg)';const k=((ry%360)+360)%360;c.style.setProperty('--sx',(Math.sin(k*Math.PI/180)*60)+'%');};put();
setTimeout(()=>{ry=14;put();},600);
z.addEventListener('pointerdown',e=>{x0=e.clientX;y0=e.clientY;r0=ry;q0=rx;moved=0;c.classList.add('drag');z.setPointerCapture(e.pointerId);});
z.addEventListener('pointermove',e=>{if(x0==null)return;const dx=e.clientX-x0,dy=e.clientY-y0;moved=Math.max(moved,Math.abs(dx));ry=r0+dx*.6;rx=Math.max(-25,Math.min(25,q0-dy*.25));put();});
const up=()=>{if(x0==null)return;x0=null;c.classList.remove('drag');if(window.CallItLoupe&&CallItLoupe.vient()){ry=Math.round((ry-10)/180)*180+10;rx=4;put();return;}if(moved<6)ry+=180;else ry=Math.round(ry/180)*180+10;rx=4;put();};
z.addEventListener('pointerup',up);z.addEventListener('pointercancel',up);
z.addEventListener('callit:loupe',e=>{if(!e.detail.on)return;c.classList.remove('drag');ry=Math.round(ry/180)*180;rx=0;put();});})();
</script><script src="/loupe-carte.js?v=3" defer></script><script src="/attente-analyse.js?v=1" defer></script><script nonce="${nonce}">
(()=>{const s=document.getElementById('scene'),nb=document.getElementById('nb'),o=document.getElementById('c3o'),bs=[...document.querySelectorAll('.fonds button')],P=${JSON.stringify(fo)},K='callit.lienFond';let n=0,tour=0;
const neb=()=>{const A=window.CallItAttente,moi=++tour;if(A&&A.nebuleuse)A.nebuleuse(s,nb,${JSON.stringify(fr || fv)},()=>moi===tour&&s.dataset.fond==='neb');};
const mets=f=>{const avant=s.dataset.fond;s.dataset.fond=f;bs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fond===f)));if(o){o.hidden=f!=='orig';if(f==='orig'&&!o.firstChild.getAttribute('src'))o.firstChild.src=P[n];}if(f==='neb'&&avant!=='neb')neb();};
let f='neb';try{if(localStorage.getItem(K)==='sans')f='sans';}catch(e){}mets(f);
document.addEventListener('DOMContentLoaded',()=>{if(s.dataset.fond==='neb')neb();});
bs.forEach(b=>b.addEventListener('click',()=>{mets(b.dataset.fond);if(b.dataset.fond!=='orig')try{localStorage.setItem(K,b.dataset.fond)}catch(e){}}));
if(o)o.addEventListener('click',()=>{if(P.length>1){n=1-n;o.firstChild.src=P[n];}});})();
</script>` : ''}${a.pub ? `<script type="application/json" id="avis-cfg">${JSON.stringify({ code, lang, T: { ...ta, recto: t.recto, verso: t.verso }, faces: { recto: fr, verso: fv }, appli: { recto: a.recto, verso: a.verso }, seul: !!a.seul, marge: a.marge ? 4 : 0, ...((a.defs || []).length ? { defs: a.defs.map(z => z.f) } : {}), premiere: PREMIERE, offertes: 30 }).replace(/</g, '\\u003c')}</script>${a.seul ? '<script src="/loupe-carte.js?v=3" defer></script><script src="/attente-analyse.js?v=1" defer></script>' : ''}<script src="/lien-avis.js?v=16" defer></script>` : ''}
<script nonce="${nonce}">(()=>{const b=document.getElementById('thb'),h=document.documentElement,put=()=>{const d=h.dataset.theme==='dark';b.textContent=d?'☀':'☾';b.setAttribute('aria-label',d?${JSON.stringify(ta.clair)}:${JSON.stringify(ta.sombre)})};put();b.addEventListener('click',()=>{h.dataset.theme=h.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('callit.lienTheme',h.dataset.theme)}catch(e){}put()})})()</script></body></html>`;
}

// Renvoie une réponse si la requête concerne une analyse, sinon null.
export async function analyse(request, env, url) {
  const p = url.pathname, m = request.method;
  if (p === '/api/analyse' || p.startsWith('/api/analyse/')) {
    if (m === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400' } });
    if (p === '/api/analyse' && m === 'POST') return creer(request, env);
    const i = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/(image|recto|verso)$/);
    if (i && m === 'PUT') return mettreImage(request, env, i[1], i[2] === 'image' ? '' : i[2]);
    const o = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/(origine|origine-recto|origine-verso)$/);
    if (o && m === (o[2] === 'origine' ? 'DELETE' : 'PUT')) return origine(request, env, o[1], o[2]);
    const fi = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/(fine-recto|fine-verso)$/);
    if (fi && m === 'PUT') return fine(request, env, fi[1], fi[2]);
    const k = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/(carte|mesures|pub)$/);
    if (k && m === 'PUT') return ({ carte: changerCarte, mesures: changerMesures, pub: changerAvis })[k[2]](request, env, k[1]);
    // Les défauts, pour l'écran « Défauts » de l'appli ouvert depuis la page du lien (rien d'autre que ce que la page montre)
    const df = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/defauts$/);
    if (df && m === 'GET') { const a = await lire(env, df[1]); if (!a || !(a.defs || []).length || (a.signImg || 0) >= 3) return json({ erreur: 'introuvable' }, 404);
      const h = await Promise.all(['recto', 'verso'].map(k => env.R2.head(DOSSIER + df[1] + '-' + k + '.jpg').catch(() => null)));
      return json({ defs: a.defs, marge: !!a.marge, pub: !!a.pub, faces: ['recto', 'verso'].filter((k, i) => h[i]) }); }
    // Ce lien existe-t-il encore ? L'appli le demande pour dire « expiré » au lieu de « Vérifie ta connexion » (lien-appli.js)
    const la = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/la$/);
    if (la && m === 'GET') return await lire(env, la[1]) ? json({ ok: true }) : json({ erreur: 'introuvable' }, 404);
    const lc = p.match(/^\/api\/analyse\/([a-z2-9]{5})\/lecture$/);
    if (lc && m === 'GET') return donnerLecture(env, lc[1]);
    const uidDe = r => compteDe(jetonDe(r));
    const av = await routesAvis(request, env, url, empreinte, tropDEnvois, async a => !!a.uid && a.uid === await uidDe(request), uidDe);
    if (av) return av;
    return json({ erreur: 'inconnu' }, 404);
  }
  const cpt = await routesCompte(request, env, url);
  if (cpt) return cpt;
  const pts = await routesPoints(request, env, url, r => compteDe(jetonDe(r)));
  if (pts) return pts;
  const im = p.match(/^\/a\/([a-z2-9]{5})(?:-(recto|verso|fine-recto|fine-verso|origine-recto|origine-verso|fr|en|it|es|de))?\.jpg$/);
  if (im && (m === 'GET' || m === 'HEAD')) return servirImage(request, env, im[1], im[2] || '');
  const c = p.match(CODE);
  if (c && (m === 'GET' || m === 'HEAD')) {
    const a = await lire(env, c[1]);
    // Expiré ou inconnu : l'accueil, avec l'invitation à analyser sa carte (pas de page d'erreur)
    if (!a) return Response.redirect(url.origin + '/?lien=expire', 302);
    // L'appli envoie l'image et les deux faces en même temps : chaque envoi relit puis réécrit le .json, et le dernier
    // efface ce que les autres venaient d'y noter. On regarde donc aussi les fichiers eux-mêmes (carte 3D, image).
    const manque = ['recto', 'verso'].filter(k => !(a.faces || {})[k]);
    if (manque.length || !a.image) {
      const [hr, hv, hi] = await Promise.all(['-recto', '-verso', ''].map(s => env.R2.head(DOSSIER + c[1] + s + '.jpg').catch(() => null)));
      [['recto', hr], ['verso', hv]].forEach(([k, h]) => { if (h && !(a.faces || {})[k]) (a.faces = a.faces || {})[k] = +h.uploaded || Date.now(); });
      if (hi && !a.image) a.image = +hi.uploaded || Date.now();
    }
    // Photos originales, si le propriétaire les montre (jamais après 3 signalements : servirImage les refuse aussi)
    if (!((a.signImg || 0) >= 3)) { const h = await Promise.all(ORIGINES.map(k => env.R2.head(DOSSIER + c[1] + '-' + k + '.jpg').catch(() => null)));
      a.orig = {}; h.forEach((x, i) => { if (x) a.orig[i ? 'verso' : 'recto'] = +x.uploaded || Date.now(); }); }
    const lang = langueDe(request, url, a);
    if (!(a.imgs || {})[lang]) { const h = await env.R2.head(DOSSIER + c[1] + '-' + lang + '.jpg').catch(() => null); if (h) (a.imgs = a.imgs || {})[lang] = +h.uploaded || Date.now(); }
    const n = crypto.randomUUID().replace(/-/g, '');
    return new Response(request.method === 'HEAD' ? null : page(a, c[1], lang, LANGUES.includes(url.searchParams.get('l')) ? lang : '', n), { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': regles(n), 'cache-control': a.pub ? 'no-store' : 'public, max-age=60', 'content-language': lang, vary: 'accept-language' } });
  }
  return null;
}

// Chaque heure : efface les analyses de plus de 7 jours (avis des visiteurs compris), sauf celles gardées dans un compte
export async function nettoyer(env) {
  let cursor, n = 0;
  const gardes = await codesGardes(env);
  do {
    const l = await env.R2.list({ prefix: DOSSIER, cursor, include: ['customMetadata'], limit: 1000 });
    const vieux = l.objects.filter(o => !gardes.has(o.key.slice(DOSSIER.length, DOSSIER.length + 5))).filter(o => { const e = +(o.customMetadata || {}).exp; return (e || o.uploaded.getTime() + DUREE) < Date.now(); }).map(o => o.key);
    if (vieux.length) { await env.R2.delete(vieux); n += vieux.length; }
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  return n;
}
