/* CallIt! · Montrer un classeur par QR code (02/01/2027, aperçu).
   En convention, le réseau manque souvent. Les cartes sont écrites DANS le QR code, pas sur un serveur :
   - celui qui montre n'a besoin de rien : le QR code se fait dans l'appli, sans réseau et sans compte ;
   - celui qui scanne ouvre callitcards.com/#/show/<chiffres>. Ce qui suit le « # » n'est jamais envoyé au site : rien n'est publié.
     Il lui faut internet, sauf s'il a déjà ouvert CallIt! sur ce téléphone (sw.js garde l'appli, les cartes et les prix).
   Dans le code : nom et couleur du classeur, puis carte, langue, état ou note, reverse, quantité. Jamais le prix payé, les notes
   personnelles, la date, le prénom d'un proche, ni les cartes à trouver.
   ecrire(classeur) → suite de chiffres ; lire(chiffres) → classeur, ou null si le code est coupé ou abîmé. */
(function (racine) {
  'use strict';
  // Ne jamais changer l'ordre de ces listes : les QR codes déjà montrés se lisent avec
  const JEUX = ['pkm', 'mtg', 'ygo', 'op', 'lor', 'fab', 'rb', 'gun', 'dg'];
  const LANGUES = ['', 'en', 'fr', 'de', 'es', 'it', 'pt', 'ja', 'ko', 'zh-tw', 'zh-cn', 'th', 'id', 'es-mx', 'pt-br', 'ru'];
  const ETATS = ['', 'MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
  const SIGNES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-';
  const VERSION = 1, SOMME = 12, PAR_SAC = 30, CHIFFRES = 10; // 30 bits tiennent dans 10 chiffres (le QR code serre 3 chiffres en 10 bits)
  const rang = (l, x) => Math.max(0, l.indexOf(x)), taille = n => (n > 1 ? 32 - Math.clz32(n - 1) : 0); // bits pour n choix

  function plume() {
    const b = [], p = { b, n: (v, t) => { for (let i = t - 1; i >= 0; i--) b.push(Math.floor(v / 2 ** i) % 2); return p; } };
    p.brut = (s, t) => { const o = new TextEncoder().encode(s).slice(0, 2 ** t - 1); p.n(o.length, t); o.forEach(x => p.n(x, 8)); return p; };
    return p;
  }
  function numero(p, s) {
    const m = /^(0{0,2})([1-9]\d{0,2})$/.exec(s), v = m ? +m[2] : 0;
    if (m && v < 512 && !m[1]) p.n(0, 2).n(v, 9);
    else if (m && v < 512 && s.length === 3) p.n(1, 2).n(v, 9);
    else if (s.length < 16 && [...s].every(c => SIGNES.includes(c))) { p.n(2, 2).n(s.length, 4); for (const c of s) p.n(SIGNES.indexOf(c), 6); }
    else p.n(3, 2).brut(s, 6);
  }
  const somme = b => b.reduce((h, x, i) => (h * 31 + x + (i & 7)) % 4093, 7);

  // c : { nom, couleur (rang), jeu, cartes: [{ k, l, e, rev, g, n, q }] }
  function ecrire(c) {
    const p = plume(), pkm = c.jeu === 'pkm', sets = [], vus = new Map();
    const cartes = c.cartes.map(x => { const i = x.k.indexOf(':'), j = x.k.indexOf(':', i + 1), d = pkm ? x.k.slice(0, j) : x.k.slice(i + 1, j); if (!vus.has(d)) { vus.set(d, sets.length); sets.push(d); } return { ...x, s: vus.get(d), num: x.k.slice(j + 1) }; });
    p.n(VERSION, 3).n(rang(JEUX, c.jeu), 4).n(c.couleur || 0, 3).brut(c.nom || '', 6).n(sets.length, 10).n(cartes.length, 10);
    for (const d of sets) { let id = d; if (pkm) { p.n(d.startsWith('ja:') ? 1 : 0, 1); id = d.slice(3); } p.n(id.length, 4); for (const s of id) p.n(SIGNES.indexOf(s), 6); }
    const ts = taille(sets.length); let l = '', e = '';
    for (const x of cartes) {
      p.n(x.s, ts); numero(p, x.num);
      if (x.l === l) p.n(0, 1); else p.n(1, 1).n(rang(LANGUES, l = x.l), 4);
      if (x.e === e) p.n(0, 1); else p.n(1, 1).n(rang(ETATS, e = x.e), 3);
      const plus = x.rev || x.g || x.q > 1; p.n(plus ? 1 : 0, 1);
      if (plus) { p.n(x.rev ? 1 : 0, 1).n(x.g ? 1 : 0, 1).n(Math.min(x.q || 1, 15), 4); if (x.g) p.brut(x.g, 4).brut(x.n || '', 4); }
    }
    p.n(somme(p.b), SOMME); p.n(1, 1); while (p.b.length % PAR_SAC) p.n(0, 1);
    let r = ''; for (let i = 0; i < p.b.length; i += PAR_SAC) r += String(p.b.slice(i, i + PAR_SAC).reduce((a, x) => a * 2 + x, 0)).padStart(CHIFFRES, '0');
    return r;
  }

  function lire(t) {
    if (!/^(\d{10}){3,700}$/.test(t || '')) return null;
    const b = []; for (let i = 0; i < t.length; i += CHIFFRES) { const v = +t.slice(i, i + CHIFFRES); if (v >= 2 ** PAR_SAC) return null; for (let k = PAR_SAC - 1; k >= 0; k--) b.push(Math.floor(v / 2 ** k) % 2); }
    while (b.length && !b.pop()); // le dernier 1 marque la fin
    const fin = b.length - SOMME; if (fin < 40) return null;
    let i = fin; const n = k => { let v = 0; if (i + k > b.length) throw new Error('court'); while (k--) v = v * 2 + b[i++]; return v; };
    if (n(SOMME) !== somme(b.slice(0, fin))) return null;
    const brut = k => new TextDecoder().decode(Uint8Array.from({ length: n(k) }, () => n(8))), mot = k => Array.from({ length: n(k) }, () => SIGNES[n(6)]).join('');
    try {
      i = 0; if (n(3) !== VERSION) return null;
      const jeu = JEUX[n(4)], pkm = jeu === 'pkm', couleur = n(3), nom = brut(6).slice(0, 28), ns = n(10), nc = n(10); if (!jeu) return null;
      const sets = Array.from({ length: ns }, () => (pkm ? (n(1) ? 'ja:' : 'en:') : jeu + ':') + mot(4)), ts = taille(ns); let l = '', e = '';
      const cartes = Array.from({ length: nc }, () => {
        const s = sets[n(ts)], f = n(2), num = f === 0 ? String(n(9)) : f === 1 ? String(n(9)).padStart(3, '0') : f === 2 ? mot(4) : brut(6);
        if (n(1)) l = LANGUES[n(4)]; if (n(1)) e = ETATS[n(3)];
        const x = { k: s + ':' + num, l, e, rev: false, g: '', n: '', q: 1 };
        if (n(1)) { x.rev = !!n(1); const g = n(1); x.q = n(4) || 1; if (g) { x.g = brut(4); x.n = brut(4); } }
        return x;
      });
      return { jeu, couleur, nom, cartes };
    } catch (er) { return null; }
  }
  const M = { ecrire, lire };
  if (typeof module !== 'undefined' && module.exports) module.exports = M; else racine.CallItQR = M;
})(typeof window !== 'undefined' ? window : this);
