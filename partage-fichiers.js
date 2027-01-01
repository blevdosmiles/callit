'use strict';
/* CallIt! · envoyer un fichier depuis l'appli du téléphone : image d'une analyse, export de la collection, rappel d'enchère…
   (01/01/2027 : « j'appuie sur partager l'image mais je crois que ça fait rien »). Dans une appli, un téléchargement du
   navigateur ne mène nulle part : tout passe par la feuille de partage du téléphone, d'où l'on peut aussi enregistrer.
   - Android : le fichier est posé dans le cache par PartagePlugin.fichier (appli 0.15 et plus), puis partagé ;
   - iPhone : la feuille de partage du navigateur intégré accepte les fichiers, natif.js ne s'en servait pas ;
   - appli plus ancienne : on le dit, au lieu de ne rien faire.
   Les écrans n'ont rien à changer : navigator.canShare, navigator.share et les liens « download » suffisent. */
(function () {
  if (!window.CallItNatif) return;
  const Cap = window.Capacitor || {}, P = Cap.Plugins || {}, NP = window.Navigator && Navigator.prototype;
  const partager = navigator.share ? navigator.share.bind(navigator) : null; // celui de natif.js : textes et liens
  const methode = n => (Cap.PluginHeaders || []).some(h => h.name === 'Partage' && (h.methods || []).some(m => m.name === n));
  const android = !!(P.Share && P.Partage && methode('fichier'));
  const web = fs => { try { return !!(NP.share && NP.canShare && NP.canShare.call(navigator, { files: fs })); } catch (e) { return false; } };
  const peut = fs => android || web(fs);

  const base64 = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ko(r.error); r.readAsDataURL(f); });
  // Feuille refermée sans choisir : la même erreur que dans un navigateur, sinon l'écran croit à une panne et recommence
  const annule = er => { if (/cancel/i.test((er && er.message) || '')) throw new DOMException('Partage annulé', 'AbortError'); throw er; };
  async function envoyer(d) {
    if (!android) return NP.share.call(navigator, d);
    const uris = []; for (const [i, f] of [...d.files].entries()) uris.push((await P.Partage.fichier({ nom: f.name || 'callit', donnees: await base64(f), premier: !i })).uri);
    await P.Share.share({ files: uris, title: d.title, text: d.text, dialogTitle: d.title || tr('Partager') }).catch(annule);
  }
  navigator.canShare = d => !d || !d.files || !d.files.length || peut([...d.files]);
  if (partager) navigator.share = d => d && d.files && d.files.length ? envoyer(d) : partager(d).catch(annule);

  // Un lien « download » (image, sauvegarde, tableau, rappel) : le fichier lui-même, gardé sous son adresse blob: le temps qu'elle vit
  const blobs = new Map(), creer = URL.createObjectURL, oublier = URL.revokeObjectURL;
  URL.createObjectURL = function (o) { const u = creer.call(URL, o); if (o instanceof Blob) blobs.set(u, o); return u; };
  URL.revokeObjectURL = function (u) { blobs.delete(u); return oublier.call(URL, u); };
  function contenu(u) {
    if (blobs.has(u)) return blobs.get(u);
    const m = /^data:([^;,]+);base64,(.*)$/.exec(u); if (!m) return null;
    return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] });
  }
  function telecharger(a) {
    if (!a.hasAttribute('download')) return false;
    const b = contenu(a.href); if (!b) return false;
    const f = new File([b], a.download || 'callit', { type: b.type });
    // Après le message de l'écran (« Image enregistrée »), pour que le vrai reste affiché
    if (!peut([f])) { setTimeout(() => toast(tr('Pas encore possible dans cette version de l’appli. Fais-le sur callitcards.com.')), 60); return true; }
    envoyer({ files: [f] }).catch(er => { if (!er || er.name !== 'AbortError') toast(tr('Envoi impossible, réessaie.')); });
    return true;
  }
  const clic = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!telecharger(this)) clic.call(this); };
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[download]'); if (a && telecharger(a)) e.preventDefault(); }, true);
})();
