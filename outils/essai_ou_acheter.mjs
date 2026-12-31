// Essai (23/12/2026) : « Où l'acheter » de la Boutique 3D et de la fiche d'un scellé (ou-acheter.js et /api/ebay/scelle dans cloudflare/ebay.js), sans réseau.
// 1) Le bon produit reconnu dans un titre d'annonce : titres écrits comme ceux des vendeurs (réglé sur 550 vraies annonces relues
//    une par une le 23/12), avec les pièges qui sortent dans la même recherche.  2) La recherche envoyée à eBay.  3) Le serveur.
// Lancer : node outils/essai_ou_acheter.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { routeEbay } from '../cloudflare/ebay.js';

const lireFichier = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let ko = 0, n = 0;
const egal = (nom, obtenu, attendu) => { n++; if (JSON.stringify(obtenu) !== JSON.stringify(attendu)) { ko++; console.log('ÉCHEC', nom, '→', obtenu, 'au lieu de', attendu); } };

vm.runInThisContext(lireFichier('ou-acheter.js'), { filename: 'ou-acheter.js' });
const T = globalThis.CallItTitres, DB = JSON.parse(lireFichier('data/cards.json'));
const base = T.preparer(DB.sets.filter(s => s.reg === 'en'), T.especes(T.compter(new Map(), DB.cards)));
const produit = (name, added = '2026-01-01') => T.exigences({ name, added }, T.extensionDe(name, base), base);

// 0) Booster vintage : ce que le titre affirme du poids ou de la note, et le booster reconnu une fois ces mots retirés (26/12/2026)
{
  const E = produit('Base Set Booster', '2007-01-01'), dit = t => { const w = T.poidsDit(t); return w && T.lire(w.titre, E, base, 'FR') ? [w.note, w.poids, w.g, w.pese] : null; };
  for (const [t, attendu] of [
    ['Booster Pokemon Set de Base Edition 1 Tortank Scellé LOURD', ['', 'lourd', 0, true]], ['Pokemon Base Set Booster Pack Heavy 21,32 g Blastoise', ['', 'lourd', 21.32, true]],
    ['Pokémon Base Set Unlimited Booster LIGHT PACK', ['', 'leger', 0, true]], ['Pokemon Base Set Booster Pack 20.88g sealed', ['', '', 20.88, true]], ['Booster Pokemon Set de Base Edition 1 PSA 9 Neuf scellé', ['PSA 9', '', 0, false]],
    ['Booster Pokemon Set de Base non pesé', null], ['Pokemon Base Set Booster Pack unweighed', null], ['Pokemon Base Set Booster 20,80g Heavy ?', null], ['Base Set Booster possible heavy', null], ['Booster Set de Base lourd ou léger', null],
    ['Booster Pokemon Set de Base scellé', null], ['Pokemon Fossil Booster Pack heavy', null], ['Display Pokemon Set de Base lourd', null], ['Carte Dracaufeu Set de Base PSA 9', null],
  ]) egal('poids : ' + t, dit(t), attendu);
}

