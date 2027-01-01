/* CallIt! · « Aider à améliorer le scan ? » (01/01/2027) : les images de cartes que les gens acceptent de partager, pour entraîner
   notre propre lecture et moins payer de lectures par l'IA. Question posée après une carte reconnue (scan d'une carte, fin d'une
   session d'album, Live) ; « Ne plus me demander » garde la réponse, qui se change dans Réglages. Rien ne part sans « Oui ».
   Ce qui part : la carte seule, remise droite (jamais la photo entière ni l'écran du live), et la carte que la personne a confirmée, dans la
   table « scans_partages » (outils/supabase/scans_partages.sql). Si les bords de la carte ne sont pas trouvés, rien ne part.
     garder(id, image, d'où, lecture) : une carte vient d'être lue (image : fichier, canvas, ou carte déjà découpée en data:)
     valider(id, clé, geste, lecture) : la personne a dit laquelle c'est (touchee, gardee) ou est passée à la suite (suite) */
(function () {
  'use strict';
  const CHOIX = 'callit.partageScans', ACCORD = '2027-01-01'; // ACCORD : version du texte de la question ; à changer si ce texte change
  // '' : à demander. Sans « Ne plus me demander », la réponse vaut jusqu'à la fermeture de l'appli ; cochée (jamais d'avance) ou donnée
  // dans Réglages, elle est gardée, oui comme non.
  let pourCetteFois = '', verrou = false;
  const choix = () => { try { return localStorage.getItem(CHOIX) || pourCetteFois; } catch (e) { return pourCetteFois; } };
  const LUS = new Map(), FILE = []; // LUS : images en attente d'une confirmation ; FILE : confirmées, à envoyer
  const LUS_MAX = 40, FILE_MAX = 60, TAILLE = 190000;
  let envoie = false, info = false;

  function garder(id, image, source, via) {
    if (!id || !image || choix() === 'non' || typeof PKM === 'undefined' || !PKM) return;
    // Canvas de la caméra : gardé en JPEG, sinon une session d'album remplirait la mémoire
    if (image instanceof HTMLCanvasElement) { const cv = image; image = new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.92)); }
    LUS.delete(id); LUS.set(id, { image, source, via: String(via || '').slice(0, 12) });
    while (LUS.size > LUS_MAX) LUS.delete(LUS.keys().next().value);
  }
  // Photo prise avant de savoir quelle ligne de la session elle donnera
  function renommer(id, neuf) { const x = LUS.get(id); if (x && neuf) { LUS.delete(id); LUS.set(neuf, x); } }
  function valider(id, key, geste, via) {
    const x = LUS.get(id); if (!x || !key) return;
    if (geste === 'suite' && x.via === 'ia') return; // lue par l'IA et jamais confirmée : ce n'est pas la réponse d'une personne
    LUS.delete(id); FILE.push({ ...x, key, geste, via: String(via || x.via).slice(0, 12) }); if (FILE.length > FILE_MAX) FILE.shift();
    envoyer();
  }
  const charge = u => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
  async function carte(image) {
    if (typeof image === 'string') return charge(image); // déjà découpée et droite (Live)
    image = await image; return image && typeof carteDroite === 'function' ? carteDroite(image) : null;
  }
  function jpeg(im, y, h, large, q) {
    const W = im.naturalWidth, H = im.naturalHeight, w = Math.min(large, W), cv = document.createElement('canvas');
    cv.width = w; cv.height = Math.round(H * h * w / W);
    cv.getContext('2d').drawImage(im, 0, H * y, W, H * h, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', q);
  }
  const appareil = () => { // le même numéro au hasard que les gros plans (defauts.js) : une voix par appareil, rien de la personne
    let v = localStorage.getItem('callit.appareil');
    if (!v || v.length < 8 || v.length > 64) { v = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem('callit.appareil', v); }
    return v;
  };
  async function envoyer() {
    if (envoie || choix() !== 'oui') return; envoie = true;
    try {
      while (FILE.length && choix() === 'oui') {
        const x = FILE.shift();
        try {
          const im = await carte(x.image); if (!im || im.naturalWidth < 200) continue;
          const r = im.naturalWidth / im.naturalHeight; if (r < 0.6 || r > 0.8) continue;
          // La carte entière en petit, et le bas (numéro, collection) en grand : ce que nos lecteurs regardent
          const image = jpeg(im, 0, 1, 400, 0.8), bas = jpeg(im, 0.88, 0.12, 1000, 0.85);
          if (image.length + bas.length > TAILLE) continue;
          const c = await supa(); if (!c || choix() !== 'oui') continue;
          const { error } = await c.from('scans_partages').insert({ appareil: appareil(), carte: x.key.slice(0, 80), source: x.source, via: x.via || null, geste: x.geste, image, bas, accord: ACCORD, langue: String(UI || '').slice(0, 10) || null });
          if (error) { FILE.length = 0; return; } // limite du jour, ou table absente : on n'insiste pas
        } catch (e) { /* image illisible ou pas de réseau : la suivante */ }
      }
    } finally { envoie = false; }
  }
  function choisir(v, garde = true) {
    pourCetteFois = v; verrou = false;
    if (garde) try { localStorage.setItem(CHOIX, v); } catch (e) { /* sans stockage : la question reviendra */ }
    if (v === 'oui') envoyer(); else { LUS.clear(); FILE.length = 0; }
  }
  // La question, seulement tant qu'elle n'a pas de réponse et qu'une image attend
  function question() {
    if (choix() || !(LUS.size || FILE.length)) return '';
    return `<div class="panel partage"><b class="partage-t">${esc(tr('Aider à améliorer le scan ?')).replace(/ \?$/, '\u00a0?')}</b>
      <button type="button" class="partage-i" data-partage="info" aria-expanded="${info}" aria-label="${esc(tr('Pourquoi ?'))}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.2"/></svg></button>
      <button type="button" class="btn small" data-partage="non">${esc(tr('Non'))}</button><button type="button" class="btn small" data-partage="oui">${esc(tr('Oui'))}</button><div class="partage-p partage-s"><span class="small">${esc(tr('Seule la carte est envoyée.'))}</span><label class="small partage-v"><input type="checkbox" data-partage="verrou"${verrou ? ' checked' : ''}>${esc(tr('Ne plus me demander'))}</label></div>
      <p class="small partage-p partage-d"${info ? '' : ' hidden'}>${esc(tr('Ces images servent à développer notre propre outil de lecture, pour réduire les coûts.'))} <a href="#/confidentialite/ecrire">${esc(tr('Données personnelles'))}</a></p></div>`;
  }
  // En capture et sur window : la fenêtre flottante du Live a son propre document, elle appelle clic() elle-même
  function clic(e) {
    const b = e.target.closest && e.target.closest('[data-partage]'); if (!b) return false;
    const v = b.dataset.partage, box = b.closest('.partage');
    if (v === 'info') { info = !info; b.setAttribute('aria-expanded', info); const p = box && box.querySelector('.partage-d'); if (p) p.hidden = !info; return true; }
    if (v === 'verrou') { verrou = b.checked; return true; }
    choisir(v, !box || verrou);
    if (box) box.remove(); else render(); // Réglages : la ligne se redessine
    if (box && v === 'oui') toast(tr('Merci ! Tu peux changer d’avis dans Réglages.'));
    return true;
  }
  document.addEventListener('click', clic);
  window.CallItPartageScans = { garder, renommer, valider, question, clic, choix, choisir };
})();
