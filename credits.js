'use strict';
/* CallIt! · crédits de scan et parrainage (choix du 29/11/2026, outils/supabase/credits.sql)
   - Un seul solde pour toute l'IA : 300 crédits offerts par mois (4 000 en Pro), plus les crédits gagnés.
     Lecture de carte 1, Analyse Rapide 10, Précise 80, photo en plus 10 (les coûts viennent du serveur).
     Lecture en mode Précis : son prix s'affiche dès que le serveur l'annonce plus cher (outils/supabase/credits_lecture.sql).
   - Parrainage : le code du membre est ajouté à ses liens partagés (?p=…). Un nouveau compte arrivé par ce lien est relié
     à son parrain ; 200 crédits chacun après la 1re vraie analyse du filleul (10 filleuls par mois au plus).
   - Tant que credits.sql n'est pas lancé dans Supabase, rien ne change : l'analyse part comme avant.
   Utilise les fonctions de app/ : supa(), me, F(), esc(), toast(), render(). */
(() => {
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
  const T = (s, ...a) => (typeof F === 'function' ? F(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[i]));
  // Identifiant tiré au hasard sur cet appareil (rien de personnel) : sert seulement à refuser le parrainage de soi-même
  function appareil() {
    let a = ls('callit.appareil');
    if (!a || !/^[0-9a-f]{32}$/.test(a)) { const b = new Uint8Array(16); crypto.getRandomValues(b); a = Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); ls('callit.appareil', a); }
    return a;
  }
  let etat = null, etatAt = 0, etatUid = null, absent = false, liaison = false;
  const uid = () => (typeof me === 'object' && me ? me.id : null);
  const client = async () => (typeof supa === 'function' ? await supa() : null);
  // Fonction absente de la base (credits.sql pas encore lancé) : on garde l'ancien fonctionnement
  const manque = er => !!er && (er.code === 'PGRST202' || er.code === '42883' || /could not find the function/i.test(er.message || ''));

  async function statut(force) {
    const u = uid(); if (!u || absent) return etat = null;
    if (!force && etat && etatUid === u && Date.now() - etatAt < 120000) return etat;
    const c = await client(); if (!c) return null;
    const [{ data, error }, o] = await Promise.all([c.rpc('credits_statut', { appareil: appareil() }), c.rpc('credits_offertes')]);
    if (manque(error)) { absent = true; return etat = null; }
    if (error || !data) return etat;
    etat = data; etatAt = Date.now(); etatUid = u;
    etat.offertes = o && !o.error && Number.isInteger(o.data) ? o.data : null; // analyses offertes qui restent aujourd'hui (null : on ne sait pas)
    // Code d'invitation créé tout de suite : il s'ajoute aux liens partagés
    if (!etat.code) { const r = await c.rpc('parrain_mon_code'); if (r && r.data) etat.code = r.data; }
    lier();
    return etat;
  }
  // Nouveau compte arrivé par le lien d'un membre : on le relie une fois à son parrain (le serveur vérifie tout)
  async function lier() {
    if (liaison || !etat || etat.mon_parrainage) { if (etat && etat.mon_parrainage) ls('callit.parrain', null); return; }
    let p = null; try { p = JSON.parse(ls('callit.parrain') || 'null'); } catch (e) { /* illisible */ }
    if (!p || !p.c) return;
    if (etat.code && etat.code === p.c) { ls('callit.parrain', null); return; }
    liaison = true;
    const c = await client(); if (!c) { liaison = false; return; }
    const { data, error } = await c.rpc('parrain_lier', { code: p.c, appareil: appareil() });
    if (!error) ls('callit.parrain', null);
    if (data && data.ok) { etat.mon_parrainage = 'en_attente'; if (typeof toast === 'function') toast(T('Bienvenue ! Ta première analyse complète te donne {0} crédits en plus.', etat.gain_filleul || 200)); }
  }
  async function monCode() {
    await statut();
    if (!etat) return null;
    if (etat.code) return etat.code;
    const c = await client(); if (!c) return null;
    const { data } = await c.rpc('parrain_mon_code');
    if (data) etat.code = data;
    return etat.code || null;
  }
  // Ajoute le code du membre connecté à un lien de callitcards.com (rien si pas de compte ou pas de code)
  function lien(url) {
    if (!url || !etat || !etat.code || !uid()) return url;
    try { const u = new URL(url); if (!/(^|\.)callitcards\.com$/.test(u.hostname)) return url; u.searchParams.set('p', etat.code); return u.href; } catch (e) { return url; }
  }
  /* Paie une Analyse complète avant de la lancer. o = { mode: 'rapide'|'precise', photos, faces }.
     Renvoie { ok, ticket?, cout?, reste?, raison? } ; ok sans ticket = ancien fonctionnement (clé de l'appareil, ou SQL pas lancé). */
  /* Service de lecture en panne depuis plus de dix minutes (cloudflare/panne-analyses.js, /api/analyses/etat) : on le dit AVANT de
     prendre les crédits. Du 26 au 28/12/2026 (clé expirée), chaque essai coûtait 10 ou 80 crédits pour rien, et rien n'était rendu.
     Sans réponse en 2,5 s, on ne conclut rien : l'analyse part comme avant. */
  async function enPanne() {
    try {
      const r = await fetch((typeof SHARE_API === 'string' ? SHARE_API : '') + '/api/analyses/etat', { signal: AbortSignal.timeout(2500) });
      return r.ok && (await r.json()).panne === true;
    } catch (e) { return false; }
  }
  async function analyse(o) {
    if (!window.CallItIA || !CallItIA.relais || !CallItIA.relais() || absent) return { ok: true };
    const c = await client(); if (!c || !uid()) return { ok: false, raison: 'connexion' };
    if (await enPanne()) return { ok: false, raison: 'panne' };
    const args = { mode: o.mode === 'precise' ? 'precise' : 'rapide', photos: o.photos || 0, faces: o.faces || 1 };
    // Publication dans le Social : analyse offerte (credits_analyse_social, 3 par jour et par membre). Refusée ou SQL pas
    // encore lancé : on retombe sur l'analyse payée en crédits, comme avant. Sauf si le bouton disait « Offerte » (02/01/2027) :
    // rien n'est pris, le message le dit et le bouton montre le prix pour le prochain toucher.
    if (o.social) {
      const promise = !!etat && etatUid === uid() && etat.offertes > 0;
      const s = await c.rpc('credits_analyse_social', args), ok = !s.error && s.data && s.data.ok;
      if (promise && !ok && !manque(s.error) && (s.error || !s.data)) return { ok: false, raison: 'reseau' };
      if (etat && etat.offertes) etat.offertes = ok ? etat.offertes - 1 : 0;
      if (ok) { CallItIA.ticket(s.data.ticket); return s.data; }
      if (promise && !manque(s.error)) return { ok: false, raison: ['jour', 'ferme', 'connexion'].includes(s.data.raison) ? s.data.raison : 'offerte' };
    }
    const { data, error } = await c.rpc('credits_analyse', args);
    if (manque(error)) { absent = true; return { ok: true }; }
    if (error || !data) return { ok: false, raison: 'reseau' };
    if (data.ok) { if (etat) { etat.reste = data.reste; etatAt = 0; } CallItIA.ticket(data.ticket); setTimeout(() => CallItIA.rafraichir && CallItIA.rafraichir(), 4000); }
    return data;
  }
  /* n photos ajoutées à une carte déjà analysée (1/1/2027) : 10 crédits chacune, comme avant l'analyse. Le ticket d'une analyse avec
     n - 1 photos a ce prix, et 2 faces lui laissent assez de lectures pour refaire une face entière si la première ne peut pas servir. */
  const details = n => ({ mode: 'rapide', photos: n - 1, faces: 2 });
  const couts = () => (etat && etat.couts) || { live: 1, rapide: 10, precise: 80, photo: 10 };
  // Coût d'une analyse, pour l'écrire à côté du bouton
  const cout = (mode, photos) => (mode === 'precise' ? couts().precise : couts().rapide) + (photos || 0) * couts().photo;
  /* Le prix écrit à gauche du bouton (1/1/2027). offrable : le jury est coché, l'analyse sera donc « Offerte » s'il en reste aujourd'hui
     (outils/supabase/credits_offertes.sql), et rien n'est écrit tant qu'on ne le sait pas. Rien non plus avec la clé de l'appareil. */
  const prix = (photos, offrable) => {
    if (!window.CallItIA || !CallItIA.relais()) return '';
    const n = offrable ? etat && etatUid === uid() ? etat.offertes : null : 0;
    return n === null ? '' : n ? T('Offerte') : T('{0} crédits', cout('rapide', photos));
  };
  // Message quand une analyse est refusée faute de crédits
  function refus(q) {
    if (q.raison === 'jour') return T('Trop d’analyses aujourd’hui sur CallIt! : réessaie demain.');
    if (q.raison === 'solde') return T('Il te faut {0} crédits pour cette analyse, il t’en reste {1}. Ils reviennent le 1er du mois, et tu peux en gagner en invitant des amis (Réglages).', q.cout, q.reste);
    if (q.raison === 'ferme') return T('Les analyses complètes sont en pause pour le moment.');
    if (q.raison === 'offerte') return T('Plus d’analyse offerte aujourd’hui. Aucun crédit n’a été pris.');
    if (q.raison === 'panne') return T('L’analyse est indisponible pour le moment. Réessaie plus tard.');
    return T('Analyse impossible pour le moment : réessaie dans un moment.');
  }
  // Pourquoi un membre ne peut pas lancer d'analyse, d'après son dernier solde connu ('' : rien ne l'en empêche, ou on ne sait pas)
  const raison = () => (!etat || etatUid !== uid() ? '' : etat.acces === false ? refus({ raison: etat.raison })
    : etat.reste < couts().rapide ? refus({ raison: 'solde', cout: couts().rapide, reste: etat.reste }) : '');
  /* « Lancer l'analyse » touché par un membre dont les lectures ne sont pas prêtes (plus de crédits, réseau coupé au démarrage) :
     on redemande son solde, puis on lance, ou on dit pourquoi ce n'est pas possible. Avant (24/12/2026), l'appli lui demandait de
     se connecter alors qu'il l'était. Rend false quand il n'y a pas de compte : là, il faut vraiment se connecter. */
  async function debloque(lancer) {
    if (!uid()) await client();
    if (!uid()) return false;
    if (window.CallItIA && CallItIA.rafraichir) await CallItIA.rafraichir();
    if (window.CallItIA && CallItIA.ready()) { lancer(); return true; }
    await statut(true).catch(() => null);
    toast(raison() || refus({}));
    return true;
  }

  // ── Bloc « Mes crédits » des Réglages ─────────────────────────────────────────────────────────────────────
  const dateCourte = d => {
    try { const l = document.documentElement.lang || 'fr', t = new Date(d).toLocaleDateString(l, { day: 'numeric', month: 'long' }); return l.startsWith('fr') ? t.replace(/^1 /, '1er ') : t; } catch (e) { return d; }
  };
  const ligne = (l, v) => `<div class="row" style="justify-content:space-between;gap:12px"><span>${l}</span><b class="num">${v}</b></div>`;
  function bloc() {
    if (!uid() || absent) return '';
    if (!etat || etatUid !== uid()) { statut().then(e => e && typeof render === 'function' && ADR.hash.startsWith('#/reglages') && render()); return ''; }
    const e = etat, k = couts(), url = e.code ? 'https://callitcards.com/?p=' + e.code : '';
    const sous = e.bonus > 0 ? T('Dont {0} gagnés, valables jusqu’au {1}.', e.bonus, dateCourte(e.bonus_expire)) : T('Renouvelés le {0}.', dateCourte(e.renouvelle));
    return rgPli('credits', RG.eclair, '#a87412', T('Mes crédits'), `<b class="num">${e.reste}</b>`, `<div class="small">${sous}</div>
        ${ligne(T('Lecture d’une carte'), k.live)}${e.offre === 'pro' && k.live_precis > k.live ? ligne(T('Lecture en mode Précis'), k.live_precis) : ''}${ligne(T('Analyse complète'), k.rapide)}${ligne(T('Détail (Zoom ou Angles)'), k.photo)}${ligne(T('Centrage et scan d’album'), `<span style="color:var(--gain)">${T('Gratuit')}</span>`)}`)
      + rgPli('amis', RG.amis, '#6b4fa3', T('Inviter des amis'), e.gain_parrain ? '+' + e.gain_parrain : '', `<div class="small">${T('{0} crédits pour toi et {1} pour ton ami, dès sa première analyse.', e.gain_parrain, e.gain_filleul)}</div>
        ${url ? `<div class="row" id="credits" style="gap:8px;align-items:center"><input class="fld" readonly value="${esc(url.replace('https://', ''))}" aria-label="${esc(T('Mon lien d’invitation'))}" style="flex:1;min-width:0;font-size:13px;height:44px;padding-inline:8px"><button class="btn primary" data-act="crlien" style="flex:none">${T('Copier')}</button></div>` : `<button class="btn primary" data-act="crcode" style="align-self:flex-start">${T('Créer mon lien d’invitation')}</button>`}
        ${e.filleuls_mois || e.filleuls_attente ? `<div class="small">${(e.filleuls_mois > 1 ? T('Ce mois-ci : {0} amis invités sur {1} possibles.', e.filleuls_mois, e.parrain_max_mois) : T(e.filleuls_mois ? 'Ce mois-ci : 1 ami invité sur {0} possibles.' : 'Ce mois-ci : 0 ami invité sur {0} possibles.', e.parrain_max_mois))}${e.filleuls_attente ? ' ' + (e.filleuls_attente === 1 ? T('Un ami doit encore faire sa première analyse.') : T('{0} amis doivent encore faire leur première analyse.', e.filleuls_attente)) : ''}</div>` : ''}`);
  }
  document.addEventListener('focusin', ev => { const i = ev.target; if (i.matches && i.matches('#credits input[readonly]')) i.select(); }); // le lien se sélectionne d'un toucher
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-act="crlien"],[data-act="crcode"]'); if (!b) return;
    const code = await monCode(); if (!code) { toast(T('Lien impossible pour le moment : réessaie.')); return; }
    if (b.dataset.act === 'crcode') { render(); return; }
    const url = lienLangue('https://callitcards.com/?p=' + code);
    try { if (navigator.share) { await navigator.share({ url }); return; } } catch (er) { if (er && er.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast(T('Lien copié')); } catch (er) { prompt('', url); }
  });
  // Au démarrage et à chaque connexion : le solde (et la liaison au parrain pour un nouveau compte), et le droit aux lectures.
  // Ce droit n'était demandé que par le Mode Live : un membre qui ne l'avait pas ouvert ne pouvait lancer aucune analyse (24/12/2026).
  let vu = null;
  setInterval(() => { const u = uid(); if (u && u !== vu) { vu = u; statut(true); if (window.CallItIA && CallItIA.rafraichir) CallItIA.rafraichir(); } if (!u) vu = null; }, 1500);

  // Code du membre connecté (ou '') : rangé avec l'analyse partagée, pour que son lien court reste sans ?p= (30/11/2026)
  const code = () => (etat && etat.code && uid() ? etat.code : '');
  window.CallItCredits = { statut, analyse, details, lien, code, cout, prix, refus, raison, debloque, bloc, etat: () => etat };
})();