// 1) nom Cardmarket, titres du bon produit [titre, langue lue], titres d'autre chose
for (const [nom, oui, non] of [
  ['Prismatic Evolutions Elite Trainer Box',
    [['Pokémon ETB Évolutions Prismatiques EV8.5 scellé FR', 'fr'], ['Coffret Dresseur d’Élite Évolutions Prismatiques', 'fr'], ['Pokemon Top-Trainer-Box Prismatische Entwicklungen Deutsch OVP', 'de'],
      ['Prismatic Evolutions Elite Trainer Box SV08.5 English sealed', 'en'], ['Pokémon Prismatic Evolutions ETB', null]],
    ['Boîte acrylique pour ETB Évolutions Prismatiques', 'ETB Évolutions Prismatiques vide', 'ETB Prismatic Evolutions Japanese', 'Pokemon Center Prismatic Evolutions Elite Trainer Box', '2x ETB Évolutions Prismatiques',
      'ETB Évolutions Prismatiques + protection', 'Carton de 10 ETB Évolutions Prismatiques', 'ETB Évolutions Prismatiques défaut de scellage', 'Sleeves ETB Prismatic Evolutions', 'Bundle Évolutions Prismatiques 6 boosters',
      'ETB Évolutions Prismatiques lire description', 'ETB Mascarade Crépusculaire EV06', 'ETB Évolutions Prismatiques remise en main propre', 'ETB Evoluzioni Prismatiche ITA con difetto', 'ETB Prismatische Entwicklungen leichter Schaden',
      'Prismatic Evolutions ETB small tears in wrap', 'Rip & Ship ETB Evoluzioni Prismatiche']],
  // L'extension a le nom de toute la série : sans son code, un autre nom d'extension peut être mal écrit, mal traduit ou pas encore connu
  ['Mega Evolution Booster Box',
    [['Display Pokémon Méga-Évolution 36 boosters français neuf scellé', 'fr'], ['Display Pokémon ME01 Méga-Évolution Lucario', null], ['Pokemon Mega-Entwicklung 36er Display Deutsch NEU & OVP', 'de'], ['Pokemon Megaevoluzione Box 36 bustine ITA sigillato', 'it']],
    ['Display Pokémon Méga-Évolution Flammes Fantastiques', 'Pokemon Mega-Entwicklung Dunkle Nacht 36er Display', 'Display Pokémon Méga-Évolution précommande février', 'Pokemon Mega Evolution Next Expansion Booster Box', 'Display Pokémon Méga-Évolution ME05']],
  ['Scarlet & Violet Booster', [['Booster Pokémon Écarlate et Violet neuf FR', 'fr'], ['Booster Pokémon EV01 Écarlate et Violet Léviator', 'fr']],
    ['Booster Pokémon Écarlate et Violet 151', 'Booster Écarlate et Violet pack loisir', 'Pokemon Karmesin & Purpur Fun Pack Booster', 'Booster Écarlate et Violet 3 cartes', 'Pokemon Scarlet & Violet SV7a booster', 'Pokemon Scarlet & Violet Booster x2x']],
  ['Delta Reign Booster Box',
    [['Display Pokémon Règne Delta ME06 36 boosters FR neuf scellé', 'fr'], ['Pokemon Delta-Herrschaft Display 36 Booster Deutsch', 'de'], ['Pokemon TCG Mega Evolution Delta Reign Booster Box 36 packs English', 'en'],
      ['Box 36 buste Dominio Delta ITA', 'it'], ['Pokemon Delta Reign 1 Booster Box (36 Packs) Portuguese', 'pt']],
    ['Demi display Pokémon Règne Delta 18 boosters', 'Pokemon Delta-Herrschaft 18er Booster Display', 'Half Booster Box Delta Reign 18 packs', 'Delta Reign booster box case (6 boxes)', 'Display Règne Delta japonaise',
      'Display Nuit Noire ME05 36 boosters', 'Display Règne Delta 24 boosters', 'Display Pokémon ME05 Règne Delta', 'Display vide Règne Delta', 'Présentoir display Règne Delta plexi']],
  ['Delta Reign Booster',
    [['Booster Pokémon Règne Delta ME06 FR', 'fr'], ['Pokémon Booster 10 cartes Règne Delta Carte à Collectionner', 'fr'], ['Pokemon Delta Reign Booster Pack Sealed English', 'en']],
    ['Lot de 2 boosters Règne Delta', '3 boosters Règne Delta', 'Booster Règne Delta sous blister', 'Delta Reign Booster Bundle', 'Portfolio Règne Delta 1 booster', 'Delta Reign booster pack heavy', 'Booster pack Delta Reign x5', 'Carte Pokémon Rayquaza Règne Delta sortie de booster']],
  ['151 Booster', [['Booster Pokemon 151 EV3.5 neuf VF', 'fr'], ['Pokémon Scarlet & Violet 151 booster pack English', 'en']], ['Booster 151C Chinois', '151 Booster Bundle', 'Pokemon 151 Booster Box Japanese']],
  ['151 Ultra-Premium Collection', [['Coffret Ultra-Premium 151 Mew FR', 'fr'], ['Pokémon 151 UPC scellée EV3.5', null]], ['Tapis 151 UPC playmat', 'Cartes promo UPC 151 Mew Mewtwo', 'ETB 151']],
  ['Mega Evolution: Mega Lucario Elite Trainer Box', [['ETB Méga-Évolution ME01 Lucario FR', 'fr'], ['Pokemon Mega Evolution Mega Lucario Elite Trainer Box English', 'en']], ['ETB Méga-Évolution ME01 Gardevoir FR', 'ETB Méga-Évolution Lucario ou Gardevoir', 'ETB Méga-Évolution Lucario et Gardevoir', 'ETB Règne Delta Méga-Évolution']],
  ['Mega Charizard X ex Tin', [['Pokébox Méga-Dracaufeu X ex FR', 'fr'], ['Mega Charizard X ex Tin English', 'en']], ['Pokébox Méga-Dracaufeu Y ex FR', 'Pokébox Méga-Dracaufeu ex', 'Mini Tin Dracaufeu Pouvoir de Kanto', 'Pokébox Méga-Dracaufeu X ex 2023']],
  ['Delta Reign: Seel 3-Pack Blister', [['Tripack Règne Delta Otaria 3 boosters + promo', 'fr'], ['Pokemon Delta Reign 3-Pack Blister Seel promo', null]], ['Tripack Règne Delta Pharamp', '2 tripacks Règne Delta Otaria', 'Otaria Règne Delta carte promo']],
  ['Delta Reign Sleeved Booster', [['Booster Règne Delta sous blister carton', 'fr'], ['Delta Reign Sleeved Booster English', 'en']], ['Tripack Règne Delta 3 boosters', 'Booster Règne Delta']],
  ['Greninja V-UNION Binder Collection', [['Coffret classeur collection Amphinobi V-Union', 'fr']], ['Classeur Pokémon Amphinobi', 'Pro-binder Ultra Pro Greninja', 'Classeur 240 cartes Amphinobi']],
  ['First Partner Illustration Collection Series 2', [['Coffret Collection Illustration Premiers Partenaires Série 2 FR', 'fr']], ['Coffret Illustration Premiers Partenaires Série 1', 'Coffret Illustration Premiers Partenaires Série 2+3']],
  ['Fall 2025 Collector Chest', [['Pokemon 2025 Fall Collector Chest Tin sealed', null]], ['Pokemon 2023 Collector Chest Tin', 'Pokemon 2025 Mini Tin']],
  ['Base Set: Blackout Theme Deck', [['Pokemon Blackout Theme Deck WOTC 1999 sealed', null]], ['Pokemon Overgrowth Theme Deck sealed 1999', 'Pokemon Theme Deck Base Set']],
  ['Fossil Booster', [['Pokemon Fossil Booster Pack Aerodactyl art 1999', null]], ['Pokemon Fossil light pack Zapdos', 'Fossil booster pack wrinkled wrap', 'Harry Potter Fossil booster pack']],
]) {
  const E = produit(nom);
  for (const [t, l] of oui) { const r = T.lire(t, E, base); egal(`${nom} doit reconnaître « ${t} »`, r ? r.langue : 'écarté', l); }
  for (const t of non) egal(`${nom} doit écarter « ${t} »`, T.lire(t, E, base), null);
}
// Les produits voisins du catalogue (fiche d'un scellé, 24/12/2026) : le titre doit montrer ce qui distingue celui-ci, et rien de ce qui désigne un autre.
// [nom, cote] : le premier est le produit ; { asia } : vendu seulement en Asie
const parmi = liste => { const l = liste.map(([name, cote, plus], id) => ({ id, name, cote, added: '2026-01-01', ...plus })), ex = x => T.exigences(x, T.extensionDe(x.name, base), base), E = ex(l[0]); return T.distinguer(E, T.voisins(l[0], E, l).map(y => [ex(y), y.cote]), l[0].cote); };
const JP = { asia: true };
for (const [liste, oui, non] of [
  [[['Delta Reign Sleeved Booster', 6], ['Delta Reign: Spritzee 1-Pack Blister', 9], ['Delta Reign: Delphox Premium Checklane Blister', 9], ['Delta Reign: Seel 3-Pack Blister', 18]],
    [['Booster Règne Delta sous blister carton', 'fr'], ['Delta Reign Sleeved Booster English', 'en'], ['Busta Dominio Delta in blister ITA', 'it']], ['Blister Règne Delta Fluvetin 1 booster', 'Delta Reign Checklane Blister Delphox', 'Tripack Règne Delta Otaria']],
  [[["Team Rocket's Mewtwo ex Box", 38], ["Team Rocket's Mewtwo ex League Battle Deck", 31], ["Team Rocket Tins: Team Rocket's Mewtwo ex Tin", 33]],
    [["Pokemon Team Rocket's Mewtwo ex Box English", 'en'], ['Coffret Pokémon Mewtwo-ex de la Team Rocket FR', 'fr']], ["Team Rocket's Mewtwo ex League Battle Deck", 'Pokébox Mewtwo-ex de la Team Rocket']],
  [[['Charizard ex Super-Premium Collection', 89], ['Mega Charizard X ex Ultra-Premium Collection', 188], ['Charizard ex Premium Collection', 60]],
    [['Coffret Super Premium Dracaufeu-ex FR', 'fr'], ['Charizard ex Super Premium Collection sealed English', 'en']], ['Mega Charizard X ex Ultra Premium Collection', 'Coffret Ultra Premium Dracaufeu FR', 'Coffret Dracaufeu-ex Collection Premium']],
  [[['Kanto Power Mini Tins: Mew & Psyduck Tin', 25], ['Kanto Power Mini Tins: Mewtwo Tin', 19], ['Kanto Power Mini Tins: Dragonite Tin', 24]],
    [['Mini Tin Pouvoir de Kanto Mew et Psykokwak', 'fr']], ['Mini Tin Pouvoir de Kanto Dracolosse', 'Mini Tin Pouvoir de Kanto']],
  // un seul Pokémon dans le nom, mais deux dessinés sur la boîte
  [[['Kanto Power Mini Tins: Dragonite Tin', 24], ['Kanto Power Mini Tins: Mewtwo Tin', 19]], [['Mini Tin Pouvoir de Kanto Dracolosse et Minidraco', 'fr']], ['Mini Tin Pouvoir de Kanto Mewtwo', 'Lot 2 Mini Tin Pouvoir de Kanto Dracolosse Mewtwo']],
  [[['HeartGold & SoulSilver Booster', 344], ['HeartGold & SoulSilver Booster (5 Cards)', 64], ['HeartGold & SoulSilver Booster Box', 4300]],
    [['Pokémon Booster HeartGold SoulSilver Donphan neuf FR', 'fr'], ['pokemon heartgold soulsilver booster Deutsch', 'de']], ['Booster HeartGold SoulSilver 5 cartes', 'Display HeartGold SoulSilver', 'Booster HS Déchaînement']],
  [[['Rebel Clash Booster (6 Cards)', 3], ['Rebel Clash Booster', 6]], [['Booster Clash des Rebelles 6 cartes FR', 'fr']], ['Booster Clash des Rebelles FR', 'Booster Clash des Rebelles 10 cartes']],
  [[['Sun & Moon Booster Box (18 Boosters)', 124], ['Sun & Moon Booster Box', 942]], [['Demi display Soleil et Lune 18 boosters FR', 'fr'], ['Demie-display Pokémon Soleil et Lune FR', 'fr']], ['Display Soleil et Lune 36 boosters']],
  [[['Delta Reign Booster Box Case', 900], ['Delta Reign Booster Box', 164]], [['Carton de 6 displays Règne Delta FR', 'fr'], ['Delta Reign Booster Box Case sealed English', 'en']], ['Display Règne Delta 36 boosters', 'Delta Reign Prerelease Kit AP display']],
  [[['Evolving Skies: Empty Elite Trainer Box', 8], ['Evolving Skies Elite Trainer Box', 300]], [], ['ETB Évolution Céleste vide', 'ETB Évolution Céleste']],
  // Vendus seulement en Asie, même quand le nom ne le dit pas ; sous un nom qui existe aussi en Europe, il faut que le titre dise la langue
  [[['VSTAR Universe Booster Box', 140, JP], ['VSTAR Universe Booster', 11, JP]], [['Pokemon VSTAR Universe s12a Booster Box Japanese', 'ja'], ['Display Pokémon VSTAR Universe', null], ['Pokemon VSTAR Universe Booster Box Korean', 'ko']], ['Booster VSTAR Universe japonais', 'Pokemon Booster Box Japanese']],
  [[['Shiny Treasure ex: Iono Special Chinese Set Box', 60, JP]], [], ['Shiny Treasure ex Iono Special Set Box Japanese']],
  [[['Mega Evolution ID/TH Booster Box', 60, JP], ['Mega Evolution Booster Box', 190]], [['Pokemon Mega Evolution Booster Box Indonesian', 'id']], ['Pokemon Mega Evolution Booster Box', 'Pokemon Mega Evolution Booster Box Japanese']],
  // Sept boîtes s'appellent « Gem Pack », à un chiffre près (25/12/2026) ; le code du set, imprimé sur la boîte chinoise, dit aussi le volume et la langue
  [[['CBB4C: Gem Pack Vol. 4 Booster Box', 27, JP], ['CBB1C: Gem Pack Vol.1 Booster Box', 58, JP], ['CBB7C: Gem Pack Vol. 7 Booster Box', 32, JP], ['CBB4C: Gem Pack Vol. 4 Booster', 2, JP]],
    [['Pokémon Gem Pack Vol. 4 Display 18 boosters chinois', 'zh'], ['Boîte Gem Pack 4 booster box chinoise', 'zh'], ['Gem Pack Volume 4 display neuve CBB4C', 'zh'], ['Pokemon Gem Pack V4 Display Chinesisch OVP', 'zh'], ['Display Gem Pack CBB4 cinese', 'zh']],
    ['Pokémon Gem Pack Vol. 1 Display 15 boosters chinois', 'Display Gem Pack CBB7C chinois', 'Display Pokémon Gem Pack 18 boosters chinois', '4 displays Gem Pack chinois', '3 displays Gem Pack Vol. 4 chinois', 'Gem Pack 151C Vol 4 display chinois', 'Booster Gem Pack Vol. 4 chinois', 'Gem Pack Vol. 4 et Vol. 7 display chinois']],
  [[['CBB4C: Gem Pack Vol. 4 Booster', 2, JP], ['CBB7C: Gem Pack Vol. 7 Booster', 1, JP]], [['Booster Pokémon Gem Pack 4 chinois', 'zh'], ['Gem Pack Vol.4 booster scellé CBB4C', 'zh']], ['Booster Gem Pack Vol. 7 chinois', '4 boosters Gem Pack chinois', 'Display Gem Pack Vol. 4 chinois']],
  // Le volume 6 n'est pas un bundle de 6 boosters ; « boîte de rappel », « écran », « Pack Gemmes » : titres qu'eBay traduit lui-même
  [[['CBB6C: Gem Pack Vol. 6 Booster Box', 24, JP], ['CBB4C: Gem Pack Vol. 4 Booster Box', 27, JP]], [['Pokemon Gem Pack Vol 6 Booster Box Simplified Chinese', 'zh'], ['Gem Pack 6 Booster Box Pokémon chinois scellé', 'zh'], ['Pack Gemmes Pokémon Vol 6 Booster Box CBB6C scellé', 'zh'], ['Pokémon Gem Pack Vol. 6 CBB6C, écran 18 enveloppes', 'zh']],
    ['Lot de 6 boosters Gem Pack Vol. 6 chinois', 'Lot 6 displays Gem Pack Vol. 6 chinois', 'Pokemon Gem Pack Vol 4 Booster Box Simplified Chinese']],
  [[['151C: Collect 151 Journey Booster Box', 37, JP], ['151C: Collect 151 Journey Jumbo Booster Box', 126, JP], ['151C: Collect 151 Hope Booster Box', 37, JP]], [['Display Pokémon 151C Journey slim chinois', 'zh'], ['Pokemon Collect 151 Journey Booster Box 151C', 'zh'], ['Pokémon chinois 151C Collect 151 Journey boîte de rappel mince scellée', 'zh']], ['Display 151C Hope slim chinois', 'Display 151C Journey Jumbo chinois', 'Display Pokémon 151 chinois', 'Pokemon 151 Journey Booster Display Box Chinesisch 2Stück', 'Coffret display Pokémon 151C Journey chinois 2 pièces']],
  [[['151C: Collect 151 Hope Booster Box', 37, JP], ['151C: Collect 151 Hope Jumbo Booster Box', 96, JP]], [['Display Pokémon 151C Hope chinois', 'zh']], ['Display Pokémon 151C Journey 151C Hope chinois']],
  [[['30th Celebration Elite Trainer Box', 75], ['30th Celebration Booster Bundle', 45]], [['ETB Pokémon 30ans scellée FR', 'fr'], ['Coffret Dresseur d’Élite Pokémon 30ème Célébration FR', 'fr']], ['ETB Pokémon 30 ans FR (2 pièces)', 'Bundle Pokémon 30ans FR']],
  // Chacun traduit le nom d'un set chinois à sa façon : son code suffit, sauf pour dire « Jumbo »
  [[['CSV8C: Brilliant Fantasy Booster Box', 23, JP], ['CSV8C: Brilliant Fantasy Jumbo Booster Box', 37, JP], ['CSV9C: Stellar Crystal Booster Box', 26, JP]], [['Display Pokémon Brilliant Illusions CSV8C chinois simplifié', 'zh'], ['Pokemon Brilliant Fantasy Display 15x Booster Chinese', 'zh'], ['Display Pokémon Brilliant Fantasy chinois neuve sous blister', 'zh']],
    ['Display Pokémon Brilliant Illusions chinois simplifié', 'Display Pokémon CSV8C Jumbo chinois', 'Display Pokémon CSV9C chinois', '2 displays Pokémon CSV8C chinois', 'Booster Pokémon CSV8C chinois']],
  [[['CSV8C: Brilliant Fantasy Jumbo Booster Box', 37, JP], ['CSV8C: Brilliant Fantasy Booster Box', 23, JP]], [['Display Jumbo Pokémon CSV8C chinois', 'zh']], ['Display Pokémon CSV8C chinois']],
  // La display des 30 ans : ni la traditionnelle, ni les autres boîtes chinoises de la même sortie, qui s'appellent aussi « display » ou « box »
  [[['30th Celebration Simplified Chinese Booster Box', 65, JP], ['30th Celebration Simplified Chinese Futuristic Box', 45, JP], ['30th Celebration Simplified Chinese Sylveon ex Card Showcase Set', 35, JP]], [['Display Pokémon 30th Celebration chinois simplifié 20 boosters', 'zh'], ['Display Pokémon 30ans scellée chinoise', 'zh'], ['Présentoir Pokémon 30ème Célébration chinois simplifié', 'zh'], ['Pokemon 30th Celebration M6a Booster Box Chinese', 'zh']],
    ['Display Pokémon 30th Celebration chinois traditionnel', 'Pokemon 30th Celebration M6aF Booster Box Chinese', 'Pokemon 30th Celebration Booster Box T-Chinese', 'Pokemon 30th Celebration Sylveon ex Card Display Set Chinese', 'Pokemon 30th Greninja ex Card Display 3 Packs Chinese', 'Pokemon 30th Celebration Display Sleeve Set Chinese', 'Display Pokémon 30th First Partner Vol. 2 chinois simplifié', 'Pokemon 30th Celebration Futuristic Box Chinese', 'Display Pokémon 30th Celebration japonaise']],
  // « CSV9.5C » : un code avec un point ; il dit la langue, même à côté d'un nom allemand
  [[['CSV9.5C: Terastal Gathering Umbreon Gift Box', 113, JP], ['CSV9.5C: Terastal Gathering Espeon Gift Box', 120, JP], ['CSV9.5C: Terastal Gathering Umbreon Tin Collection Box', 16, JP]], [['Pokemon Terastal Gathering Nachtara Gift Box CSV9.5C OVP', 'zh'], ['Coffret cadeau Pokémon Terastal Gathering Noctali chinois', 'zh']],
    ['Pokemon Terastal Gathering Umbreon Gift Box Japanese', 'Pokemon CSV8C Umbreon Gift Box Terastal Gathering', 'Coffret cadeau Pokémon Terastal Gathering Mentali chinois']],
  [[['Pokémon Card 151 Booster Box', 240, JP], ['151C: Collect 151 Journey Booster Box', 37, JP], ['151 Booster Bundle', 60]], [['Display Pokémon 151 SV2a japonaise 20 boosters', 'ja'], ['Pokémon SV2A 151 Collection display japonaise', 'ja'], ['Pokémon 151 sv2a F display 20 boosters (ZH)', 'zh']], ['Display Pokémon Collect 151 Vol. 1 15 boosters chinois', 'Display Pokémon 151C chinois', 'Pokémon Collect 151 slim booster box']],
]) {
  const E = parmi(liste), nom = liste[0][0];
  for (const [t, l] of oui) { const r = T.lire(t, E, base); egal(`${nom} (voisins) doit reconnaître « ${t} »`, r ? r.langue : 'écarté', l); }
  for (const t of non) egal(`${nom} (voisins) doit écarter « ${t} »`, T.lire(t, E, base), null);
}
// Boîtes chinoises à figurine (26/12/2026) : « blind box », « random » et « Vol. 4 » y sont normaux ; ni le carton de 12, ni la figurine rare seule
for (const [nom, oui, non] of [
  ['Dream Painting Collection 151 Figure Set', ['Pokemon Dream Painting 151 Blind Box neuve', 'Dream Painting Vol.1 1 Random Box Sealed'], ['Dream Painting Vol.2 Water Blind Box', 'Dream Painting 151 Case 12 Blind Boxes']],
  ['Dream Painting Collection Water Figure Set', ['Coffret figurine Pokémon Dream Painting vol.2', 'Dream Painting Water Blind Box chinois'], ['Dream Painting Vol.2 Water 12 Sealed Boxes']],
  ['Dream Painting Collection Eevee & Friends', ['Pokemon Dream Painting Vol. 3 Evoli Blind Box', 'Dream Painting Eeveelutions Random 1 Blind Box'], ['Dream Painting Vol.3 Eevee Full Case 9 Boxes', 'Peluche Evoli chinoise']],
  ['Dream Painting Collection Pikachu Figure Set', ['Pokemon Dream Painting 30th Pikachu Blind Box Vol.4', 'Dream Painting Pikachu 30ème anniversaire'], ['Secret Dream Painting 30th Pikachu Confirmed', 'Dream Painting Pikachu 12 pièces', 'Dream Painting Vol.3 Eevee Blind Box']],
  ['30th Celebration Charizard Collector’s Figure Box', ['Pokemon 30th Charizard Figure Gift Box S-Chinese', 'Coffret figurine Dracaufeu 30ème anniversaire chinois'], ['Protection acrylique 30th Charizard Figure Box', 'Charizard Figure Box', 'Pokemon 30th Charizard figure no box']],
]) {
  const E = T.exigences({ name: nom, added: '2026-08-01', asia: 1 }, T.extensionDe(nom, base), base);
  for (const t of oui) egal(`${nom} doit reconnaître « ${t} »`, (T.lire(t, E, base) || {}).langue, 'zh');
  for (const t of non) egal(`${nom} doit écarter « ${t} »`, T.lire(t, E, base), null);
}
// Un prix qui ne peut pas être celui de cette boîte
const display = produit('Delta Reign Booster Box');
for (const [t, p, ok] of [['Display Règne Delta', 80, false], ['Display Règne Delta 36 boosters', 90, true], ['Display Règne Delta', 140, true], ['Display Règne Delta', 900, false]]) egal(`prix ${p} € « ${t} »`, T.plausible(display, t, p, 164), ok);
// Les annonces montrées : vendeurs bien notés d'abord, puis le total avec le port ; une place pour ma langue, un vendeur une seule fois
const an = (nom, total, n, pc, langue = 'it', v = nom) => ({ nom, total, av: n == null ? null : { n, pc }, langue, v });
const noms = (l, places = 3, langue = 'fr') => T.choisir(l, places, langue).map(o => o.nom).join(' ');
egal('confiance', [[50, 98], [49, 100], [5000, 97.9], [10, 95], [9, 100], [400, 94]].map(([n, pc]) => T.confiance({ n, pc })).concat(T.confiance(null)), [1, 2, 2, 2, 3, 3, 3]);
egal('bien notés d’abord', noms([an('inconnu', 80), an('petit', 85, 20, 100), an('cher', 110, 60, 99), an('sûr', 100, 300, 99.5), an('moyen', 105, 90, 98)]), 'sûr moyen cher');
egal('une place pour ma langue', noms([an('a', 90, 300, 100), an('b', 91, 300, 100), an('c', 92, 300, 100), an('fr', 180, 12, 97, 'fr')]), 'a fr b');
egal('pas deux fois la même langue étrangère', noms([an('it1', 90, 300, 100), an('it2', 91, 300, 100), an('de', 100, 300, 100, 'de'), an('fr', 110, 300, 100, 'fr')]), 'it1 fr de');
egal('mais deux fois la mienne', noms([an('it1', 90, 300, 100), an('it2', 91, 300, 100), an('fr1', 110, 300, 100, 'fr'), an('fr2', 112, 300, 100, 'fr')]), 'it1 fr1 fr2');
egal('sans avis : jamais à la place d’un vendeur noté', noms([an('a', 90, 300, 100), an('b', 91, 300, 100), an('c', 92, 300, 100), an('fr', 80, null, 0, 'fr')]), 'a b c');
egal('bien plus cher que la meilleure : rien', noms([an('a', 20, 300, 100), an('a bis', 27, 300, 100), an('de', 33, 300, 100, 'de')]), 'a');
egal('peu d’annonces : on complète, sans les vendeurs inconnus', noms([an('a', 90, 300, 100), an('neuf', 80), an('petit', 95, 15, 100)]), 'a petit');
egal('que des inconnus', noms([an('neuf', 80), an('neuf 2', 85, 3, 100)]), 'neuf neuf 2');
egal('un vendeur une seule fois', noms([an('a', 90, 300, 100), an('a2', 91, 300, 100, 'it', 'a'), an('b', 99, 300, 100)]), 'a b');
egal('petit écran', noms([an('a', 90, 300, 100), an('b', 91, 300, 100), an('fr', 99, 300, 100, 'fr')], 2), 'a fr');
egal('vendeurs écartés', [[{ n: 6, pc: 75 }, 100], [{ n: 300, pc: 94 }, 100], [null, 60], [{ n: 5, pc: 100 }, 60], [null, 80], [{ n: 300, pc: 100 }, 60]].map(([av, p]) => T.louche(av, p, 100)), [true, true, true, true, false, false]);
// Le port qu'eBay ne donne pas : celui des autres vendeurs, du même pays ou d'un autre, pour la même taille de boîte
egal('port estimé', [['Delta Reign Booster', 'FR'], ['Delta Reign Booster', 'DE'], ['Delta Reign Booster Bundle', 'IT'], ['Delta Reign Booster Box', 'FR'], ['Delta Reign Booster Box', null]].map(([n, p]) => T.portEstime(produit(n), p, 'FR')), [3, 11, 15, 5, 17]);
// « Règne Delta » dans un titre traduit pour eBay.fr : la langue de la boîte n'est sûre que si le vendeur la parle
egal('langue et pays du vendeur', [['Display Règne Delta', 'FR'], ['Display Règne Delta', 'BE'], ['Display Règne Delta', 'LT'], ['Display Règne Delta FR', 'LT'], ['Display Règne Delta', undefined]].map(([t, p]) => T.lire(t, display, base, p).langue), ['fr', 'fr', null, 'fr', 'fr']);
// Ni langue ni nom local : la boîte anglaise là où il n'y a pas d'autre édition, ou sous son nom anglais ; la française en France ; ailleurs, on ne sait pas
egal('langue que le titre ne dit pas', [['Pokemon Delta Reign Booster Box', 'GB'], ['Pokemon Delta Reign Booster Box', 'NL'], ['Pokemon Delta Reign Booster Box', 'DE'], ['Pokemon Delta Reign Booster Box', 'FR'], ['Display Pokémon ME06 36 boosters', 'FR'], ['Display Pokémon ME06 36 boosters', 'DE'], ['Pokemon Delta Reign Booster Box', 'IT'], ['Pokemon Delta Reign Booster Box', 'ES'], ['Display Pokémon ME06', undefined]]
  .map(([t, p]) => T.lire(t, display, base, p).langue), ['en', 'en', 'en', 'en', 'fr', null, null, null, null]);
