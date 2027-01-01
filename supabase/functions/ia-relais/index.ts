// Relais IA de CallIt! (Supabase Edge Function « ia-relais »)
//
// Les testeurs lisent leurs cartes avec l'IA sans avoir de clé à eux : l'appli envoie l'image ici,
// avec la session du compte connecté, et ce relais la transmet à Anthropic avec la clé de CallIt!.
// - La clé Anthropic est un secret Supabase (ANTHROPIC_API_KEY, ou anthropic_api_key) : jamais dans ce code ni dans l'appli.
// - Testeurs (liste ia_testeurs, voir outils/supabase/ia_testeurs.sql) : leur quota, Rapide ou Précis.
//   Tout autre compte connecté : 30 lectures par mois en Rapide seulement (outils/supabase/ia_gratuit.sql).
//   Quotas et plafonds par jour comptés par la base (ia_consommer).
// - Depuis le 29/11/2026, un seul solde de crédits (outils/supabase/credits.sql). Une lecture est comptée par la base
//   (ia_lecture, outils/supabase/credits_lecture.sql) : le relais lui donne le modèle demandé et la taille de la demande,
//   en unités (1 jusqu'à 5 photos envoyées, puis 1 de plus par tranche de 5), et la base fixe le prix. Tant que ce
//   fichier n'est pas lancé dans Supabase, l'ancienne fonction répond : 1 crédit par lecture (ia_consommer).
//   Une Analyse complète est payée d'avance par l'appli (credits_analyse) qui reçoit un « ticket » ; avec ce ticket,
//   le relais laisse passer ses appels (2 par face) avec le modèle payé, sans recompter de crédit.
// - Seuls les modèles Rapide (Haiku) et Précis (Sonnet) passent, avec une taille de réponse bornée.
// - Seules des demandes « carte » passent : une capture en JPEG d'abord, du texte court, des images de
//   référence prises sur les sites d'images de cartes connus. Pas d'outils, pas de long texte libre.
// - Rien n'est écrit dans les journaux (ni la clé, ni les images, ni les réponses). La clé ne repart jamais
//   vers l'appli : en cas d'erreur d'Anthropic, l'appli reçoit seulement un code.
//
// Demandes acceptées (POST, JSON) :
//   { "sonde": true } (clé de service seulement) → { sonde: true } si une lecture passe, sinon le code de l'erreur
//   { "statut": true }                        → { acces, testeur, offre, reste, quota, reste_jour, renouvelle? }
//   { model, max_tokens, messages, system?, output_config? (effort, format json_schema), ticket? } → la réponse d'Anthropic, telle quelle

// Sites autorisés. Les applis des stores (Capacitor, mobile/capacitor.config.json) n'ont pas l'origine du site : leur page
// s'ouvre sur l'appareil, https://localhost sur Android et capacitor://localhost sur iPhone (réglages d'origine de
// Capacitor), puis charge le code du site. callit://localhost : au cas où l'appli iPhone passe un jour à son propre nom.
const ORIGINES = [
  "https://callitcards.com",
  "https://www.callitcards.com",
  "https://blevdosmiles.github.io",
  "https://localhost",
  "capacitor://localhost",
  "callit://localhost",
];
// Images de référence que l'IA peut aller chercher (versions officielles des cartes)
const HOTES_IMAGES = ["assets.tcgdex.net", "images.pokemontcg.io", "cards.scryfall.io"];
// Sur le site lui-même : seulement le dossier des images de cartes (img/), pas les autres adresses du site
const HOTES_SITE = ["callitcards.com", "www.callitcards.com"];
const IMAGE_SITE = /^\/img\/[A-Za-z0-9][A-Za-z0-9._\/-]{0,200}\.(webp|jpg|jpeg|png)$/;
const MAX_TEXTE = 12_000;      // tout le texte d'une demande (les consignes de CallIt! font moins de 4 000 signes)
const MAX_CONSIGNE = 6_000;    // la consigne « system » (au plus 2 500 signes dans l'appli avec le contexte d'une analyse des deux faces)
const MAX_IMAGES = 18;         // la capture + jusqu'à 16 versions à comparer, ou une face et ses détails (Analyse complète)
const MAX_VERSIONS = 16;       // images de référence (adresses) au plus
const PHOTOS_PAR_UNITE = 5;    // taille d'une lecture simple : la capture et jusqu'à 4 gros plans ; au-delà, une unité de plus par tranche
const MAX_REPONSE = 8192;      // jetons de réponse au plus
const MODELES = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-sonnet-5-6"];
// Les Sonnet ont le même prix chez Anthropic (2 $ et 10 $ par million de jetons, lu le 31/12/2026) : l'appli choisit lequel, et la base
// les connaît tous sous un seul nom, celui du mode Précis. Sans ça, un Sonnet que la base ne connaît pas serait compté au prix du Rapide.
const nomBase = (m: string) => m.startsWith("claude-sonnet-") ? "claude-sonnet-5-5" : m;
const MAX_OCTETS = 6_000_000; // une capture d'écran en JPEG fait bien moins

