"""Entraîne le petit modèle de CallIt! qui trie les marques vues sur un gros plan (29/11/2026).

Principe (« transfer learning ») : on part de MobileNetV2, un petit réseau public déjà entraîné à reconnaître
des images (poids ImageNet, licence Apache 2.0, usage commercial permis), et on lui apprend seulement nos
étiquettes : rayure, pli, coin blanchi… ou cheveu, poussière, reflet… C'est rapide, même sans carte graphique.

Entrée : un dossier fait par exporter.py (ou synthetique.py pour un test) : index.csv + images/.
Sortie (--sortie) :
  model.json + group1-shard*.bin   le modèle au format TensorFlow.js (chargé par trieur-defauts.js)
  classes.json                     l'ordre des étiquettes et le seuil conseillé
  rapport.json                     les vrais résultats sur des exemples que le modèle n'a JAMAIS vus

Ne jamais truquer : le rapport donne les chiffres tels qu'ils sortent, avec le nombre d'exemples derrière,
et dit « test seulement » si les exemples sont faux (synthétiques) ou trop peu nombreux.

Usage : python modele-defauts/entrainer.py --donnees /tmp/exemples --sortie /tmp/modele
"""
import argparse
import csv
import json
import random
import sys
import types
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

ICI = Path(__file__).resolve().parent
ETI = json.loads((ICI / 'etiquettes.json').read_text(encoding='utf-8'))
DEFAUTS = set(ETI['defaut'])
# On ne lâche un « pas un défaut » que si le modèle en est très sûr : au plus 2 % des vrais défauts
# de la validation peuvent être pris pour un cheveu ou un reflet.
DEFAUTS_RATES_MAX = 0.02


def lire(dossier, min_par_classe):
    lignes = list(csv.DictReader(open(Path(dossier) / 'index.csv', encoding='utf-8')))
    lignes = [l for l in lignes if l['etiquette'] != 'autre' and (Path(dossier) / l['fichier']).exists()]
    n = Counter(l['etiquette'] for l in lignes)
    classes = sorted(k for k, v in n.items() if v >= min_par_classe)
    ecartees = {k: v for k, v in n.items() if v < min_par_classe}
    return [l for l in lignes if l['etiquette'] in classes], classes, ecartees


def separer(lignes, classes, part_val, graine):
    """Validation = exemples vérifiés par l'équipe ou confirmés par 2 personnes ou plus, s'il y en a assez.
    Sinon, 1 photo sur 5 au hasard. Toutes les zones d'une même photo vont du même côté (sinon le modèle
    « reconnaît la photo » et le résultat est trop beau)."""
    sures = [l for l in lignes if l['verifie'] in ('1', 'True', 'true') or int(l['accord'] or 1) >= 2]
    n_sures = Counter(l['etiquette'] for l in sures)
    if all(n_sures[c] >= 10 for c in classes):
        ids = {l['id'] for l in sures}
        return [l for l in lignes if l['id'] not in ids], sures, 'verifiee'
    groupes = defaultdict(list)
    for l in lignes:
        groupes[l['photo'] or l['id']].append(l)
    cles = sorted(groupes)
    random.Random(graine).shuffle(cles)
    val_cles = set(cles[:max(1, int(len(cles) * part_val))])
    train = [l for k in cles if k not in val_cles for l in groupes[k]]
    val = [l for k in val_cles for l in groupes[k]]
    return train, val, 'au_hasard_non_verifiee'


def charger(dossier, lignes, classes, taille):
    x = np.zeros((len(lignes), taille, taille, 3), dtype=np.float32)
    for i, l in enumerate(lignes):
        im = Image.open(Path(dossier) / l['fichier']).convert('RGB').resize((taille, taille), Image.BILINEAR)
        x[i] = np.asarray(im, dtype=np.float32)
    y = np.array([classes.index(l['etiquette']) for l in lignes], dtype=np.int32)
    return x, y