egal('langue : drapeau, puis titre en majuscules', [['Pokemon Delta Reign Booster Box 🇫🇷', 'IT'], ['Pokemon Delta Reign Booster Box 🇬🇧', 'IT'], ['DISPLAY DE 36 BOOSTERS DELTA REIGN', 'IT'], ['DISPLAY POKEMON DELTA REIGN DE NEU', 'IT'], ['DISPLAY POKEMON DELTA REIGN DE', 'IT']].map(([t, p]) => T.lire(t, display, base, p).langue), ['fr', 'en', null, 'de', 'de']);
egal('limites pour eBay.fr', T.bornes(display, 164, 1), '82-507'); egal('limites sans cote', T.bornes(display, 0, 1), '');

// 2) La recherche : dans la langue du site, jamais plus de 100 caractères
egal('eBay.fr', T.requete(produit('Prismatic Evolutions Elite Trainer Box'), 'fr'), '(Prismatic Evolutions, Évolutions Prismatiques) (ETB, Elite Trainer, Dresseur)');
egal('eBay.de', T.requete(produit('Prismatic Evolutions Elite Trainer Box'), 'de'), '(Prismatic Evolutions, Prismatische Entwicklungen) (ETB, Elite Trainer, Top-Trainer)');
egal('eBay.com', T.requete(produit('151 Booster Bundle'), 'com'), 'Pokemon 151 Bundle');
egal('le volume et le code du set', T.requete(parmi([['CBB4C: Gem Pack Vol. 4 Booster Box', 27, JP]]), 'de'), 'Pokemon (Gem, CBB4C) (Display, Booster Box) (4, V4, Vol4, CBB4C) (Chinese, Chinesisch, CHN, CBB4C)');
egal('le nom du set chinois ou son code', T.requete(parmi([['CSV8C: Brilliant Fantasy Jumbo Booster Box', 37, JP]]), 'fr'), 'Pokemon (Brilliant Fantasy, CSV8C) Jumbo (Display, Booster Box) (Chinese, Chinois, CHN, CSV8C)');
egal('au pluriel et au singulier', T.requete(parmi([['151C: Collect 151 Surprises Booster Box', 38, JP]]), 'fr'), 'Pokemon 151 (Surprises, Surprise) (Display, Booster Box) (Chinese, Chinois, CHN, 151C)');
// Le catalogue dit quels produits ne se vendent qu'en Asie, même sans « Japanese » dans leur nom (outils/scelles_asie.py, 9e colonne)
egal('produits asiatiques', JSON.parse(lireFichier('data/sealed.json')).items.filter(i => [681796, 550466, 606736, 903955, 798930, 271878].includes(i[0])).map(i => [i[1], i[8] || 0]).sort(),
  [['Awakening Legends Booster', 1], ['Dark Order Booster Box', 1], ['Delta Reign Elite Trainer Box', 0], ['HeartGold & SoulSilver Booster', 0], ['Prismatic Evolutions Elite Trainer Box', 0], ['VSTAR Universe Booster Box', 1]]);
