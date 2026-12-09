// Mails d'invitation des testeurs (29/11/2026, demande de Jérémie : « envoyer l'invitation direct au testeur, dans sa langue »).
// Envoyés par Brevo (domaine callitcards.com déjà authentifié), depuis request@callitcards.com, dans la langue de l'appli
// au moment de l'inscription (fr, en, it, es, de ; sinon anglais). Clé : secret BREVO_API_KEY du Worker (jamais dans le dépôt).
//
// Quand :
//  - iPhone : tout de suite (« l'appli iPhone arrive, on t'écrit à l'ouverture du test ») ;
//  - Android, MODE 'liste' (aujourd'hui) : dès que la demande est cochée « ajoute » dans Supabase, c'est-à-dire une fois
//    l'adresse ajoutée à la liste Google Play. Avant, le lien Play affiche une erreur (vu avec le père de Jérémie le 29/11) ;
//  - Android, MODE 'groupe' (après la fin des 14 jours du test fermé, si Jérémie bascule sur un groupe Google) : tout de suite,
//    avec le lien pour rejoindre le groupe.
// Une seule fois par demande : colonne testeurs.invite_le, posée AVANT l'envoi (PATCH … invite_le=is.null : atomique).

import { ajouter } from './limites.js';

const SUPA = 'https://gumeodpxjyjtkihynnsu.supabase.co';
export const MODE = 'liste';
// Au plus 50 mails automatiques par jour (06/12/2026), bien au-dessus d'une journée normale d'inscriptions.
// Au-delà, les demandes restent dans la table et reçoivent leur mail le lendemain, les plus anciennes d'abord ;
// Jérémie est prévenu sur son téléphone (cloudflare/alertes.js).
export const MAILS_PAR_JOUR = 50;
// Lien d'inscription au TEST FERMÉ (« Alpha ») : seul ce test compte pour la règle Google des 12 testeurs × 14 jours.
const LIEN_TEST = 'https://play.google.com/apps/testing/com.callitcards.app';
const LIEN_GROUPE = ''; // à remplir au passage en MODE 'groupe'

