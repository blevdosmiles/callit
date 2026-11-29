// E-mail « nouveaux avis sur ton analyse » (29/11/2026, étape 2b de l'avis des visiteurs, demande de Jérémie).
// Envoyé par Brevo (le service qui envoie déjà les e-mails de connexion, expéditeur noreply@callitcards.com),
// au plus une fois par semaine et par compte, seulement pour les analyses gardées dans le compte qui demandent l'avis des
// visiteurs. Lien « Ne plus recevoir ces e-mails » dans chaque e-mail. Rien n'est envoyé tant que la clé Brevo n'est
// pas dans les secrets du Worker (BREVO_CLE, Cloudflare > Workers > callit > Paramètres > Variables et secrets).
// Rangement (R2) : comptes/<id>-mail.json = { email, lang, off, t (jeton du désabonnement), vus: {code: nb d'avis}, dernier, verifie }.
// Effacé avec le compte (cloudflare/comptes.js).
import { lireIndex, nbAvis } from './comptes.js';
const INDEX = 'comptes/', PAR_HEURE = 15, ATTENTE = (7 * 24 - 1) * 3600e3; // une fois par semaine au plus (Jérémie, 29/11 : « un par jour c'est trop »)
const LANGUES = ['fr', 'en', 'it', 'es', 'de'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lireJ = (env, k) => env.R2.get(k).then(o => o ? o.json() : null).catch(() => null);
const ecrire = (env, k, o) => env.R2.put(k, JSON.stringify(o), { httpMetadata: { contentType: 'application/json' } });
const hasard = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

const M = {
  fr: { sujet1: 'Un nouvel avis sur ton analyse', sujet: '{0} nouveaux avis sur tes analyses', titre: 'Nouveaux avis', intro: 'Des visiteurs ont donné leur avis sur ton analyse partagée :', avis1: '1 nouvel avis', avis: '{0} nouveaux avis', bouton: 'Voir les avis', carte: 'Ta carte', stop: 'Ne plus recevoir ces e-mails', pied: 'Tu reçois cet e-mail parce que tu as partagé une analyse avec ton compte CallIt!. Un e-mail par semaine au plus.', fait: 'C’est fait : tu ne recevras plus d’e-mail pour les avis des visiteurs. Tu les vois toujours dans l’appli, dans « Mes analyses ».' },
  en: { sujet1: 'A new review on your analysis', sujet: '{0} new reviews on your analyses', titre: 'New reviews', intro: 'Visitors gave their opinion on your shared analysis:', avis1: '1 new review', avis: '{0} new reviews', bouton: 'See the reviews', carte: 'Your card', stop: 'Stop receiving these emails', pied: 'You receive this email because you shared an analysis with your CallIt! account. At most one email per week.', fait: 'Done: you will no longer receive emails about visitors’ reviews. You can still see them in the app, in “My analyses”.' },
  it: { sujet1: 'Un nuovo parere sulla tua analisi', sujet: '{0} nuovi pareri sulle tue analisi', titre: 'Nuovi pareri', intro: 'Alcuni visitatori hanno dato il loro parere sulla tua analisi condivisa:', avis1: '1 nuovo parere', avis: '{0} nuovi pareri', bouton: 'Vedi i pareri', carte: 'La tua carta', stop: 'Non ricevere più queste e-mail', pied: 'Ricevi questa e-mail perché hai condiviso un’analisi con il tuo account CallIt!. Al massimo una e-mail a settimana.', fait: 'Fatto: non riceverai più e-mail per i pareri dei visitatori. Li vedi sempre nell’app, in «Le mie analisi».' },
  es: { sujet1: 'Una nueva opinión sobre tu análisis', sujet: '{0} nuevas opiniones sobre tus análisis', titre: 'Nuevas opiniones', intro: 'Algunos visitantes han dado su opinión sobre tu análisis compartido:', avis1: '1 nueva opinión', avis: '{0} nuevas opiniones', bouton: 'Ver las opiniones', carte: 'Tu carta', stop: 'No recibir más estos correos', pied: 'Recibes este correo porque compartiste un análisis con tu cuenta CallIt!. Como máximo un correo a la semana.', fait: 'Hecho: ya no recibirás correos sobre las opiniones de los visitantes. Las sigues viendo en la app, en «Mis análisis».' },
  de: { sujet1: 'Eine neue Bewertung zu deiner Analyse', sujet: '{0} neue Bewertungen zu deinen Analysen', titre: 'Neue Bewertungen', intro: 'Besucher haben ihre Meinung zu deiner geteilten Analyse abgegeben:', avis1: '1 neue Bewertung', avis: '{0} neue Bewertungen', bouton: 'Bewertungen ansehen', carte: 'Deine Karte', stop: 'Diese E-Mails nicht mehr erhalten', pied: 'Du erhältst diese E-Mail, weil du eine Analyse mit deinem CallIt!-Konto geteilt hast. Höchstens eine E-Mail pro Woche.', fait: 'Erledigt: Du erhältst keine E-Mails mehr zu Besucherbewertungen. Du siehst sie weiterhin in der App unter „Meine Analysen“.' },
};
const fmt = (s, ...v) => s.replace(/\{(\d)\}/g, (m, i) => v[+i]);

// À la création d'un lien avec un compte : on garde son adresse pour le prévenir (une seule fois par compte)
export async function retenirMail(env, uid, email, lang) {
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
  const k = INDEX + uid + '-mail.json', m = (await lireJ(env, k)) || { off: false, t: hasard(24), vus: {}, dernier: 0, verifie: 0 };
  m.email = email; m.lang = LANGUES.includes(lang) ? lang : (m.lang || 'fr');
  await ecrire(env, k, m);
}

function corps(m, liste, url, stop) {
  const t = M[m.lang] || M.fr, n = liste.reduce((s, x) => s + x.n, 0);
  const lignes = liste.map(x => `<tr><td style="padding:8px 0;border-bottom:1px solid #ebebe8;font-size:15px;color:#16161a"><b>${esc(x.nom || t.carte)}</b></td><td align="right" style="padding:8px 0;border-bottom:1px solid #ebebe8;font-size:14px;color:#2563eb;font-weight:600;white-space:nowrap">${esc(x.n > 1 ? fmt(t.avis, x.n) : t.avis1)}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#ebebe8"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ebebe8"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="padding:0 6px 16px"><span style="font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:26px;color:#16161a;letter-spacing:-.3px">Call<span style="color:#0a7a44">It!</span></span></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:28px 26px">
<h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:28px;line-height:1.1;color:#16161a">${esc(t.titre)}</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#16161a">${esc(t.intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px">${lignes}</table>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px"><tr><td style="border-radius:999px;background:#0a7a44"><a href="${esc(url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${esc(t.bouton)}</a></td></tr></table>
</td></tr>
<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.5;color:#8a8a82">${esc(t.pied)} <a href="${esc(stop)}" style="color:#8a8a82">${esc(t.stop)}</a> · <a href="https://callitcards.com" style="color:#8a8a82">callitcards.com</a></td></tr>
</table></td></tr></table></body></html>`;
  return { sujet: n > 1 ? fmt(t.sujet, n) : t.sujet1, html };
}

// Chaque heure (scheduled) : quelques comptes à la fois, ceux regardés il y a le plus longtemps
export async function prevenir(env, envoyer = envoyerBrevo) {
  if (!env.BREVO_CLE) return 0;
  const l = await env.R2.list({ prefix: INDEX, limit: 1000 }).catch(() => ({ objects: [] }));
  const fiches = (await Promise.all(l.objects.filter(o => o.key.endsWith('-mail.json')).map(async o => [o.key, await lireJ(env, o.key)]))).filter(([, m]) => m && !m.off && m.email);
  fiches.sort((a, b) => (a[1].verifie || 0) - (b[1].verifie || 0));
  let n = 0;
  for (const [k, m] of fiches.slice(0, PAR_HEURE)) {
    m.verifie = Date.now();
    if (Date.now() - (m.dernier || 0) >= ATTENTE) {
      const uid = k.slice(INDEX.length, -'-mail.json'.length);
      const idx = (await lireIndex(env, uid)).filter(x => x.pub).slice(0, 50), compte = {};
      for (const x of idx) compte[x.code] = { nom: x.nom, n: await nbAvis(env, x.code) };
      const neufs = idx.map(x => ({ code: x.code, nom: x.nom, n: compte[x.code].n - ((m.vus || {})[x.code] || 0) })).filter(x => x.n > 0);
      if (neufs.length) {
        const stop = `https://callitcards.com/api/compte/mails/stop?u=${encodeURIComponent(uid)}&t=${m.t}`;
        const { sujet, html } = corps(m, neufs, 'https://callitcards.com/#/analyses', stop);
        if (await envoyer(env, m.email, sujet, html, stop)) { m.dernier = Date.now(); n++; }
        else { await ecrire(env, k, m); continue; }
      }
      m.vus = Object.fromEntries(Object.entries(compte).map(([c, v]) => [c, v.n]));
    }
    await ecrire(env, k, m);
  }
  return n;
}

async function envoyerBrevo(env, email, sujet, html, stop) {
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_CLE, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'CallIt!', email: 'noreply@callitcards.com' }, to: [{ email }], subject: sujet, htmlContent: html, headers: { 'List-Unsubscribe': `<${stop}>` }, tags: ['avis-visiteurs'] }) });
    return r.ok;
  } catch (e) { return false; }
}

// Lien « Ne plus recevoir ces e-mails »
export async function routesMails(request, env, url) {
  if (url.pathname !== '/api/compte/mails/stop') return null;
  const u = url.searchParams.get('u') || '', t = url.searchParams.get('t') || '';
  const k = INDEX + u + '-mail.json', m = /^[\w-]{8,64}$/.test(u) ? await lireJ(env, k) : null;
  const lang = m && M[m.lang] ? m.lang : 'fr';
  if (m && t && m.t === t) { m.off = true; await ecrire(env, k, m); }
  const ok = m && m.t === t;
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CallIt!</title><body style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#ebebe8;margin:0;padding:40px 18px"><div style="max-width:480px;margin:0 auto;background:#fff;border-radius:18px;padding:26px"><p style="font-family:Georgia,serif;font-weight:700;font-size:24px;margin:0 0 12px">Call<span style="color:#0a7a44">It!</span></p><p style="font-size:15px;line-height:1.5;margin:0">${esc(ok ? M[lang].fait : 'Lien inconnu.')}</p><p style="margin:18px 0 0"><a href="https://callitcards.com/#/analyses" style="color:#0a7a44">callitcards.com</a></p></div></body>`, { status: ok ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
