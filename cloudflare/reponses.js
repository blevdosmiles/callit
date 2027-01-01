// Mail « CallIt! t'a répondu » (01/01/2027) : une réponse de l'équipe dans « Nous écrire » que la personne n'a pas lue au bout
// d'une heure lui est envoyée par mail, dans la langue de sa conversation. Comptes seulement (sans compte, pas d'adresse).
// - Plusieurs réponses à la suite : un seul mail, une heure après la dernière. Ensuite, au plus un par jour et par conversation.
// - Regardé toutes les 5 minutes par le cron (cloudflare/worker.js). Rien n'est écrit dans la base : « lue » = aide_fils.vu_lui.
// - Mémoire : R2, alertes/reponses.json = { fil: { id: dernière réponse envoyée, t: quand, n: essais ratés } }. La place est prise
//   AVANT l'envoi et l'écriture ne passe que si le fichier n'a pas changé : deux passages en même temps n'envoient pas deux mails.
import { envoyer } from './invitations.js';
import { ajouter } from './limites.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co', ETAT = 'alertes/reponses.json';
const HEURE = 3600e3, JOUR = 24 * HEURE;
export const ATTENTE = HEURE, FENETRE = 3 * JOUR;
// Brevo gratuit : 300 mails par jour pour tout CallIt!, codes de connexion compris. Au-delà, la réponse part le lendemain.
export const REPONSES_PAR_JOUR = 50;
const ESSAIS = 3;

const T = {
  fr: { sujet: 'CallIt! t’a répondu', titre: 'Tu as une réponse', toi: 'Ton message\u00a0: «\u00a0{0}\u00a0»', bouton: 'Répondre', pied: 'Tu reçois cet e-mail parce que tu nous as écrit dans CallIt!.' },
  en: { sujet: 'CallIt! replied to you', titre: 'You have a reply', toi: 'Your message: “{0}”', bouton: 'Reply', pied: 'You’re getting this email because you wrote to us in CallIt!.' },
  it: { sujet: 'CallIt! ti ha risposto', titre: 'Hai una risposta', toi: 'Il tuo messaggio: «{0}»', bouton: 'Rispondi', pied: 'Ricevi questa e-mail perché ci hai scritto in CallIt!.' },
  es: { sujet: 'CallIt! te ha respondido', titre: 'Tienes una respuesta', toi: 'Tu mensaje: «{0}»', bouton: 'Responder', pied: 'Recibes este correo porque nos escribiste en CallIt!.' },
  de: { sujet: 'CallIt! hat dir geantwortet', titre: 'Du hast eine Antwort', toi: 'Deine Nachricht: „{0}“', bouton: 'Antworten', pied: 'Du bekommst diese E-Mail, weil du uns in CallIt! geschrieben hast.' },
};
const LIEN = 'https://callitcards.com/#/signaler';
const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const marque = s => s.replace('CallIt!', 'Call<span style="color:#0a7a44">It!</span>');
const court = s => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > 200 ? s.slice(0, 199).trim() + '…' : s; };