const T = {
  fr: {
    recu: 'Bien reçu ! On t’ajoute au test de l’appli CallIt! sous 24 heures. Tu recevras alors un second mail avec le lien pour l’installer sur ton téléphone Android.',
    garder: 'Je compte sur toi : garde l’appli installée et reste inscrit au test au moins 14 jours, c’est ce qui permettra à CallIt! de sortir sur le Play Store. Je te souhaite d’atteindre le rang de Dark Grader ! D’ici là, profite de tes scans offerts pendant le test.',
    sujet: 'Ton accès au test de CallIt!', sujetIos: 'Ton inscription au test de CallIt!',
    bonjour: 'Bonjour,', merci: 'Merci pour ton inscription !',
    ouvert: 'Ton accès au test de l’appli CallIt! est maintenant ouvert. Pour l’installer sur ton téléphone Android :',
    groupe: 'Pour installer l’appli CallIt! sur ton téléphone Android :',
    etapeGroupe: 'Rejoins le groupe des testeurs (un seul clic) : {0}',
    etapeLien: 'Ouvre ce lien et appuie sur « Devenir testeur » : {0}',
    etapeInstaller: 'Installe CallIt! depuis le Play Store.',
    compte: 'Utilise le même compte Google que celui de ton Play Store ({0}). Si Google Play dit que l’appli n’est pas disponible, attends une heure et réessaie.',
    bonus: 'Bonus testeur : connecte-toi à CallIt! avec cette même adresse pour profiter de la lecture des cartes par IA, offerte pendant les tests.',
    avis: 'Dis-moi ce qui va et ce qui ne va pas, il suffit de répondre à ce mail.',
    ios: 'Tu es sur la liste d’attente de l’appli CallIt! pour iPhone. Elle n’est pas encore prête : je t’écris dès que le test est ouvert.',
    iosSite: 'En attendant, tu peux déjà utiliser CallIt! sur ton iPhone depuis le site : https://callitcards.com',
  },
  en: {
    recu: 'Got it! We’ll add you to the CallIt! app test within 24 hours. You’ll then get a second email with the link to install it on your Android phone.',
    garder: 'I’m counting on you: keep the app installed and stay in the test for at least 14 days, that’s what will let CallIt! launch on the Play Store. I hope you reach the Dark Grader rank! Until then, enjoy your free scans during the test.',
    sujet: 'Your access to the CallIt! test', sujetIos: 'Your CallIt! test sign-up',
    bonjour: 'Hi,', merci: 'Thanks for signing up!',
    ouvert: 'Your access to the CallIt! app test is now open. To install it on your Android phone:',
    groupe: 'To install the CallIt! app on your Android phone:',
    etapeGroupe: 'Join the testers group (one click): {0}',
    etapeLien: 'Open this link and tap "Become a tester": {0}',
    etapeInstaller: 'Install CallIt! from the Play Store.',
    compte: 'Use the same Google account as your Play Store ({0}). If Google Play says the app isn’t available, wait an hour and try again.',
    bonus: 'Tester bonus: sign in to CallIt! with this same address to get AI card reading, free during testing.',
    avis: 'Tell me what works and what doesn’t, just reply to this email.',
    ios: 'You’re on the waiting list for the CallIt! iPhone app. It isn’t ready yet: I’ll email you as soon as testing opens.',
    iosSite: 'In the meantime, you can already use CallIt! on your iPhone from the website: https://callitcards.com',
  },
  it: {
    recu: 'Ricevuto! Ti aggiungiamo al test dell’app CallIt! entro 24 ore. Riceverai poi una seconda email con il link per installarla sul tuo telefono Android.',
    garder: 'Conto su di te: tieni l’app installata e resta iscritto al test per almeno 14 giorni, è questo che permetterà a CallIt! di uscire sul Play Store. Ti auguro di raggiungere il rango di Dark Grader! Nel frattempo, goditi le scansioni offerte durante il test.',
    sujet: 'Il tuo accesso al test di CallIt!', sujetIos: 'La tua iscrizione al test di CallIt!',
    bonjour: 'Ciao,', merci: 'Grazie per l’iscrizione!',
    ouvert: 'Il tuo accesso al test dell’app CallIt! ora è aperto. Per installarla sul tuo telefono Android:',
    groupe: 'Per installare l’app CallIt! sul tuo telefono Android:',
    etapeGroupe: 'Entra nel gruppo dei tester (un solo clic): {0}',
    etapeLien: 'Apri questo link e tocca « Diventa un tester »: {0}',
    etapeInstaller: 'Installa CallIt! dal Play Store.',
    compte: 'Usa lo stesso account Google del tuo Play Store ({0}). Se Google Play dice che l’app non è disponibile, aspetta un’ora e riprova.',
    bonus: 'Bonus tester: accedi a CallIt! con questo stesso indirizzo per avere la lettura delle carte con l’IA, offerta durante i test.',
    avis: 'Dimmi cosa va e cosa non va, basta rispondere a questa email.',
    ios: 'Sei nella lista d’attesa dell’app CallIt! per iPhone. Non è ancora pronta: ti scrivo appena si apre il test.',
    iosSite: 'Nel frattempo puoi già usare CallIt! sul tuo iPhone dal sito: https://callitcards.com',
  },
  es: {
    recu: '¡Recibido! Te añadimos a la prueba de la app CallIt! en 24 horas. Después recibirás un segundo correo con el enlace para instalarla en tu móvil Android.',
    garder: 'Cuento contigo: mantén la app instalada y sigue en la prueba al menos 14 días, es lo que permitirá que CallIt! salga en Play Store. ¡Te deseo que llegues al rango de Dark Grader! Mientras tanto, disfruta de tus escaneos gratis durante la prueba.',
    sujet: 'Tu acceso a la prueba de CallIt!', sujetIos: 'Tu inscripción en la prueba de CallIt!',
    bonjour: 'Hola:', merci: '¡Gracias por apuntarte!',
    ouvert: 'Tu acceso a la prueba de la app CallIt! ya está abierto. Para instalarla en tu móvil Android:',
    groupe: 'Para instalar la app CallIt! en tu móvil Android:',
    etapeGroupe: 'Únete al grupo de testers (un solo clic): {0}',
    etapeLien: 'Abre este enlace y toca « Convertirse en tester »: {0}',
    etapeInstaller: 'Instala CallIt! desde Play Store.',
    compte: 'Usa la misma cuenta de Google que la de tu Play Store ({0}). Si Google Play dice que la app no está disponible, espera una hora y vuelve a intentarlo.',
    bonus: 'Bonus tester: inicia sesión en CallIt! con esta misma dirección para tener la lectura de cartas con IA, gratis durante las pruebas.',
    avis: 'Dime qué funciona y qué no, basta con responder a este correo.',
    ios: 'Estás en la lista de espera de la app CallIt! para iPhone. Todavía no está lista: te escribo en cuanto se abra la prueba.',
    iosSite: 'Mientras tanto, ya puedes usar CallIt! en tu iPhone desde la web: https://callitcards.com',
  },
  de: {
    recu: 'Erhalten! Wir fügen dich innerhalb von 24 Stunden zum Test der CallIt!-App hinzu. Danach bekommst du eine zweite E-Mail mit dem Link zur Installation auf deinem Android-Handy.',
    garder: 'Ich zähle auf dich: Lass die App installiert und bleib mindestens 14 Tage im Test, nur so kann CallIt! im Play Store erscheinen. Ich wünsche dir, dass du den Rang Dark Grader erreichst! Bis dahin viel Spaß mit deinen kostenlosen Scans während des Tests.',
    sujet: 'Dein Zugang zum CallIt!-Test', sujetIos: 'Deine Anmeldung zum CallIt!-Test',
    bonjour: 'Hallo,', merci: 'danke für deine Anmeldung!',
    ouvert: 'Dein Zugang zum Test der CallIt!-App ist jetzt offen. So installierst du sie auf deinem Android-Handy:',
    groupe: 'So installierst du die CallIt!-App auf deinem Android-Handy:',
    etapeGroupe: 'Tritt der Tester-Gruppe bei (ein Klick): {0}',
    etapeLien: 'Öffne diesen Link und tippe auf „Tester werden“: {0}',
    etapeInstaller: 'Installiere CallIt! aus dem Play Store.',
    compte: 'Nutze dasselbe Google-Konto wie im Play Store ({0}). Wenn Google Play sagt, die App sei nicht verfügbar, warte eine Stunde und versuche es erneut.',
    bonus: 'Tester-Bonus: Melde dich mit derselben Adresse bei CallIt! an und nutze die KI-Kartenerkennung, kostenlos während der Tests.',
    avis: 'Sag mir, was gut läuft und was nicht, antworte einfach auf diese E-Mail.',
    ios: 'Du stehst auf der Warteliste für die CallIt!-App fürs iPhone. Sie ist noch nicht fertig: Ich schreibe dir, sobald der Test startet.',
    iosSite: 'Bis dahin kannst du CallIt! schon auf deinem iPhone über die Website nutzen: https://callitcards.com',
  },
};