// Clé publique de l'appli (déjà dans app.js), au cas où Supabase ne la fournirait pas
const CLE_PUBLIQUE = "sb_publishable_y02CYGCGjZsO-PkMXFo5-w_ApGd1ilc";

// Clés de Supabase, fournies d'office aux fonctions : deux listes JSON rangées par nom (« default »). Les anciennes variables
// (SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY), que Supabase retire début 2027, ne servent que si la liste manque.
// Même fonction dans notifier/index.ts.
function cleSupabase(liste: string, ancienne: string): string {
  try {
    const cle = JSON.parse(Deno.env.get(liste) || "{}").default;
    if (typeof cle === "string" && cle.trim()) return cle.trim();
  } catch { /* liste illisible : l'ancienne variable */ }
  return (Deno.env.get(ancienne) || "").trim();
}
const clePublique = () => cleSupabase("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY") || CLE_PUBLIQUE;
const cleService = () => cleSupabase("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

function entetes(origine: string | null): Record<string, string> {
  const ok = !!origine && ORIGINES.includes(origine);
  return {
    "Access-Control-Allow-Origin": ok ? origine! : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}

const reponse = (h: Record<string, string>, statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status: statut, headers: h });

// Appel d'une fonction de la base AU NOM du compte connecté (son jeton), comme le ferait l'appli
async function appel(nom: string, jeton: string, args: Record<string, unknown> = {}): Promise<{ ok: boolean; statut: number; corps: any }> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const r = await fetch(`${url}/rest/v1/rpc/${nom}`, {
    method: "POST",
    headers: { apikey: clePublique(), Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  return { ok: r.ok, statut: r.status, corps: await r.json().catch(() => null) };
}
async function rpc(nom: string, jeton: string, args: Record<string, unknown> = {}): Promise<any> {
  const r = await appel(nom, jeton, args);
  return r.ok ? r.corps : null;
}

// Rend une lecture comptée quand Anthropic a refusé la demande (17/12/2026). Le relais le fait avec la clé de service
// (fournie d'office aux fonctions Supabase), jamais l'appli : ia_rendre n'est ouverte qu'à cette clé, vérifie qu'une
// lecture de ce prix vient d'être comptée à ce compte et s'arrête à 5 par jour (outils/supabase/credits_rendre.sql).
// Sans la clé ou sans la fonction dans la base : rien n'est rendu, comme avant.
async function rendre(jeton: string, cout: number): Promise<boolean> {
  try {
    const url = Deno.env.get("SUPABASE_URL")!, service = cleService();
    if (!service) return false;
    const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: clePublique(), Authorization: `Bearer ${jeton}` } });
    const compte = u.ok ? (await u.json())?.id : null;
    if (typeof compte !== "string" || !/^[0-9a-f-]{36}$/i.test(compte)) return false;
    const r = await fetch(`${url}/rest/v1/rpc/ia_rendre`, {
      method: "POST",
      headers: { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" },
      body: JSON.stringify({ compte, nb: cout }),
    });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}

// Compte une lecture simple avant de l'envoyer. La base reçoit le modèle demandé et la taille de la demande (en unités)
// et fixe le prix (ia_lecture, outils/supabase/credits_lecture.sql). Seulement si cette fonction n'existe pas encore dans
// la base (fichier pas lancé), l'ancienne répond : 1 crédit par lecture. Toute autre erreur reste un refus.
async function lecture(jeton: string, modele: string, unites: number): Promise<any> {
  const r = await appel("ia_lecture", jeton, { modele, unites });
  if (r.ok) return r.corps;
  const absente = r.statut === 404 && !!r.corps && r.corps.code === "PGRST202";
  return absente ? await rpc("ia_consommer", jeton) : null;
}

// Reconstruit la demande en ne gardant que ce dont l'appli a besoin (tout le reste est refusé) :
// pas d'outils, pas d'autre modèle, une capture JPEG au début, peu de texte, réponse de taille bornée.
// Renvoie { corps, photos, versions } : la demande à transmettre, le nombre de photos envoyées et d'images de référence.
function nettoyer(d: any): { corps: any; photos: number; versions: number } | null {
  if (!d || typeof d !== "object") return null;
  if (!MODELES.includes(d.model)) return null;
  if (!Array.isArray(d.messages) || d.messages.length < 1 || d.messages.length > 12) return null;
  let texte = 0, photos = 0, versions = 0;
  const bloc = (b: any): any | null => {
    if (!b || typeof b !== "object") return null;
    if (b.type === "text" && typeof b.text === "string") { texte += b.text.length; return { type: "text", text: b.text }; }
    if (b.type !== "image" || !b.source) return null;
    const src = b.source;
    if (src.type === "base64" && src.media_type === "image/jpeg" && typeof src.data === "string" && /^[A-Za-z0-9+/=]+$/.test(src.data)) {
      photos++;
      return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: src.data } };
    }
    if (src.type === "url" && typeof src.url === "string") {
      let u: URL; try { u = new URL(src.url); } catch { return null; }
      if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
      const site = HOTES_SITE.includes(u.hostname);
      if (!site && !HOTES_IMAGES.includes(u.hostname)) return null;
      if (site && (u.search || !IMAGE_SITE.test(u.pathname))) return null;
      versions++;
      return { type: "image", source: { type: "url", url: u.href } };
    }
    return null;
  };
  const messages: any[] = [];
  for (let i = 0; i < d.messages.length; i++) {
    const m = d.messages[i];
    if (!m || (m.role !== "user" && m.role !== "assistant") || (i === 0 && m.role !== "user")) return null;
    if (typeof m.content === "string") { texte += m.content.length; messages.push({ role: m.role, content: m.content }); continue; }
    if (!Array.isArray(m.content) || !m.content.length || m.content.length > 40) return null;
    if (m.role === "assistant") return null; // les réponses précédentes reviennent toujours en texte simple
    const c = m.content.map(bloc);
    if (c.some((x: any) => !x)) return null;
    messages.push({ role: "user", content: c });
  }
  // La première demande doit commencer par la capture de la carte (en JPEG) ; une courte annonce peut la précéder
  // (« La carte entière : », lecture par zones : l'image nommée avant d'être montrée est mieux lue, mesuré le 15/12/2026)
  const premier = messages[0].content;
  if (!Array.isArray(premier)) return null;
  const capture = premier[0].type === "text" && premier[0].text.length <= 60 ? premier[1] : premier[0];
  if (!capture || capture.type !== "image" || capture.source.type !== "base64") return null;
  if (texte > MAX_TEXTE || versions > MAX_VERSIONS || photos + versions > MAX_IMAGES) return null;
  const out: any = { model: d.model, max_tokens: Math.min(Math.max(1, Math.floor(Number(d.max_tokens)) || 0), MAX_REPONSE), messages };
  // Consigne de l'appli (questions sur une carte déjà analysée : la consigne porte ses notes et ses défauts). Trop longue,
  // elle est refusée : la retirer sans rien dire donnait une réponse sans contexte, et la lecture était comptée (17/12/2026).
  if (typeof d.system === "string" && d.system.length) {
    if (d.system.length > MAX_CONSIGNE || texte + d.system.length > MAX_TEXTE) return null;
    out.system = d.system;
  }
  const eff = d.output_config && d.output_config.effort;
  if (["low", "medium", "high"].includes(eff)) out.output_config = { effort: eff };
  // Format de réponse imposé (JSON garanti) : seulement un schéma JSON court, il ne fait que contraindre la réponse
  const fmt = d.output_config && d.output_config.format;
  if (fmt && fmt.type === "json_schema" && fmt.schema && typeof fmt.schema === "object" && JSON.stringify(fmt.schema).length <= 4000)
    out.output_config = { ...(out.output_config || {}), format: { type: "json_schema", schema: fmt.schema } };
  return { corps: out, photos, versions };
}

