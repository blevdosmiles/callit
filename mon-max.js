/* CallIt! · « Ton max » (31/12/2026) : c'est la personne qui le fixe, un pourcentage de la cote (gardé, le même dans Vérifier une annonce,
   le Live et la bulle) ou un montant pour la carte affichée. Rien n'est proposé d'avance ; la question ne vient toute seule qu'une fois. */
(function () {
  'use strict';
  const CLE = 'monmax', bon = v => { const n = Math.round(+v); return n >= 5 && n <= 200 ? n : null; };
  // Avant, 70 % était écrit d'avance dans les réglages : 70 ne prouve pas un choix, un autre nombre si
  const lire = () => load(CLE, null) || (v => ({ pct: v || null, vu: !!v }))(['live', 'bulle'].map(k => bon(load(k, {}).maxPct)).find(v => v && v !== 70));
  window.CallItMax = {
    pct: () => bon(lire().pct),
    garder: v => { const p = bon(v); if (p) save(CLE, { pct: p, vu: true }); return !!p; },
    demande: () => !lire().vu,
    vu: () => save(CLE, Object.assign(lire(), { vu: true }))
  };
})();
