/* CallIt! · Reconnaître une carte à son image, même brillante, dorée, penchée ou dans un étui (01/01/2027).
   L'empreinte (empreinte.js) compare des contrastes : un reflet ou un bord mal trouvé l'éloigne. Ici, deux petits modèles trouvent
   d'abord les coins de la carte, puis sa signature, comparée à celle de toutes les cartes Pokémon (signature-ouvrier.js).
   Chargé seulement quand un écran de scan s'ouvre ; tant que ce n'est pas prêt, l'empreinte répond comme avant. */
(() => {
  'use strict';
  let ouvrier = null, pretP = null, pret = false, n = 0; const attente = new Map(), lus = new WeakMap();
  const envoyer = (m, t) => new Promise((ok, ko) => { const id = ++n; attente.set(id, [ok, ko]); ouvrier.postMessage({ id, ...m }, t || []); });
  const possible = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof createImageBitmap === 'function' && !((navigator.connection || {}).saveData);
  /* Appli du téléphone avec le code du site : un Worker ne s'ouvre pas sur l'adresse du site. On lit le fichier, puis on l'ouvre d'ici
     (comme controle-images.js). Jusqu'au 02/01/2027 il était cherché sur le téléphone, et la signature n'y démarrait jamais. */
  async function ouvrierAppli() {
    const r = await fetch(surSite('signature-ouvrier.js')); if (!r.ok) throw new Error('signature-ouvrier.js ' + r.status);
    return URL.createObjectURL(new Blob([await r.text()], { type: 'text/javascript' }));
  }
  function load() {
    if (!possible()) return Promise.reject(new Error('signature impossible sur cet appareil'));
    return pretP = pretP || (async () => {
      const ici = new URL('./', location.href).href, appli = NATIF && window.CALLIT_CODE === 'en-ligne';
      ouvrier = new Worker(appli ? await ouvrierAppli() : 'signature-ouvrier.js');
      ouvrier.onmessage = ({ data: { id, r, err } }) => { const a = attente.get(id); attente.delete(id); if (a) err ? a[1](new Error(err)) : a[0](r); };
      ouvrier.onerror = () => { for (const [, ko] of attente.values()) ko(new Error('signature')); attente.clear(); };
      await envoyer({ prep: appli ? [ici, surSite('./')] : [ici] }); pret = true;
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
  /* Le numéro écrit sur une carte déjà remise droite (01/01/2027) : { a: '187', b: '132', p } ou null. a sans ses zéros de tête, b vide
     pour une promo sans total, p : la probabilité que tout soit juste. Deux coins à regarder : en bas à gauche (depuis Soleil et
     Lune), en bas à droite (avant). Fait pour ces seuls chiffres, il remplace plusieurs lectures du lecteur de texte. */
  const NUM_X = [80 / 1800, 1280 / 1800], NUM_Y = 0.84 + 185 / 402 * 0.16, NUM_L = 480 / 1800, NUM_H = NUM_L * 96 / 224 * 63 / 88, NUM_MIN = 0.4;
  async function numero(carte) {
    if (!pret) return null; const W = carte.naturalWidth, H = carte.naturalHeight, o = { resizeWidth: 224, resizeHeight: 96, resizeQuality: 'high' };
    try {
      // Rien de lisible : la carte est peut-être mal cadrée, son numéro un peu plus haut (30 ms par essai)
      for (const haut of [0, 0.045, 0.09]) {
        const lus = await Promise.all(NUM_X.map(async x => { const im = await createImageBitmap(carte, x * W, (NUM_Y - haut) * H, NUM_L * W, NUM_H * H, o); return envoyer({ im, num: true }, [im]); }));
        const net = lus.map(({ t, p }) => { const m = /^([A-Z]{0,4}\d{1,4})(?:\/([A-Z]{0,2}\d{1,3}))?$/.exec(t), z = x => (x || '').replace(/^([A-Z]*)0+(?=\d)/, '$1'); return m && (m[2] || m[1].length > 2) && { a: z(m[1]), b: z(m[2]), p }; }).filter(Boolean).sort((a, b) => b.p - a.p)[0];
        if (net && net.p >= NUM_MIN) return net;
      }
    } catch (e) { /* rien lu */ }
    return null;
  }
  window.CallItSignature = { load, lire, coins, ecriture, numero, on: () => pret };
})();
