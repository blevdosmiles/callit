// Essai (18/12/2026) : état écrit par le vendeur et rééditions lus dans les titres eBay (cloudflare/ebay.js).
// Titres réels relevés sur eBay France et Royaume-Uni pour le Dracaufeu Set de Base 4/102, plus des cas pièges.
// Lancer : node outils/essai_etats_ebay.mjs
import { readFileSync } from 'node:fs';
import { etatEcrit, etatDeclare, REIMP_RE, horsRegle, enAsie } from '../cloudflare/ebay.js';

let ko = 0;
const egal = (nom, obtenu, attendu) => { if (obtenu !== attendu) { ko++; console.log('ÉCHEC', nom, '→', obtenu, 'au lieu de', attendu); } };

// L'appli lit les mêmes titres (« Vérifier une annonce », encheres.js) : ses fonctions, prises dans le fichier
const src = readFileSync(new URL('../encheres.js', import.meta.url), 'utf8'), norm = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const { etatDuTitre, noteDuTitre, ditGradee, PAS_NOTEE, PREM_RE } = new Function(src.slice(src.indexOf('  const MOTS = r =>'), src.indexOf('  const pctMax =')) + ';return { etatDuTitre, noteDuTitre, ditGradee, PAS_NOTEE, PREM_RE };')();

// État écrit : rien quand le vendeur ne l'écrit pas, du pire au meilleur quand il en écrit deux
for (const [t, e] of [
  ['Dracaufeu 4/102 Holo set de base FR état NM', 'NM'], ['Carte Pokémon Dracaufeu 4/102 Holo Wizards - Set de Base - FR - Bon état', 'GD'],
  ['Pokemon - Dracaufeu 4/102 Edition 1 - Excellent - Base Set', 'EX'], ['Pokémon, Base Set Charizard 4/102, Holo, English 1999, LP', 'LP'],
  ['Pokemon Charizard 4/102 Base Set Holo Unlimited Moderately Played MP WOTC', 'LP'], ['Charizard 4/102 Base Set Unlimited Moderate Play Raw Card', 'LP'],
  ['Pokemon TCG Charizard 4/102 Base Set Holo Vintage HP', 'PL'], ['Charizard 4/102 Base Set Holo Rare English 1999 DMG', 'PO'],
  ['Pokemon Charizard 4/102 Base Set Unlimited Holo Rare WOTC Vintage NM/LP', 'LP'], ['Charizard Base Set Near Mint never played', 'NM'],
  ['Dracaufeu carte jouée', 'PL'], ['Carte Pokémon Dracaufeu 4/102 Édition 1 - Set de Base - FR - Etat correct', 'LP'], ['Dracaufeu 4/102 état moyen', 'PL'], ['Dracaufeu 4/102 mauvais état', 'PO'], ['Dracaufeu 4/102 très bon état', 'EX'],
  ['Lugia 9/111 buone condizioni', 'GD'], ['Lugia 9/111 ottime condizioni', 'EX'], ['Glurak 4/102 guter Zustand', 'GD'], ['Glurak 4/102 sehr guter Zustand', 'EX'], ['Glurak 4/102 schlechter Zustand', 'PO'], ['Charizard 4/102 buen estado', 'GD'], ['Charizard 4/102 muy buen estado', 'EX'], ['Charizard 4/102 mal estado', 'PO'], ['Slowpoke & Psyduck GX 35/236 FR ITA GD', 'GD'], ['Bandeau 86/111 FR TBE', 'EX'], ['Camerupt 4/107 Holo, Pauvre Vintage', 'PO'], ['Psykokwak 175/165 NEUF', 'NM'], ['Dracaufeu 4/102 jamais jouée', 'NM'], ['Glurak 4/102 Basis Set neuwertig', 'NM'],
  // Pièges : PV de la carte, Pokémon-EX, cartes polonaises, noms qui contiennent un mot d'état
  ['Charizard Base Set Holo Rare 4/102 120 HP 1999 English Stage 2', null], ['Charizard HP 120 Base Set', null], ['Charizard 4/102 120HP', null],
  ['Charizard ex 199/165 SIR', null], ['Charizard 4/102 PL polish', null], ['Goodra V 136/192', null], ['Charizard 4/102 Display', null],
  ['Nintendo Pokémon JCC Dracaufeu 4/102 Set de Base FR Holo 120 PV', null],
]) { egal(t, etatEcrit(t), e); if (!/\bPL\b/.test(t)) egal('appli : ' + t, etatDuTitre(norm(t)) || null, e); } // « PL » : played pour l'appli, cartes polonaises pour le serveur