// La clé reçue est-elle celle du serveur ? Supabase a deux écritures de cette clé (l'ancienne « service_role » et la nouvelle
// « secret ») : la fonction n'en connaît qu'une, le Worker peut avoir l'autre (refusé pour cette raison le 28/12/2026). On
// demande donc à Supabase une page réservée au serveur : elle ne s'ouvre qu'avec une vraie clé du serveur, jamais avec le
// jeton d'un membre ni la clé publique. Même fonction dans notifier/index.ts.
async function cleServeur(cle: string): Promise<boolean> {
  if (!cle) return false;
  if (cle === cleService()) return true;
  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/admin/users?page=1&per_page=1`, { headers: { apikey: cle, Authorization: `Bearer ${cle}` } });
    await r.body?.cancel();
    return r.ok;
  } catch { return false; }
}

// La clé d'Anthropic est un secret de Supabase. Un nom de secret tient compte des majuscules, et celui de ce projet a
// été enregistré en minuscules : les deux écritures sont lues, et les espaces collés autour de la clé sont retirés.
const cleAnthropic = () => (Deno.env.get("ANTHROPIC_API_KEY") || Deno.env.get("anthropic_api_key") || "").trim();

Deno.serve(async (req) => {
  const h = entetes(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return reponse(h, 405, { erreur: "methode" });
  // Un navigateur envoie toujours son origine : on refuse les autres sites (le vrai verrou reste le compte testeur + les quotas)
  const origine = req.headers.get("Origin");
  if (origine && !ORIGINES.includes(origine)) return reponse(h, 403, { erreur: "origine" });

  const jeton = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return reponse(h, 401, { erreur: "connexion" });

  const brut = await req.text();
  if (brut.length > MAX_OCTETS) return reponse(h, 413, { erreur: "trop_gros" });
  let d: any;
  try { d = JSON.parse(brut); } catch { return reponse(h, 400, { erreur: "json" }); }

  // Contrôle du serveur du site (cloudflare/panne-analyses.js) : une vraie lecture d'un seul jeton, pour savoir si la clé et le
  // crédit marchent. Réservé à la clé de service, comme la fonction « notifier » ; rien n'est compté à personne.
  if (d && d.sonde === true) {
    if (!(await cleServeur(jeton))) return reponse(h, 401, { erreur: "connexion" });
    const cle = cleAnthropic(); if (!cle) return reponse(h, 503, { erreur: "pas_de_cle" });
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": cle, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: MODELES[0], max_tokens: 1, messages: [{ role: "user", content: "ok" }] }),
      });
      await r.body?.cancel();
      return r.ok ? reponse(h, 200, { sonde: true }) : reponse(h, 502, { erreur: "anthropic", statut: r.status });
    } catch { return reponse(h, 502, { erreur: "anthropic", statut: 0 }); }
  }

  if (d && d.statut === true) {
    const s = await rpc("ia_statut", jeton);
    return reponse(h, s ? 200 : 401, s || { testeur: false });
  }

  const demande = nettoyer(d);
  if (!demande) return reponse(h, 400, { erreur: "demande" });
  const corps = demande.corps;

  const cleIA = cleAnthropic();
  if (!cleIA) return reponse(h, 503, { erreur: "pas_de_cle" });

  // Analyse complète déjà payée : son ticket donne le modèle payé (Rapide = Haiku, Précise = Sonnet)
  let c: any;
  const ticket = typeof d.ticket === "string" && /^[0-9a-f-]{36}$/i.test(d.ticket) ? d.ticket : null;
  if (ticket) {
    const t = await rpc("credits_ticket", jeton, { ticket });
    if (!t) return reponse(h, 401, { erreur: "connexion" });
    if (!t.ok) return reponse(h, t.raison === "connexion" ? 401 : 429, { erreur: t.raison });
    // Payée en Précis : le Sonnet demandé par l'appli passe. Sinon, le modèle du ticket.
    const paye = MODELES.includes(t.modele) ? t.modele : "claude-haiku-5-5";
    if (nomBase(corps.model) !== nomBase(paye)) corps.model = paye;
    c = {};
  } else {
    // Compte la lecture d'abord : si le quota est atteint, rien ne part chez Anthropic. Sa taille : 1 unité jusqu'à 5 photos
    // envoyées (la capture et ses gros plans), puis 1 de plus par tranche de 5 (18 photos au plus = 4 unités).
    c = await lecture(jeton, nomBase(corps.model), Math.max(1, Math.ceil(demande.photos / PHOTOS_PAR_UNITE)));
    if (!c) return reponse(h, 401, { erreur: "connexion" });
    if (!c.ok) return reponse(h, c.raison === "pas_testeur" ? 403 : c.raison === "connexion" ? 401 : 429, { erreur: c.raison, reste: c.reste ?? 0 });
    // Lectures offertes à tous : toujours en Rapide (Haiku), quel que soit le mode demandé
    if (c.offre === "gratuit") corps.model = "claude-haiku-5-5";
  }

  let r: Response, j: any;
  try {
    r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": cleIA, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    // Erreur chez Anthropic : seulement un code vers l'appli (jamais le détail, qui pourrait parler du compte).
    // Anthropic ne facture pas une demande qu'il refuse : la lecture comptée juste avant est rendue (rendre()).
    if (!r.ok) {
      await r.body?.cancel();
      const rendu = !ticket && c && typeof c.cout === "number" ? await rendre(jeton, c.cout) : false;
      return reponse(h, 502, { erreur: "anthropic", statut: r.status, rendu });
    }
    j = await r.json();
  } catch {
    // Connexion coupée en route : on ne sait pas si Anthropic a lu (et facturé) la demande, donc rien n'est rendu.
    return reponse(h, 502, { erreur: "anthropic", statut: 0, rendu: false });
  }
  // On ne renvoie que la réponse de l'IA, sa taille en jetons (pour mesurer le vrai coût d'une lecture) et le nombre de lectures restantes
  const hh = ticket ? h : { ...h, "X-CallIt-Reste": String(c.reste), "Access-Control-Expose-Headers": "X-CallIt-Reste" };
  return new Response(JSON.stringify({ stop_reason: j.stop_reason, usage: { input_tokens: j.usage?.input_tokens, output_tokens: j.usage?.output_tokens }, content: (j.content || []).filter((b: any) => b.type === "text").map((b: any) => ({ type: "text", text: b.text })) }), { status: 200, headers: hh });
});