// Polices de l'appli là où la messagerie les accepte (Mail d'Apple) ; Gmail et les autres prennent la suivante de la liste
const POLICES = [['Fraunces', '500 700'], ['Geist', '400 700']].map(([n, g]) => `@font-face{font-family:${n};font-weight:${g};font-display:swap;src:url(https://callitcards.com/polices/${n.toLowerCase()}-latin.woff2) format("woff2")}`).join('');
// Même habillage que les mails de connexion (outils/emails.py). textes : nos réponses ; sien : son dernier message ('' s'il n'y a qu'une capture)
export function mailReponse(langue, textes, sien) {
  const L = T[langue] || T.en, cite = court(sien), toi = cite && L.toi.replace('{0}', () => cite);
  const serif = 'font-family:Fraunces,Georgia,\'Times New Roman\',serif;font-weight:700;color:#16161a';
  return { sujet: L.sujet, texte: [...textes, toi, L.bouton + (langue === 'fr' ? '\u00a0: ' : ': ') + LIEN, L.pied].filter(Boolean).join('\n\n'),
    html: `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><style>${POLICES}</style></head>
<body style="margin:0;padding:0;background:#ebebe8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ebebe8"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;font-family:Geist,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:0 8px 16px;${serif};font-size:26px;letter-spacing:-.3px">${marque('CallIt!')}</td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:24px">
<h1 style="margin:0 0 16px;${serif};font-size:28px;line-height:1.1">${e(L.titre)}</h1>
${textes.map((x, i) => `<div style="margin:0 0 ${i < textes.length - 1 ? 8 : 16}px;padding:16px;font-size:15px;line-height:1.5;color:#16161a;background:#eaf5ef;border-radius:12px;word-break:break-word">${e(x).replace(/\n/g, '<br>')}</div>`).join('\n')}
${toi ? `<p style="margin:0 0 24px;font-size:13px;line-height:1.45;color:#6b6b64;word-break:break-word">${e(toi)}</p>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#a9dcc1" style="border-radius:12px;background:#a9dcc1;border:1px solid #93cdae"><a href="${LIEN}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:700;color:#0b2a1a;text-decoration:none;border-radius:12px">${e(L.bouton)}</a></td></tr></table>
</td></tr>
<tr><td style="padding:16px 8px 0;font-size:12px;line-height:1.5;color:#6b6b64">${marque(e(L.pied))}</td></tr>
</table></td></tr></table></body></html>` };
}

// l : nos réponses des 3 derniers jours, de la plus ancienne à la plus récente. Renvoie les conversations à prévenir maintenant.
export function aEnvoyer(l, memoire, t) {
  const fils = new Map();
  for (const m of l) {
    const f = m.aide_fils, d = memoire[m.fil];
    if (!f || !f.user_id || !m.texte || Date.parse(m.cree) <= Date.parse(f.vu_lui) || (d && m.id <= d.id)) continue;
    if (!fils.has(m.fil)) fils.set(m.fil, { fil: m.fil, compte: f.user_id, langue: f.langue, l: [] });
    fils.get(m.fil).l.push(m);
  }
  return [...fils.values()].filter(x => t - Date.parse(x.l[x.l.length - 1].cree) >= ATTENTE && !(memoire[x.fil] && t - memoire[x.fil].t < JOUR));
}

export async function envoyerReponses(env, t = Date.now()) {
  const cle = env.BREVO_API_KEY || env.brevo_api_key;
  if (!env.SUPABASE_SERVICE_KEY || !env.R2 || !cle) return 0;
  const lire = async chemin => {
    const r = await fetch(SUPA + chemin, { headers: { apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY } });
    if (!r.ok) throw new Error('Supabase ' + r.status);
    return r.json();
  };
  const l = await lire('/rest/v1/aide_messages?select=id,fil,texte,cree,aide_fils!inner(user_id,langue,vu_lui)&de_nous=is.true&aide_fils.user_id=not.is.null&cree=gte.' + new Date(t - FENETRE).toISOString() + '&order=id&limit=500');
  if (!l.length) return 0;
  // Change la mémoire ; faux si un autre passage l'a changée entre-temps
  const memoire = async () => { const o = await env.R2.get(ETAT); return [o, (o && await o.json().catch(() => null)) || {}]; };
  const ranger = (o, m) => env.R2.put(ETAT, JSON.stringify(m), { httpMetadata: { contentType: 'application/json' }, onlyIf: o ? { etagMatches: o.etag } : new Headers({ 'if-none-match': '*' }) });
  let partis = 0; const recents = new Set(l.map(y => String(y.fil)));
  for (const x of aEnvoyer(l, (await memoire())[1], t)) {
    const [o, m] = await memoire(), avant = m[x.fil], dernier = x.l[x.l.length - 1].id;
    if (avant && avant.id >= dernier) continue;
    for (const f of Object.keys(m)) if (!recents.has(f) && t - m[f].t > FENETRE) delete m[f];
    m[x.fil] = { id: dernier, t };
    if (!await ranger(o, m)) break; // un autre passage est en cours : au prochain
    let fait = false, plein = false;
    try {
      const u = await lire('/auth/v1/admin/users/' + x.compte);
      if (!u.email) continue;
      const sien = await lire(`/rest/v1/aide_messages?select=texte&fil=eq.${x.fil}&de_nous=is.false&id=lt.${x.l[0].id}&order=id.desc&limit=1`);
      const n = await ajouter(env, 'mails', 'reponses');
      if (n == null || n > REPONSES_PAR_JOUR) plein = true;
      else fait = await envoyer(cle, { email: u.email }, mailReponse(x.langue, x.l.map(y => y.texte), sien[0] && sien[0].texte), 'reponse');
    } catch (err) { console.log('reponse: pas de mail cette fois', String(err)); }
    if (fait) { partis++; continue; }
    // Pas parti : la place est rendue, et on réessaie 3 fois au plus (sans compter les jours pleins)
    const rate = ((avant && avant.n) || 0) + (plein ? 0 : 1);
    if (rate < ESSAIS) { const [o2, m2] = await memoire(); m2[x.fil] = { id: avant ? avant.id : 0, t: avant ? avant.t : 0, n: rate }; await ranger(o2, m2); }
    if (plein) break;
  }
  return partis;
}
