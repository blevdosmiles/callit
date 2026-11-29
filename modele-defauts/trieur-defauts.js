/* Trieur de marques de CallIt! (29/11/2026) : le petit modèle maison, qui tourne sur le téléphone ou l'ordinateur.
   Pas encore branché dans l'appli : il le sera quand un modèle entraîné sur de VRAIS exemples aura un bon rapport
   (modele-defauts/LISEZMOI.md). D'ici là, ce fichier ne fait rien tant qu'aucun modèle n'est livré.

   Usage prévu :
     const r = await CallItTrieur.classer(canvas);   // un gros plan (canvas ou image), n'importe quelle taille
     r = { etiquette: 'cheveu', certitude: 0.93, pasDefaut: 0.97, sansGravite: true, toutes: {…} } ou null
   « sansGravite » n'est vrai que si le modèle est au-dessus du seuil mesuré à l'entraînement (au plus 2 % de
   vrais défauts pris pour un cheveu ou un reflet). Dans ce cas, l'appli peut écrire « probablement un cheveu,
   à vérifier » sans le compter, au lieu de renvoyer la zone à l'IA. Jamais de note changée en silence. */
(function () {
  'use strict';
  const BASE = 'modele-defauts/modele/';
  const TFJS = 'vendor/tfjs/tf.min.js'; // TensorFlow.js 4.22.0, à copier dans vendor/ le jour où le modèle est livré
  let pret = null;

  function script(src) {
    return new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  }
  function charger() {
    if (!pret) pret = (async () => {
      const info = await fetch(BASE + 'classes.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
      if (!info || !info.classes) return null; // pas de modèle livré
      if (!window.tf) await script(TFJS);
      const modele = await window.tf.loadLayersModel(BASE + 'model.json');
      return { info, modele };
    })().catch(() => null);
    return pret;
  }

  async function classer(source) {
    const m = await charger();
    if (!m) return null;
    const tf = window.tf, { info, modele } = m;
    const proba = tf.tidy(() => {
      const x = tf.browser.fromPixels(source).toFloat();
      return modele.predict(tf.image.resizeBilinear(x, [info.taille, info.taille]).expandDims(0)).dataSync();
    });
    const toutes = Object.fromEntries(info.classes.map((c, i) => [c, proba[i]]));
    let best = 0; proba.forEach((p, i) => { if (p > proba[best]) best = i; });
    const pasDefaut = info.classes.reduce((s, c, i) => s + (info.defauts.includes(c) ? 0 : proba[i]), 0);
    const seuil = info.seuil_pas_defaut;
    return { etiquette: info.classes[best], certitude: proba[best], pasDefaut, toutes,
      sansGravite: info.usage === 'à essayer' && seuil != null && pasDefaut >= seuil };
  }

  window.CallItTrieur = { classer, disponible: async () => !!(await charger()) };
})();
