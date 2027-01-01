/* CallIt! · Reconnaître une carte à son image, même brillante, dorée, penchée ou dans un étui (01/01/2027).
   L'empreinte (empreinte.js) compare des contrastes : un reflet ou un bord mal trouvé l'éloigne. Ici, deux petits modèles trouvent
   d'abord les coins de la carte, puis sa signature, comparée à celle de toutes les cartes Pokémon (signature-ouvrier.js).
   Chargé seulement quand un écran de scan s'ouvre ; tant que ce n'est pas prêt, l'empreinte répond comme avant. */
(() => {
  'use strict';
  let ouvrier = null, pretP = null, pret = false, n = 0; const attente = new Map(), lus = new WeakMap();
  const envoyer = (m, t) => new Promise((ok, ko) => { const id = ++n; attente.set(id, [ok, ko]); ouvrier.postMessage({ id, ...m }, t || []); });
  const possible = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof createImageBitmap === 'function' && !((navigator.connection || {}).saveData);
  function load() {
    if (!possible()) return Promise.reject(new Error('signature impossible sur cet appareil'));
    return pretP = pretP || (async () => {
      ouvrier = new Worker('signature-ouvrier.js');
      ouvrier.onmessage = ({ data: { id, r, err } }) => { const a = attente.get(id); attente.delete(id); if (a) err ? a[1](new Error(err)) : a[0](r); };
      ouvrier.onerror = () => { for (const [, ko] of attente.values()) ko(new Error('signature')); attente.clear(); };
      await envoyer({ prep: new URL('./', location.href).href }); pret = true;
    })().catch(e => { if (ouvrier) ouvrier.terminate(); ouvrier = pretP = null; throw e; });
  }
  /* { q : les coins de la carte (parts de la photo), top : [[clé, ressemblance, ressemblance de l'image officielle avec la 1re]…] },
     ou null. Une photo n'est lue qu'une fois ;
     une toile (caméra) l'est à chaque appel, son image change. */
  function lire(src) {
    if (!pret) return Promise.resolve(null);
    const objet = src instanceof Blob, vu = objet && lus.get(src); if (vu) return vu;
    const p = (async () => {
      const b = typeof src === 'string' ? await fetch(src).then(r => r.blob()) : src, i = await createImageBitmap(b), k = Math.min(1, 1200 / Math.max(i.width, i.height));
      const im = k < 1 ? await createImageBitmap(i, { resizeWidth: Math.round(i.width * k), resizeHeight: Math.round(i.height * k), resizeQuality: 'high' }) : i; if (im !== i) i.close();
      return envoyer({ im }, [im]);
    })().catch(() => null);
    if (objet) lus.set(src, p); return p;
  }
  /* Les 4 coins de la carte pour tout le scan (numéro, tampon, empreinte), posés sur ses vrais bords (redresse.js serrer), cherchés une
     seule fois par photo ; null si rien d'assez ressemblant. Pas pour le centrage, qui mesure les bords autrement. */
  const COINS = new WeakMap(), COINS_MIN = 0.6;
  function coins(src) {
    const R = window.CallItRedresse; if (!pret || !(src instanceof Blob) || src.callitQ || !R) return Promise.resolve(null);
    if (!COINS.has(src)) COINS.set(src, lire(src).then(async r => r && r.top[0][1] >= COINS_MIN ? R.serrer(await R.enImage(src), r.q) : null).catch(() => null));
    return COINS.get(src);
  }
  /* L'écriture d'une carte déjà remise droite : 'ja' (asiatique), 'en' (lettres latines) ou '' (pas net). Bien plus rapide que de lire
     le texte, pour choisir entre deux cartes au même dessin. Sur 208 photos connues, aucune erreur au-delà de ces seuils. */
  const ECRIT_ASIE = 3, ECRIT_LATIN = -2;
  async function ecriture(carte) {
    if (!pret) return ''; const W = carte.naturalWidth, H = carte.naturalHeight;
    try {
      const im = await createImageBitmap(carte, 0.04 * W, 0.45 * H, 0.92 * W, 0.5 * H, { resizeWidth: 552, resizeHeight: 420, resizeQuality: 'high' }), e = await envoyer({ im, texte: true }, [im]);
      return e >= ECRIT_ASIE ? 'ja' : e <= ECRIT_LATIN ? 'en' : '';
    } catch (e) { return ''; }
  }
  window.CallItSignature = { load, lire, coins, ecriture, on: () => pret };
})();