const f = (s, v) => s.replace('{0}', v);

// Sujet et texte du mail (exporté pour les essais et pour montrer les textes à Jérémie)
export function mailTesteur(t, mode = MODE, recu = false) {
  const L = T[t.langue] || T.en, sig = 'Jérémie, CallIt!';
  // « Bien reçu » : Android pas encore ajouté à la liste Play (ex. la nuit), pour qu'il n'attende pas sans nouvelles
  if (recu) return { sujet: L.sujetIos, texte: [L.bonjour, L.recu, sig].join('\n\n') };
  if (t.plateforme === 'ios') return { sujet: L.sujetIos, texte: [L.bonjour, L.merci + ' ' + L.ios, L.iosSite, sig].join('\n\n') };
  const etapes = mode === 'groupe' && LIEN_GROUPE
    ? [f(L.etapeGroupe, LIEN_GROUPE), f(L.etapeLien, LIEN_TEST), L.etapeInstaller]
    : [f(L.etapeLien, LIEN_TEST), L.etapeInstaller];
  const intro = mode === 'groupe' && LIEN_GROUPE ? L.merci + ' ' + L.groupe : L.merci + ' ' + L.ouvert;
  return { sujet: L.sujet, texte: [L.bonjour, intro + '\n' + etapes.map((e, i) => (i + 1) + '. ' + e).join('\n'), f(L.compte, t.email), L.garder, L.bonus, L.avis, sig].join('\n\n') };
}