// Carte gradée : sa note, une seule ; une note espérée (« PSA 10 ? ») n'en est pas une
for (const [t, n, un] of [['1999 Pokemon GERMAN 1st Edition Base Set Glurak #4 PSA 8 NM-MT', 'PSA 8', true], ['Dracaufeu 4/102 PCA 9,5 édition 1', 'PCA 9.5', true], ['Glurak 4/102 1. Edition PSA NM-MT 8', 'PSA 8', true],
  ['Charizard 4/102 PSA 10 ?', null, false], ['Charizard 4/102 PSA ready', null, false], ['Charizard 4/102 PSA 9 or PSA 10', '2 notes', false], ['Dracaufeu 4/102 Édition 2 NM', null, false], ['Charizard 4/102 BGS 9.5 Gem Mint', 'BGS 9.5', false],
  // Sans société (02/01/2027) : « ' 9' », la note seule. Un numéro de carte, un état allemand (« Note 2 ») ou une note espérée n'en sont pas
  ['Dracaufeu 4/102 Set de Base Note 9', ' 9', false], ['Dracaufeu 4/102 gradée 9,5', ' 9.5', false], ['Charizard 4/102 graded 8', ' 8', false], ['Glurak 4/102 gegradet 10', ' 10', false], ['Charizard 4/102 gradata 9/10', ' 9', false],
  ['Glurak 4/102 Zustand Note 2', null, false], ['Dracaufeu note 9 possible', null, false], ['Charizard graded 4/102', null, false], ['Charizard graded 151', null, false], ['Dracaufeu note 9 ?', null, false]]) {
  const x = norm(t), g = ditGradee(x) && !PAS_NOTEE.test(x), v = g && noteDuTitre(x);
  egal('note : ' + t, !g ? null : v ? v.s + ' ' + v.n : '2 notes', n); egal('1re édition : ' + t, PREM_RE.test(x), un);
}

// État déclaré dans la fiche de l'annonce ; si le titre dit moins bien, le titre compte
const decl = (v, title = 'Psyduck 53/62') => etatDeclare({ title, conditionDescriptors: [{ name: 'Card Condition', values: [{ content: v }] }] });
for (const [v, e] of [['Near mint or better', 'NM'], ['Lightly played (Excellent)', 'EX'], ['Moderately played (Very good)', 'LP'], ['Heavily played (Poor)', 'PL'],
  ['Quasi neuf ou mieux', 'NM'], ['Légèrement joué (Excellent)', 'EX'], ['Modérément joué (Très bon)', 'LP'], ['Très joué (Mauvais)', 'PL']]) egal(v, decl(v), e);
egal('titre moins bon', decl('Near mint or better', 'Psyduck 53/62 played'), 'PL'); egal('rien de déclaré', etatDeclare({ title: 'Psyduck 53/62' }), null);

// Rééditions d'une carte d'avant 2021 (Célébrations 25 ans, 30 ans) : écartées
for (const t of ['Carte Pokémon Dracaufeu 4/102 Holo - 25 ans Célébrations', 'Dracaufeu 4/102 Pokémon 30 Ans', 'carte Pokémon Dracaufeu 4/102 30ans FR  Arita',
  'Dracaufeu 4/102 30C FR reedition 2026 30 ans Pokémon 1999 illus. Arita', 'Dracaufeu 4/102 Célébration 25 Ans Fr NM Sortie De Booster Pokemon JCC',
  'Charizard Base Set Holo Rare 4/102 120 HP 1999 English Stage 2 30th addition', 'Charizard 4/102 Celebrations Classic Collection', 'Glurak 4/102 25 Jahre Jubiläum'])
  egal(t, REIMP_RE.test(t), true);
for (const t of ['Charizard 4/102 Base Set Unlimited Holo', 'Dracaufeu 4/102 Set de Base édition 2 1999', 'Glurak 4/102 Basis Set deutsch 2. Auflage', 'Pikachu 58/102 red cheeks'])
  egal(t, REIMP_RE.test(t), false);

// Pas la même carte (hors de la règle des prix) : 1re édition, gradée écrite dans le titre
for (const [t, h] of [['Carte Pokémon Dracaufeu 4/102 Édition 1 - Set de Base - FR - Etat correct', true], ['Wizards Carte Pokémon JCC Dracaufeu 4/102 Holo 1re édition FR 120 PV 1999', true],
  ['CARTE POKEMON SET DE BASE 4/102 CHARIZARD US Ed 2 PSA 5 /4', true], ['Carte Pokémon : Dracaufeu 4/102 Set de Base Edition 2 Wizards Française', false]]) egal(t, horsRegle(t), h);

// Exemplaire asiatique d'une carte qui porte le même numéro en Europe
for (const [t, a] of [['Psyduck 175/165 SV2a coréen near mint', true], ['Psykokwak 175/165 AR japonais neuve', true], ['Psyduck 175/165 Pokémon Card 151', true], ['Psyduck コダック 175/165', true], ['Enton 175/165 JP', true],
  ['Psykokwak 175/165 Pokémon 151 FR neuf', false], ['Psyduck 175/165 SV03.5 151 English NM', false], ['Enton 175/165 deutsch', false], ['Chinchou 170/165', false], ['Machamp 66 MEW EN', false]]) egal(t, enAsie(t), a);

console.log(ko ? `${ko} échec(s)` : 'États et rééditions eBay : tout est bon');
process.exit(ko ? 1 : 0);