def construire(tfk, nb_classes, taille, alpha):
    L = tfk.layers
    base = tfk.applications.MobileNetV2(input_shape=(taille, taille, 3), alpha=alpha, include_top=False,
                                        weights='imagenet', pooling='avg')
    base.trainable = False
    entree = L.Input((taille, taille, 3), name='gros_plan')  # pixels 0-255
    x = L.Rescaling(1 / 127.5, offset=-1.0, name='echelle')(entree)  # 0-255 → -1…1, comme MobileNetV2 l'attend
    x = base(x, training=False)
    x = L.Dropout(0.25)(x)
    sortie = L.Dense(nb_classes, activation='softmax', name='etiquettes')(x)
    return tfk.Model(entree, sortie, name='trieur_defauts'), base


def augmenter(tf, x, y):
    x = tf.image.random_flip_left_right(x)
    x = tf.image.random_flip_up_down(x)
    x = tf.image.rot90(x, tf.random.uniform([], 0, 4, dtype=tf.int32))
    x = tf.image.random_brightness(x, 20.0)
    x = tf.image.random_contrast(x, 0.85, 1.15)
    return tf.clip_by_value(x, 0.0, 255.0), y


def mesurer(proba, y, classes):
    """Les chiffres du rapport, calculés sur la validation seulement."""
    pred = proba.argmax(1)
    par_classe = {}
    for i, c in enumerate(classes):
        vrais = y == i
        dits = pred == i
        tp = int((vrais & dits).sum())
        par_classe[c] = {'exemples': int(vrais.sum()),
                         'trouves': round(tp / max(1, int(vrais.sum())), 3),       # rappel
                         'justes_quand_dit': round(tp / max(1, int(dits.sum())), 3)}  # précision
    confusion = [[int(((y == i) & (pred == j)).sum()) for j in range(len(classes))] for i in range(len(classes))]
    # Tri défaut / pas défaut : à partir de quelle certitude peut-on écarter une marque sans rater de vrais défauts ?
    pas = np.array([c not in DEFAUTS for c in classes])
    p_pas = proba[:, pas].sum(1) if pas.any() else np.zeros(len(y))
    est_pas = pas[y]
    tri = None
    if pas.any() and (~pas).any() and est_pas.any() and (~est_pas).any():
        seuil = 1.0
        for s in np.linspace(0.5, 0.999, 200):
            rates = float((p_pas[~est_pas] >= s).mean())  # vrais défauts qu'on écarterait à tort
            if rates <= DEFAUTS_RATES_MAX:
                seuil = float(s)
                break
        tri = {'seuil': round(seuil, 3),
               'marques_sans_gravite_ecartees': round(float((p_pas[est_pas] >= seuil).mean()), 3),
               'vrais_defauts_ecartes_a_tort': round(float((p_pas[~est_pas] >= seuil).mean()), 3),
               'exemples_pas_defaut': int(est_pas.sum()), 'exemples_defaut': int((~est_pas).sum())}
    return {'justes': round(float((pred == y).mean()), 3), 'par_classe': par_classe,
            'confusion': {'ordre': classes, 'lignes_vraie_etiquette': confusion}, 'tri': tri}


