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
  /* Le tri se fait dans controle-travail.js, à côté de la page : elle répond pendant ce temps (22/12/2026, la fenêtre de partage
     se figeait plusieurs secondes). Navigateur sans cette possibilité, ou échec : le tri dans la page, comme avant. */
  let aide = null, aideKo = false, lance = null, num = 0; const attend = new Map();
  function aideFin() { aideKo = true; if (aide) aide.terminate(); aide = null; attend.forEach(f => f(null)); attend.clear(); }
  // Appli téléphone (31/12/2026) : controle-travail.js n'y est pas, et un travail ne se lance pas depuis un autre site. Son texte
  // est lu sur le site, puis lancé d'ici : avant, le tri s'y faisait encore dans la page, qui se figeait.
  async function travailAppli() {
    const r = await fetch(surSite('controle-travail.js')); if (!r.ok) throw new Error('travail');
    return URL.createObjectURL(new Blob([`self.RACINE = '${location.origin}/';\n`, await r.text()], { type: 'text/javascript' }));
  }
  async function lancer() {
    aide = NATIF ? new Worker(await travailAppli()) : new Worker('controle-travail.js'); aide.onerror = aideFin;
    aide.onmessage = e => { const f = attend.get(e.data.id); attend.delete(e.data.id); if (e.data.err) { if (f) f(null); aideFin(); } else if (f) f(e.data.p); };
  }
  async function classerACote(i) {
    if (aideKo || !window.Worker || !window.OffscreenCanvas) return null;
    try {
      await (lance = lance || lancer()); if (aideKo) return null;
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); const px = x.getImageData(0, 0, c.width, c.height), id = ++num;
      return await new Promise(ok => { attend.set(id, ok); aide.postMessage({ id, px }, [px.data.buffer]); });
    } catch (e) { aideFin(); return null; }
  }
  function image(b) {
    return new Promise((ok, ko) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); ko(new Error('image')); }; i.src = u; });
  }
  // null : tri impossible (modèle pas chargé)
  async function douteuse(b) {
    const i = await image(b), v = {}; let p = await classerACote(i);
    if (!p) { const m = await modele(); if (!m) return null; p = await m.classify(i); } p.forEach(x => { v[x.className] = x.probability; });
    return (v.Porn || 0) + (v.Hentai || 0) + 0.5 * (v.Sexy || 0) >= SEUIL;
  }
  async function ressembleCarte(b) {
    const E = window.CallItEmpreinte; if (!E || !E.on() || typeof E.match !== 'function') return null; // pas de comparaison possible : inconnu
    const r = await E.match(b, { top: 10 }); if (!r) return false;
    if (r.sure || r.best <= SEUIL_CARTE) return true;
    return false;
  }
  async function verifier(photos, opt) {
    opt = opt || {};
    for (const p of photos) { const d = await douteuse(p.b); if (d === null) return { ok: false, raison: 'modele' }; if (d) return { ok: false, raison: 'image' }; }
    if (!opt.libre) {
      for (const p of photos.filter(x => x.r === 'recto' || x.r === 'verso')) {
        const c = await ressembleCarte(p.b);
        if (c === false) return { ok: false, raison: 'carte' };
      }
    }
    return { ok: true, raison: 'ok' };
  }
  window.CallItControle = { verifier, SEUIL };
})();
