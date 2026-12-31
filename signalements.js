/* CallIt! · Signalements : ce qui attend l'équipe (31/12/2026). Écran #/salles/moderation, en français comme #/stats et #/messages ;
   on y vient par la notification du serveur (cloudflare/equipe.js) ou par Réglages › Mon compte.
   Une seule liste : ce que des membres ont signalé (Social, lives, avis de boutiques : sl_moderation, outils/supabase/garde-fous-3.sql ;
   analyses partagées : cloudflare/equipe.js), puis ce qui attend l'équipe avant d'être visible. En bas : retirer n'importe quelle analyse
   partagée. La base et le serveur vérifient eux-mêmes que le compte est de l'équipe (stats_admins). */
(() => {
  'use strict';
  // Nom du genre, et comment on en parle dans une question (« Retirer ce live ? »)
  const GENRE = { post: ['Publication', 'cette publication'], commentaire: ['Commentaire', 'ce commentaire'], salle: ['Salle 3D', 'cette salle 3D'], profil: ['Profil', 'ce profil'],
    message: ['Message privé', 'ce message'], groupe: ['Groupe', 'ce groupe'], live: ['Live', 'ce live'], avis: ['Avis de boutique', 'cet avis'], lien: ['Analyse partagée', 'cette analyse'],
    erreur: ['Photo d’erreur d’impression', 'cette photo'], boutique: ['Boutique', 'cette boutique'] };
  const MOTIF = { insulte: 'Insulte ou harcèlement', choquant: 'Contenu choquant', arnaque: 'Arnaque', perso: 'Données personnelles', faux: 'Faux live ou lien trompeur', hors_sujet: 'Rien à voir avec les cartes', autre: 'Autre' };
  const M = { l: null, err: '', charge: false, liens: true, code: '', un: null, mot: '' }; // l : les lignes ; un : l'analyse cherchée en bas ; mot : pourquoi rien n'est trouvé
  const PH = new Map(); // photos des analyses partagées, lues avec le compte : code-photo → adresse locale
  const ici = () => DB && S.face && /^#\/?salles\/moderation(?=$|[/?])/.test(location.hash);
  const texte = v => typeof v === 'string' ? v : '', https = u => /^https:\/\//i.test(texte(u)) ? u : '';
  const serveur = async (p, corps) => fetch(SHARE_API + '/api/equipe/' + p, { cache: 'no-store', headers: { authorization: 'Bearer ' + await jetonCompte(), ...(corps ? { 'content-type': 'application/json' } : {}) }, ...(corps ? { method: 'POST', body: JSON.stringify(corps) } : {}) });

  /* ---------- Lecture ---------- */
  const deLien = x => ({ g: 'lien', id: x.code, nb: x.nb, cache: x.cache, quand: x.signale || x.cree, qui: x.compte ? x.pseudo || 'Compte sans pseudo' : 'Sans compte', t: [x.nom, x.info].filter(Boolean).join(' · '),
    lien: ['https://callitcards.com/' + x.code, 'Ouvrir le lien'], ph: x.photos.map(p => ({ c: x.code + '-' + p })) });
  const photosDe = c => (c.carte && Array.isArray(c.carte.photos) ? c.carte.photos : c.vignette ? [c.vignette] : []).map(CallItSalles.PHOTO_URL).concat(CallItSocial.avOk(c.image) ? c.image : []).filter(Boolean).map(u => ({ u }));
  function deBase(s, attente) {
    const c = s.contenu || {}, x = { g: s.cible, id: s.cible_id, nb: s.nb, motifs: s.motifs || [], cache: !attente && c.cache, quand: s.dernier || s.cree, uid: c.auteur, qui: c.pseudo || (c.auteur ? 'Compte sans pseudo' : 'Sans compte'), pseudo: c.pseudo, attente,
      t: [c.carte && texte(c.carte.nom), texte(c.texte)].filter(Boolean).join('\n'), ph: photosDe(c), suspect: s.suspect };
    if (s.cible === 'live') { x.info = new Date(c.debut).toLocaleString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (c.annule ? ' · annulé' : ''); if (https(c.lien)) x.lien = [c.lien, 'Ouvrir le live']; }
    return x;
  }
  async function charger() {
    if (M.charge) return; M.charge = true;
    try {
      const c = await supa(); if (!c || !me) return;
      const [s, v, e, b, l] = await Promise.all([c.rpc('sl_moderation'), c.rpc('sl_a_valider'), c.rpc('ep_a_valider'), c.rpc('sl_boutiques_a_verifier'), serveur('liens').then(r => r.ok ? r.json() : null).catch(() => null)]);
      if (s.error) throw s.error;
      if (!ici()) return;
      const signales = s.data.map(x => deBase(x)).concat((l ? l.liens : []).map(deLien)).sort((a, b) => new Date(b.quand) - new Date(a.quand)), deja = new Set(signales.map(x => x.g + x.id));
      // Photos d'erreurs : la carte et l'erreur, pour vérifier que la photo la montre
      const E = (e.data || []).length ? await fetch('data/erreurs.json').then(r => r.ok ? r.json() : null).catch(() => null) : null, carteDe = {};
      if (E) for (const [k, n] of Object.entries(E.cartes || {})) for (const i of n) carteDe[i] = carteDe[i] || BYKEY.get(k);
      M.l = [...signales, ...(v.data || []).map(x => deBase(x, true)).filter(x => !deja.has(x.g + x.id)),
        ...(e.data || []).map(x => { const k = carteDe[x.erreur]; return { g: 'erreur', id: String(x.id), attente: true, quand: x.cree, qui: x.pseudo || 'Sans compte', t: [k ? cardName(k) + ' · ' + setName(k.set) : '', E && E.e[x.erreur] ? E.e[x.erreur][3] : ''].filter(Boolean).join('\n'), ph: [{ u: `${SUPA.url}/storage/v1/object/public/erreurs/${x.chemin}` }] }; }),
        ...(b.data || []).map(x => ({ g: 'boutique', id: x.user_id, attente: true, uid: x.user_id, qui: x.pseudo || 'Compte sans pseudo', ville: x.ville, t: x.nom + ' · ' + x.ville, lien: https(x.site) ? [x.site, x.site.replace(/^https:\/\/(www\.)?|\/$/g, '')] : null }))];
      M.liens = !!l; M.err = '';
    } catch (er) { M.err = er && er.message === 'interdit' ? 'Cette page est réservée à l’équipe CallIt!.' : 'Chargement impossible. Vérifie ta connexion, puis réessaie.'; }
    finally { M.charge = false; if (ici()) render(); }
  }

  /* ---------- Écran ---------- */
  const bouton = (x, a, t, cl = 'btn small') => `<button type="button" class="${cl}" data-sg="${a}" data-k="${esc(x.g + ':' + x.id)}">${t}</button>`;
  function pourquoi(x) {
    const n = {}; (x.motifs || []).forEach(m => { n[m.motif] = (n[m.motif] || 0) + 1; });
    const m = Object.entries(n).map(([k, v]) => (MOTIF[k] || k) + (v > 1 ? ' (' + v + ')' : '')).join(', ');
    return x.nb > 1 ? x.nb + ' signalements' + (m ? ' : ' + m : '') : m || (x.nb ? '1 signalement' : x.suspect ? 'Photo jugée douteuse' : '');
  }
  function ligne(x) {
    const mots = (x.motifs || []).filter(m => m.texte).map(m => `<p class="small" data-noi18n>« ${esc(m.texte)} »</p>`).join('');
    const boutons = x.g === 'boutique' ? bouton(x, 'garder', 'Vérifiée') + bouton(x, 'retirer', 'Refuser')
      : (x.cherche ? '' : bouton(x, 'garder', x.attente ? 'Publier' : 'Garder')) + (x.g === 'profil' ? '' : bouton(x, 'retirer', 'Retirer'))
        + (x.pseudo ? bouton(x, 'suspendre', x.g === 'profil' ? 'Suspendre' : 'Retirer et suspendre', x.g === 'profil' ? undefined : 'linkbtn') : '');
    return `<div class="sg-l"><div class="sg-h"><b>${GENRE[x.g] ? GENRE[x.g][0] : esc(x.g)}</b>${x.cache ? '<span class="lg">masqué</span>' : ''}${x.quand ? `<span class="small">${esc(CallItSalles.quand(x.quand))}</span>` : ''}</div>
      <div class="small" data-noi18n>${x.uid && x.pseudo !== null ? `<a href="#/salles/u/${esc(x.uid)}">${esc(x.qui)}</a>` : esc(x.qui)}${pourquoi(x) ? ' · ' + esc(pourquoi(x)) : ''}</div>${mots}
      ${x.t ? `<p class="sg-t" data-noi18n>${esc(x.t)}</p>` : ''}${x.info || x.lien ? `<div class="sg-i">${[x.info ? esc(x.info) : '', x.lien ? `<a href="${esc(x.lien[0])}" target="_blank" rel="noopener nofollow">${esc(x.lien[1])}</a>` : ''].filter(Boolean).join(' · ')}</div>` : ''}
      ${x.ph && x.ph.length ? `<div class="sg-ph">${x.ph.map(p => `<button type="button" data-sg="photo" aria-label="Voir la photo en grand"><img${p.u ? ` src="${esc(p.u)}"` : ` data-c="${esc(p.c)}"`} alt=""></button>`).join('')}</div>` : ''}
      <div class="sg-b">${boutons}</div></div>`;
  }
  function vue() {
    const page = c => `<div class="top">${backBtn()}<h1 class="title">Signalements</h1></div><div class="sg">${c}</div>${barreOrdi()}`, mot = t => page(`<div class="note">${t}</div>`);
    if (!sb) { supa().then(render, () => {}); return mot('Chargement…'); }
    if (!me) return page('<div class="note">Connecte-toi avec le compte de l’équipe pour ouvrir cette page.</div>') + accountPanel();
    if (M.err) return page(`<div class="note">${M.err}</div>${/connexion/.test(M.err) ? '<div class="sg-b"><button type="button" class="btn small" data-sg="relire">Réessayer</button></div>' : ''}`);
    if (!M.l) { charger(); return mot('Chargement…'); }
    const bloc = l => `<div class="sg-bloc">${l.map(ligne).join('')}</div>`, s = M.l.filter(x => !x.attente), a = M.l.filter(x => x.attente);
    return page((s.length ? bloc(s) : `<div class="note">${a.length ? 'Aucun signalement.' : 'Rien ne t’attend.'}</div>`)
      + (M.liens ? '' : '<div class="note sg-n">Les analyses partagées signalées n’ont pas pu être lues. Rouvre la page dans un moment.</div>')
      + (a.length ? `<h2 class="h2">À valider</h2>${bloc(a)}` : '')
      + `<h2 class="h2">Retirer une analyse partagée</h2><form class="sg-f" data-sg-form><input class="fld" name="c" value="${esc(M.code)}" placeholder="callitcards.com/…" aria-label="Lien de l’analyse" autocomplete="off" autocapitalize="none" spellcheck="false" required><button class="btn">Chercher</button></form>`
      + (M.mot ? `<div class="small sg-m" role="alert">${M.mot}</div>` : '') + (M.un ? `<div class="sg-bloc sg-u">${ligne({ ...deLien(M.un), cherche: true })}</div>` : ''));
  }
  // Les photos d'une analyse masquée ne sont plus montrées par sa page : elles se lisent avec le compte de l'équipe
  function photos() {
    app.querySelectorAll('.sg-ph img[data-c]').forEach(async im => {
      const k = im.dataset.c;
      if (!PH.has(k)) PH.set(k, serveur('photo/' + k).then(r => r.ok ? r.blob() : null).then(b => b ? URL.createObjectURL(b) : '').catch(() => ''));
      const u = await PH.get(k); if (u) im.src = u; else { PH.delete(k); im.closest('button').remove(); }
    });
  }
  ecran(function () {
    if (!ici()) { M.l = null; M.err = M.mot = M.code = ''; M.un = null; return; } // relue à chaque ouverture
    const y = app.dataset.r === 'signalements' ? scrollY : 0, f = app.querySelector('[data-sg-form]'); if (f) M.code = f.c.value;
    app.innerHTML = vue(); app.dataset.r = 'signalements'; document.title = 'Signalements · CallIt!'; scrollTo(0, y); photos();
    return true;
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ici() && M.l) charger(); }); // retour sur l'appli

  /* ---------- Gestes ---------- */
  // Ce qui part pour de bon demande une confirmation
  const EFFACE = { live: 'Il est annulé et disparaît de CallIt!.', groupe: 'Il est fermé pour tous ses membres.', lien: 'Son lien ne s’ouvre plus et ses photos sont effacées. Une image déjà publiée ailleurs y reste.', boutique: 'Son profil repasse à « vendeur ».' };
  const efface = x => EFFACE[x.g] || (/^cette/.test(GENRE[x.g][1]) ? 'Elle est effacée pour de bon.' : 'Il est effacé pour de bon.');
  async function decider(x, a) {
    if (x.occupe) return; x.occupe = true;
    try {
      const c = await supa(); let r;
      if (x.g === 'lien') { const q = await serveur('lien/' + x.id, { action: a }); r = { error: q.ok ? null : q.status }; }
      else if (x.g === 'erreur') r = await c.rpc('ep_moderer', { pid: +x.id, action: a === 'garder' ? 'publier' : 'retirer' });
      else if (x.g === 'boutique') {
        let pos = {};
        if (a === 'garder') { // le centre de sa ville, pour En voyage
          const v = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&q=' + encodeURIComponent(x.ville)).then(r => r.json());
          if (!v || !v[0]) { toast('Ville introuvable.'); return; }
          pos = { p_lat: +v[0].lat, p_lon: +v[0].lon };
        }
        r = await c.rpc('sl_boutique_verifier', { uid: x.id, ok: a === 'garder', ...pos });
      } else r = await c.rpc('sl_moderer', { c: x.g, cid: x.id, action: a });
      if (r.error) throw r.error;
      M.l = M.l.filter(y => y.g !== x.g || y.id !== x.id); if (M.un && M.un.code === x.id) { M.un = null; const f = app.querySelector('[data-sg-form]'); if (f) f.c.value = ''; }
      toast('C’est fait.'); if (ici()) render(); charger();
    } catch (e) { toast('Pas enregistré. Réessaie dans un moment.'); }
    finally { x.occupe = false; }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sg]'); if (!b) return;
    const a = b.dataset.sg;
    if (a === 'relire') { M.err = ''; M.l = null; render(); return; }
    if (a === 'photo') {
      const u = b.firstElementChild.src; if (!u) return;
      const d = document.createElement('dialog'); d.className = 'ph-view';
      d.innerHTML = `<form method="dialog"><button class="ph-view-in" aria-label="Fermer"><img src="${esc(u)}" alt=""></button></form>`;
      document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal(); return;
    }
    const x = M.l.find(y => y.g + ':' + y.id === b.dataset.k) || (M.un && deLien(M.un)); if (!x) return;
    if (a === 'garder') return void decider(x, a);
    const ce = GENRE[x.g][1], mot = a === 'suspendre' ? 'Suspendre' : x.g === 'boutique' ? 'Refuser' : 'Retirer';
    ask(`${mot} ${a === 'suspendre' ? x.pseudo : ce} ?`, mot, () => decider(x, a),
      a !== 'suspendre' ? efface(x) : (x.g === 'profil' ? 'Son' : `${ce[0].toUpperCase() + ce.slice(1)} est ${/^cette/.test(ce) ? 'retirée' : 'retiré'}. Son`) + ' compte ne peut plus rien publier et ses lives à venir sont annulés.');
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-sg-form]'); if (!f) return;
    e.preventDefault(); const m = /(?:^|\/)([a-z2-9]{5})(?=$|[?#])/i.exec(f.c.value.trim().replace(/^https?:\/\/[^/]+/i, ''));
    M.un = null; M.mot = '';
    if (!m) M.mot = 'Colle le lien entier, comme callitcards.com/abc23.';
    else {
      const r = await serveur('lien/' + m[1].toLowerCase()).catch(() => null), j = r && r.ok ? await r.json() : null;
      if (j) M.un = j.lien; else M.mot = r && r.status === 404 ? 'Aucune analyse à cette adresse : le lien a expiré ou il est déjà retiré.' : 'Recherche impossible. Réessaie dans un moment.';
    }
    if (ici()) render();
  });
  if (ici()) render();
})();
