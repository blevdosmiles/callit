/* CallIt! · « Nous écrire » (30/12/2026, demande de Jérémie : « un chat disponible si quelqu'un veut nous écrire »).
   La bulle en bas à droite, « Nous écrire » dans le menu et #/signaler ouvrent une conversation, avec ou sans compte. La réponse
   arrive dans la même fenêtre : un point rouge sur la bulle, et une notification dans l'appli pour qui a un compte.
   Côté équipe : #/messages (comptes de stats_admins). Serveur : outils/supabase/nous-ecrire.sql ; tant qu'il n'est pas lancé,
   le message part dans la table « retours », comme avec l'ancienne fenêtre « Signaler un bug ». */
(function () {
  'use strict';
  const T = s => tr(s);
  const svg = (p, n) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ENVOI = '<path d="M5 12h14M13 6l6 6-6 6"/>', CROIX = '<path d="M6 6l12 12M18 6L6 18"/>';
  const imgOk = s => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s || '');
  // Clé de la conversation : tirée au hasard sur l'appareil au premier message, elle seule permet de la relire sans compte
  function cle(creer) {
    let k = load('ecrireCle', '');
    if (!k && creer) { const o = crypto.getRandomValues(new Uint8Array(16)); o[6] = o[6] & 15 | 64; o[8] = o[8] & 63 | 128; const h = [...o].map(x => x.toString(16).padStart(2, '0')).join(''); k = [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); save('ecrireCle', k); }
    return k;
  }
  const VIDE = '00000000-0000-4000-8000-000000000000'; // compte qui n'a jamais écrit depuis cet appareil : seul le compte compte
  const pasInstalle = e => !!e && (e.code === 'PGRST202' || e.code === '42883');
  async function rpc(nom, args) { const c = await supa(); if (!c) throw new Error('hors ligne'); const { data, error } = await c.rpc(nom, args); if (error) throw error; return data; }
  const prevenir = () => fetch(SHARE_API + '/api/alerte', { method: 'POST', keepalive: true }).catch(() => {});

  /* ---------- Conversation (la même des deux côtés) ---------- */
  const jour = d => { const x = new Date(d), j = new Date(); if (x.toDateString() === j.toDateString()) return T('Aujourd’hui'); j.setDate(j.getDate() - 1); return x.toDateString() === j.toDateString() ? T('Hier') : x.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }); };
  const heure = d => new Date(d).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  function fil(l, equipe) {
    let j0 = '';
    return l.map(m => {
      const j = jour(m.cree), moi = !!m.nous === !!equipe, sep = j !== j0 ? `<span class="ne-jour">${esc(j)}</span>` : ''; j0 = j;
      const im = imgOk(m.capture) ? `<img src="${m.capture}" alt="${esc(T('Capture d’écran'))}">` : '';
      return `${sep}<div class="ne-m ${moi ? 'moi' : 'lui'}" data-noi18n>${im}${m.texte ? `<span>${esc(m.texte)}</span>` : ''}</div>
        <span class="ne-h ${moi ? 'moi' : ''}" data-noi18n>${esc(heure(m.cree))}${equipe && !m.nous && m.page ? ` · ${esc(m.page)}` : ''}</span>`;
    }).join('');
  }
  const grandit = t => { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; };
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('.ne-saisie textarea')) grandit(e.target); });
  // Entrée envoie sur ordinateur, Maj + Entrée passe à la ligne
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches && e.target.matches('.ne-saisie textarea') && matchMedia('(pointer:fine)').matches) { e.preventDefault(); e.target.form.requestSubmit(); } });

  /* ---------- Côté visiteur ---------- */
  let brouillon = '', ouverte = null, nonLus = 0;
  function pastille(n) { nonLus = n; document.querySelectorAll('.fb-fab').forEach(b => { b.classList.toggle('neuf', n > 0); b.setAttribute('aria-label', n > 0 ? T('Nous écrire') + ' · ' + T('Nouvelle réponse') : T('Nous écrire')); }); }
  function ouvrir(debut) {
    if (ouverte) return;
    const d = document.createElement('dialog'); d.className = 'sheet ne-sheet'; ouverte = d; d.setAttribute('aria-labelledby', 'ne-titre');
    let l = null, shot = '', envoi = false, rate = false;
    if (debut) brouillon = debut;
    d.innerHTML = `<div class="ne">
      <div class="ne-tete"><b id="ne-titre">${T('Nous écrire')}</b><button type="button" class="iconbtn" data-ne="fermer" aria-label="${T('Fermer')}">${svg(CROIX, 20)}</button></div>
      <div class="ne-fil" role="log" aria-live="polite"></div>
      <form class="ne-saisie"><div class="ne-shot" hidden></div>
        <label class="iconbtn" title="${esc(T('Ajouter une capture d’écran'))}">${icon('camera', 20)}<input type="file" accept="image/*" class="sr" aria-label="${esc(T('Ajouter une capture d’écran'))}"></label>
        <textarea class="fld" name="t" rows="1" maxlength="3000" placeholder="${esc(T('Écris ton message…'))}" aria-label="${esc(T('Ton message'))}"></textarea>
        <button class="ne-go" aria-label="${esc(T('Envoyer'))}">${svg(ENVOI, 20)}</button></form></div>`;
    const zone = d.querySelector('.ne-fil'), f = d.querySelector('form'), ta = f.t, ap = d.querySelector('.ne-shot'), go = d.querySelector('.ne-go');
    const pret = () => { go.disabled = envoi || !(ta.value.trim() || shot); };
    const dessine = () => {
      zone.innerHTML = `<div class="ne-m lui">${T('Un bug, une idée, une question ? Écris-nous, on te répond ici.')}</div>${fil(l || [], false)}${rate ? `<span class="ne-rate" role="alert">${T('Pas envoyé. Réessaie dans un moment.')}</span>` : ''}`;
      zone.scrollTop = zone.scrollHeight;
    };
    const apercu = () => { ap.hidden = !shot; ap.innerHTML = shot ? `<img src="${shot}" alt=""><button type="button" class="linkbtn" data-ne="noshot">${T('Retirer la capture')}</button>` : ''; pret(); };
    async function lire(discret) {
      if (!load('ecrireCle', '') && !me) { // jamais écrit d'ici : rien à demander, sauf si un compte est connecté
        const c = await supa().catch(() => null); if (!c || !me) return;
      }
      try {
        const r = await rpc('aide_lire', { p_cle: cle() || VIDE, p_vu: true }); if (ouverte !== d || envoi) return;
        const neuf = (r && r.l) || [], avant = l ? l.length : -1; pastille(0);
        if (neuf.length !== avant && (neuf.length || !l)) { l = neuf; dessine(); }
      } catch (e) { if (!discret && !pasInstalle(e)) toast(T('Chargement impossible. Réessaie plus tard.')); }
    }
    f.addEventListener('submit', async e => {
      e.preventDefault(); const t = ta.value.trim(), im = shot; if (envoi || !(t || im)) return;
      const m = { texte: t, capture: im || null, cree: new Date().toISOString() };
      envoi = true; rate = false; l = (l || []).concat(m); ta.value = ''; brouillon = ''; shot = ''; grandit(ta); apercu(); dessine(); // affiché tout de suite
      const commun = { page: location.hash.slice(0, 200), langue: UI, appareil: navigator.userAgent.slice(0, 300) };
      try {
        try { await rpc('aide_ecrire', { p_cle: cle(true), p_texte: t, p_capture: im || null, p_page: commun.page, p_langue: commun.langue, p_appareil: commun.appareil }); prevenir(); }
        catch (er) {
          if (!pasInstalle(er)) throw er;
          const c = await supa(), { error } = await c.from('retours').insert({ kind: 'bug', texte: t || 'Capture', capture: im || null, ...commun }); if (error) throw error;
          toast(T('Merci, c’est bien reçu !'));
        }
      } catch (er) { // rendu dans le champ, rien n'est perdu
        l = l.filter(x => x !== m); rate = true; if (!ta.value) { ta.value = t; grandit(ta); } if (!shot) shot = im; brouillon = ta.value; apercu();
      }
      envoi = false; pret(); dessine();
    });
    ta.addEventListener('input', () => { brouillon = ta.value; pret(); });
    f.querySelector('input[type=file]').addEventListener('change', async e => {
      const x = e.target.files[0]; e.target.value = ''; if (!x) return;
      try { shot = await shrinkShot(x); } catch (er) { shot = ''; }
      if (!shot) toast(T('Image illisible ou trop lourde')); apercu();
    });
    d.addEventListener('click', e => {
      if (e.target === d) return d.close(); // à côté de la fenêtre
      const b = e.target.closest('[data-ne]'); if (!b) return;
      if (b.dataset.ne === 'fermer') d.close(); else { shot = ''; apercu(); ta.focus(); }
    });
    const t = setInterval(() => { if (document.visibilityState === 'visible' && !envoi) lire(true); }, 15000);
    d.addEventListener('close', () => { clearInterval(t); ouverte = null; d.remove(); });
    document.body.appendChild(d); ta.value = brouillon; dessine(); apercu(); d.showModal(); grandit(ta); ta.focus(); lire();
  }
  window.openFeedback = ouvrir;
  // Une réponse arrivée depuis la dernière visite : demandée une fois à l'ouverture, seulement à qui a déjà écrit d'ici
  if (load('ecrireCle', '')) setTimeout(() => { if (!ouverte) rpc('aide_lire', { p_cle: cle(), p_vu: false }).then(r => { if (!ouverte) pastille((r && r.n) || 0); }, () => {}); }, 5000);

  /* ---------- Côté équipe : #/messages (en français, comme #/stats) ---------- */
  const BX = { l: null, id: null, conv: null, err: '', charge: false };
  const ici = () => /^#\/messages\b/.test(location.hash);
  const refus = e => e && e.code === '42501' ? 'Cette page est réservée.' : pasInstalle(e) ? 'Pas encore installée : lance outils/supabase/nous-ecrire.sql dans Supabase.' : 'Chargement impossible. Réessaie plus tard.';
  const redessine = () => { // le texte en cours de frappe reste
    const a = document.querySelector('#app .ne-saisie textarea'), v = a ? a.value : '', foc = a && document.activeElement === a;
    render(); const b = document.querySelector('#app .ne-saisie textarea'); if (b && v) { b.value = v; grandit(b); } if (b && foc) b.focus();
  };
  async function charger(id) {
    if (BX.charge) return; BX.charge = true; let change = false;
    try {
      if (id) { const c = await rpc('aide_ouvrir', { p_fil: id }); change = BX.id !== id || !BX.conv || BX.conv.length !== c.length; BX.id = id; BX.conv = c; }
      else { const l = await rpc('aide_boite'); change = JSON.stringify(l) !== JSON.stringify(BX.l); BX.l = l; }
      if (BX.err) { BX.err = ''; change = true; }
    } catch (e) { const r = refus(e); change = BX.err !== r; BX.err = r; }
    BX.charge = false;
    if (change && ici()) { redessine(); if (id) scrollTo(0, document.body.scrollHeight); }
  }
  const LANGUES = { fr: 'français', en: 'anglais', it: 'italien', es: 'espagnol', de: 'allemand' };
  function boite(arg) {
    const id = +arg || 0, tete = (t, plus) => `<div class="top">${id ? backBtn('#/messages') : backBtn()}<h1 class="title">${t}</h1>${plus || ''}</div>`;
    const mot = t => tete('Messages') + `<div class="pad" style="margin-top:8px"><div class="note">${t}</div></div>`;
    if (!sb) { supa().then(render, () => {}); return mot('Chargement…'); }
    if (!me) return mot('Connecte-toi avec ton adresse e-mail pour lire les messages.') + accountPanel();
    if (BX.err) return mot(BX.err);
    if (id) {
      if (BX.id !== id) { charger(id); return mot('Chargement…'); }
      const d = BX.conv.filter(m => !m.nous).pop();
      return `${tete('Message', `<button type="button" class="linkbtn" data-nb="effacer" data-id="${id}">Effacer</button>`)}<div class="ne-page"><div class="ne-fil">${fil(BX.conv, true)}</div>
        ${d && d.appareil ? `<p class="small" data-noi18n>${esc(d.appareil)}</p>` : ''}
        <form class="ne-saisie" data-nb-form="${id}"><textarea class="fld" name="t" rows="1" maxlength="3000" required placeholder="Ta réponse…" aria-label="Ta réponse"></textarea><button class="ne-go" aria-label="Envoyer">${svg(ENVOI, 20)}</button></form></div>`;
    }
    if (!BX.l) { charger(); return mot('Chargement…'); }
    if (!BX.l.length) return mot('Aucun message pour le moment.');
    return `${tete('Messages')}<div class="list ne-boite">${BX.l.map(x => `<a class="line" href="#/messages/${+x.id}"><span class="mid"><b data-noi18n>${x.nous ? 'Toi : ' : ''}${esc(x.texte || 'Capture d’écran')}</b><span data-noi18n>${esc(jour(x.cree))} ${esc(heure(x.cree))} · ${esc(LANGUES[x.langue] || x.langue || '')} · ${x.compte ? 'avec compte' : 'sans compte'}</span></span>${x.n ? `<span class="ne-n">${+x.n}</span>` : ''}</a>`).join('')}</div>`;
  }
  const relire = () => { if (!ici() || !me || !sb) return; charger(+location.hash.split('/')[2] || 0); };
  window.addEventListener('hashchange', () => { BX.err = ''; relire(); });
  setInterval(() => { if (document.visibilityState === 'visible') relire(); }, 20000);
  document.addEventListener('submit', async e => {
    const f = e.target.closest && e.target.closest('[data-nb-form]'); if (!f) return;
    e.preventDefault(); const t = f.t.value.trim(), id = +f.dataset.nbForm; if (!t || f.dataset.envoi) return; f.dataset.envoi = '1';
    try { await rpc('aide_repondre', { p_fil: id, p_texte: t }); f.t.value = ''; prevenir(); await charger(id); } catch (er) { toast('Pas envoyé. Réessaie dans un moment.'); }
    delete f.dataset.envoi;
  });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-nb="effacer"]'); if (!b) return;
    const d = document.createElement('dialog'); d.className = 'sheet';
    d.innerHTML = '<form class="sheet-in" method="dialog"><b style="font-size:var(--t-l)">Effacer cette conversation ?</b><div class="small">Elle disparaît aussi pour la personne qui a écrit.</div><div class="btns"><button class="btn" value="">Annuler</button><button class="btn primary" value="ok">Effacer</button></div></form>';
    document.body.appendChild(d); d.showModal();
    d.addEventListener('close', async () => { d.remove(); if (d.returnValue !== 'ok') return;
      try { await rpc('aide_effacer', { p_fil: +b.dataset.id }); BX.id = null; BX.l = null; location.hash = '#/messages'; } catch (er) { toast('Pas effacé. Réessaie dans un moment.'); } });
  });
  window.CallItEcrire = { boite, neuf: () => nonLus > 0 };
})();