const rayon = new Set(Object.values(JSON.parse(lireFichier('boutique3d/rayons.json')).r).flat());
for (const [id, nom, , added] of JSON.parse(lireFichier('data/sealed.json')).items) if (rayon.has(id)) for (const s of ['fr', 'de', 'it', 'es', 'co.uk']) { const q = T.requete(produit(nom, added), s); if (!(q.length > 5 && q.length <= 100 && (q.match(/\(/g) || []).length === (q.match(/\)/g) || []).length)) egal(`recherche ${nom} ${s}`, q, '100 caractères au plus, parenthèses fermées'); }

// 3) Le serveur : livraison vers le pays, limites de prix, annonces à choix écartées, pays voisins laissés de côté quand la journée est chargée, enchères
const appels = [], garde = new Map(), compteurs = new Map();
const R2 = { get: async k => (compteurs.has(k) ? { etag: '1', text: async () => String(compteurs.get(k)) } : null), put: async (k, v) => { compteurs.set(k, v); return {}; } };
globalThis.caches = { default: { match: async r => garde.get(r.url) && new Response(garde.get(r.url)), put: async (r, rep) => { garde.set(r.url, await rep.text()); } } };
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes('/identity/')) return new Response(JSON.stringify({ access_token: 'x', expires_in: 7200 }));
  if (u.includes('item_summary/search')) {
    appels.push({ u: new URL(u), h: o.headers });
    if (o.headers['X-EBAY-C-MARKETPLACE-ID'] === 'EBAY_AT' && u.includes('itemLocation')) return new Response('{"errors":[{"errorId":12517}]}', { status: 400 }); // un site qui ne connaît pas ce filtre
    if (u.includes('AUCTION')) return new Response(JSON.stringify({ total: 4, itemSummaries: [
      { title: 'finie', currentBidPrice: { value: '1.00', currency: 'EUR' }, itemEndDate: dans(-5), itemWebUrl: 'https://www.ebay.fr/itm/10' }, { title: 'sans date', currentBidPrice: { value: '1.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/11' },
      { title: 'ETB C', currentBidPrice: { value: '31.50', currency: 'EUR' }, price: { value: '90.00', currency: 'EUR' }, buyingOptions: ['AUCTION', 'FIXED_PRICE'], bidCount: 4, itemEndDate: dans(30), itemWebUrl: 'https://www.ebay.fr/itm/12?x=y', itemLocation: { country: 'BE' }, seller: { username: 'c', feedbackPercentage: '100', feedbackScore: 60 }, image: { imageUrl: 'https://i.ebayimg.com/c.jpg' } },
      { title: 'ETB D', price: { value: '5.00', currency: 'EUR' }, buyingOptions: ['AUCTION'], itemEndDate: dans(90), itemWebUrl: 'https://www.ebay.fr/itm/13' }] }));
    return new Response(JSON.stringify({ total: 3, itemSummaries: [
      { itemId: 'v1|1|0', legacyItemId: '1', title: 'ETB A', price: { value: '100.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/1?x=y', shippingOptions: [{ shippingCost: { value: '9.90', currency: 'EUR' } }, { shippingCost: { value: '4.90', currency: 'EUR' } }],
        itemLocation: { country: 'FR' }, seller: { username: 'a', feedbackPercentage: '99.8', feedbackScore: 120, sellerAccountType: 'BUSINESS' }, image: { imageUrl: 'https://i.ebayimg.com/a.jpg' } },
      { itemId: 'v1|2|0', title: 'ETB B', price: { value: '90.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/2' },
      { itemId: 'v1|3|0', title: 'ETB au choix', price: { value: '10.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.fr/itm/3', itemGroupType: 'SELLER_DEFINED_VARIATIONS' }] }));
  }
  throw new Error('réseau interdit pendant l’essai : ' + u);
};
const attente = [], dans = min => new Date(Date.now() + min * 60000).toISOString();
const demander = async qs => { const url = new URL('https://callitcards.com/api/ebay/scelle?' + qs); const r = await routeEbay(new Request(url), { EBAY_CLIENT_ID: 'a', EBAY_CLIENT_SECRET: 'b', R2 }, url, { waitUntil: p => attente.push(p) }, async () => false); return [r.status, await r.json()]; };
let [st, d] = await demander('p=FR&m=fr&q=' + encodeURIComponent('(ETB, Dresseur) Prismatiques') + '&b=70-440&m=de&q=Prismatische+Top-Trainer&b=70-440');
egal('réponse', [st, d.pays, d.sites.map(s => s.site)], [200, 'FR', ['fr', 'de']]);
egal('annonce', d.sites[0].annonces, [{ id: '1', t: 'ETB A', p: 100, d: 'EUR', l: 4.9, pays: 'FR', v: 'a', av: d.sites[0].annonces[0].av, pro: 1, u: 'https://www.ebay.fr/itm/1', im: 'https://i.ebayimg.com/a.jpg' }, { id: 'v1|2|0', t: 'ETB B', p: 90, d: 'EUR', l: null, pays: null, v: null, av: null, u: 'https://www.ebay.fr/itm/2' }]);
egal('avis du vendeur', [d.sites[0].annonces[0].av.pc, d.sites[0].annonces[0].av.n], [99.8, 120]);
egal('filtre', appels[0].u.searchParams.get('filter'), 'buyingOptions:{FIXED_PRICE},conditionIds:{1000},deliveryCountry:FR,price:[70..440],priceCurrency:EUR,itemLocationRegion:EUROPEAN_UNION');
egal('adresse de livraison', decodeURIComponent(appels[0].h['X-EBAY-C-ENDUSERCTX']), 'contextualLocation=country=FR,zip=75001');
egal('site', appels.map(a => a.h['X-EBAY-C-MARKETPLACE-ID']), ['EBAY_FR', 'EBAY_DE']);
[st, d] = await demander('p=GB&m=co.uk&q=Prismatic+Evolutions&b=bizarre'); egal('limites illisibles', [st, appels.at(-1).u.searchParams.get('filter')], [200, 'buyingOptions:{FIXED_PRICE},conditionIds:{1000},deliveryCountry:GB,itemLocationCountry:GB']);
const TROIS = 'p=IT&m=it&q=Evoluzioni&m=de&q=Entwicklungen&m=fr&q=Evolutions', TOTAL = 'limites/' + new Date().toISOString().slice(0, 10) + '/ebay/total';
await Promise.all(attente); egal('appels comptés', compteurs.get(TOTAL), '3');
compteurs.set(TOTAL, 2600); [st, d] = await demander(TROIS); egal('journée chargée : le site de l’acheteur seulement', [st, d.sites.map(s => s.site)], [200, ['it']]);
compteurs.set(TOTAL, 100); let avant = appels.length; [st, d] = await demander(TROIS); egal('journée calme : les pays voisins aussi, sans relire ce qui est gardé', [d.sites.map(s => s.site), appels.length - avant], [['it', 'de', 'fr'], 2]);
await Promise.all(attente); compteurs.set(TOTAL, 2600); avant = appels.length; [st, d] = await demander(TROIS); egal('journée chargée : les pays déjà gardés servent quand même', [d.sites.map(s => s.site), appels.length - avant], [['it', 'de', 'fr'], 0]); compteurs.set(TOTAL, 100);
// Une connexion qui a fini sa part du jour : plus de recherche, sauf les cinq boîtes à figurine, sans autre photo que celle de l'annonce
const FIGS = ['Dream Painting Collection 151 Figure Set', 'Dream Painting Collection Water Figure Set', 'Dream Painting Collection Eevee & Friends', 'Dream Painting Collection Pikachu Figure Set', '30th Celebration Charizard Collector’s Figure Box'].map(name => T.requete(T.exigences({ name, added: '2026-08-01', asia: 1 }, T.extensionDe(name, base), base), 'fr'));
await Promise.all(attente); const cleMoi = [...compteurs.keys()].find(k => k.includes('/ebay/') && k !== TOTAL), partMoi = compteurs.get(cleMoi); compteurs.set(cleMoi, 600);
egal('part finie : refusé', (await demander('p=FR&m=fr&q=Autre+recherche'))[0], 429);
for (const q of FIGS) egal(`part finie : « ${q} » passe`, (await demander('p=FR&m=fr&q=' + encodeURIComponent(q) + '&de=CN'))[0], 200);
await Promise.all(attente); compteurs.set(TOTAL, 4800); egal('journée finie : refusé aussi', (await demander('p=FR&m=fr&b=1-2&q=' + encodeURIComponent(FIGS[0])))[0], 429); compteurs.set(TOTAL, 100); compteurs.set(cleMoi, partMoi);
avant = appels.length; [st, d] = await demander('p=AT&m=at&q=Prismatische'); egal('filtre du lieu refusé par eBay : redemandé sans lui', [st, d.sites.length, appels.slice(avant).map(a => a.u.searchParams.get('filter').includes('itemLocation'))], [200, 1, [true, false]]);
avant = appels.length; await demander('p=AT&m=at&q=Karmesin'); egal('puis plus jamais demandé sur ce site', appels.slice(avant).map(a => a.u.searchParams.get('filter').includes('itemLocation')), [false]);
// Les enchères, seulement quand la fiche d'un scellé les demande (e=1), sur l'eBay de l'acheteur
egal('sans e=1 : pas d’enchères', 'encheres' in d, false);
avant = appels.length; [st, d] = await demander('p=FR&m=fr&q=Karmesin&b=70-440&m=de&q=Karmesin&e=1'); const demandees = appels.slice(avant), aux = demandees.filter(a => a.u.searchParams.get('filter').includes('AUCTION'));
egal('enchères : une seule demande de plus', [st, d.sites.map(s => s.site), demandees.length, aux.length], [200, ['fr', 'de'], 3, 1]);
egal('enchères : la recherche', [aux[0].h['X-EBAY-C-MARKETPLACE-ID'], aux[0].u.searchParams.get('sort'), aux[0].u.searchParams.get('filter')], ['EBAY_FR', 'endingSoonest', 'buyingOptions:{AUCTION},conditionIds:{1000},deliveryCountry:FR,itemLocationRegion:EUROPEAN_UNION']);
egal('enchères : celles qui sont ouvertes', d.encheres.map(({ fin, vendeur, ...e }) => ({ ...e, avis: vendeur && [vendeur.pc, vendeur.n] })), [{ titre: 'ETB C', prix: 31.5, devise: 'EUR', encheres: 4, direct: 90, url: 'https://www.ebay.fr/itm/12', image: 'https://i.ebayimg.com/c.jpg', pays: 'BE', avis: [100, 60] },
  { titre: 'ETB D', prix: 5, devise: 'EUR', encheres: 0, direct: null, url: 'https://www.ebay.fr/itm/13', image: null, pays: null, avis: null }]);
await Promise.all(attente); avant = appels.length; [st, d] = await demander('p=FR&m=fr&q=Karmesin&b=70-440&m=de&q=Karmesin&e=1'); egal('enchères : gardées comme le reste', [d.encheres.length, appels.length - avant], [2, 0]);
await Promise.all(attente); avant = appels.length; [st, d] = await demander('p=FR&m=fr&q=GemPackChine&b=20-90&m=de&q=GemPackChine&b=20-90&de=CN');
egal('vendeurs de Chine : à part, sur le premier eBay', [d.sites.map(s => s.site + (s.de || '')), appels.length - avant, appels.slice(avant).filter(a => a.u.searchParams.get('filter').includes('itemLocationCountry:CN')).length], [['fr', 'frCN', 'de'], 3, 1]);
egal('un autre pays demandé : rien de plus', (await demander('p=FR&m=fr&q=GemPackChine&b=20-90&de=RU'))[1].sites.length, 1);
egal('pays manquant', (await demander('m=fr&q=Prismatic'))[0], 400); egal('recherche manquante', (await demander('p=FR&m=fr&q='))[0], 400); egal('site inconnu', (await demander('p=FR&m=xx&q=Prismatic'))[0], 400);

// 4) Ce qui est écrit : « à partir de » dans la langue de l'utilisateur, puis l'anglais (le japonais pour un produit asiatique), le même prix sous la photo,
//    dans les langues et dans les annonces ; une ligne par langue dans la Boutique 3D (demandé par Jérémie le 24/12/2026)
const SCELLES = JSON.parse(lireFichier('data/sealed.json')), NOMS = { fr: 'Français', en: 'Anglais', it: 'Italien', es: 'Espagnol', de: 'Allemand', pt: 'Portugais', ja: 'Japonais', ko: 'Coréen', 'zh-tw': 'Chinois traditionnel', 'zh-cn': 'Chinois simplifié' };
const articles = SCELLES.items.map(([id, name, , added, low, trend, , , jp]) => ({ id, name, added, low, trend, asia: !!jp })), parId = new Map(articles.map(x => [x.id, x]));
const EU = ['fr', 'en', 'it', 'es', 'de', 'pt'], bon = { pc: 100, n: 900 };
let reponse = null, page = {}, chargee = false, lus = [];
// Le serveur : les sites demandés, ou seulement le premier quand la journée est chargée
const service = async u => { const m = new URL('https://x' + u).searchParams.getAll('m').slice(0, chargee ? 1 : 9); lus.push(m.join('+')); return { ok: !!reponse, json: async () => ({ sites: m.map(site => (reponse.sites || []).find(s => s.site === site) || { site, annonces: [] }).concat(new URL('https://x' + u).searchParams.get('de') ? (reponse.sites || []).filter(s => s.de).map(s => ({ ...s, site: m[0] })) : []) }) }; };
const appli = vm.createContext({
  console, URLSearchParams, setTimeout, performance, innerHeight: 844, DB, CARDS: DB.cards, SEALED: { items: articles, byId: parId }, S: {}, UI: 'fr', LOCALE: 'fr-FR', SHARE_API: '', LANG: Object.fromEntries(Object.entries(NOMS).map(([l, name]) => [l, { name }])),
  COUNTRY: { FR: { ebay: 'fr' }, IT: { ebay: 'it' }, DE: { ebay: 'de' } }, CM_LANG: {}, EBAY_WORD: {}, rate: () => 1, userCur: () => 'EUR', money: v => v + ' €', eur: v => (v == null ? '—' : Math.ceil(v) + ' €'), prixAff: v => Math.ceil(v), toUser: v => v, enEur: v => v,
  sCote: x => x.trend || null, sPrice: x => x.trend || x.low, sealSet: () => null, sealNom: x => x.name, esc: s => String(s), tr: s => s, F: (s, ...v) => s.replace(/\{(\d)\}/g, (m, i) => v[i]), langNames: l => l.map(c => NOMS[c].toLowerCase()), linkTag: () => '',
  ebayHome: () => 'https://www.ebay.fr', ebayLink: url => ({ url, partner: true }), ebayEncheres: () => '', ebayCompte() {}, parseHash: () => ({ parts: [] }), render() {}, fetch: service, document: { querySelector: s => page[s] || null },
});
appli.window = appli; vm.runInContext(lireFichier('ou-acheter.js'), appli, { filename: 'ou-acheter.js (appli)' });
const mots = h => h.replace(/<\/(b|small|span|p|div)>/g, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(), blocs = (h, re) => [...h.matchAll(re)].map(m => mots(m[0]));
let numero = 0; const ann = (t, p, plus) => ({ id: String(++numero), t, p, d: 'EUR', l: 0, pays: 'FR', v: 'v' + numero, av: bon, u: 'https://www.ebay.fr/itm/' + numero, ...plus });
// La fiche d'un scellé puis la boutique, comme app/scelles.js et boutique-3d.js les demandent ; un pays de plus à chaque fois : rien ne vient de la lecture d'avant
async function ecrans(id, langue, sites, langs = EU, pays = 'FR') {
  const x = { ...parId.get(id), id: id + 1e7 * ++numero }; parId.set(x.id, x); reponse = sites && { sites }; Object.assign(appli.S, { country: pays, nameLang: langue });
  const cases = langs.map(l => ({ dataset: { v: l }, lastChild: { textContent: '' }, classList: { toggle() {} }, setAttribute() {} })), lignes = { innerHTML: '' }, d = { outerHTML: '' }, r = { innerHTML: '', removeAttribute() {} };
  const z = { attente: true, children: cases, querySelector: () => null, hasAttribute() { return this.attente; }, removeAttribute() { this.attente = false; }, append(...c) { this.children = c; } };
  page = { '.oa-depart': d, '.oa-fiche': { dataset: { pid: x.id, lang: langs[0] }, style: {}, isConnected: true, querySelectorAll: () => cases, querySelector: s => ({ '[aria-busy]': /aria-busy/.test(lignes.innerHTML) || z.attente ? {} : null, '.oa-lignes': lignes, '.oa-lgs': z })[s] } };
  lus = []; await appli.CallItOuAcheter.fiche(); await appli.CallItOuAcheter.remplir({ isConnected: true, querySelector: () => r }, x);
  const ligne = /<a class="oa-l"[^]*?<\/a>/g, lire = () => ({ photo: mots(d.outerHTML), langues: z.children.map(c => c.dataset.v + ' ' + c.lastChild.textContent), rien: mots((/<p class="oa-rien">.*?<\/p>/.exec(lignes.innerHTML) || [''])[0]), lignes: blocs(lignes.innerHTML, ligne), boutique: blocs(r.innerHTML, ligne) });
  return { ...lire(), toucher: async l => { lus = []; appli.CallItOuAcheter.langue(l); const pendant = d.outerHTML.includes('aria-busy'); await new Promise(f => setTimeout(f, 20)); return { ...lire(), pendant }; } };
}
const PRISMA = articles.find(x => x.name === 'Prismatic Evolutions Elite Trainer Box').id, cote = parId.get(PRISMA).trend, p = part => Math.round(cote * part);
const sites = [{ site: 'fr', annonces: [ann('Pokémon ETB Évolutions Prismatiques EV8.5 scellé FR', p(1.2)), ann('Coffret Dresseur d’Élite Évolutions Prismatiques', p(1.1), { l: p(.2) }), ann('Prismatic Evolutions Elite Trainer Box SV08.5 English sealed', p(1))] },
  { site: 'it', annonces: [ann('Pokemon Set Allenatore Fuoriclasse Evoluzioni Prismatiche ITA sigillato', p(.8), { pays: 'IT', l: null })] }, { site: 'de', annonces: [ann('Pokemon Top-Trainer-Box Prismatische Entwicklungen Deutsch OVP', p(.9), { pays: 'DE', l: 12 })] }];
let e = await ecrans(PRISMA, 'fr', sites);
egal('sous la photo : ma langue', e.photo, `À partir de ${p(1.1)} € eBay`);
egal('les langues : la mienne, l’anglais, puis celles qui ont un prix', e.langues, [`fr dès ${p(1.1)} €`, `en dès ${p(1)} €`, `it dès ${p(.8)} €`, `de dès ${p(.9)} €`, 'es —', 'pt —']);
egal('les annonces : seulement ma langue, le prix écrit le plus bas d’abord', e.lignes, [`eBay ★ 100 % ${p(1.1)} € + ${p(.2)} € de port Lien partenaire`, `eBay ★ 100 % ${p(1.2)} € port offert Lien partenaire`, 'Cardmarket Voir les offres Lien sans commission']);
egal('dans la boutique : une ligne par langue', e.boutique.map(l => l.replace(/ (port offert|\+).*/, '')), [`Français eBay, ★ 100 % dès ${p(1.1)} €`, `Anglais eBay, ★ 100 % dès ${p(1)} €`, `Italien eBay.it, ★ 100 % dès ${p(.8)} €`, `Toutes langues Cardmarket dès ${Math.ceil(parId.get(PRISMA).low)} €`]);
e = await ecrans(PRISMA, 'it', sites, ['it', 'en', 'fr', 'es', 'de', 'pt'], 'IT');
egal('un Italien', [e.photo, e.langues[0], e.lignes[0]], [`À partir de ${p(.8)} € eBay`, `it dès ${p(.8)} €`, `eBay ★ 100 % ${p(.8)} € + port Lien partenaire`]);
e = await ecrans(PRISMA, 'pt', sites, ['pt', 'en', 'fr', 'it', 'es', 'de']);
egal('rien dans ma langue : l’anglais, et c’est écrit', [e.photo, e.langues[0], e.rien, e.lignes[0]], [`À partir de ${p(1)} € en anglais`, 'pt —', 'Aucune annonce en portugais pour l’instant.', `eBay Anglais, ★ 100 % ${p(1)} € port offert Lien partenaire`]);
e = await ecrans(PRISMA, 'fr', null); egal('eBay ne répond pas : pas de « — » partout', [e.photo, e.langues[0], e.lignes[0]], [`À partir de ${Math.ceil(parId.get(PRISMA).low)} € Cardmarket`, 'fr ', 'eBay Voir les annonces Lien partenaire']);
// Journée chargée : le serveur ne lit que l'eBay de l'utilisateur. « — » voudrait dire « il n'y en a pas » : c'est « Voir », et l'eBay de cette langue est lu quand on la touche
chargee = true; e = await ecrans(PRISMA, 'fr', sites); egal('journée chargée', e.langues, [`fr dès ${p(1.1)} €`, `en dès ${p(1)} €`, 'it Voir', 'es Voir', 'de Voir', 'pt —']);
let t = await e.toucher('de'); egal('journée chargée : l’allemand touché', [t.pendant, lus, t.photo, t.langues, t.lignes[0]], [true, ['de'], `À partir de ${p(.9)} € eBay.de`, [`fr dès ${p(1.1)} €`, `en dès ${p(1)} €`, 'it Voir', 'es Voir', `de dès ${p(.9)} €`, 'pt —'], `eBay.de ★ 100 % ${p(.9)} € + 12 € de port Lien partenaire`]);
t = await e.toucher('es'); egal('journée chargée : rien en espagnol, l’anglais', [t.langues[3], t.rien, t.photo], ['es —', 'Aucune annonce en espagnol pour l’instant.', `À partir de ${p(1)} € en anglais`]);
t = await e.toucher('de'); egal('déjà lu : tout de suite, sans rien redemander', [t.pendant, lus, t.photo], [false, [], `À partir de ${p(.9)} € eBay.de`]);
egal('celles qui ont un prix avant celles à chercher', (await ecrans(PRISMA, 'fr', [{ site: 'fr', annonces: [ann('Pokemon Top-Trainer-Box Prismatische Entwicklungen Deutsch OVP', p(1))] }])).langues, ['fr —', `de dès ${p(1)} €`, 'it Voir', 'es Voir', 'en —', 'pt —']);
e = await ecrans(PRISMA, 'fr', sites, EU, 'IT'); egal('journée chargée, un Français en Italie : l’eBay de sa langue aussi', [e.photo, e.langues.slice(0, 3)], [`À partir de ${p(1.1)} € eBay.fr`, [`fr dès ${p(1.1)} €`, `en dès ${p(1)} €`, `it dès ${p(.8)} €`]]); chargee = false;
parId.get(PRISMA).low = Math.round(cote * .3); e = await ecrans(PRISMA, 'fr', []); egal('offre trop basse pour être la même boîte : pas de prix', [e.photo, e.langues[0]], ['À partir de — aucun prix sûr', 'fr —']);
const HEROS = articles.find(x => x.name === 'Eevee Heroes Booster Box').id, h = part => Math.round(parId.get(HEROS).trend * part);
e = await ecrans(HEROS, 'fr', [{ site: 'fr', annonces: [ann('Pokemon Eevee Heroes Booster Box Korean sealed', h(.7)), ann('Display Pokémon Eevee Heroes s6a japonais scellé', h(1))] }], ['ja', 'ko', 'zh-tw', 'zh-cn']);
egal('produit asiatique : le japonais', [e.photo, e.langues.slice(0, 2), e.boutique[0].replace(/ port.*/, '')], [`À partir de ${h(1)} € eBay`, [`ja dès ${h(1)} €`, `ko dès ${h(.7)} €`], `Japonais eBay, ★ 100 % dès ${h(1)} €`]);
const GEM = articles.find(x => x.name === 'CBB4C: Gem Pack Vol. 4 Booster Box').id, g = part => Math.round(parId.get(GEM).trend * part), vendue = ann('Paquet de pierres précieuses Pokémon Vol. 4 chinois', g(1), { pays: 'DE' });
e = await ecrans(GEM, 'fr', [{ site: 'fr', annonces: [vendue] }, { site: 'de', annonces: [{ ...vendue, t: 'Pokemon Gem Pack Vol. 4 Display Chinesisch OVP' }, ann('Pokemon Gem Pack Vol. 7 Display Chinesisch OVP', g(.9), { pays: 'DE' })] }], ['zh-cn']);
egal('titre mal traduit par eBay : celui d’origine est lu', [e.photo, e.lignes.length], [`À partir de ${g(1)} € eBay.de`, 2]);

// 5) Dans la recherche de scellés : une annonce par produit, jamais celle d'un vendeur presque sans avis, et un seul eBay lu
appli.document.querySelectorAll = () => []; appli.clearTimeout = clearTimeout; appli.sealPic = () => '<i>';
// La langue d'un produit asiatique : les vraies règles de app/scelles.js
vm.runInContext(['SEAL_CHINE', 'sealedLangDite', 'origineScelle'].map(n => lireFichier('app/scelles.js').match(new RegExp(`^const ${n} = .*$`, 'm'))[0].replace('const', 'var')).join('\n'), appli);
const rang = noms => noms.map(name => { const x = { ...articles.find(y => y.name === name), id: 9e8 + ++numero, catFr: /Case/.test(name) ? 'Displays' : /Booster Box$/.test(name) ? 'Displays' : 'Boosters' }; parId.set(x.id, x); return x; });
async function recherche(l, sites) {
  reponse = sites && { sites }; lus = []; Object.assign(appli.S, { country: 'FR', nameLang: 'fr' });
  const avant = appli.CallItOuAcheter.enRecherche(l), cases = [...avant.matchAll(/data-pid="(\d+)" aria-busy/g)].map(m => ({ dataset: { pid: m[1] }, outerHTML: '' }));
  page = { '.oa-v[aria-busy]': cases[0] }; for (const c of cases) page[`.oa-v[aria-busy][data-pid="${c.dataset.pid}"]`] = c;
  appli.document.querySelectorAll = () => cases; appli.CallItOuAcheter.recherche(); await new Promise(f => setTimeout(f, 750));
  return { attendues: cases.length, vues: cases.map(c => c.outerHTML.replace(/<\/(b|span)>/g, ' ').replace(/<[^>]*>/g, '').replace(/ +/g, ' ').trim()), html: cases.map(c => c.outerHTML), lus, apres: appli.CallItOuAcheter.enRecherche(l) };
}
const GEMS = rang(['CBB4C: Gem Pack Vol. 4 Booster', 'CBB4C: Gem Pack Vol. 4 Booster Box']);
let rq = await recherche(GEMS, [{ site: 'fr', annonces: [ann('Pokemon Gem Pack Vol. 4 Booster Box Simplified Chinese', g(.8), { av: { pc: 100, n: 3 } }), ann('Pokemon Gem Pack Vol 4 CBB4C Booster Box chinois', g(1), { pays: 'DE', l: 5, im: 'https://i.ebayimg.com/a.jpg' })] }]);
egal('recherche : la boîte d’abord, le vendeur bien noté', [rq.attendues, rq.vues[0]], [2, `CBB4C\u00a0: Gem Pack Vol. 4 Booster Box ${g(1)} € + 5 € de port Chinois · ★ 100 % Allemagne`]);
egal('recherche : l’annonce et sa photo', [/href="https:\/\/www\.ebay\.fr\/itm\/\d+" target="_blank" rel="noopener sponsored"/.test(rq.html[0]), rq.html[0].includes('src="https://i.ebayimg.com/a.jpg"')], [true, true]);
egal('recherche : rien de sûr, la fiche', [rq.vues[1], rq.html[1].includes('href="#/scelle/')], ['CBB4C\u00a0: Gem Pack Vol. 4 Booster Voir les prix pas d’annonce sûre', true]);
egal('recherche : un seul eBay par produit, gardé ensuite', [rq.lus, rq.apres.includes('aria-busy')], [['fr', 'fr'], false]);
// Toutes les langues mêlées : une boîte de chaque langue d'abord, le français et l'anglais en tête
const MELEES = rang(['151C: Collect 151 Surprises Jumbo Booster Box', 'CBB4C: Gem Pack Vol. 4 Booster Box', 'Eevee Heroes Booster Box', 'Evolving Skies Booster Box']);
rq = await recherche(MELEES, null); egal('recherche : une boîte de chaque langue', rq.vues.map(v => (v.match(/Evolving|Eevee|CBB4C|151C|Gem Pack|Collect/) || [v])[0]).slice(0, 1).concat(rq.vues.slice(1, 3).map(v => /Eevee/.test(v)).sort()), ['Evolving', false, true]);
// Depuis la Chine : seulement si c'est moins cher avec le port et la douane, jamais au-dessus de 150 €, ni une précommande
const boite = 'Pokemon Gem Pack Vol 4 CBB4C Booster Box Simplified Chinese Sealed', deChine = async (prixChine, plus = {}, de = 'CN') => (await recherche(rang(['CBB4C: Gem Pack Vol. 4 Booster Box']), [{ site: 'fr', annonces: [ann(boite, g(1.2), { pays: 'DE', l: 5 })] }, { site: 'chine', de, annonces: [ann(boite, prixChine, { pays: 'CN', l: 3, ...plus })] }])).vues[0].replace('CBB4C\u00a0: Gem Pack Vol. 4 Booster Box ', '');
const enEurope = `${g(1.2)} € + 5 € de port Chinois · ★ 100 % Allemagne`;
egal('de Chine : moins cher tout compris', await deChine(g(1.2) - 6), `${g(1.2) - 6} € + 3 € de port Chinois · ★ 100 % Chine, douane ≈ 5 €`);
egal('de Chine : moins cher, mais pas avec la douane', await deChine(g(1.2) - 2), enEurope);
egal('de Chine : une précommande', await deChine(g(1), { t: 'Pre-order ' + boite }), enEurope);
egal('de Chine : un vendeur presque sans avis', await deChine(g(1), { av: { pc: 100, n: 5 } }), enEurope);
egal('de Chine : au-dessus de 150 €, rien', (await recherche(rang(['151C: Collect 151 Surprises Jumbo Booster Box']), [{ site: 'fr', annonces: [] }, { site: 'chine', de: 'CN', annonces: [ann('Pokemon 151C Surprise Jumbo Booster Box Simplified Chinese Sealed', 155, { pays: 'CN' })] }])).vues[0].includes('pas d’annonce sûre'), true);
e = await ecrans(GEM, 'fr', [{ site: 'fr', annonces: [ann(boite, g(1.8), { pays: 'DE' })] }, { site: 'chine', de: 'CN', annonces: [1, 1.05, 1.1].map(k => ann(boite, g(k), { pays: 'CN' })) }], ['zh-cn']);
egal('fiche : deux vendeurs de Chine et un d’Europe', e.lignes.slice(0, 3).map(l => /Chine, douane ≈ 5 €/.test(l)), [true, true, false]);
rq = await recherche(rang(['CBB4C: Gem Pack Vol. 4 Booster Box']), null); egal('recherche : eBay ne répond pas', rq.vues, ['CBB4C\u00a0: Gem Pack Vol. 4 Booster Box Voir les prix eBay ne répond pas']);

// Rangés au bon endroit (outils/scelles_asie.py) : des langues proposées et des recherches en dépendent
const mal = (noms, asia) => articles.filter(x => noms.includes(x.name) && !!x.asia !== asia).map(x => x.name);
egal('en Asie', mal(['Radiant Energy Gift Box Water', 'VSTAR Universe Booster Box', 'Battle Theme Deck: Victini', 'Pokémon GO Enhanced Expansion Pack Booster Box', 'Quick Starter Gift Set', 'CBB4C: Gem Pack Vol. 4 Booster Box'], true), []);
egal('en Europe', mal(['Tempest Gift Box', 'Thunderstorm Gift Box', 'Starter Gift Box', 'EX Battle Stadium', 'EX Master Trainer Deck: Blaziken', "Trainer's Legendary Box: Lugia", 'Prismatic Evolutions Elite Trainer Box'], false), []);

console.log(ko ? `${ko} échec(s) sur ${n}` : `Où l'acheter : tout est bon (${n} vérifications)`);
process.exit(ko ? 1 : 0);