const html = s => '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">'
  + s.split('\n\n').map(p => '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/(https:\/\/[^\s<]+)/g, '<a href="$1">$1</a>').replace(/\n/g, '<br>') + '</p>').join('') + '</div>';

const entetes = env => ({ apikey: env.SUPABASE_SERVICE_KEY, authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY });

async function envoyer(cle, t, m) {
  const e = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST',
    headers: { 'api-key': cle, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Jérémie · CallIt!', email: 'request@callitcards.com' }, replyTo: { email: 'request@callitcards.com' },
      to: [{ email: t.email }], subject: m.sujet, textContent: m.texte, htmlContent: html(m.texte), tags: ['testeur'] }) }).catch(err => { console.log('invitation: Brevo injoignable', String(err)); return null; });
  // Journal (Workers > Observability) : statut et message d'erreur de Brevo, jamais la clé ni l'adresse
  if (e && !e.ok) console.log('invitation: Brevo a refusé', e.status, (await e.text().catch(() => '')).slice(0, 300));
  return !!(e && e.ok);
}

// Réserve la ligne (colonne vide → maintenant), envoie, libère si l'envoi échoue. Une seule requête gagne la réservation.
async function unFois(env, cle, t, col, m) {
  const p = await fetch(SUPA + '/rest/v1/testeurs?id=eq.' + t.id + '&' + col + '=is.null', { method: 'PATCH',
    headers: { ...entetes(env), 'content-type': 'application/json', prefer: 'return=representation' }, body: JSON.stringify({ [col]: new Date().toISOString() }) });
  if (!p.ok) console.log('invitation: réservation Supabase refusée', p.status);
  const pris = p.ok ? await p.json() : [];
  if (!pris.length) return false;
  if (await envoyer(cle, t, m)) return true;
  await fetch(SUPA + '/rest/v1/testeurs?id=eq.' + t.id, { method: 'PATCH', headers: { ...entetes(env), 'content-type': 'application/json' }, body: JSON.stringify({ [col]: null }) }).catch(() => {});
  return false;
}

// Passe en revue les demandes : invitation (iPhone, ou Android ajouté à la liste Play) ; sinon « bien reçu » pour un Android en attente.
// Renvoie { envoyes, attente } : attente = vrai quand le plafond du jour a retenu au moins un mail.
export async function inviterTesteurs(env) {
  const cle = env.BREVO_API_KEY || env.brevo_api_key; // le secret a été créé en minuscules le 29/11
  if (!env.SUPABASE_SERVICE_KEY || !cle) { console.log('invitation: secret manquant', !!env.SUPABASE_SERVICE_KEY, !!cle); return { envoyes: 0, attente: false }; }
  const groupe = MODE === 'groupe' && LIEN_GROUPE;
  // Seulement les demandes qui ont un mail à recevoir maintenant : un iPhone, un Android ajouté à la liste Play, ou un
  // Android sans son « bien reçu ». Sans ce tri, 20 Android en attente d'ajout bloquaient toutes les demandes suivantes.
  const tri = groupe ? '' : '&or=(plateforme.eq.ios,ajoute.is.true,recu_le.is.null)';
  const r = await fetch(SUPA + '/rest/v1/testeurs?select=id,email,plateforme,langue,ajoute,recu_le&invite_le=is.null' + tri + '&order=id&limit=20', { headers: entetes(env) });
  if (!r.ok) { console.log('invitation: lecture Supabase refusée', r.status); return { envoyes: 0, attente: false }; }
  const rendre = () => ajouter(env, 'mails', 'total', -1).catch(() => null);
  let n = 0, attente = false;
  for (const t of await r.json()) {
    const invitation = t.plateforme === 'ios' || t.ajoute || groupe;
    if (!invitation && t.recu_le) continue;
    // Une place est prise dans le compte du jour AVANT l'envoi, et rendue si le mail n'est pas parti : deux passages
    // en même temps ne dépassent pas le plafond. Compteur en panne : le mail part quand même, sans être compté.
    let total = 0, compte = true;
    try { total = await ajouter(env, 'mails', 'total'); } catch (e) { compte = false; }
    if (compte && total == null) break; // trop de passages en même temps : au prochain
    if (compte && total > MAILS_PAR_JOUR) { await rendre(); attente = true; break; }
    let parti = false;
    try { parti = invitation ? await unFois(env, cle, t, 'invite_le', mailTesteur(t)) : await unFois(env, cle, t, 'recu_le', mailTesteur(t, MODE, true)); }
    finally { if (parti) n++; else if (compte) await rendre(); }
  }
  if (attente) console.log('invitation: plafond du jour atteint', MAILS_PAR_JOUR);
  return { envoyes: n, attente };
}
