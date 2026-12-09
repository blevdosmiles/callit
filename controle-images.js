/* Contrôle des photos avant publication dans le Social (05/12/2026, fil « Protéger les Graders des photos inappropriées »).
   Tout se fait sur l'appareil : aucune photo n'est envoyée à un service extérieur.
     const r = await CallItControle.verifier([{ b: blob, r: 'recto' }, …], { cle, jeu, libre });
     r = { ok: true|false, raison: 'carte' | 'image' | 'modele' | 'ok' }
   ok = false : la publication part quand même, mais en VÉRIFICATION (invisible des autres tant que l'équipe n'a pas décidé).
   - photos recto/verso d'une carte : doivent ressembler à la carte officielle (empreinte.js, avec de la marge pour la lumière) ;
   - toutes les photos : tri d'image (nsfwjs, MobileNetV2, ~3,5 Mo, chargé seulement à la première publication) ;
   - si le tri ne peut pas se charger : ok = false (on préfère vérifier à la main). Ce contrôle peut être contourné par quelqu'un
     de malveillant : la règle du serveur (salles-validation.sql) ne se fie à lui que pour AJOUTER des vérifications. */
(function () {
  'use strict';
  const BASE = 'vendor/nsfw/', SEUIL = 0.25, SEUIL_CARTE = 110;
  let pret = null;
  const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  function modele() {
    // Le tri est livré en trois fichiers : la bibliothèque, puis le modèle et ses poids (ils se rangent dans window.model et
    // window.group1_shard1of1, où nsfwjs les prend quand on lui donne le NOM du modèle). Lui donner une adresse lui ferait
    // chercher un model.json qui n'existe pas ici. Un échec n'est pas gardé : on réessaie à la publication suivante.
    if (!pret) {
      pret = (async () => {
        if (!window.nsfwjs) await script(BASE + 'nsfwjs.min.js');
        if (!window.model) await script(BASE + 'models/mobilenet_v2/model.min.js');
        if (!window.group1_shard1of1) await script(BASE + 'models/mobilenet_v2/group1-shard1of1.min.js');
        return await window.nsfwjs.load('MobileNetV2', { size: 224 });
      })().catch(() => { pret = null; return null; });
    }
    return pret;
  }
  function image(b) {
    return new Promise((ok, ko) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); ko(new Error('image')); }; i.src = u; });
  }
  async function douteuse(m, b) {
    const i = await image(b), p = await m.classify(i), v = {}; p.forEach(x => { v[x.className] = x.probability; });
    return (v.Porn || 0) + (v.Hentai || 0) + 0.5 * (v.Sexy || 0) >= SEUIL;
  }
  async function ressembleCarte(b, cle) {
    const E = window.CallItEmpreinte; if (!E || !E.on() || typeof E.match !== 'function') return null; // pas de comparaison possible : inconnu
    const r = await E.match(b, { top: 10 }); if (!r) return false;
    if (r.sure || r.best <= SEUIL_CARTE) return true;
    return false;
  }
  async function verifier(photos, opt) {
    opt = opt || {};
    const m = await modele(); if (!m) return { ok: false, raison: 'modele' };
    for (const p of photos) { if (await douteuse(m, p.b)) return { ok: false, raison: 'image' }; }
    if (!opt.libre) {
      for (const p of photos.filter(x => x.r === 'recto' || x.r === 'verso')) {
        const c = await ressembleCarte(p.b, opt.cle);
        if (c === false) return { ok: false, raison: 'carte' };
      }
    }
    return { ok: true, raison: 'ok' };
  }
  window.CallItControle = { verifier, SEUIL, SEUIL_CARTE };
})();
