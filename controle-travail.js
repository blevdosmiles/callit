/* Tri d'image en arrière-plan (22/12/2026). Le modèle bloquait la page 3 à 7 secondes à l'ouverture de « Partager » :
   plus rien ne répondait, ni « Fermer » ni Échap. Il tourne maintenant à côté de la page ; mêmes fichiers, mêmes résultats.
   Reçoit { id, px: ImageData }, répond { id, p: [{ className, probability }] } ou { id, err }. */
self.window = self;
const BASE = (self.RACINE || '') + 'vendor/nsfw/'; // RACINE : donnée par l'appli téléphone (controle-images.js)
let pret = null;
const modele = () => pret = pret || (async () => {
  importScripts(BASE + 'nsfwjs.min.js', BASE + 'models/mobilenet_v2/model.min.js', BASE + 'models/mobilenet_v2/group1-shard1of1.min.js');
  return self.nsfwjs.load('MobileNetV2', { size: 224 });
})();
self.onmessage = async e => {
  const { id, px } = e.data;
  try { self.postMessage({ id, p: await (await modele()).classify(px) }); }
  catch (x) { self.postMessage({ id, err: String(x && x.message || x) }); }
};