def exporter_tfjs(modele, sortie):
    """Écrit le modèle au format TensorFlow.js, poids en demi-précision (float16 : 2 fois plus léger, environ 1,6 Mo).
    Essai du 29/11 : en float16, le modèle chargé dans TensorFlow.js donne les mêmes réponses à 1 image sur 140 près ;
    en 1 octet (uint8), il en ratait 9 de plus. On garde donc float16.
    On n'utilise que la conversion « Keras » de tensorflowjs : ses autres conversions (JAX, forêts de décision)
    (et le chargement de TF Hub) ont des dépendances lourdes dont on n'a pas besoin, on les remplace par des modules vides."""
    for nom in ('tensorflow_decision_forests', 'tensorflow_hub', 'jax', 'jax.experimental', 'jax.experimental.jax2tf', 'flax', 'flax.linen'):
        sys.modules.setdefault(nom, types.ModuleType(nom))
    sys.modules['jax.experimental'].jax2tf = sys.modules['jax.experimental.jax2tf']
    from tensorflowjs.converters import keras_h5_conversion
    keras_h5_conversion.save_keras_model(modele, str(sortie), quantization_dtype_map={'float16': '*'})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--donnees', required=True)
    ap.add_argument('--sortie', required=True)
    ap.add_argument('--taille', type=int, default=224)
    ap.add_argument('--alpha', type=float, default=0.5, help='largeur de MobileNetV2 (0.35, 0.5, 0.75, 1.0)')
    ap.add_argument('--epoques', type=int, default=12)
    ap.add_argument('--affinage', type=int, default=6, help="époques d'affinage des dernières couches (0 = sans)")
    ap.add_argument('--min-par-classe', type=int, default=20)
    ap.add_argument('--graine', type=int, default=29)
    a = ap.parse_args()

    import tensorflow as tf
    import tf_keras as tfk
    tf.keras.utils.set_random_seed(a.graine)

    lignes, classes, ecartees = lire(a.donnees, a.min_par_classe)
    if len(classes) < 2:
        sys.exit(f"Pas assez d'exemples : il faut au moins 2 étiquettes avec {a.min_par_classe} gros plans chacune. "
                 f"Aujourd'hui : {dict(Counter(l['etiquette'] for l in lignes)) or 'aucun'} ; trop peu : {ecartees}.")
    train, val, type_val = separer(lignes, classes, 0.2, a.graine)
    xt, yt = charger(a.donnees, train, classes, a.taille)
    xv, yv = charger(a.donnees, val, classes, a.taille)
    print(f'{len(train)} exemples pour apprendre, {len(val)} pour mesurer ({type_val}), classes : {classes}')

    n = Counter(yt.tolist())
    poids = {i: len(yt) / (len(classes) * max(1, n[i])) for i in range(len(classes))}  # étiquettes rares comptées plus
    ds = (tf.data.Dataset.from_tensor_slices((xt, yt)).shuffle(len(xt), seed=a.graine)
          .map(lambda x, y: augmenter(tf, x, y)).batch(32).prefetch(2))
    dv = tf.data.Dataset.from_tensor_slices((xv, yv)).batch(64)

    modele, base = construire(tfk, len(classes), a.taille, a.alpha)
    modele.compile(tfk.optimizers.Adam(1e-3), 'sparse_categorical_crossentropy', ['accuracy'])
    modele.fit(ds, validation_data=dv, epochs=a.epoques, class_weight=poids, verbose=2)
    if a.affinage:
        base.trainable = True
        for couche in base.layers[:-30]:
            couche.trainable = False
        modele.compile(tfk.optimizers.Adam(1e-5), 'sparse_categorical_crossentropy', ['accuracy'])
        modele.fit(ds, validation_data=dv, epochs=a.affinage, class_weight=poids, verbose=2)

    # On mesure le modèle tel qu'il sera livré : poids arrondis en float16, comme dans le fichier exporté
    modele.set_weights([w.astype(np.float16).astype(np.float32) for w in modele.get_weights()])
    res = mesurer(modele.predict(xv, verbose=0), yv, classes)
    synthetique = any(l['origine'] == 'synthetique' for l in lignes)
    rapport = {
        'usage': 'test seulement (images synthétiques)' if synthetique
                 else ('à essayer' if type_val == 'verifiee' and len(val) >= 200 else 'test seulement (trop peu d\'exemples sûrs)'),
        'validation': type_val, 'exemples_apprentissage': len(train), 'exemples_mesure': len(val),
        'etiquettes_trop_rares': ecartees, 'reglages': vars(a), **res}
    sortie = Path(a.sortie)
    sortie.mkdir(parents=True, exist_ok=True)
    exporter_tfjs(modele, sortie)
    (sortie / 'classes.json').write_text(json.dumps({
        'classes': classes, 'defauts': [c for c in classes if c in DEFAUTS], 'taille': a.taille,
        'seuil_pas_defaut': (res['tri'] or {}).get('seuil'), 'usage': rapport['usage']}, ensure_ascii=False, indent=2), encoding='utf-8')
    (sortie / 'rapport.json').write_text(json.dumps(rapport, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps({k: rapport[k] for k in ('usage', 'validation', 'exemples_mesure', 'justes', 'tri')}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
