// Les valeurs de l'identité CallIt!, lues par essai.mjs (écran affiché) et controle.mjs (code ajouté). Le texte est dans IDENTITE.md.
export const TEXTES = [13, 15, 20, 24, 32];            // --t-s, --t-m, --t-l, --t-xl, --t-prix ; 16 dans un champ
export const ARRONDIS = [8, 9, 12, 18];                // --r-s, --r-m ; 8 et 9 : dans un cadre de 12 ; étiquettes en pilule ; 4 et moins : petits détails
export const ECARTS = [0, 1, 2, 3, 4, 8, 12, 16, 24, 32, 44, 48];
export const POLICES = ['Fraunces']; // une seule police partout (01/01/2027)
export const NEON = ['Sacramento', 'Tilt Neon', 'Caveat']; // seulement le néon de la vitrine et de la salle 3D
export const VISIBLES = { texte: 4.5, forme: 1.2, doigt: 40 }; // un bouton : contraste du texte (3 s'il est grand), de sa forme avec ce qui l'entoure, et zone du doigt en px (viser 44)
export const DENSITE = { boutons: 3, blocs: 4, mots: 80, lignes: 2 }; // premier écran du téléphone : le moins possible, ceci n'est que le plafond : IDENTITE.md, « Un écran aéré et compact »
