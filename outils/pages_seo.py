"""Pages statiques pour le référencement (Google, Bing…).

L'appli CallIt! est une page unique en JavaScript : ses adresses (#/carte/…) ne sont pas lues par les moteurs
de recherche. Ce script fabrique, à partir de data/cards.json, de vraies pages HTML légères, en 5 langues :
  /<langue>/                         accueil (présentation de l'appli)
  /<langue>/set/                     liste des sets, puis une page par set
  /<langue>/<carte>/<set>/<n°>-<nom>.html   une page par carte (nom officiel dans cette langue uniquement)
  /<langue>/pokemon/                 une page par Pokémon (toutes ses cartes)
  /<langue>/<illustrateur>/          une page par illustrateur
et sitemap.xml (index) + sitemaps/<langue>-<n>.xml.

Les fiches des cartes ont la cote du jour où elles sont faites (chaque lundi), avec la date écrite à côté. Une page n'est réécrite que si son contenu change.
Usage : python3 outils/pages_seo.py   (lancé chaque lundi par .github/workflows/pages_seo.yml)
"""
import html, json, os, re, shutil, subprocess, sys, unicodedata, urllib.parse
from collections import Counter, defaultdict

SITE = 'https://callitcards.com'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ['fr', 'en', 'de', 'es', 'it']
# Textes de la page « Outil de centrage » (plus bas), lus ici car le pied de toutes les pages y mène
CTO = json.load(open(os.path.join(ROOT, 'outils/outil_centrage.json'), encoding='utf-8'))
SCO = json.load(open(os.path.join(ROOT, 'outils/outil_scan.json'), encoding='utf-8'))
LOCALE = {'fr': 'fr_FR', 'en': 'en_GB', 'de': 'de_DE', 'es': 'es_ES', 'it': 'it_IT'}

T = {
    'fr': dict(en_only='Pas de nom officiel en français pour cette carte : page en anglais', secret='(dont {sec} secrètes, numérotées après {base})', card='carte', ill='illustrateur', sets='Sets', set='Set', number='Numéro', rarity='Rareté', illustrator='Illustration', type='Type',
               released='Sortie', pokemon='Pokémon', pokemons='Pokémon', illustrators='Illustrateurs', names='Ses noms dans les autres langues',
               open='Voir la cote du jour et l\'ajouter à ma collection', openapp='Ouvrir CallIt!', prev='Précédente', next='Suivante',
               allcards='Toutes les cartes du set', cards='cartes', card1='carte', home='Accueil', recent='Sets récents', popular='Pokémon les plus collectionnés',
               allsets='Tous les sets', allpoke='Tous les Pokémon', allill='Tous les illustrateurs', series='Série',
               t_card='{name} {num} · {set} ({year}) | CallIt!',
               d_card='{name}, carte Pokémon n° {num} du set {set} ({year}){ill}. Rareté, noms dans les autres langues et cote du jour dans ta devise avec CallIt!',
               by=', illustrée par {0}',
               t_poke='Cartes {name} : les {n} cartes Pokémon et leur prix | CallIt!', d_poke='Les {n} cartes {name} : sets, numéros, années et illustrateurs.',
               t_ill='{name} : les {n} cartes Pokémon illustrées | CallIt!', d_ill='Les {n} cartes Pokémon illustrées par {name}, set par set.',
               t_sets='Liste des cartes Pokémon par set : top chase et prix | CallIt!', d_sets='Les {n} sets de cartes Pokémon, du plus récent au plus ancien : liste des cartes, top chase, prix des cartes et des scellés.',
               t_pokes='Cartes Pokémon par Pokémon | CallIt!', d_pokes='Trouve toutes les cartes de ton Pokémon préféré, set par set.',
               t_ills='Illustrateurs des cartes Pokémon | CallIt!', d_ills='Les illustrateurs des cartes Pokémon et toutes leurs cartes.',
               t_home='CallIt! (callitcards) · collection de cartes Pokémon, Magic, Yu-Gi-Oh! et One Piece, pensée pour l\'Europe',
               d_home='Recherche tes cartes dans toutes les langues, suis leur cote du jour dans ta devise et gère ta collection et ta liste d\'envies. Gratuit, sans installation.',
               h_home='Tes cartes, leur cote, ta collection.', pitch=['Recherche parmi plus de 40 000 cartes Pokémon, en français, anglais, allemand, espagnol, italien, japonais et plus.',
               'Cote du jour (guide de prix public Cardmarket), affichée dans la devise de ton pays.', 'Collection et liste d\'envies, synchronisées si tu crées un compte.',
               'Aussi pour Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam et Digimon.'],
               of='{0} cartes', of1='1 carte', t_ill1='{name} : 1 carte Pokémon illustrée | CallIt!', d_ill1='La carte Pokémon illustrée par {name}.', d_poke1='La carte {name} : set, numéro, année et illustrateur.', see='Voir', legal='Pokémon et les noms des Pokémon sont des marques de Nintendo, Creatures et GAME FREAK. CallIt! est un site indépendant, non affilié à The Pokémon Company, Nintendo ni Cardmarket. Images : TCGdex.',
               legal_short='Site indépendant, non affilié à The Pokémon Company ni à Nintendo. Images : TCGdex.', privacy='Confidentialité', unknown_ill='Illustrateur inconnu', other='Autres cartes de ce Pokémon'),
    'en': dict(en_only='', secret='(including {sec} secret cards, numbered after {base})', card='card', ill='illustrator', sets='Sets', set='Set', number='Number', rarity='Rarity', illustrator='Illustrator', type='Type',
               released='Released', pokemon='Pokémon', pokemons='Pokémon', illustrators='Illustrators', names='Its names in other languages',
               open='See today\'s price and add it to my collection', openapp='Open CallIt!', prev='Previous', next='Next',
               allcards='All cards in this set', cards='cards', card1='card', home='Home', recent='Recent sets', popular='Most collected Pokémon',
               allsets='All sets', allpoke='All Pokémon', allill='All illustrators', series='Series',
               t_card='{name} {num} · {set} ({year}) | CallIt!',
               d_card='{name}, Pokémon card no. {num} from the {set} set ({year}){ill}. Rarity, names in other languages and today\'s price in your currency with CallIt!',
               by=', illustrated by {0}',
               t_poke='{name} cards: all {n} Pokémon cards and prices | CallIt!', d_poke='All {n} {name} cards: sets, numbers, years and illustrators.',
               t_ill='{name}: all {n} illustrated Pokémon cards | CallIt!', d_ill='The {n} Pokémon cards illustrated by {name}, set by set.',
               t_sets='Pokémon card lists: chase cards and prices for each set | CallIt!', d_sets='All {n} Pokémon card sets, newest first: card list, chase cards, card and sealed prices.',
               t_pokes='Pokémon cards by Pokémon | CallIt!', d_pokes='Find every card of your favourite Pokémon, set by set.',
               t_ills='Pokémon card illustrators | CallIt!', d_ills='The illustrators of Pokémon cards and all their cards.',
               t_home='CallIt! (callitcards) · Pokémon, Magic, Yu-Gi-Oh! and One Piece card collection, made for Europe',
               d_home='Search your cards in every language, follow today\'s price in your currency, manage your collection and wishlist. Free, nothing to install.',
               h_home='Your cards, their price, your collection.', pitch=['Search more than 40,000 Pokémon cards in English, French, German, Spanish, Italian, Japanese and more.',
               'Today\'s price (Cardmarket public price guide), shown in your country\'s currency.', 'Collection and wishlist, synced if you create an account.',
               'Also for Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam and Digimon.'],
               of='{0} cards', of1='1 card', t_ill1='{name}: 1 illustrated Pokémon card | CallIt!', d_ill1='The Pokémon card illustrated by {name}.', d_poke1='The {name} card: set, number, year and illustrator.', see='See', legal='Pokémon and Pokémon character names are trademarks of Nintendo, Creatures and GAME FREAK. CallIt! is an independent website, not affiliated with The Pokémon Company, Nintendo or Cardmarket. Images: TCGdex.',
               legal_short='Independent website, not affiliated with The Pokémon Company or Nintendo. Images: TCGdex.', privacy='Privacy', unknown_ill='Unknown illustrator', other='Other cards of this Pokémon'),
    'de': dict(en_only='Kein offizieller deutscher Name für diese Karte: Seite auf Englisch', secret='(davon {sec} Secret-Karten, nummeriert nach {base})', card='karte', ill='illustrator', sets='Sets', set='Set', number='Nummer', rarity='Seltenheit', illustrator='Illustration', type='Typ',
               released='Erschienen', pokemon='Pokémon', pokemons='Pokémon', illustrators='Illustratoren', names='Ihre Namen in anderen Sprachen',
               open='Tagespreis ansehen und zu meiner Sammlung hinzufügen', openapp='CallIt! öffnen', prev='Vorherige', next='Nächste',
               allcards='Alle Karten des Sets', cards='Karten', card1='Karte', home='Start', recent='Neueste Sets', popular='Beliebteste Pokémon',
               allsets='Alle Sets', allpoke='Alle Pokémon', allill='Alle Illustratoren', series='Serie',
               t_card='{name} {num} · {set} ({year}) | CallIt!',
               d_card='{name}, Pokémon-Karte Nr. {num} aus dem Set {set} ({year}){ill}. Seltenheit, Namen in anderen Sprachen und Tagespreis in deiner Währung mit CallIt!',
               by=', illustriert von {0}',
               t_poke='{name}-Karten: alle {n} Pokémon-Karten und Preise | CallIt!', d_poke='Alle {n} Karten {name}: Sets, Nummern, Jahre und Illustratoren.',
               t_ill='{name}: alle {n} illustrierten Pokémon-Karten | CallIt!', d_ill='Die {n} von {name} illustrierten Pokémon-Karten, Set für Set.',
               t_sets='Pokémon-Kartenlisten: teuerste Karten und Preise je Set | CallIt!', d_sets='Alle {n} Pokémon-Kartensets, neueste zuerst: Kartenliste, teuerste Karten, Preise der Karten und der versiegelten Produkte.',
               t_pokes='Pokémon-Karten nach Pokémon | CallIt!', d_pokes='Finde alle Karten deines Lieblings-Pokémon, Set für Set.',
               t_ills='Illustratoren der Pokémon-Karten | CallIt!', d_ills='Die Illustratoren der Pokémon-Karten und alle ihre Karten.',
               t_home='CallIt! (callitcards) · Sammlung für Pokémon-, Magic-, Yu-Gi-Oh!- und One-Piece-Karten, gemacht für Europa',
               d_home='Suche deine Karten in allen Sprachen, verfolge den Tagespreis in deiner Währung, verwalte Sammlung und Wunschliste. Kostenlos, ohne Installation.',
               h_home='Deine Karten, ihr Preis, deine Sammlung.', pitch=['Suche unter mehr als 40.000 Pokémon-Karten, auf Deutsch, Englisch, Französisch, Spanisch, Italienisch, Japanisch und mehr.',
               'Tagespreis (öffentlicher Cardmarket-Preisführer), angezeigt in der Währung deines Landes.', 'Sammlung und Wunschliste, synchronisiert mit einem Konto.',
               'Auch für Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam und Digimon.'],
               of='{0} Karten', of1='1 Karte', t_ill1='{name}: 1 illustrierte Pokémon-Karte | CallIt!', d_ill1='Die von {name} illustrierte Pokémon-Karte.', d_poke1='Die Karte {name}: Set, Nummer, Jahr und Illustrator.', see='Ansehen', legal='Pokémon und die Namen der Pokémon sind Marken von Nintendo, Creatures und GAME FREAK. CallIt! ist eine unabhängige Website, nicht verbunden mit The Pokémon Company, Nintendo oder Cardmarket. Bilder: TCGdex.',
               legal_short='Unabhängige Website, nicht verbunden mit The Pokémon Company oder Nintendo. Bilder: TCGdex.', privacy='Datenschutz', unknown_ill='Unbekannter Illustrator', other='Weitere Karten dieses Pokémon'),
    'es': dict(en_only='Esta carta no tiene nombre oficial en español: página en inglés', secret='(de ellas {sec} secretas, numeradas después de {base})', card='carta', ill='ilustrador', sets='Sets', set='Set', number='Número', rarity='Rareza', illustrator='Ilustración', type='Tipo',
               released='Salida', pokemon='Pokémon', pokemons='Pokémon', illustrators='Ilustradores', names='Sus nombres en otros idiomas',
               open='Ver el precio de hoy y añadirla a mi colección', openapp='Abrir CallIt!', prev='Anterior', next='Siguiente',
               allcards='Todas las cartas del set', cards='cartas', card1='carta', home='Inicio', recent='Sets recientes', popular='Pokémon más coleccionados',
               allsets='Todos los sets', allpoke='Todos los Pokémon', allill='Todos los ilustradores', series='Serie',
               t_card='{name} {num} · {set} ({year}) | CallIt!',
               d_card='{name}, carta Pokémon n.º {num} del set {set} ({year}){ill}. Rareza, nombres en otros idiomas y precio de hoy en tu moneda con CallIt!',
               by=', ilustrada por {0}',
               t_poke='Cartas de {name}: las {n} cartas Pokémon y sus precios | CallIt!', d_poke='Las {n} cartas {name}: sets, números, años e ilustradores.',
               t_ill='{name}: las {n} cartas Pokémon ilustradas | CallIt!', d_ill='Las {n} cartas Pokémon ilustradas por {name}, set por set.',
               t_sets='Lista de cartas Pokémon por set: chase cards y precios | CallIt!', d_sets='Los {n} sets de cartas Pokémon, del más reciente al más antiguo: lista de cartas, chase cards, precios de las cartas y del producto sellado.',
               t_pokes='Cartas Pokémon por Pokémon | CallIt!', d_pokes='Encuentra todas las cartas de tu Pokémon favorito, set por set.',
               t_ills='Ilustradores de las cartas Pokémon | CallIt!', d_ills='Los ilustradores de las cartas Pokémon y todas sus cartas.',
               t_home='CallIt! (callitcards) · colección de cartas Pokémon, Magic, Yu-Gi-Oh! y One Piece, pensada para Europa',
               d_home='Busca tus cartas en todos los idiomas, sigue su precio de hoy en tu moneda y gestiona tu colección y tu lista de deseos. Gratis, sin instalación.',
               h_home='Tus cartas, su precio, tu colección.', pitch=['Busca entre más de 40 000 cartas Pokémon, en español, inglés, francés, alemán, italiano, japonés y más.',
               'Precio de hoy (guía pública de precios de Cardmarket), en la moneda de tu país.', 'Colección y lista de deseos, sincronizadas si creas una cuenta.',
               'También para Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam y Digimon.'],
               of='{0} cartas', of1='1 carta', t_ill1='{name}: 1 carta Pokémon ilustrada | CallIt!', d_ill1='La carta Pokémon ilustrada por {name}.', d_poke1='La carta {name}: set, número, año e ilustrador.', see='Ver', legal='Pokémon y los nombres de los Pokémon son marcas de Nintendo, Creatures y GAME FREAK. CallIt! es un sitio independiente, no afiliado a The Pokémon Company, Nintendo ni Cardmarket. Imágenes: TCGdex.',
               legal_short='Sitio independiente, no afiliado a The Pokémon Company ni a Nintendo. Imágenes: TCGdex.', privacy='Privacidad', unknown_ill='Ilustrador desconocido', other='Otras cartas de este Pokémon'),
    'it': dict(en_only='Nessun nome ufficiale in italiano per questa carta: pagina in inglese', secret='(di cui {sec} segrete, numerate dopo {base})', card='carta', ill='illustratore', sets='Set', set='Set', number='Numero', rarity='Rarità', illustrator='Illustrazione', type='Tipo',
               released='Uscita', pokemon='Pokémon', pokemons='Pokémon', illustrators='Illustratori', names='I suoi nomi nelle altre lingue',
               open='Vedi il prezzo di oggi e aggiungila alla mia collezione', openapp='Apri CallIt!', prev='Precedente', next='Successiva',
               allcards='Tutte le carte del set', cards='carte', card1='carta', home='Home', recent='Set recenti', popular='Pokémon più collezionati',
               allsets='Tutti i set', allpoke='Tutti i Pokémon', allill='Tutti gli illustratori', series='Serie',
               t_card='{name} {num} · {set} ({year}) | CallIt!',
               d_card='{name}, carta Pokémon n. {num} del set {set} ({year}){ill}. Rarità, nomi nelle altre lingue e prezzo di oggi nella tua valuta con CallIt!',
               by=', illustrata da {0}',
               t_poke='Carte {name}: tutte le {n} carte Pokémon e i prezzi | CallIt!', d_poke='Le {n} carte {name}: set, numeri, anni e illustratori.',
               t_ill='{name}: le {n} carte Pokémon illustrate | CallIt!', d_ill='Le {n} carte Pokémon illustrate da {name}, set per set.',
               t_sets='Lista carte Pokémon per set: le più costose e i prezzi | CallIt!', d_sets='I {n} set di carte Pokémon, dal più recente: lista carte, chase card, prezzi delle carte e dei prodotti sigillati.',
               t_pokes='Carte Pokémon per Pokémon | CallIt!', d_pokes='Trova tutte le carte del tuo Pokémon preferito, set per set.',
               t_ills='Illustratori delle carte Pokémon | CallIt!', d_ills='Gli illustratori delle carte Pokémon e tutte le loro carte.',
               t_home='CallIt! (callitcards) · collezione di carte Pokémon, Magic, Yu-Gi-Oh! e One Piece, pensata per l\'Europa',
               d_home='Cerca le tue carte in tutte le lingue, segui il loro prezzo di oggi nella tua valuta e gestisci collezione e lista dei desideri. Gratis, senza installazione.',
               h_home='Le tue carte, il loro prezzo, la tua collezione.', pitch=['Cerca tra più di 40.000 carte Pokémon, in italiano, inglese, francese, tedesco, spagnolo, giapponese e altro.',
               'Prezzo di oggi (guida prezzi pubblica di Cardmarket), nella valuta del tuo paese.', 'Collezione e lista dei desideri, sincronizzate se crei un account.',
               'Anche per Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam e Digimon.'],
               of='{0} carte', of1='1 carta', t_ill1='{name}: 1 carta Pokémon illustrata | CallIt!', d_ill1='La carta Pokémon illustrata da {name}.', d_poke1='La carta {name}: set, numero, anno e illustratore.', see='Vedi', legal='Pokémon e i nomi dei Pokémon sono marchi di Nintendo, Creatures e GAME FREAK. CallIt! è un sito indipendente, non affiliato a The Pokémon Company, Nintendo o Cardmarket. Immagini: TCGdex.',
               legal_short='Sito indipendente, non affiliato a The Pokémon Company o Nintendo. Immagini: TCGdex.', privacy='Privacy', unknown_ill='Illustratore sconosciuto', other='Altre carte di questo Pokémon'),
}

# Textes des blocs de cote, des caméos et de l'accueil (09/12/2026)
TX = {
 "fr": {
  "chere": "Les plus chères",
  "valeur": "Valeur du set",
  "tri": "Trier par",
  "t_num": "numéro",
  "t_date": "date",
  "t_cote": "prix",
  "source": "Cote CallIt! du {date}, calculée sur le guide de prix public Cardmarket.",
  "sans_cote": "{n} sans cote",
  "cameos": "Caméos",
  "cameos_d": "Les cartes où {name} apparaît sans en être le sujet.",
  "cameos_src": "Liste des caméos : {src}.",
  "gratuit": "Collectionne, suis ta cote et mesure ton centrage gratuitement.",
  "feat": "Dans l'appli",
  "feats": [
   [
    "Scanner un album",
    "/#/scan",
    "Photographie tes cartes à la suite : elles sont reconnues, puis tu valides leur ajout à ta collection."
   ],
   [
    "Centrage",
    "/#/centrage",
    "Mesure les marges de ta carte sur une photo, avec les seuils des sociétés de gradation."
   ],
   [
    "À grader ?",
    "/#/a-grader",
    "Vois si une carte vaut le coup d'être gradée, selon son état et sa cote."
   ],
   [
    "Galerie 3D",
    "/salle3d/",
    "Expose tes cartes dans ta salle et dans tes classeurs, en 3D."
   ],
   [
    "Caméos",
    "/fr/pokemon/25-pikachu.html#cameos",
    "Trouve les cartes où ton Pokémon apparaît en arrière-plan."
   ]
  ]
 },
 "en": {
  "chere": "Most valuable",
  "valeur": "Set value",
  "tri": "Sort by",
  "t_num": "number",
  "t_date": "date",
  "t_cote": "price",
  "source": "CallIt! price on {date}, based on the public Cardmarket price guide.",
  "sans_cote": "{n} without a price",
  "cameos": "Cameos",
  "cameos_d": "Cards where {name} appears without being the main Pokémon.",
  "cameos_src": "Cameo list: {src}.",
  "gratuit": "Collect, track your card values and measure centring for free.",
  "feat": "In the app",
  "feats": [
   [
    "Scan a binder",
    "/#/scan",
    "Photograph your cards one after another: they are recognised, then you confirm adding them to your collection."
   ],
   [
    "Centring",
    "/#/centrage",
    "Measure your card's margins from a photo, against the grading companies' thresholds."
   ],
   [
    "Worth grading?",
    "/#/a-grader",
    "See whether a card is worth grading, given its condition and price."
   ],
   [
    "3D gallery",
    "/salle3d/",
    "Display your cards in your own room and binders, in 3D."
   ],
   [
    "Cameos",
    "/en/pokemon/25-pikachu.html#cameos",
    "Find the cards where your Pokémon appears in the background."
   ]
  ]
 },
 "de": {
  "chere": "Die teuersten",
  "valeur": "Wert des Sets",
  "tri": "Sortieren nach",
  "t_num": "Nummer",
  "t_date": "Datum",
  "t_cote": "Preis",
  "source": "CallIt!-Preis vom {date}, berechnet aus dem öffentlichen Cardmarket-Preisführer.",
  "sans_cote": "{n} ohne Preis",
  "cameos": "Cameos",
  "cameos_d": "Karten, auf denen {name} zu sehen ist, ohne die Hauptfigur zu sein.",
  "cameos_src": "Cameo-Liste: {src}.",
  "gratuit": "Kostenlos sammeln, Preise verfolgen und Zentrierung messen.",
  "feat": "In der App",
  "feats": [
   [
    "Album scannen",
    "/#/scan",
    "Fotografiere deine Karten nacheinander: Sie werden erkannt, dann bestätigst du, dass sie in deine Sammlung kommen."
   ],
   [
    "Zentrierung",
    "/#/centrage",
    "Miss die Ränder deiner Karte auf einem Foto, mit den Grenzwerten der Grading-Firmen."
   ],
   [
    "Lohnt sich Grading?",
    "/#/a-grader",
    "Sieh, ob sich das Grading einer Karte lohnt, nach Zustand und Preis."
   ],
   [
    "3D-Galerie",
    "/salle3d/",
    "Stelle deine Karten in deinem Raum und deinen Alben in 3D aus."
   ],
   [
    "Cameos",
    "/de/pokemon/25-pikachu.html#cameos",
    "Finde die Karten, auf denen dein Pokémon im Hintergrund auftaucht."
   ]
  ]
 },
 "es": {
  "chere": "Las más caras",
  "valeur": "Valor del set",
  "tri": "Ordenar por",
  "t_num": "número",
  "t_date": "fecha",
  "t_cote": "precio",
  "source": "Precio CallIt! del {date}, calculado con la guía pública de precios de Cardmarket.",
  "sans_cote": "{n} sin precio",
  "cameos": "Cameos",
  "cameos_d": "Las cartas en las que aparece {name} sin ser el protagonista.",
  "cameos_src": "Lista de cameos: {src}.",
  "gratuit": "Colecciona, sigue tu cotización y mide el centrado gratis.",
  "feat": "En la app",
  "feats": [
   [
    "Escanear un álbum",
    "/#/scan",
    "Fotografía tus cartas una tras otra: se reconocen y luego confirmas que se añaden a tu colección."
   ],
   [
    "Centrado",
    "/#/centrage",
    "Mide los márgenes de tu carta en una foto, con los umbrales de las empresas de gradación."
   ],
   [
    "¿Vale la pena gradarla?",
    "/#/a-grader",
    "Mira si vale la pena gradar una carta, según su estado y su precio."
   ],
   [
    "Galería 3D",
    "/salle3d/",
    "Expón tus cartas en tu sala y en tus carpetas, en 3D."
   ],
   [
    "Cameos",
    "/es/pokemon/25-pikachu.html#cameos",
    "Encuentra las cartas en las que tu Pokémon aparece en segundo plano."
   ]
  ]
 },
 "it": {
  "chere": "Le più care",
  "valeur": "Valore del set",
  "tri": "Ordina per",
  "t_num": "numero",
  "t_date": "data",
  "t_cote": "prezzo",
  "source": "Quotazione CallIt! del {date}, calcolata sulla guida prezzi pubblica di Cardmarket.",
  "sans_cote": "{n} senza quotazione",
  "cameos": "Cameo",
  "cameos_d": "Le carte in cui compare {name} senza esserne il protagonista.",
  "cameos_src": "Elenco dei cameo: {src}.",
  "gratuit": "Colleziona, segui la quotazione e misura la centratura gratis.",
  "feat": "Nell'app",
  "feats": [
   [
    "Scansiona un album",
    "/#/scan",
    "Fotografa le tue carte una dopo l'altra: vengono riconosciute, poi confermi l'aggiunta alla tua collezione."
   ],
   [
    "Centratura",
    "/#/centrage",
    "Misura i margini della tua carta da una foto, con le soglie delle società di gradazione."
   ],
   [
    "Da gradare?",
    "/#/a-grader",
    "Scopri se conviene gradare una carta, in base al suo stato e alla quotazione."
   ],
   [
    "Galleria 3D",
    "/salle3d/",
    "Esponi le tue carte nella tua sala e nei tuoi raccoglitori, in 3D."
   ],
   [
    "Cameo",
    "/it/pokemon/25-pikachu.html#cameos",
    "Trova le carte in cui il tuo Pokémon compare sullo sfondo."
   ]
  ]
 }
}
for _l in TX:
    T[_l].update(TX[_l])

# Pictogrammes de l'accueil (même trait que ceux des guides) : 4 points du haut, puis les 5 fonctions de l'appli
PICTO_ACC = {
    'langues': '<path d="M5 8h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z"/><path d="M20 12h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2v3l-4-3h-4a2 2 0 0 1-2-2"/>',
    'cote': '<path d="M4 26h24"/><path d="M6 21l6-6 5 4 9-10"/><path d="M21 9h5v5"/>',
    'collection': '<rect x="6" y="4" width="21" height="24" rx="2"/><path d="M9 4v24M12 10h12M12 16h12M12 22h12M16 7v18M20 7v18"/>',
    'jeux': '<rect x="7" y="8" width="13" height="18" rx="1.5"/><rect x="12" y="5" width="13" height="18" rx="1.5"/>',
    'scan': '<rect x="10" y="9" width="12" height="15" rx="1"/><path d="M4 9V5a1 1 0 0 1 1-1h4M23 4h4a1 1 0 0 1 1 1v4M28 23v4a1 1 0 0 1-1 1h-4M9 28H5a1 1 0 0 1-1-1v-4"/>',
    'centrage': '<rect x="8" y="4" width="16" height="24" rx="1.5"/><rect x="11" y="7" width="10" height="18" stroke-dasharray="2 2"/><path d="M3 16h4M25 16h4"/>',
    'grader': '<rect x="7" y="3" width="18" height="26" rx="2"/><path d="M7 9h18"/><rect x="10" y="12" width="12" height="14" rx=".5"/>',
    # Même picto que la Galerie de l'appli (icône « frame » de app/morceaux.js : carte encadrée accrochée au mur), demande du 09/12
    'galerie': '<g transform="scale(1.3333)" stroke-width="1.2"><path d="M9 4.5l3-2.5 3 2.5"/><rect x="4.5" y="4.5" width="15" height="17.5" rx="1.5"/><rect x="8" y="8" width="8" height="10.5" rx="1"/></g>',
    'cameos': '<rect x="5" y="4" width="14" height="20" rx="1.5"/><circle cx="20" cy="19" r="5"/><path d="M24 23l4 4"/>',
}
FEAT_PICTO = ['scan', 'centrage', 'grader', 'galerie', 'cameos']
PITCH_PICTO = ['langues', 'cote', 'collection', 'jeux']


def picto(nom):
    return (f'<svg class="pico" viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{PICTO_ACC[nom]}</svg>')


# Drapeaux du choix de langue (demande du 09/12/2026) : dessinés ici, les émojis drapeaux ne s'affichent pas sous Windows.
# L'anglais prend le Royaume-Uni (pages en anglais britannique).
DRAPEAU = {
    'fr': '<rect width="20" height="40" fill="#0055A4"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#EF4135"/>',
    'it': '<rect width="20" height="40" fill="#009246"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#CE2B37"/>',
    'de': '<rect width="60" height="14" fill="#000"/><rect y="13" width="60" height="14" fill="#DD0000"/><rect y="26" width="60" height="14" fill="#FFCE00"/>',
    'es': '<rect width="60" height="40" fill="#AA151B"/><rect y="10" width="60" height="20" fill="#F1BF00"/>',
    'en': '<rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0l60 40M60 0L0 40" stroke="#C8102E" stroke-width="3"/>'
          '<path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="12"/><path d="M30 0v40M0 20h60" stroke="#C8102E" stroke-width="7"/>',
}


def drapeau(l):
    return f'<svg class="flag" viewBox="0 0 60 40" width="18" height="12" aria-hidden="true">{DRAPEAU[l]}</svg>'


SCAN_TXT = {'fr': ('Scanne ta carte', 'Tester l\'appli Android'), 'en': ('Scan your card', 'Try the Android app'),
            'de': ('Scanne deine Karte', 'Android-App testen'), 'es': ('Escanea tu carta', 'Probar la app Android'),
            'it': ('Scansiona la tua carta', 'Prova l\'app Android')}
ANDROID = '<path d="M9 13h14v10a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z"/><path d="M9 11a7 7 0 0 1 14 0z"/><path d="M12 6l-2-3M20 6l2-3M6 14v7M26 14v7M13 25v4M19 25v4"/>'


TYPES = {
    'fr': ['Plante', 'Feu', 'Psy', 'Eau', 'Incolore', 'Électrique', 'Combat', 'Métal', 'Dragon', 'Obscurité', 'Fée'],
    'en': ['Grass', 'Fire', 'Psychic', 'Water', 'Colorless', 'Lightning', 'Fighting', 'Metal', 'Dragon', 'Darkness', 'Fairy'],
    'de': ['Pflanze', 'Feuer', 'Psycho', 'Wasser', 'Farblos', 'Elektro', 'Kampf', 'Metall', 'Drache', 'Finsternis', 'Fee'],
    'es': ['Planta', 'Fuego', 'Psíquico', 'Agua', 'Incoloro', 'Rayo', 'Lucha', 'Metálico', 'Dragón', 'Oscuro', 'Hada'],
    'it': ['Erba', 'Fuoco', 'Psico', 'Acqua', 'Incolore', 'Lampo', 'Lotta', 'Metallo', 'Drago', 'Oscurità', 'Folletto'],
}
LANG_NAME = {'fr': 'Français', 'en': 'English', 'de': 'Deutsch', 'es': 'Español', 'it': 'Italiano', 'pt': 'Português'}
IMG_LANGS = ['en', 'fr', 'es', 'it', 'pt', 'de']  # ordre des bits de data/images.json (sets occidentaux)

e = lambda s: html.escape(str(s), quote=True)


# Raretés : la base les donne en anglais. Même traduction que l'appli : RAR_FR d'app/raretes.js (anglais → français),
# puis i18n/<langue>.json (français → autre langue). Une rareté sans traduction reste telle quelle.
def _rar_fr():
    m = re.search(r'const RAR_FR = \{(.*?)\};', open(os.path.join(ROOT, 'app', 'raretes.js'), encoding='utf-8').read())
    return {a or b: v for a, b, v in re.findall(r"(?:'([^']+)'|(\w+)):\s*'([^']*)'", m.group(1)) if v} if m else {}


RAR_FR = _rar_fr()
# Pages en français seulement : raretés que l'appli laisse en anglais (pas de traduction dans i18n pour les autres langues)
RAR_FR_PAGES = {'Rare Holo LV.X': 'Rare holo LV.X', 'Rare PRIME': 'Rare PRIME', 'Holo Rare V': 'Rare holo V', 'Holo Rare VSTAR': 'Rare holo VSTAR',
                'Holo Rare VMAX': 'Rare holo VMAX', 'Shiny rare V': 'Rare chromatique V', 'Shiny rare VMAX': 'Rare chromatique VMAX',
                'Triple Rare': 'Triple rare', 'ACE SPEC Rare': 'ACE SPEC rare', 'Mega Hyper Rare': 'Méga hyper rare', 'Classic Collection': 'Collection classique',
                'Character Rare': 'Rare personnage', 'Character Super Rare': 'Super rare personnage', 'Pikachu Rare': 'Rare Pikachu',
                'Futuristic Rare': 'Rare futuriste'}
RAR_I18N = {}
for _l in ('de', 'es', 'it'):
    try:
        RAR_I18N[_l] = json.load(open(os.path.join(ROOT, 'i18n', _l + '.json'), encoding='utf-8'))
    except Exception:
        RAR_I18N[_l] = {}


def rar_txt(r, l):
    if not r or r == 'None' or l == 'en':
        return '' if r == 'None' else r
    fr = RAR_FR.get(r)
    if not fr:
        return RAR_FR_PAGES.get(r, r) if l == 'fr' else r
    if l == 'fr':
        return fr[:1].upper() + fr[1:]
    t = RAR_I18N.get(l, {}).get(fr)
    return t[:1].upper() + t[1:] if t else r



# Empreinte courte des fichiers communs (?v=…) : le navigateur garde les .js/.css un jour ; sans elle, une page neuve
# tourne avec l'ancien script (vu le 04/12/2026 : liens Amazon de la Sélection restés sur amazon.fr).
def ver(nom):
    import hashlib
    return hashlib.md5(open(os.path.join(ROOT, nom), 'rb').read()).hexdigest()[:8]

def slug(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'x'


# ---------- Données ----------
db = json.load(open(os.path.join(ROOT, 'data/cards.json'), encoding='utf-8'))
try:
    imgs = json.load(open(os.path.join(ROOT, 'data/images.json'), encoding='utf-8'))
    mask = imgs['mask'] if imgs.get('cards') == db['generated'] else None
except Exception:
    mask = None
SETS, ILLS, RARS = db['sets'], db['ills'], db['rars']
D36 = '0123456789abcdefghijklmnopqrstuvwxyz'


class Card:
    pass


# Numéros à lettres tels qu'imprimés : la même table que NUM_LETTRES dans app/base.js (« H01 » dans la base, « H1/H32 » sur la carte)
NUM_LETTRES = {'ecard2': {'H': 32}, 'ecard3': {'H': 32}, 'bw11': {'RC': 25}, 'g1': {'RC': 32}, 'sma': {'SV': 94}, 'swsh4.5sv': {'SV': 122},
               'swsh9tg': {'TG': 30}, 'swsh10tg': {'TG': 30}, 'swsh11tg': {'TG': 30}, 'swsh12tg': {'TG': 30}, 'swsh12.5gg': {'GG': 70},
               'dp7': {'SH': ''}, 'pl1': {'SH': ''}, 'pl2': {'RT': ''}, 'pl3': {'SH': '', 'AR': ''}, 'pl4': {'SH': '', 'AR': ''}, 'col1': {'SL': ''},
               'dpp': {'DP': ''}, 'hgssp': {'HGSS': ''}, 'bwp': {'BW': ''}, 'xyp': {'XY': ''}, 'smp': {'SM': ''}, 'swshp': {'SWSH': ''}}


def num_lettres(sid, num):
    m = re.match(r'([A-Z]+)(\d+[a-z]?)$', num)
    t = NUM_LETTRES.get(sid, {}).get(m.group(1)) if m else None
    if t is None:
        return ''
    n = m.group(2).lstrip('0') if m.group(1) == 'H' else m.group(2)
    return m.group(1) + n + (f'/{m.group(1)}{t}' if t else '')


cards = []
for idx, c in enumerate(db['cards']):
    s = SETS[c['s']]
    if s['reg'] != 'en':
        continue  # cartes asiatiques : pas de nom officiel dans nos 5 langues (à faire plus tard)
    k = Card()
    k.idx, k.raw, k.set, k.si, k.num = idx, c, s, c['s'], c['num']
    k.key = 'en:' + s['id'] + ':' + c['num']
    inf = set(c.get('inf', []))
    k.names = {l: v for l, v in c['n'].items() if l not in inf}      # noms officiels
    k.page_langs = [l for l in LANGS if k.names.get(l)]
    k.ill = ILLS[c['i']] if c.get('i') is not None else ''
    k.rar = RARS[c['r']] if c.get('r') is not None else ''
    k.type = c.get('t')
    k.dex = c.get('dex')
    k.numlabel = num_lettres(s['id'], c['num']) or c['num'] + ('/' + str(s['count']) if s.get('count') else '')
    m = None
    if mask:
        m = D36.index(mask[idx * 2]) * 36 + D36.index(mask[idx * 2 + 1])
    k.img_ok = IMG_LANGS if m is None else [l for i, l in enumerate(IMG_LANGS) if m & (1 << i)]
    cards.append(k)

by_set = defaultdict(list)

# ---------- Cote du jour (pages des sets, des Pokémon, des illustrateurs) ----------
# La même cote CallIt! que l'appli (une seule règle : outils/releve_prix.py, cote_produit), lue dans data/prix.json au
# moment où les pages sont faites (chaque lundi) : la date est écrite à côté. Un lien Cardmarket partagé par plusieurs
# cartes (prix « à confirmer » dans l'appli) ne donne pas de cote ici. Depuis le 10/12/2026, aussi sur les fiches des cartes.
sys.path.insert(0, os.path.join(ROOT, 'outils'))
try:
    from releve_prix import cotes_de
    _prix = json.load(open(os.path.join(ROOT, 'data/prix.json'), encoding='utf-8'))
    COTES, COTE_JOUR = cotes_de(_prix), _prix.get('jour') or ''
except Exception:
    COTES, COTE_JOUR = {}, ''
_cm = Counter(c.get('cm') for c in db['cards'] if c.get('cm'))
for k in cards:
    cm = k.raw.get('cm')
    k.cote = COTES.get(cm) if cm and _cm[cm] == 1 else None   # en centimes
for k in cards:
    by_set[k.si].append(k)


# Photo du produit de chaque set (demande du 09/12/2026) : la boîte dresseur d'élite (ETB), sinon le booster.
# Mêmes photos que les boîtes de la salle 3D (salle3d/boites/, outils/boites_salle.py, décision du 04/12/2026).
# Pour une boîte, le fichier met la face avant à gauche (largeur = rapport × hauteur), puis le côté.
def _boites():
    try:
        ix = json.load(open(os.path.join(ROOT, 'salle3d/boites/index.json'), encoding='utf-8'))
        sc = json.load(open(os.path.join(ROOT, 'data/sealed.json'), encoding='utf-8'))
    except Exception:
        return {}
    if not ix.get('actif', True):
        return {}
    ix = ix.get('p', {})
    nn = lambda x: re.sub(r'[^a-z0-9]', '', x.lower().replace('&', 'and'))
    etb, boo = {}, {}
    for it in sc.get('items', []):
        e_ = ix.get(str(it[0]))
        if not e_ or not os.path.exists(os.path.join(ROOT, 'salle3d/boites', e_[0] + '.webp')):
            continue
        n_ = it[1]
        if it[2] == 5 and not re.search(r'Pokémon Center|Case|Bundle', n_):
            m_ = re.match(r'(.*?) Elite Trainer Box', n_)
            if m_:
                etb.setdefault(nn(m_.group(1)), (e_[0], e_[1], 'etb'))
        elif it[2] == 0:
            m_ = re.match(r'(.*?) Booster$', n_)
            if m_:
                boo.setdefault(nn(m_.group(1)), (e_[0], e_[1], 'booster'))
    out = {}
    for si, s_ in enumerate(SETS):
        k_ = nn(s_['name'].get('en', ''))
        if k_ and (k_ in etb or k_ in boo):
            out[si] = etb.get(k_) or boo[k_]
    out = {si: ('/salle3d/boites/' + f + '.webp', r, kd) for si, (f, r, kd) in out.items()}
    # Sets que le nom anglais ne relie à aucune boîte (sous-sets, kits du dresseur, McDonald's, galeries…) :
    # photo choisie à la main dans pages-boites/index.json (catalogue TCGplayer, demande du 09/12/2026)
    try:
        man = json.load(open(os.path.join(ROOT, 'pages-boites/index.json'), encoding='utf-8'))
    except Exception:
        man = {}
    for si, s_ in enumerate(SETS):
        m_ = man.get(s_.get('id')) or man.get(slug(s_.get('id', '')))
        if si not in out and m_ and os.path.exists(os.path.join(ROOT, m_['img'].lstrip('/'))):
            out[si] = (m_['img'], m_['ratio'], 'booster' if m_['kind'] == 'produit' else m_['kind'])
    return out


BOITE = _boites()


def set_tuile(si, l, n):
    """Tuile d'un set : photo du produit, nom, date et nombre de cartes."""
    s_ = SETS[si]
    b = BOITE.get(si)
    if b:
        f, r, kind = b
        im = (f'<span class="bx"><img class="{kind}" loading="lazy" src="{f}" style="aspect-ratio:{r:.3f}" '
              f'alt="{e(set_name(s_, l))}" onerror="this.remove()"></span>')
    else:   # pas de photo de produit : la carte la plus chère du set (sinon la première avec une image)
        ks_ = [k for k in by_set.get(si, []) if img_url(k, l)]
        k_ = max(ks_, key=lambda k: k.cote or 0) if ks_ else None
        im = (f'<span class="bx"><img class="carte" loading="lazy" src="{e(img_url(k_, l))}" alt="" onerror="this.remove()"></span>'
              if k_ else f'<span class="bx vide">{picto("jeux")}</span>')
    return (f'<li><a href="{set_path(si, l)}">{im}<span class="sn">{e(set_name(s_, l))}</span>'
            f'<span class="sd">{e(date_courte(s_["date"], l) if s_.get("date") else "")} · {e(combien(T[l], n))}</span></a></li>')


def numkey(k):
    m = re.match(r'([A-Za-z]*)(\d*)(.*)', k.num)
    return (m.group(1), int(m.group(2)) if m.group(2) else 0, m.group(3))


for v in by_set.values():
    v.sort(key=numkey)

# Adresse de chaque carte (unique dans son set)
for si, ks in by_set.items():
    used = set()
    for k in ks:
        base = slug(k.num)
        while base in used:
            base += '-b'
        used.add(base)
        k.file = base  # complété par le nom dans chaque langue


def set_name(s, l):
    n = s['name']
    return n.get(l) or n.get('en') or next(iter(n.values()))


def year(s):
    return (s.get('date') or '')[:4]


def card_path(k, l):
    return f"/{l}/{T[l]['card']}/{slug(k.set['id'])}/{k.file}-{slug(k.names[l])}.html"


def set_path(si, l):
    return f"/{l}/set/{slug(SETS[si]['id'])}.html"


def img_url(k, l, q='low'):
    if (k.set.get('date') or '9') < '2003-07':
        order = ['en']  # cartes anciennes : l'image anglaise est la seule bien scannée
    else:
        order = [l] + [x for x in IMG_LANGS if x != l]
    order = [x for x in order if x in k.img_ok] or ([] if mask else ['en'])
    if not order:
        return None
    return db['imageBase'].replace('{lang}', order[0]).replace('{serie}', k.set['serie']).replace('{set}', k.set['id']).replace('{num}', k.num).replace('high.webp', q + '.webp')


# Sets sortis dans la langue (Bulbapedia, recoupé avec WikiDex et TCGdex, 02/01/2027) mais sans aucun nom officiel dans la base :
# leur page montre les noms déduits du Pokémon, et le nom anglais avec « EN » pour les autres cartes.
SETS_SORTIS = {
    'it': '''base3 base5 dv1 col1 dp1 dp4 dp6 dp5 dp2 dp3 dp7 ecard2 ecard1 ecard3 ex14 ex11 ex8 ex15 ex3 ex9 ex6 ex5 ex13 ex12 ex1
           ex2 ex4 ex10 hgss1 hgss4 hgss3 hgss2 neo4 neo2 neo1 neo3 pl4 pl1 pl2 sm115 g1 sma exu cel25cc'''.split(),
    'es': 'sm115 sma exu cel25cc'.split(),
    'de': ['cel25cc'],
}
# Langues dans lesquelles chaque set a une page (au moins une carte au nom officiel, ou set de la liste ci-dessus)
set_langs = {si: [l for l in LANGS if any(l in k.page_langs for k in ks) or SETS[si]['id'] in SETS_SORTIS.get(l, [])] for si, ks in by_set.items()}


def nom_local(k, l):
    """Nom de la carte dans la langue : officiel, ou déduit pour un set de SETS_SORTIS. None si on ne l'a pas."""
    return k.names.get(l) or (k.raw['n'].get(l) if k.set['id'] in SETS_SORTIS.get(l, []) else None)

# Pokémon : nom dans chaque langue = nom le plus fréquent parmi ses cartes (souvent le nom simple)
species = {}
for k in cards:
    if k.dex:
        species.setdefault(k.dex, []).append(k)
species_name = {}
for dex, ks in species.items():
    species_name[dex] = {}
    for l in LANGS:
        if l == 'fr' and str(dex) in db['species']:
            species_name[dex][l] = db['species'][str(dex)]
            continue
        cnt = Counter(k.names[l] for k in ks if k.names.get(l))
        if cnt:
            best = max(cnt.items(), key=lambda kv: (kv[1], -len(kv[0])))[0]
            species_name[dex][l] = best


def combien(t, n):
    """« 12 cartes », « 1 carte »."""
    return t['of1'] if n == 1 else t['of'].format(n)


def poke_path(dex, l):
    return f"/{l}/pokemon/{dex}-{slug(species_name[dex][l])}.html"


# Une page par illustrateur. Deux écritures qui donnent la même adresse (« takuyoa », « Takuyoa ») sont réunies
# sous la plus fréquente : sinon la page de l'une effacerait celle de l'autre. outils/corriger_base.py les
# réunit déjà dans la base ; ceci protège d'une base refaite sans lui.
par_adresse = defaultdict(list)
for k in cards:
    if k.ill:
        par_adresse[slug(k.ill)].append(k)
ill_cards = {}
for ks in par_adresse.values():
    nom = Counter(k.ill for k in ks).most_common(1)[0][0]
    for k in ks:
        k.ill = nom
    ill_cards[nom] = ks


def ill_path(name, l):
    return f"/{l}/{T[l]['ill']}/{slug(name)}.html"


# ---------- Gabarit ----------
written, kept, sitemap = set(), 0, defaultdict(list)


def head_links(alts, l):
    out = [f'<link rel="canonical" href="{SITE}{alts[l]}">']
    for x in LANGS:
        if x in alts:
            out.append(f'<link rel="alternate" hreflang="{x}" href="{SITE}{alts[x]}">')
    xd = alts.get('en') or alts[next(iter(alts))]
    out.append(f'<link rel="alternate" hreflang="x-default" href="{SITE}{xd}">')
    return '\n'.join(out)


def crumbs_ld(items):
    return {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + p} for i, (n, p) in enumerate(items)]}


# Lien vers la rubrique Guides en bas de chaque page (même dossier et même nom que GT, plus bas)
GDIR = {'fr': ('guides', 'Guides'), 'it': ('guide', 'Guide'), 'en': ('guides', 'Guides'), 'de': ('ratgeber', 'Ratgeber'), 'es': ('guias', 'Guías')}


# Marque (règle du 29/11/2026) : dans « CallIt! » affiché sur la page, le « It! » est toujours en vert (.it, pages.css).
# Seul le texte visible du <body> est touché : titres, descriptions et données pour Google gardent « CallIt! » tel quel.
LANGUE_NOM = {'fr': 'Français', 'en': 'English', 'de': 'Deutsch', 'es': 'Español', 'it': 'Italiano'}
# Phrase de l'en-tête (12/12/2026, choisie) : un picto vert devant chaque action, « gratuitement » en vert
PHRASE = {'fr': ('Collectionne,', 'suis ta cote et', 'mesure ton centrage', 'gratuitement.'),
          'en': ('Collect,', 'track your card values and', 'measure centring', 'for free.'),
          'de': ('Sammeln,', 'Preise verfolgen und', 'Zentrierung messen,', 'alles kostenlos.'),
          'es': ('Colecciona,', 'sigue tu cotización y', 'mide el centrado', 'gratis.'),
          'it': ('Colleziona,', 'segui la quotazione e', 'misura la centratura', 'gratis.')}


# Fin de chaque description Google (demande du 16/12/2026 : « le lien doit montrer qu'on est une app gratuite pour collectionneurs »)
APPLI = {
    'fr': "CallIt!, l'appli gratuite des collectionneurs : collection, prix et centrage.",
    'en': 'CallIt!, the free app for card collectors: collection, prices and centring.',
    'de': 'CallIt!, die kostenlose App für Sammler: Sammlung, Preise und Zentrierung.',
    'es': 'CallIt!, la app gratis para coleccionistas: colección, precios y centrado.',
    'it': "CallIt!, l'app gratuita per collezionisti: collezione, prezzi e centratura.",
}
# Pages des Pokémon : description et phrase d'intro tirées des cotes (16/12/2026)
POKE_TX = {
    'fr': dict(d='Les {n} cartes Pokémon {name} et leur prix, de {bas} à {haut}.', d0='Les {n} cartes Pokémon {name} : sets, numéros et illustrateurs.',
               d1='La carte Pokémon {name} : set, numéro et illustrateur.', sets='{n} cartes dans {s} sets, de {a0} à {a1}.', sets1='{n} cartes dans 1 set ({a0}).',
               px='Prix : de {bas} à {haut}.'),
    'en': dict(d='All {n} {name} Pokémon cards and their prices, from {bas} to {haut}.', d0='All {n} {name} Pokémon cards: sets, numbers and illustrators.',
               d1='The {name} Pokémon card: set, number and illustrator.', sets='{n} cards in {s} sets, from {a0} to {a1}.', sets1='{n} cards in 1 set ({a0}).',
               px='Prices: from {bas} to {haut}.'),
    'de': dict(d='Alle {n} Pokémon-Karten {name} und ihre Preise, von {bas} bis {haut}.', d0='Alle {n} Pokémon-Karten {name}: Sets, Nummern und Illustratoren.',
               d1='Die Pokémon-Karte {name}: Set, Nummer und Illustrator.', sets='{n} Karten in {s} Sets, von {a0} bis {a1}.', sets1='{n} Karten in 1 Set ({a0}).',
               px='Preise: von {bas} bis {haut}.'),
    'es': dict(d='Las {n} cartas Pokémon de {name} y sus precios, de {bas} a {haut}.', d0='Las {n} cartas Pokémon de {name}: sets, números e ilustradores.',
               d1='La carta Pokémon de {name}: set, número e ilustrador.', sets='{n} cartas en {s} sets, de {a0} a {a1}.', sets1='{n} cartas en 1 set ({a0}).',
               px='Precios: de {bas} a {haut}.'),
    'it': dict(d='Le {n} carte Pokémon {name} e i loro prezzi, da {bas} a {haut}.', d0='Le {n} carte Pokémon {name}: set, numeri e illustratori.',
               d1='La carta Pokémon {name}: set, numero e illustratore.', sets='{n} carte in {s} set, dal {a0} al {a1}.', sets1='{n} carte in 1 set ({a0}).',
               px='Prezzi: da {bas} a {haut}.'),
}


def phrase_entete(l):
    a, b, c, d = PHRASE[l]
    # mêmes pictos que l'accueil du site (PICTO_ACC), demande du 12/12
    ico = lambda k: f'<svg viewBox="0 0 32 32" aria-hidden="true">{PICTO_ACC[k]}</svg>'
    return (f'<span class="gratuit g3"><span class="v">{ico("collection")}{e(a)}</span> <span class="v">{ico("cote")}{e(b)}</span> '
            f'<span class="v">{ico("centrage")}{e(c)}</span> <b>{e(d)}</b></span>')


def marque(html):
    i = html.find('<body>')
    if i < 0:
        return html
    return html[:i] + re.sub(r'>([^<]*)<', lambda m: '>' + m.group(1).replace('CallIt!', '<span class="mq">Call<span class="it">It!</span></span>') + '<', html[i:])


def page(l, alts, title, desc, body, crumbs=None, image=None, ld=None, ogtype='website', light=False, noindex=False, appli='/'):
    """light=True : pages des cartes (100 000 pages), en-tête réduit pour rester sous la limite de 1 Go de GitHub Pages."""
    t = T[l]
    lds = ([crumbs_ld(crumbs)] if crumbs and not light else []) + (ld or [])
    ldtxt = ''.join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') + '</script>' for x in lds)
    nav = ''
    if crumbs:
        nav = '<nav class="bc">' + ' › '.join(f'<a href="{p}">{e(n)}</a>' if i < len(crumbs) - 1 else f'<span>{e(n)}</span>' for i, (n, p) in enumerate(crumbs)) + '</nav>'
    langsw = ''.join(f'<a href="{alts[x]}" hreflang="{x}" lang="{x}" title="{LANGUE_NOM[x]}">{drapeau(x)}<span class="sr">{LANGUE_NOM[x]}</span></a>' if x != l
                     else f'<b title="{LANGUE_NOM[x]}">{drapeau(x)}<span class="sr">{LANGUE_NOM[x]}</span></b>' for x in LANGS if x in alts)
    img = image or SITE + '/icons/icon-512.png?v=2'
    og = f'''<meta property="og:title" content="{e(title)}">
<meta property="og:image" content="{e(img)}">'''
    if not light:
        og = f'''<meta property="og:site_name" content="CallIt!">
<meta property="og:type" content="{ogtype}">
{og}
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{alts[l]}">
<meta property="og:locale" content="{LOCALE[l]}">
<meta name="twitter:card" content="summary">'''
    foot = f'''<footer><p><a href="/{l}/set/">{e(t['allsets'])}</a> · <a href="/{l}/pokemon/">{e(t['allpoke'])}</a> · <a href="/{l}/{t['ill']}/">{e(t['allill'])}</a> · <a href="/{l}/{GDIR[l][0]}/">{e(GDIR[l][1])}</a> · <a href="/{l}/{SCO[l]["nom"]}.html">{e(SCO[l]["court"])}</a> · <a href="/{l}/{CTO[l]["nom"]}.html">{e(CTO[l]["court"])}</a> · <a href="/confidentialite.html">{e(t['privacy'])}</a> · <a href="https://www.instagram.com/callitcards/" rel="me noopener" target="_blank">Instagram</a></p>
<p class="small">{e(t['legal'])}</p></footer>''' if not light else f'<footer><p class="small">{e(t["legal_short"])} <a href="/{l}/">CallIt!</a> · <a href="/{l}/{GDIR[l][0]}/">{e(GDIR[l][1])}</a></p></footer>'
    hdr = f'<span class="lg">{langsw}</span>' if not light else ''
    return marque(f'''<!doctype html>
<html lang="{l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
{'<meta name="robots" content="noindex, follow">' + chr(10) if noindex else ''}{head_links(alts, l)}
{og}
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/pages.css?v={ver("pages.css")}">
<script data-goatcounter="https://callit.goatcounter.com/count" async src="/vendor/goatcounter/count.js"></script>
<script src="/invitation.js?v={ver("invitation.js")}" defer></script>
{ldtxt}
</head>
<body>
<header><a class="logo" href="/{l}/" aria-label="CallIt!">Call<span>It!</span></a>{hdr}{phrase_entete(l)}<a class="cta" href="{appli}">{e(t['openapp'])}</a></header>
<main>
{nav}
{body}
</main>
{foot}
</body>
</html>
''')


def write(path, content, l, sm=True):
    global kept
    full = os.path.join(ROOT, path.lstrip('/'))
    written.add(full)
    if sm:
        sitemap[l].append(SITE + path)
    try:
        if open(full, encoding='utf-8').read() == content:
            kept += 1
            return
    except FileNotFoundError:
        pass
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'w', encoding='utf-8') as f:
        f.write(content)


def card_li(k, l, dans_set=False):
    """Ligne de liste : nom, n°, set (ou illustrateur sur la page du set), année, rareté, avec lien vers la page de la carte.
    Une carte sans nom officiel dans la langue de la page (pas sortie dans cette langue, ou pas encore dans TCGdex) garde son nom
    anglais, avec la mention « EN », et renvoie vers sa page en anglais."""
    en = ''
    if l in k.page_langs:
        name, href = k.names[l], card_path(k, l)
    else:
        name = k.names.get('en') or next(iter(k.names.values()), k.num)
        href = card_path(k, 'en') if 'en' in k.page_langs else None
        en = f' <abbr class="en" title="{e(T[l]["en_only"])}">EN</abbr>' if l != 'en' else ''
    a = (f'<a href="{href}"' + (' hreflang="en" lang="en"' if en else '') + f'>{e(name)}</a>') if href else e(name)
    r = rar_txt(k.rar, l)
    if dans_set:
        meta = (f'<a href="{ill_path(k.ill, l)}">{e(k.ill)}</a>' if k.ill else '') + (' · ' if k.ill and r else '') + e(r)
    else:
        meta = f'{e(set_name(k.set, l))} · {year(k.set)}' + (' · ' + e(r) if r else '')
    im = img_url(k, l)
    mini = f'<img class="mini" loading="lazy" src="{e(im)}" width="30" height="42" alt="" onerror="this.remove()">' if im else '<span class="mini"></span>'
    cote = f'<span class="p">{e(euros(k.cote, l))}</span>' if k.cote else '<span class="p"></span>'
    return f'<li data-p="{k.cote or 0}">{mini}<span class="c"><span class="n">{e(k.numlabel)}</span> {a}{en}</span><span class="m">{meta}</span>{cote}</li>'


MOIS = {'fr': 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre',
        'it': 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre',
        'en': 'January February March April May June July August September October November December',
        'de': 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember',
        'es': 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'}


def date_longue(d, l):
    a, m, j = d.split('-')
    mois = MOIS[l].split()[int(m) - 1]
    return f'{int(j)} de {mois} de {a}' if l == 'es' else f'{int(j)}. {mois} {a}' if l == 'de' else f'{int(j)} {mois} {a}'


MOIS_COURTS = {
    'fr': 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.', 'en': 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
    'de': 'Jan. Feb. März Apr. Mai Juni Juli Aug. Sept. Okt. Nov. Dez.', 'es': 'ene feb mar abr may jun jul ago sept oct nov dic',
    'it': 'gen feb mar apr mag giu lug ago set ott nov dic'}


def date_courte(d, l):
    """Sous une vignette de set : le mois en entier passait à la ligne (02/01/2027)."""
    a, m, j = d.split('-')
    return f'{int(j)}{"." if l == "de" else ""} {MOIS_COURTS[l].split()[int(m) - 1]} {a}'


def euros(c, l):
    """Cote en euros (centimes en entrée), écrite comme dans la langue de la page. Même arrondi que l'appli (arrondi dans app/prix.js) :
    dès 10 €, à l'euro supérieur ; en dessous, les centimes."""
    v = c / 100
    txt = f'{-(-c // 100):,.0f}' if v >= 10 else f'{v:,.2f}'
    if l == 'en':
        return '€' + txt
    sep = {'fr': '\u202f', 'de': '.', 'it': '.', 'es': '.'}[l]
    txt = txt.replace(',', '\x00').replace('.', ',').replace('\x00', sep)
    if l == 'es' and v < 10000:
        txt = txt.replace('.', '')
    return txt + '\u00a0€'


def date_cote(l):
    return date_longue(COTE_JOUR, l) if COTE_JOUR else ''


def liste_cartes(ks, l, dans_set=False):
    """Liste des cartes avec, si des cotes existent, les plus chères en images et le tri par numéro (ou date) / cote."""
    t = T[l]
    cotees = sorted((k for k in ks if k.cote), key=lambda k: -k.cote)
    top = [k for k in cotees if img_url(k, l)][:6]
    out = ''
    if top:
        out += f'<h2>{e(t["chere"])}</h2><div class="thumbs top">' + ''.join(
            f'<a href="{card_path(k, l) if l in k.page_langs else card_path(k, "en")}"><img loading="lazy" src="{e(img_url(k, l))}" width="120" height="167" '
            f'alt="{e(k.names.get(l) or k.names.get("en") or "")}" onerror="this.remove()"><span class="tn">{e(k.names.get(l) or k.names.get("en") or "")}</span>'
            f'<span class="p">{e(euros(k.cote, l))}</span></a>' for k in top) + '</div>'
    tri = ''
    if cotees:
        tri = (f'<p class="tri" hidden>{e(t["tri"])} <button type="button" data-tri="o" aria-pressed="true">{e(t["t_num" if dans_set else "t_date"])}</button>'
               f'<button type="button" data-tri="p" aria-pressed="false">{e(t["t_cote"])}</button></p>')
    out += tri + f'<ul class="cards liste">{"".join(card_li(k, l, dans_set) for k in ks)}</ul>'
    if cotees:
        out += f'<p class="small">{e(t["source"].format(date=date_cote(l)))}</p><script src="/pages.js?v={ver("pages.js")}" defer></script>'
    return out


def app_link(k):
    return '/#/carte/' + k.key.replace('%', '%25').replace('?', '%3F').replace('#', '%23')


# Taux de drop sur les pages des sets (16/12/2026 : « on peut déjà le faire avec les taux de drop connus ») :
# taux publiés par TCGplayer (data/taux_drop.json, les mêmes que l'écran Sorties de l'appli), source et nombre de boosters cités.
# Pas de gain moyen (choix : « ça pousse pas trop à l'achat »).
try:
    TAUX = json.load(open(os.path.join(ROOT, 'data', 'taux_drop.json'), encoding='utf-8'))['sets']
except Exception:
    TAUX = {}
TX_DROP = {
    'fr': dict(h='Taux de drop : chances par booster', r='Rareté', c='Chance par booster', n='Cartes', un='1 sur {x}',
               ph='Les cartes les plus chères et leur chance', ch='1 sur {x} boosters', lien='article TCGplayer', d=' Taux de drop par booster.',
               src='Taux mesurés par TCGplayer sur {n} boosters anglais ouverts ({date}). Chance d\'une carte précise : taux de sa rareté divisé par le nombre de cartes de cette rareté.'),
    'en': dict(h='Pull rates: odds per pack', r='Rarity', c='Odds per pack', n='Cards', un='1 in {x}',
               ph='Most valuable cards and their odds', ch='1 in {x} packs', lien='TCGplayer article', d=' Pull rates per pack.',
               src='Rates measured by TCGplayer over {n} English packs opened ({date}). Odds for a specific card: its rarity rate divided by the number of cards of that rarity.'),
    'de': dict(h='Pull Rates: Chancen pro Booster', r='Seltenheit', c='Chance pro Booster', n='Karten', un='1 von {x}',
               ph='Die teuersten Karten und ihre Chance', ch='1 von {x} Boostern', lien='TCGplayer-Artikel', d=' Pull Rates pro Booster.',
               src='Raten von TCGplayer, gemessen an {n} geöffneten englischen Boostern ({date}). Chance auf eine bestimmte Karte: Rate ihrer Seltenheit geteilt durch die Anzahl der Karten dieser Seltenheit.'),
    'es': dict(h='Tasas de aparición: probabilidad por sobre', r='Rareza', c='Probabilidad por sobre', n='Cartas', un='1 de cada {x}',
               ph='Las cartas más caras y su probabilidad', ch='1 de cada {x} sobres', lien='artículo de TCGplayer', d=' Tasas de aparición por sobre.',
               src='Tasas medidas por TCGplayer en {n} sobres ingleses abiertos ({date}). Probabilidad de una carta concreta: tasa de su rareza dividida por el número de cartas de esa rareza.'),
    'it': dict(h='Pull rate: probabilità per busta', r='Rarità', c='Probabilità per busta', n='Carte', un='1 su {x}',
               ph='Le carte più care e la loro probabilità', ch='1 su {x} buste', lien='articolo TCGplayer', d=' Pull rate per busta.',
               src='Tassi misurati da TCGplayer su {n} buste inglesi aperte ({date}). Probabilità di una carta precisa: tasso della sua rarità diviso per il numero di carte di quella rarità.'),
}
def fmt_n(n, l):
    """1122 → « 1 122 » (fr), « 1,122 » (en), « 1.122 » (de, es, it)."""
    return f'{n:,}'.replace(',', {'fr': '\u202f', 'en': ',', 'de': '.', 'es': '.', 'it': '.'}[l])


_SET_IDX = {}
for _si in by_set:
    _SET_IDX.setdefault(SETS[_si]['id'], _si)


def bloc_taux(si, l):
    S0 = TAUX.get(SETS[si]['id'])
    if not S0:
        return ''
    x = TX_DROP[l]
    lignes, phares = [], []
    for k, pct in sorted(S0['r'].items(), key=lambda kv: -kv[1]):
        cs = by_set.get(_SET_IDX[k], []) if k in _SET_IDX and k != SETS[si]['id'] else [c for c in by_set[si] if c.rar == k]
        if not cs or not pct:
            continue
        lab = set_name(SETS[_SET_IDX[k]], l) if k in _SET_IDX and k != SETS[si]['id'] else (rar_txt(k, l) or k)
        lignes.append(f'<tr><th>{e(lab)}</th><td>{e(x["un"].format(x=fmt_n(max(1, round(100 / pct)), l)))}</td><td>{len(cs)}</td></tr>')
        for c in cs:
            if c.cote:
                phares.append((c, 100 / pct * len(cs)))
    if not lignes:
        return ''
    phares.sort(key=lambda t: -t[0].cote)
    li = ''.join(f'<li><span class="c"><a href="{card_path(c, l) if l in c.page_langs else card_path(c, "en")}">{e(c.names.get(l) or c.names.get("en") or "")}</a> '
                 f'<span class="n">{e(c.numlabel)}</span></span><span class="m">{e(x["ch"].format(x=fmt_n(round(n), l)))}</span><span class="p">{e(euros(c.cote, l))}</span></li>'
                 for c, n in phares[:5])
    return (f'<section class="taux"><h2>{e(x["h"])}</h2><table><thead><tr><th>{e(x["r"])}</th><th>{e(x["c"])}</th><th>{e(x["n"])}</th></tr></thead>'
            f'<tbody>{"".join(lignes)}</tbody></table>'
            + (f'<h3>{e(x["ph"])}</h3><ul class="cards">{li}</ul>' if li else '')
            + f'<p class="small">{e(x["src"].format(n=fmt_n(S0["n"], l), date=date_longue(S0["d"], l)))} '
              f'<a href="{e(S0["u"])}" rel="nofollow noopener" target="_blank">{e(x["lien"])}</a></p></section>')


# ---------- Pages des sets ----------
# « pokemon card list », « liste carte pokemon », « lista carte pokemon » : la recherche la plus fréquente sur les cartes au
# Royaume-Uni, parmi les premières en France et en Italie, presque toujours suivie du nom d'un set (Google Trends, 27/12/2026).
# 02/01/2027, suggestions de Google relevées dans les 5 pays (« delta reign … », « pokemon 151 … », « ascended heroes … ») : après le nom du set,
# on tape « card list », « chase cards » (« top chase » en France, « teuerste Karten », « carte più costose »), puis ETB, display ou booster box, bundle, prix.
SET_TX = {
    'fr': dict(t='Liste des cartes {set} : {n} cartes Pokémon, top chase et prix | CallIt!', t0='Liste des cartes {set} : les {n} cartes Pokémon | CallIt!',
               tc='Liste des cartes {set} : top chase et prix | CallIt!',
               d='Liste des cartes Pokémon {set} : numéros, raretés, prix.', d0='Liste des cartes Pokémon {set} : numéros, raretés, illustrateurs.',
               top='Top chase : {name} {num}, {cote}.', sc='Scellés : {x}.',
               h_li='Liste des cartes, top chase et prix', h_sc='Scellés {set}'),
    'en': dict(t='{set} card list: {n} Pokémon cards, chase cards and prices | CallIt!', t0='{set} card list: all {n} Pokémon cards | CallIt!',
               tc='{set} card list: chase cards and prices | CallIt!',
               d='{set} Pokémon card list: numbers, rarities, prices.', d0='{set} Pokémon card list: numbers, rarities, illustrators.',
               top='Top chase card: {name} {num}, {cote}.', sc='Sealed: {x}.',
               h_li='Card list, chase cards and prices', h_sc='{set} sealed products'),
    'de': dict(t='{set} Kartenliste: {n} Pokémon-Karten, teuerste Karten und Preise | CallIt!', t0='{set} Kartenliste: alle {n} Pokémon-Karten | CallIt!',
               tc='{set} Kartenliste: teuerste Karten und Preise | CallIt!',
               d='{set}, Pokémon-Kartenliste: Nummern, Seltenheiten, Preise.', d0='{set}, Pokémon-Kartenliste: Nummern, Seltenheiten, Illustratoren.',
               top='Teuerste Karte: {name} {num}, {cote}.', sc='Versiegelt: {x}.',
               h_li='Kartenliste, Chase Cards und Preise', h_sc='{set}: versiegelte Produkte'),
    'es': dict(t='Lista de cartas {set}: {n} cartas Pokémon, chase cards y precios | CallIt!', t0='Lista de cartas {set}: las {n} cartas Pokémon | CallIt!',
               tc='Lista de cartas {set}: chase cards y precios | CallIt!',
               d='Lista de cartas Pokémon {set}: números, rarezas, precios.', d0='Lista de cartas Pokémon {set}: números, rarezas, ilustradores.',
               top='La más cara: {name} {num}, {cote}.', sc='Sellado: {x}.',
               h_li='Lista de cartas, chase cards y precios', h_sc='Producto sellado {set}'),
    'it': dict(t='Lista carte {set}: {n} carte Pokémon, le più costose e i prezzi | CallIt!', t0='Lista carte {set}: le {n} carte Pokémon | CallIt!',
               tc='Lista carte {set}: le più costose e i prezzi | CallIt!',
               d='Lista carte Pokémon {set}: numeri, rarità, prezzi.', d0='Lista carte Pokémon {set}: numeri, rarità, illustratori.',
               top='La più costosa: {name} {num}, {cote}.', sc='Sigillati: {x}.',
               h_li='Lista carte, chase card e prezzi', h_sc='Prodotti sigillati {set}'),
}

# Scellés de chaque set, avec leur prix : display, bundle, ETB, ETB Pokémon Center, coffret ultra premium. Pas de booster à l'unité : l'appli n'en
# propose pas non plus (25/12/2026). Même prix que l'appli (sPrice, app/scelles.js) : la tendance Cardmarket. Écrit seulement s'il tient debout, car
# une vieille display ne se vend presque jamais (celle d'EX Dragon, 85 €, pour un booster à 546 €) : il faut au moins une offre en cours, une
# tendance pas loin sous cette offre, et une display pas bien moins chère que ses boosters. Sinon le produit est montré sans prix.
SC_TYPES = [
    ('display', r'Booster Box', dict(fr='Display', en='Booster box', de='Display', es='Booster box', it='Booster box')),
    ('etb', r'(?!.*(Pokémon Center|Empty)).*Elite Trainer Box( [(\[].*[)\]])?', dict(fr='ETB', en='ETB', de='Top-Trainer-Box', es='ETB', it='ETB')),
    ('etbpc', r'(?!.*Empty).*Pokémon Center.*Elite Trainer Box( [(\[].*[)\]])?', dict(fr='ETB Pokémon Center', en='Pokémon Center ETB', de='TTB Pokémon Center', es='ETB Pokémon Center', it='ETB Pokémon Center')),
    ('bundle', r'Booster Bundle( Version 1)?', dict(fr='Bundle', en='Booster bundle', de='Booster Bundle', es='Booster bundle', it='Booster bundle')),
    ('upc', r'(\w+ ex )?Ultra-Premium Collection', dict(fr='Coffret Ultra Premium', en='Ultra-Premium Collection', de='Ultra-Premium-Kollektion', es='Ultra-Premium Collection', it='Ultra-Premium Collection')),
    ('display18', r'Booster Box \(18 Boosters\)', dict(fr='Display (18)', en='Booster box (18)', de='Display (18)', es='Booster box (18)', it='Booster box (18)')),
]
SC_ASIE = re.compile(r'\b(japanese|jp|chinese|korean|thai|indonesian|simplified|traditional)\b|^(cs|csv|cbb)\d|^cs[a-z\d.]*c\b|^gem pack\b', re.I)  # SEAL_ASIA de app/scelles.js


def _scelles():
    """set -> [(type, produit, prix en centimes, photo)] ; plusieurs ETB du même set : la moins chère."""
    try:
        pp = json.load(open(os.path.join(ROOT, 'data/prix_plus.json'), encoding='utf-8'))
        sc = json.load(open(os.path.join(ROOT, 'data/sealed.json'), encoding='utf-8'))['items']
        ix = json.load(open(os.path.join(ROOT, 'salle3d/boites/index.json'), encoding='utf-8'))
    except Exception:
        return {}, ''
    ix = ix.get('p', {}) if ix.get('actif', True) else {}
    pos = {x: i for i, x in enumerate(pp['ids'])}
    mes = lambda id_: (pp['v']['trend'][pos[id_]] or 0, pp['v']['low'][pos[id_]] or 0) if id_ in pos else (0, 0)
    seul = {x[1][:-8]: mes(x[0])[0] for x in sc if x[1].endswith(' Booster')}   # prix d'un booster à l'unité, pour juger une display

    def prix(id_, nom):
        t, b = mes(id_)
        m = re.fullmatch(r'(.*) Booster Box( \(18 Boosters\))?', nom)
        if not b or t < 0.6 * b or (m and t < 0.35 * (18 if m.group(2) else 36) * seul.get(m.group(1), 0)):
            return 0
        return t
    # Le nom du produit commence par le nom anglais du set ; le plus long gagne (« Base Set 2 » avant « Base Set »)
    noms = sorted(((SETS[si]['name']['en'].replace('’', "'"), si) for si in by_set if SETS[si]['name'].get('en')), key=lambda x: -len(x[0]))
    out = defaultdict(dict)
    for it in sc:
        n = it[1].replace('’', "'")
        if it[7] or SC_ASIE.search(n):
            continue
        for essai in (n, re.sub(r'^(EX|Pokémon) ', '', n)):
            si = next((i for k, i in noms if re.match(re.escape(k) + r'(?![a-z0-9])', essai, re.I)), None)
            if si is not None:
                break
        else:
            continue
        reste = essai[len(SETS[si]['name']['en']):].lstrip(': ')
        ty = next((k for k, motif, _ in SC_TYPES if re.fullmatch(motif, reste)), None)
        p = prix(it[0], it[1])
        if not ty or (ty in out[si] and (not p or 0 < out[si][ty][1] <= p)):
            continue
        v, ph = ix.get(str(it[0])), None
        if v:
            f = ('relief/' if len(v) > 4 else '') + v[0] + '.webp'   # comme boiteSrc et boiteFace (app/scelles.js)
            if os.path.exists(os.path.join(ROOT, 'salle3d/boites', f)):
                ph = ('/salle3d/boites/' + f, v[1] or 1, 'etb' if len(v) > 3 and v[3] == 'b' and v[2] > 0 else 'booster')
        out[si][ty] = (it[0], p, ph)
    out = {si: [(k, *d[k]) for k, _, _ in SC_TYPES if k in d] for si, d in out.items()}
    # Sous-sets sortis dans les mêmes boîtes (Shiny Vault, Trainer Gallery, Classic Collection…), comme setBoite
    par_id = {SETS[si]['id']: si for si in by_set}
    for sid, si in par_id.items():
        pere = '30th' if sid == '30th-c' else 'sm115' if sid == 'sma' else sid[:-2] if re.fullmatch(r'cel25cc|swsh[\d.]+(sv|tg|gg)', sid) else None
        if pere and out.get(par_id.get(pere)):
            out[si] = out[par_id[pere]]
    return out, pp.get('jour') or ''


SCELLES, SC_JOUR = _scelles()
SC_NOM = {k: n for k, _, n in SC_TYPES}


def bloc_scelles(si, l, sn):
    lst = SCELLES.get(si)
    if not lst:
        return ''
    li = ''
    for k, id_, p, ph in lst:
        nom = e(SC_NOM[k][l])
        im = (f'<img class="{ph[2]}" loading="lazy" src="{ph[0]}" style="aspect-ratio:{ph[1]:.3f}" alt="{nom} {e(sn)}" onerror="this.remove()">' if ph else picto('jeux'))
        li += f'<a href="/#/scelle/{id_}" rel="nofollow"><span class="bx">{im}</span><span class="tn" title="{nom}">{nom}</span>' + (f'<span class="p">{e(euros(p, l))}</span>' if p else '') + '</a>'
    return f'<h2>{e(SET_TX[l]["h_sc"].format(set=sn))}</h2><div class="thumbs top scl">{li}</div>'


# ---------- Page d'un set : le même affichage que l'appli (02/01/2027, sa demande) ----------
# Cartes / Scellés / Taux de drop, valeur du set, raretés en symboles, grille ou liste, les plus chères d'abord (cartes-set.js).
# Les symboles viennent du code de l'appli lui-même (rarLogo, app/raretes.js), une fois par page (<symbol>), pour rester toujours les mêmes.
AP_TX = {
    'fr': dict(cartes='Cartes', sc='Scellés', tx='Taux de drop', val='Prix du set :', cocher='Cocher les cartes que j’ai', toutes='Toutes', rar='Rareté', autres='Autres',
               tri='Trier', d='prix décroissant', c='prix croissant', n='par numéro', g='Grille', li='Liste', sans='pas de cote'),
    'en': dict(cartes='Cards', sc='Sealed', tx='Pull rates', val='Set price:', cocher='Select the cards I own', toutes='All', rar='Rarity', autres='Others',
               tri='Sort', d='price: high to low', c='price: low to high', n='by number', g='Grid', li='List', sans='no price yet'),
    'de': dict(cartes='Karten', sc='Versiegelt', tx='Pull Rates', val='Set-Preis:', cocher='Meine Karten auswählen', toutes='Alle', rar='Seltenheit', autres='Andere',
               tri='Sortieren', d='Preis absteigend', c='Preis aufsteigend', n='nach Nummer', g='Raster', li='Liste', sans='kein Preis'),
    'es': dict(cartes='Cartas', sc='Sellados', tx='Probabilidades', val='Precio del set:', cocher='Marcar las cartas que tengo', toutes='Todas', rar='Rareza', autres='Otras',
               tri='Ordenar', d='precio descendente', c='precio ascendente', n='por número', g='Cuadrícula', li='Lista', sans='sin precio'),
    'it': dict(cartes='Carte', sc='Sigillati', tx='Pull rate', val='Prezzo del set:', cocher='Seleziona le carte che ho', toutes='Tutte', rar='Rarità', autres='Altre',
               tri='Ordina', d='prezzo decrescente', c='prezzo crescente', n='per numero', g='Griglia', li='Lista', sans='nessun prezzo'),
}


def logos_rarete():
    """Le symbole de chaque (set, rareté, carte), dessiné par app/raretes.js : {clé de carte: svg ou lettres}."""
    lot = [[k.key, k.rar or '', k.num, {x: k.set.get(x) for x in ('id', 'reg', 'serie', 'date')}] for ks in by_set.values() for k in ks]
    js = ("const fs=require('fs'),vm=require('vm');const lot=JSON.parse(fs.readFileSync(0,'utf8'));const rars=[...new Set(lot.map(x=>x[1]))];"
          "const f=vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8')+';rarLogo',{PKM:true,DB:{rars}});"
          "const o={};for(const [k,r,num,set] of lot)o[k]=f({r:rars.indexOf(r),num,set});process.stdout.write(JSON.stringify(o));")
    r = subprocess.run(['node', '-e', js, os.path.join(ROOT, 'app', 'raretes.js')], input=json.dumps(lot), capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


LOGOS = logos_rarete()
RAR_BASE = {'Common': 0, 'Uncommon': 1, 'Rare': 2, 'Rare Holo': 3, 'Holo Rare': 3}   # même ordre des raretés que cartes-set.js
VUE_ICO = {'g': '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
           'l': '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'}


def corps_set(si, ks, l, sn, tot, note):
    t, x = T[l], AP_TX[l]
    sprite = {}

    def logo(k):
        h = LOGOS.get(k.key) or ''
        m = re.match(r'<svg viewBox="([^"]+)" width="([^"]+)" height="([^"]+)" aria-hidden="true">(.*)</svg>$', h, re.S)
        if not m:
            return h
        n = sprite.setdefault(m.group(4), (f'rs{len(sprite)}', m.group(1)))[0]
        return f'<svg viewBox="{m.group(1)}" width="{float(m.group(2)):g}" height="{m.group(3)}" aria-hidden="true"><use href="#{n}"/></svg>'

    rs = {}
    for i, k in enumerate(ks):
        nom = rar_txt(k.rar, l) or ''
        g = rs.setdefault(nom, dict(nom=nom or x['autres'], sym=logo(k) if nom else '', n=0, pos=0, base=RAR_BASE.get(k.rar) if nom else -1))
        g['n'] += 1
        g['pos'] += i
    rang = sorted(rs, key=lambda c: -(rs[c]['base'] if rs[c]['base'] is not None else 10 + rs[c]['pos'] / rs[c]['n']))
    num = {c: i for i, c in enumerate(rang)}
    puces = ''
    if len(rang) > 1:
        puces = (f'<div class="chips" role="group" aria-label="{e(x["rar"])}"><button type="button" class="chip" data-r="" aria-pressed="true">{e(x["toutes"])}</button>' + ''.join(
            f'<button type="button" class="chip" data-r="{num[c]}" aria-pressed="false"' + (f' aria-label="{e(g["nom"])} : {g["n"]}" title="{e(g["nom"])}"' if g['sym'] else '') + '>'
            + (f'<span class="rs-s">{g["sym"]}</span>' if g['sym'] else e(g['nom'])) + f'<span class="st-n">{g["n"]}</span></button>' for c, g in ((c, rs[c]) for c in rang)) + '</div>')
    ordre = {id(k): i for i, k in enumerate(ks)}
    li = ''
    for k in sorted(ks, key=lambda k: (-(k.cote or 0), ordre[id(k)])):
        loc = nom_local(k, l)
        nom = loc or k.names.get('en') or next(iter(k.names.values()), k.num)
        vers = l if l in k.page_langs else 'en'   # un nom déduit n'a pas de fiche à lui : lien vers la fiche anglaise
        href = card_path(k, vers) if vers in k.page_langs else None
        etr = not loc and l != 'en'
        im, r, sym = img_url(k, l), rar_txt(k.rar, l), logo(k)
        a = (f'<a class="nm" href="{href}"' + (' hreflang="en"' if vers != l else '') + (' lang="en"' if etr else '') + f'>{e(nom)}</a>') if href else f'<span class="nm">{e(nom)}</span>'
        li += (f'<li data-p="{k.cote or 0}" data-n="{ordre[id(k)]}" data-r="{num[r or ""]}"><span class="im">' + (f'<img loading="lazy" src="{e(im)}" width="245" height="342" alt="" onerror="this.remove()">' if im else '') + '</span>'
               f'<span class="nl">{a}' + (f'<span class="rs-s" role="img" aria-label="{e(r)}" title="{e(r)}">{sym}</span>' if sym and r else '')
               + (f' <abbr class="en" title="{e(t["en_only"])}">EN</abbr>' if etr else '') + '</span>'
               f'<span class="pn">' + (f'<b>{e(euros(k.cote, l))}</b>' if k.cote else f'<span>{e(x["sans"])}</span>') + f'<span>{e(k.numlabel)}</span></span>'
               + (f'<a class="il" href="{ill_path(k.ill, l)}">{e(k.ill)}</a>' if k.ill else '') + '</li>')
    sc, tx = bloc_scelles(si, l, sn), bloc_taux(si, l)
    onglets = [('cartes', x['cartes'])] + ([('scelles', x['sc'])] if sc else []) + ([('taux', x['tx'])] if tx else [])
    face = ('<div class="face" role="tablist">' + ''.join(f'<a role="tab" href="#{i}" aria-selected="{"true" if i == "cartes" else "false"}">{e(n)}</a>' for i, n in onglets) + '</div>') if len(onglets) > 1 else ''
    ico = lambda c: f'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{VUE_ICO[c]}</svg>'
    defs = ''.join(f'<symbol id="{n}" viewBox="{vb}">{d}</symbol>' for d, (n, vb) in sprite.items())
    return (f'<div class="ap"><svg class="sr" aria-hidden="true">{defs}</svg><h1>{e(sn)}</h1><h2 class="sub">{e(SET_TX[l]["h_li"])}</h2>{face}'
            f'<section id="cartes"><p class="st-haut"><span>' + (f'{e(x["val"])} <b>{e(euros(tot, l))}</b>' if tot else '') + f'</span><a href="/#/set/{si}" rel="nofollow">{e(x["cocher"])}</a></p>{puces}'
            f'<div class="res"><h2>{e(combien(t, len(ks)))}</h2><select aria-label="{e(x["tri"])}"><option value="p">{e(x["d"])}</option><option value="c">{e(x["c"])}</option><option value="n">{e(x["n"])}</option></select>'
            f'<span class="vue"><button type="button" data-vue="g" aria-pressed="true" aria-label="{e(x["g"])}">{ico("g")}</button><button type="button" data-vue="l" aria-pressed="false" aria-label="{e(x["li"])}">{ico("l")}</button></span></div>'
            f'<ul class="ap-g">{li}</ul></section>' + (f'<section id="scelles">{sc}</section>' if sc else '') + (f'<section id="taux">{tx}</section>' if tx else '')
            + f'<p class="small">{e(note)}</p></div><script src="/page-set.js?v={ver("page-set.js")}" defer></script>')


# Nom tapé par les gens quand il n'est pas dans le nom officiel du set
SET_RECH = {'30th': {'fr': '30 ans', 'en': '30th Anniversary'}}
order_sets = sorted(by_set, key=lambda si: (SETS[si].get('date') or '', SETS[si]['id']), reverse=True)
for si in order_sets:
    s, ks = SETS[si], by_set[si]
    alts = {l: set_path(si, l) for l in set_langs[si]}
    for l in set_langs[si]:
        t, sn = T[l], set_name(s, l)
        n = len(ks)
        # Titre et description avec les mots que les gens tapent (Google Trends, 27/12/2026)
        cotees = [k for k in ks if k.cote]
        sn = ' '.join(sn.split())
        sr = SET_RECH.get(s['id'], {}).get(l)
        nom = f'{sn} ({sr})' if sr else sn
        sx = SET_TX[l]
        title = sx['t' if len(cotees) * 2 >= n else 't0'].format(set=nom, n=n)
        if len(title) > 80 and len(cotees) * 2 >= n:   # nom long : sans le nombre de cartes, pour que Google ne coupe pas « top chase et prix »
            title = sx['tc'].format(set=nom)
        par = ', '.join(x for x in (sr, year(s) if year(s) not in sn else '') if x)
        desc = sx['d' if cotees else 'd0'].format(set=f'{sn} ({par})' if par else sn)
        if cotees:
            top = max(cotees, key=lambda k: k.cote)
            desc += ' ' + sx['top'].format(name=nom_local(top, l) or top.names.get('en') or '', num=top.numlabel, cote=euros(top.cote, l))
        cles = [x for x in SCELLES.get(si, []) if x[2]]
        cles = [x for x in cles if x[0] in ('etb', 'display')] or cles[:1]
        if cles:
            desc += ' ' + sx['sc'].format(x=', '.join(f'{SC_NOM[k][l]} {euros(p, l)}' for k, _, p, _ in cles))
        # Cartes secrètes : numérotées au-delà du total imprimé (« 104/103 »), comme sur les cartes elles-mêmes
        sec = sum(1 for k in ks if k.num.isdigit() and s.get('count') and int(k.num) > s['count'])
        nb = combien(t, n) + (' ' + t['secret'].format(base=n - sec, sec=sec) if sec else '')
        # Valeur du set : la cote d'un exemplaire de chaque carte cotée
        tot = sum(k.cote for k in ks if k.cote)
        sans = sum(1 for k in ks if not k.cote)
        tx = bloc_taux(si, l)
        if tx:
            desc += TX_DROP[l]['d']
        desc += ' ' + APPLI[l]
        # En bas, en petit : date, cartes secrètes, cartes sans cote et source des prix
        note = ' · '.join(x for x in (date_longue(s['date'], l) if s.get('date') else '', nb, t['sans_cote'].format(n=sans) if sans else '', t['source'].format(date=date_cote(l)) if cotees else '') if x)
        body = corps_set(si, ks, l, sn, tot, note)
        crumbs = [('CallIt!', f'/{l}/'), (t['sets'], f'/{l}/set/'), (sn, set_path(si, l))]
        write(set_path(si, l), page(l, alts, title, desc, body, crumbs, appli=f'/#/recherche?set={si}'), l)

# Caméos : cartes où un Pokémon est dessiné sans en être le sujet (data/cameos.json, outils/cameos.py)
CAMEOS, CAMEOS_SRC = {}, ''
try:
    _cd = json.load(open(os.path.join(ROOT, 'data/cameos.json'), encoding='utf-8'))
    _par_cle = {k.key: k for k in cards}
    CAMEOS_SRC = _cd.get('src', '')
    for _dex, _cles in _cd.get('d', {}).items():
        _ks = [_par_cle[x] for x in _cles if x in _par_cle]
        if _ks:
            CAMEOS[int(_dex)] = sorted(_ks, key=lambda k: (k.set.get('date') or '', numkey(k)))
except Exception:
    pass

# ---------- Pages des Pokémon ----------
for dex in sorted(species):
    ks = sorted(species[dex], key=lambda k: (k.set.get('date') or '', numkey(k)))
    langs = [l for l in LANGS if l in species_name[dex] and any(l in k.page_langs for k in ks)]
    alts = {l: poke_path(dex, l) for l in langs}
    for l in langs:
        t, nm = T[l], species_name[dex][l]
        title = t['t_poke'].format(name=nm, n=len(ks))
        px, cot = POKE_TX[l], sorted((k for k in ks if k.cote), key=lambda k: -k.cote)
        if len(ks) == 1:
            desc = px['d1'].format(name=nm)
        elif len(cot) > 1:
            desc = px['d'].format(n=len(ks), name=nm, bas=euros(cot[-1].cote, l), haut=euros(cot[0].cote, l))
        else:
            desc = px['d0'].format(n=len(ks), name=nm)
        desc += ' ' + APPLI[l]
        intro = ''
        if len(ks) > 1:
            ns = len({(k.set.get('id'), k.set.get('reg')) for k in ks})
            ans = sorted(year(k.set) for k in ks if year(k.set))
            a = [px['sets'].format(n=len(ks), s=ns, a0=ans[0], a1=ans[-1]) if ns > 1 and ans and ans[0] != ans[-1] else
                 px['sets1'].format(n=len(ks), a0=ans[0]) if ns == 1 and ans else e(combien(t, len(ks)))]
            if len(cot) > 1:
                a.append(f'<span class="nw">{e(px["px"].format(bas=euros(cot[-1].cote, l), haut=euros(cot[0].cote, l)))}</span>')
            intro = f'<p class="sub">{" ".join(a)}</p>'
        body = f'<h1>{e(nm)} <span class="num">#{dex}</span></h1>{intro or '<p class="sub">' + e(combien(t, len(ks))) + '</p>'}{liste_cartes(ks, l)}'
        cam = CAMEOS.get(dex, [])
        if cam:
            body += (f'<h2 id="cameos">{e(t["cameos"])}</h2><p class="sub">{e(t["cameos_d"].format(name=nm))}</p><ul class="cards">{"".join(card_li(k, l) for k in cam)}</ul>'
                     f'<p class="small">{e(t["cameos_src"].format(src=CAMEOS_SRC))}</p>')
        crumbs = [('CallIt!', f'/{l}/'), (t['pokemons'], f'/{l}/pokemon/'), (nm, poke_path(dex, l))]
        write(poke_path(dex, l), page(l, alts, title, desc, body, crumbs), l)

# ---------- Pages des illustrateurs ----------
ill_list = sorted(ill_cards, key=lambda n: n.lower())
for name in ill_list:
    ks = sorted(ill_cards[name], key=lambda k: (k.set.get('date') or '', numkey(k)), reverse=True)
    alts = {l: ill_path(name, l) for l in LANGS}
    for l in LANGS:
        t = T[l]
        title = t['t_ill1' if len(ks) == 1 else 't_ill'].format(name=name, n=len(ks))
        desc = t['d_ill1' if len(ks) == 1 else 'd_ill'].format(name=name, n=len(ks)) + ' ' + APPLI[l]
        body = f'<h1>{e(name)}</h1><p class="sub">{e(combien(t, len(ks)))}</p>{liste_cartes(ks, l)}'
        crumbs = [('CallIt!', f'/{l}/'), (t['illustrators'], f'/{l}/{t["ill"]}/'), (name, ill_path(name, l))]
        write(ill_path(name, l), page(l, alts, title, desc, body, crumbs), l)

# ---------- Guides (articles écrits à la main) ----------
# Source : guides/<langue>/<nom>.html = un commentaire JSON (id, titre, h1, description, chapo, date, et « maj » ou « ordre » si besoin)
# puis le corps de l'article en HTML. Le même « id » dans deux langues relie les traductions (hreflang).
# Les liens partenaires portent rel="sponsored nofollow" et la mention « lien partenaire ».
GT = {
    'fr': dict(dir='guides', name='Guides', t_index='Guides pour collectionneurs de cartes | CallIt!',
               d_index='Conseils simples pour commencer, protéger, vérifier et estimer ta collection de cartes Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon et cartes de sport.',
               home='Guides pour bien collectionner', all='Autres guides', upd='Mis à jour le {0}'),
    'it': dict(dir='guide', name='Guide', t_index='Guide per collezionisti di carte | CallIt!',
               d_index='Consigli semplici per iniziare, proteggere, verificare e valutare la tua collezione di carte Pokémon, Magic, Yu-Gi-Oh!, One Piece, Lorcana, Flesh and Blood, Riftbound, Gundam, Digimon e carte sportive.',
               home='Guide per collezionare', all='Altre guide', upd='Aggiornata il {0}'),
    'en': dict(dir='guides', name='Guides', t_index='Guides for card collectors | CallIt!', d_index='Simple advice to start, protect, check and value your card collection.',
               home='Collecting guides', all='More guides', upd='Updated {0}'),
    'de': dict(dir='ratgeber', name='Ratgeber', t_index='Ratgeber für Kartensammler | CallIt!', d_index='Einfache Tipps zum Starten, Schützen, Prüfen und Bewerten deiner Kartensammlung.',
               home='Ratgeber zum Sammeln', all='Weitere Ratgeber', upd='Aktualisiert am {0}'),
    'es': dict(dir='guias', name='Guías', t_index='Guías para coleccionistas de cartas | CallIt!', d_index='Consejos sencillos para empezar, proteger, comprobar y valorar tu colección de cartas.',
               home='Guías para coleccionar', all='Más guías', upd='Actualizada el {0}'),
}
# Liste des guides (01/01/2027, retour de Jérémie : « ça donne vraiment pas envie de cliquer »). Quatre parties ; par guide, un titre court et une
# image : img/guides/<id>.webp (liste) et <id>-l.webp (haut de l'article), faites par outils/images_guides/. Un nouveau guide s'ajoute ici.
GPARTIES = [
    (dict(fr='Prix et vente', it='Prezzi e vendita', en='Prices and selling', de='Preise und Verkauf', es='Precios y venta'), {
        'valeur-carte': dict(fr='Combien vaut ma carte ?', it='Quanto vale la mia carta?', en='How much is my card worth?', de='Was ist meine Karte wert?', es='¿Cuánto vale mi carta?'),
        'cote-cours-cartes': dict(fr='Trouver le vrai prix', it='Trovare il prezzo vero', en='Finding the real price'),
        'vendre': dict(fr='Vendre ses cartes', it='Vendere le carte', en='Selling your cards', de='Karten verkaufen', es='Vender tus cartas'),
        'plus-cheres': dict(fr='Les cartes les plus chères', it='Le carte più costose', en='The most expensive cards', de='Die teuersten Karten', es='Las cartas más caras')}),
    (dict(fr='Vérifier et faire grader', it='Verificare e gradare', en='Checking and grading', de='Prüfen und graden', es='Comprobar y gradear'), {
        'fausse-carte': dict(fr='Reconnaître une fausse carte', it='Riconoscere una carta falsa', en='Spotting a fake card', de='Gefälschte Karten erkennen', es='Detectar una carta falsa'),
        'carte-rare': dict(fr='Savoir si une carte est rare', it='Capire se una carta è rara', en='Telling if a card is rare', de='Seltene Karten erkennen', es='Saber si una carta es rara'),
        'gradation': dict(fr='Faire grader une carte', it='Gradare una carta', en='Getting a card graded', de='Karten graden lassen', es='Gradear una carta'),
        'estimer-note-psa': dict(fr='Estimer sa note PSA', it='Stimare il voto PSA', en='Estimating the PSA grade')}),
    (dict(fr='Collectionner', it='Collezionare', en='Collecting', de='Sammeln', es='Coleccionar'), {
        'commencer-collection-pokemon': dict(fr='Commencer une collection', it='Iniziare una collezione', en='Starting a collection', de='Eine Sammlung starten', es='Empezar una colección'),
        'application-collection': dict(fr='Choisir une appli', it="Scegliere un'app", en='Choosing an app'),
        'suivre-set': dict(fr='Compléter un set', it='Completare un set', en='Completing a set'),
        'proteger-ranger': dict(fr='Protéger et ranger', it='Conservare e ordinare', en='Protecting and storing', de='Schützen und aufbewahren', es='Proteger y guardar'),
        'selection-accessoires': dict(fr='Le matériel', it='Gli accessori', en='The gear', de='Das Zubehör', es='El material'),
        'japonaise-ou-francaise': dict(fr='Japonaise ou française ?', it='Giapponese o italiana?', en='Japanese or English?', de='Japanisch oder deutsch?', es='¿Japonesa o española?')}),
    (dict(fr='Séries et autres jeux', it='Serie e altri giochi', en='Sets and other games', de='Serien und andere Spiele', es='Series y otros juegos'), {
        '30-ans': dict(fr='Les 30 ans de Pokémon', it='I 30 anni dei Pokémon', en='30 years of Pokémon', de='30 Jahre Pokémon', es='30 años de Pokémon'),
        'one-piece': dict.fromkeys(LANGS, 'One Piece'),
        'magic-yugioh': dict(fr='Magic et Yu-Gi-Oh!', it='Magic e Yu-Gi-Oh!', en='Magic and Yu-Gi-Oh!', de='Magic und Yu-Gi-Oh!', es='Magic y Yu-Gi-Oh!'),
        'sport': dict(fr='Foot et F1', it='Calcio e F1', en='Football and F1', de='Fußball und F1', es='Fútbol y F1')}),
]
GCACHES = {'sport'}  # hors de la liste (Jérémie, 01/01/2027 : le sport est caché dans l'appli) ; la page garde son adresse pour Google
GCOURT = {i: t for _, gp in GPARTIES for i, t in gp.items()}


def lignes_guides(gs, l):
    """Lignes « image, titre court, flèche », comme celles des Réglages de l'appli."""
    return '<ul class="gl">' + ''.join(
        f'<li><a href="{g["path"]}"><img src="/img/guides/{g["id"]}.webp" width="96" height="72" loading="lazy" alt=""><span>{e(GCOURT[g["id"]][l])}</span>'
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<path d="M9 6l6 6-6 6"/></svg></a></li>' for g in gs) + '</ul>'


# Liens partenaires dans les guides : on écrit <a data-amazon="recherche">texte</a> ou <a data-ebay="recherche">texte</a>,
# le générateur met le bon site du pays de la langue, l'identifiant partenaire, rel="sponsored" et la mention.
AMZ = {'fr': ('fr', 'callitcards0b-21'), 'it': ('it', 'callitcards-21'), 'de': ('de', 'callitcards04-21'), 'es': ('es', 'callitcards06-21'), 'en': ('co.uk', 'callitcards0c-21')}
EBAY = {'fr': ('fr', '709-53476-19255-0'), 'it': ('it', '724-53478-19255-0'), 'de': ('de', '707-53477-19255-0'), 'es': ('es', '1185-53479-19255-0'), 'en': ('co.uk', '710-53481-19255-0')}
EPN_CAMPID = '5339262505'
PART = {'fr': 'lien partenaire', 'it': 'link partner', 'en': 'affiliate link', 'de': 'Partnerlink', 'es': 'enlace de afiliado'}
AMZ_MENTION = {'fr': 'En tant que Partenaire Amazon, CallIt! réalise un bénéfice sur les achats remplissant les conditions requises.',
               'it': 'In qualità di Affiliato Amazon, CallIt! riceve un guadagno dagli acquisti idonei.',
               'en': 'As an Amazon Associate, CallIt! earns from qualifying purchases.',
               'de': 'Als Amazon-Partner verdient CallIt! an qualifizierten Verkäufen.',
               'es': 'Como Afiliado de Amazon, CallIt! obtiene ingresos por las compras adscritas que cumplen los requisitos aplicables.'}
# Bloc « Pour t'équiper » en bas de chaque guide : (nom, recherche Amazon)
EQUIP = {
    'fr': ('Pour t\'équiper', [('Pochettes souples (sleeves)', 'sleeves cartes pokemon'), ('Toploaders (étuis rigides)', 'toploader cartes'),
           ('Étuis aimantés', 'etui magnetique carte 35pt'), ('Classeur à pochettes', 'classeur cartes 9 cases'), ('Boîte de rangement', 'boite rangement cartes a collectionner')]),
    'it': ('Per attrezzarti', [('Bustine protettive (sleeves)', 'bustine protettive carte pokemon'), ('Toploader (porta carte rigidi)', 'toploader carte'),
           ('Porta carte magnetici', 'porta carte magnetico 35pt'), ('Raccoglitore a tasche', 'raccoglitore carte 9 tasche'), ('Scatola porta carte', 'scatola porta carte collezionabili')]),
    'en': ('Gear up', [('Card sleeves', 'pokemon card sleeves'), ('Toploaders', 'toploaders trading cards'),
           ('Magnetic card holders', 'magnetic card holder 35pt'), ('Card binder', 'card binder 9 pocket'), ('Storage box', 'trading card storage box')]),
    'de': ('Zubehör', [('Kartenhüllen (Sleeves)', 'pokemon karten hüllen'), ('Toploader', 'toploader karten'),
           ('Magnetische Kartenhalter', 'magnetischer kartenhalter 35pt'), ('Sammelalbum', 'sammelalbum karten 9 fächer'), ('Aufbewahrungsbox', 'aufbewahrungsbox sammelkarten')]),
    'es': ('Para equiparte', [('Fundas (sleeves)', 'fundas cartas pokemon'), ('Toploaders', 'toploader cartas'),
           ('Fundas magnéticas', 'funda magnetica carta 35pt'), ('Carpeta de 9 bolsillos', 'carpeta cartas 9 bolsillos'), ('Caja para cartas', 'caja almacenamiento cartas coleccionables')]),
}


def amz_url(l, q):
    d, tag = AMZ[l]
    return f'https://www.amazon.{d}/s?k={urllib.parse.quote_plus(q)}&tag={tag}'


def ebay_url(l, q):
    d, rot = EBAY[l]
    return f'https://www.ebay.{d}/sch/i.html?_nkw={urllib.parse.quote_plus(q)}&mkcid=1&mkrid={rot}&campid={EPN_CAMPID}&toolid=10001&mkevt=1'


def amz_q(qs):
    """Attribut data-q : la même recherche dans chaque langue, pour que amazon-pays.js envoie le lecteur vers l'Amazon de son pays."""
    return f' data-q="{e(json.dumps(qs, ensure_ascii=False, separators=(",", ":")))}"' if qs else ''


def liens_partenaires(body, l, gid=None):
    n = [0]

    def rep(m):
        if m.group(1) == 'amazon':
            qs = {x: AMZQ[gid][x][n[0]] for x in AMZQ.get(gid, {}) if len(AMZQ[gid][x]) > n[0]}
            n[0] += 1
            return (f'<a href="{e(amz_url(l, m.group(2)))}"{amz_q(qs)} rel="sponsored nofollow noopener" target="_blank">{m.group(3)}</a>'
                    f' <span class="part">{e(PART[l])}</span>')
        return f'<a href="{e(ebay_url(l, m.group(2)))}" rel="sponsored nofollow noopener" target="_blank">{m.group(3)}</a> <span class="part">{e(PART[l])}</span>'
    return re.sub(r'<a data-(amazon|ebay)="([^"]+)">(.*?)</a>', rep, body)


# Pictogrammes dessinés par CallIt! pour les accessoires (Amazon interdit de reprendre ses photos sans son API officielle,
# ouverte seulement après 10 ventes en 30 jours) : même ordre que EQUIP.
PICTO = [
    '<rect x="10" y="8" width="12" height="18" rx="1.5"/><path d="M7 5v22a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V5"/>',
    '<rect x="7" y="4" width="18" height="24" rx="1"/><rect x="10" y="8" width="12" height="17" rx=".5"/><path d="M14 4a2 2 0 0 0 4 0"/>',
    '<rect x="6" y="3" width="20" height="26" rx="3"/><rect x="10" y="7" width="12" height="17" rx="1"/><path d="M13 27h6"/>',
    '<rect x="6" y="4" width="21" height="24" rx="2"/><path d="M9 4v24M12 10h12M12 16h12M12 22h12M16 7v18M20 7v18"/>',
    '<path d="M5 11l11-5 11 5v13l-11 5-11-5z"/><path d="M5 11l11 5 11-5M16 16v13"/>',
]
VOIR_AMZ = 'Amazon ↗'


def bloc_equipement(l):
    titre, items = EQUIP[l]
    li = ''.join(f'<li><a href="{e(amz_url(l, q))}"{amz_q({x: EQUIP[x][1][i][1] for x in EQUIP})} rel="sponsored nofollow noopener" target="_blank">'
                 f'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">{PICTO[i]}</svg>'
                 f'<span>{e(n)}</span><small>{VOIR_AMZ}</small></a></li>'
                 for i, (n, q) in enumerate(items))
    return (f'<section class="equip"><div class="tete"><h2>{e(titre)}</h2><span class="part">{e(PART[l])}</span></div><ul class="pictos">{li}</ul>'
            + (f'<p class="voirsel"><a href="{SEL_LIEN[l][1]}">{e(SEL_LIEN[l][0])} →</a></p>' if l in SEL_LIEN else '')
            + f'<p class="small">{e(AMZ_MENTION[l])}</p></section>')


# Page « Le matériel » (guide id selection-accessoires, 31/12/2026 ; avant : « Notre sélection »). Chaque objet a un lien eBay
# (une recherche) et un lien Amazon ; le pays du lecteur est reconnu et se change en haut (amazon-pays.js). Fiches Amazon (ASIN)
# vérifiées le 04/12/2026 sur Amazon.fr, .it et .co.uk seulement : ailleurs, ou sans ASIN, une recherche. Sans photo ni prix
# (règle Amazon : seulement via la Creators API, après 10 ventes en 30 jours). Marqueur <!--materiel--> dans le corps du guide.
P_SEL = {
    'perfect': '<rect x="10" y="7" width="12" height="18" rx="1"/><rect x="8.5" y="5.5" width="15" height="21" rx="1.5" stroke-dasharray="2 2"/>',
    'saver': '<path d="M8 6h16v22H8z"/><path d="M8 9h16"/><rect x="11" y="12" width="10" height="13" rx=".5"/>',
    'loupe': '<circle cx="13" cy="13" r="7"/><path d="M18 18l8 8"/><path d="M10 11a3 3 0 0 1 3-3"/>',
    'gradee': '<rect x="4" y="9" width="24" height="17" rx="2"/><path d="M4 14h24M10 14v12M16 14v12M22 14v12"/><path d="M12 9V6h8v3"/>',
    'deck': '<rect x="8" y="7" width="16" height="21" rx="2"/><path d="M8 12h16"/><path d="M13 4h6v3h-6z"/>',
    'silice': '<rect x="7" y="6" width="18" height="21" rx="2"/><path d="M7 10h18"/><path d="M16 14c2.4 2.8 3.4 4.2 3.4 5.6a3.4 3.4 0 0 1-6.8 0c0-1.4 1-2.8 3.4-5.6z"/>',
    'hygro': '<circle cx="16" cy="16" r="11"/><path d="M16 16l4.5-5"/><path d="M8.5 18.5h2M21.5 18.5h2M16 8v2"/><path d="M13 22h6"/>',
    'jeu': '<rect x="7" y="8" width="13" height="18" rx="1.5"/><rect x="12" y="5" width="13" height="18" rx="1.5"/>',
}
SEL_PICTO = {'pochettes': PICTO[0], 'toploaders': PICTO[1], 'aimantes': PICTO[2], 'classeur': PICTO[3], 'boite': PICTO[4], **P_SEL}
# (groupe, ASIN ou None, pictogramme, recherche (en : aussi pour les pays sans langue à nous), {langue: (nom, précision)})
MATERIEL = [
    ('proteger', 'B0002TT3N4', 'pochettes', {'en': 'ultra pro penny sleeves 100', 'fr': 'ultra pro pochettes souples cartes 100', 'it': 'ultra pro bustine protettive carte 100', 'de': 'ultra pro soft sleeves kartenhüllen 100', 'es': 'ultra pro fundas cartas 100'},
     {'fr': ('Pochettes souples', 'Ultra Pro, 100'), 'it': ('Bustine morbide', 'Ultra Pro, 100'), 'en': ('Penny sleeves', 'Ultra Pro, 100'), 'de': ('Weiche Hüllen', 'Ultra Pro, 100'), 'es': ('Fundas blandas', 'Ultra Pro, 100')}),
    ('proteger', 'B00NU5F7U0', 'perfect', {'en': 'kmc perfect size sleeves'},
     {'fr': ('Pochettes ajustées', 'KMC, 300'), 'it': ('Bustine aderenti', 'KMC, 300'), 'en': ('Inner sleeves', 'KMC, 300'), 'de': ('Innenhüllen', 'KMC, 300'), 'es': ('Fundas ajustadas', 'KMC, 300')}),
    ('proteger', 'B004KHV24W', 'toploaders', {'en': 'ultra pro toploader 25'},
     {'fr': ('Toploaders', 'Ultra Pro, 25'), 'it': ('Toploader', 'Ultra Pro, 25'), 'en': ('Toploaders', 'Ultra Pro, 25'), 'de': ('Toploader', 'Ultra Pro, 25'), 'es': ('Toploaders', 'Ultra Pro, 25')}),
    ('proteger', 'B073G9MZSZ', 'aimantes', {'en': 'ultra pro one touch 35pt'},
     {'fr': ('Étuis aimantés', 'Ultra Pro 35pt, 5'), 'it': ('Custodie magnetiche', 'Ultra Pro 35pt, 5'), 'en': ('Magnetic holders', 'Ultra Pro 35pt, 5'), 'de': ('Magnethalter', 'Ultra Pro 35pt, 5'), 'es': ('Fundas magnéticas', 'Ultra Pro 35pt, 5')}),
    ('humidite', None, 'silice', {'en': 'silica gel sachets', 'fr': 'sachets gel de silice', 'it': 'bustine gel di silice', 'de': 'silicagel beutel', 'es': 'bolsitas gel de sílice'},
     {'fr': ('Sachets de silice', 'Air trop humide'), 'it': ('Bustine di silice', 'Aria troppo umida'), 'en': ('Silica gel sachets', 'Air too humid'), 'de': ('Silicagel-Beutel', 'Zu feuchte Luft'), 'es': ('Bolsitas de sílice', 'Aire muy húmedo')}),
    ('humidite', None, 'hygro', {'en': 'mini digital hygrometer', 'fr': 'mini hygromètre numérique', 'it': 'mini igrometro digitale', 'de': 'mini hygrometer digital', 'es': 'mini higrómetro digital'},
     {'fr': ('Hygromètre', "Mesure l'humidité"), 'it': ('Igrometro', "Misura l'umidità"), 'en': ('Hygrometer', 'Measures humidity'), 'de': ('Hygrometer', 'Misst die Feuchte'), 'es': ('Higrómetro', 'Mide la humedad')}),
    ('ranger', 'B071V91LGC', 'classeur', {'en': 'vault x binder 9 pocket', 'fr': 'vault x classeur 9 cases', 'it': 'vault x raccoglitore 9 tasche', 'de': 'vault x sammelalbum 9 fächer', 'es': 'vault x carpeta 9 bolsillos'},
     {'fr': ('Classeur 9 cases', 'Vault X, 360 cartes'), 'it': ('Album 9 tasche', 'Vault X, 360 carte'), 'en': ('9-pocket binder', 'Vault X, 360 cards'), 'de': ('Album, 9 Fächer', 'Vault X, 360 Karten'), 'es': ('Álbum 9 bolsillos', 'Vault X, 360 cartas')}),
    ('ranger', 'B07S95HXP1', 'classeur', {'en': 'vault x binder 4 pocket', 'fr': 'vault x classeur 4 cases', 'it': 'vault x raccoglitore 4 tasche', 'de': 'vault x sammelalbum 4 fächer', 'es': 'vault x carpeta 4 bolsillos'},
     {'fr': ('Classeur 4 cases', 'Vault X, 160 cartes'), 'it': ('Album 4 tasche', 'Vault X, 160 carte'), 'en': ('4-pocket binder', 'Vault X, 160 cards'), 'de': ('Album, 4 Fächer', 'Vault X, 160 Karten'), 'es': ('Álbum 4 bolsillos', 'Vault X, 160 cartas')}),
    ('ranger', 'B09JHGXCWH', 'boite', {'en': 'bcw 800 count card box'},
     {'fr': ('Boîtes en carton', 'BCW, 800 cartes'), 'it': ('Scatole di cartone', 'BCW, 800 carte'), 'en': ('Cardboard boxes', 'BCW, 800 cards'), 'de': ('Kartons', 'BCW, 800 Karten'), 'es': ('Cajas de cartón', 'BCW, 800 cartas')}),
    ('ranger', 'B0D5QSN1QR', 'gradee', {'en': 'graded card storage box', 'fr': 'boite rangement cartes gradées', 'it': 'valigetta carte gradate', 'de': 'graded karten box', 'es': 'caja cartas gradeadas'},
     {'fr': ('Boîte pour gradées', 'PSA, CGC, BGS'), 'it': ('Box per gradate', 'PSA, CGC, BGS'), 'en': ('Graded card box', 'PSA, CGC, BGS'), 'de': ('Box für Slabs', 'PSA, CGC, BGS'), 'es': ('Caja para gradeadas', 'PSA, CGC, BGS')}),
    ('grader', 'B078SDLMQK', 'saver', {'en': 'card saver 1 semi rigid'},
     {'fr': ('Card Saver 1', 'Semi-rigides, 50'), 'it': ('Card Saver 1', 'Semirigidi, 50'), 'en': ('Card Saver 1', 'Semi-rigid, 50'), 'de': ('Card Saver 1', 'Halbstarr, 50'), 'es': ('Card Saver 1', 'Semirrígidos, 50')}),
    ('grader', 'B01GZZWQYG', 'loupe', {'en': '10x loupe led', 'fr': 'loupe 10x led', 'it': 'lente ingrandimento 10x led', 'de': 'lupe 10x led', 'es': 'lupa 10x led'},
     {'fr': ('Loupe 10x', 'Avec lampe'), 'it': ('Lente 10x', 'Con luce'), 'en': ('10x loupe', 'With light'), 'de': ('Lupe 10x', 'Mit Licht'), 'es': ('Lupa 10x', 'Con luz')}),
    ('jouer', 'B0BX21VDRV', 'jeu', {'en': 'dragon shield matte sleeves 100'},
     {'fr': ('Sleeves de jeu', 'Dragon Shield, 100'), 'it': ('Bustine da gioco', 'Dragon Shield, 100'), 'en': ('Deck sleeves', 'Dragon Shield, 100'), 'de': ('Spielhüllen', 'Dragon Shield, 100'), 'es': ('Fundas de juego', 'Dragon Shield, 100')}),
    ('jouer', 'B08GXYK1MH', 'deck', {'en': 'ultimate guard boulder deck box'},
     {'fr': ('Deck box', 'Ultimate Guard, 60+'), 'it': ('Deck box', 'Ultimate Guard, 60+'), 'en': ('Deck box', 'Ultimate Guard, 60+'), 'de': ('Deckbox', 'Ultimate Guard, 60+'), 'es': ('Deck box', 'Ultimate Guard, 60+')}),
]
# À quoi sert chaque objet (Jérémie, 01/01/2027) : la phrase qui s'ouvre quand on touche l'objet, dans l'ordre de MATERIEL
MAT_USAGE = [
    {'fr': "La première protection contre les rayures, pour toutes tes cartes.",
     'it': "La prima protezione contro i graffi, per tutte le tue carte.",
     'en': "The first protection against scratches, for all your cards.",
     'de': "Der erste Schutz vor Kratzern, für alle deine Karten.",
     'es': "La primera protección contra los arañazos, para todas tus cartas."},
    {'fr': "Très serrées, elles se glissent sous une deuxième pochette et gardent la poussière dehors.",
     'it': "Molto aderenti, si infilano sotto una seconda bustina e tengono fuori la polvere.",
     'en': "A tight fit that goes under a second sleeve and keeps dust out.",
     'de': "Sitzen eng, kommen unter eine zweite Hülle und halten Staub fern.",
     'es': "Muy ajustadas, van debajo de una segunda funda y no dejan entrar el polvo."},
    {'fr': "Un étui rigide pour envoyer ou ranger une carte de valeur. Mets-la d'abord dans une pochette souple.",
     'it': "Una custodia rigida per spedire o conservare una carta di valore. Prima mettila in una bustina morbida.",
     'en': "A rigid holder to ship or store a valuable card. Put it in a soft sleeve first.",
     'de': "Eine feste Hülle, um eine wertvolle Karte zu verschicken oder aufzubewahren. Steck sie zuerst in eine weiche Hülle.",
     'es': "Una funda rígida para enviar o guardar una carta de valor. Métela antes en una funda blanda."},
    {'fr': "Pour exposer tes plus belles cartes. 35pt convient à une carte d'épaisseur normale.",
     'it': "Per esporre le tue carte più belle. 35pt va bene per una carta di spessore normale.",
     'en': "To display your best cards. 35pt fits a card of standard thickness.",
     'de': "Um deine schönsten Karten auszustellen. 35pt passt für Karten in normaler Dicke.",
     'es': "Para exponer tus mejores cartas. 35pt sirve para una carta de grosor normal."},
    {'fr': "À glisser dans une boîte fermée : ils absorbent l'humidité, qui fait gondoler les cartes.",
     'it': "Da mettere in una scatola chiusa: assorbono l'umidità, che fa incurvare le carte.",
     'en': "Put them in a closed box: they absorb humidity, which makes cards warp.",
     'de': "Für geschlossene Boxen: Sie nehmen Feuchtigkeit auf, durch die sich Karten wellen.",
     'es': "Para meter en una caja cerrada: absorben la humedad, que curva las cartas."},
    {'fr': "Posé près de tes cartes, il te dit si l'air est trop humide ou trop sec.",
     'it': "Vicino alle tue carte, ti dice se l'aria è troppo umida o troppo secca.",
     'en': "Keep it near your cards: it tells you if the air is too humid or too dry.",
     'de': "Neben deinen Karten zeigt es dir, ob die Luft zu feucht oder zu trocken ist.",
     'es': "Cerca de tus cartas, te dice si el aire está demasiado húmedo o seco."},
    {'fr': "Pour ranger un set dans l'ordre et voir neuf cartes par page.",
     'it': "Per ordinare un set e vedere nove carte per pagina.",
     'en': "To keep a set in order and see nine cards per page.",
     'de': "Um ein Set zu sortieren und neun Karten pro Seite zu sehen.",
     'es': "Para ordenar un set y ver nueve cartas por página."},
    {'fr': "Plus petit, pour tes cartes préférées ou celles que tu emportes.",
     'it': "Più piccolo, per le tue carte preferite o quelle da portare con te.",
     'en': "Smaller, for your favorite cards or the ones you take with you.",
     'de': "Kleiner, für deine Lieblingskarten oder zum Mitnehmen.",
     'es': "Más pequeño, para tus cartas favoritas o las que te llevas."},
    {'fr': "Pour ranger beaucoup de cartes courantes sans prendre de place.",
     'it': "Per conservare tante carte comuni in poco spazio.",
     'en': "To store lots of common cards without taking up space.",
     'de': "Um viele einfache Karten platzsparend aufzubewahren.",
     'es': "Para guardar muchas cartas comunes en poco espacio."},
    {'fr': "Garde tes cartes gradées debout, à l'abri des chocs et des rayures.",
     'it': "Tiene le tue carte gradate in piedi, al riparo da urti e graffi.",
     'en': "Keeps your graded cards upright, safe from knocks and scratches.",
     'de': "Hält deine gegradeten Karten aufrecht, geschützt vor Stößen und Kratzern.",
     'es': "Mantiene tus cartas gradeadas de pie, a salvo de golpes y arañazos."},
    {'fr': "Un étui semi-rigide, comme PSA le demande pour lui envoyer tes cartes.",
     'it': "Una custodia semirigida, come richiesto da PSA per inviarle le tue carte.",
     'en': "A semi-rigid holder, the type PSA asks for when you send in your cards.",
     'de': "Eine halbstarre Hülle, wie PSA sie für das Einsenden von Karten verlangt.",
     'es': "Una funda semirrígida, como pide PSA para enviarle tus cartas."},
    {'fr': "Pour voir les petites rayures et les coins blanchis avant de faire grader.",
     'it': "Per vedere i piccoli graffi e gli angoli sbiancati prima di far gradare.",
     'en': "To spot small scratches and whitened corners before grading.",
     'de': "Um vor dem Graden kleine Kratzer und weiße Ecken zu sehen.",
     'es': "Para ver pequeños arañazos y esquinas blanqueadas antes de gradear."},
    {'fr': "Plus solides, pour mélanger ton deck sans abîmer les cartes.",
     'it': "Più resistenti, per mescolare il mazzo senza rovinare le carte.",
     'en': "Sturdier, so you can shuffle your deck without damaging the cards.",
     'de': "Stabiler, damit du dein Deck mischen kannst, ohne die Karten zu beschädigen.",
     'es': "Más resistentes, para barajar tu mazo sin dañar las cartas."},
    {'fr': "Pour transporter un deck de 60 cartes avec leurs sleeves.",
     'it': "Per trasportare un mazzo da 60 carte con le bustine.",
     'en': "To carry a 60-card deck with its sleeves on.",
     'de': "Um ein Deck mit 60 Karten samt Hüllen zu transportieren.",
     'es': "Para llevar un mazo de 60 cartas con sus fundas."},
]
assert len(MAT_USAGE) == len(MATERIEL)
MAT_GROUPES = {'proteger': {'fr': 'Protéger', 'it': 'Proteggere', 'en': 'Protect', 'de': 'Schützen', 'es': 'Proteger'},
               'humidite': {'fr': "Contre l'humidité", 'it': "Contro l'umidità", 'en': 'Against humidity', 'de': 'Gegen Feuchtigkeit', 'es': 'Contra la humedad'},
               'ranger': {'fr': 'Ranger', 'it': 'Conservare', 'en': 'Store', 'de': 'Aufbewahren', 'es': 'Guardar'},
               'grader': {'fr': 'Faire grader', 'it': 'Far gradare', 'en': 'Get graded', 'de': 'Graden lassen', 'es': 'Gradear'},
               'jouer': {'fr': 'Jouer', 'it': 'Giocare', 'en': 'Play', 'de': 'Spielen', 'es': 'Jugar'}}
MAT_PAYS = {'fr': 'Pays', 'it': 'Paese', 'en': 'Country', 'de': 'Land', 'es': 'País'}
PARTS = {'fr': 'liens partenaires', 'it': 'link partner', 'en': 'affiliate links', 'de': 'Partnerlinks', 'es': 'enlaces de afiliado'}
ASIN_OK = ('fr', 'it', 'co.uk')  # sites où les fiches ont été vérifiées (même liste dans amazon-pays.js)


def bloc_materiel(l, h1):
    out, groupe = [], None
    for (g, asin, pic, qs, txt), usage in zip(MATERIEL, MAT_USAGE):
        if g != groupe:
            out.append(('</ul></section>' if groupe else '') + f'<section><h2>{e(MAT_GROUPES[g][l])}</h2><ul>')
            groupe = g
        (nom, det), q, (d, tag) = txt[l], qs.get(l, qs['en']), AMZ[l]
        amz = f'https://www.amazon.{d}/dp/{asin}?tag={tag}' if asin and d in ASIN_OK else amz_url(l, q)
        rel = 'rel="sponsored nofollow noopener" target="_blank"'
        out.append(f'<li{amz_q(qs)}{f""" data-asin="{asin}\"""" if asin else ""}><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">{SEL_PICTO[pic]}</svg>'
                   f'<details name="mat"><summary><b>{e(nom)}</b><small>{e(det)}</small></summary><p>{e(usage[l])}</p></details>'
                   f'<div class="ach"><a data-ou="ebay" href="{e(ebay_url(l, q))}" aria-label="{e(nom)}, eBay" {rel}>eBay<i> ↗</i></a>'
                   f'<a data-ou="amazon" href="{e(amz)}" aria-label="{e(nom)}, Amazon" {rel}>Amazon<i> ↗</i></a></div></li>')
    return (f'<article class="guide mat"><div class="haut"><h1>{e(h1)}</h1><span class="part">{e(PARTS[l])}</span><select id="matpays" aria-label="{e(MAT_PAYS[l])}" hidden></select></div>'
            f'<div class="gr">{"".join(out)}</ul></section></div><p class="small">{e(AMZ_MENTION[l])}</p></article>')


SEL_LIEN = {'fr': ('Voir tout le matériel', '/fr/guides/selection-accessoires-cartes.html'),
            'it': ('Vedi tutti gli accessori', '/it/guide/selezione-accessori-carte.html'),
            'en': ('See all the gear', '/en/guides/card-accessories-selection.html'),
            'de': ('Alles Zubehör ansehen', '/de/ratgeber/sammelkarten-zubehoer.html'),
            'es': ('Ver todo el material', '/es/guias/material-cartas-coleccionables.html')}


# Vitrine eBay (photo, prix, lien partenaire) placée après le paragraphe ou la liste du premier lien eBay du guide.
# Remplie par guides-vitrine.js avec l'API officielle d'eBay ; cachée si eBay ne répond pas.
VITRINE = {'fr': ('Sur eBay', 'Tout voir', "Prix demandés par les vendeurs, mis à jour toutes les 6 h. CallIt! touche une petite commission si tu achètes par ces liens, sans frais pour toi."),
           'it': ('Su eBay', 'Vedi tutto', "Prezzi richiesti dai venditori, aggiornati ogni 6 ore. CallIt! riceve una piccola commissione se acquisti tramite questi link, senza costi per te."),
           'en': ('On eBay', 'See all', "Asking prices set by sellers, refreshed every 6 hours. CallIt! earns a small commission if you buy through these links, at no cost to you."),
           'de': ('Bei eBay', 'Alle ansehen', "Angebotspreise der Verkäufer, alle 6 Stunden aktualisiert. CallIt! erhält eine kleine Provision, wenn du über diese Links kaufst, ohne Kosten für dich."),
           'es': ('En eBay', 'Ver todo', "Precios pedidos por los vendedores, actualizados cada 6 h. CallIt! recibe una pequeña comisión si compras con estos enlaces, sin coste para ti.")}


def vitrine_ebay(html, g, l):
    m = re.search(r'<a data-ebay="([^"]+)">', g['body'])
    q = g.get('vitrine', m.group(1) if m else None)
    a = html.find('<a href="https://www.ebay.')
    if not q or a < 0:
        return html
    fins = [i for i in (html.find(t, a) for t in ('</p>', '</ul>', '</ol>')) if i >= 0]
    if not fins:
        return html
    fin = min(fins)
    fin = html.index('>', fin) + 1
    t, tout, note = VITRINE[l]
    sport = ' data-sport="1"' if g.get('sport') or 'foot' in g['id'] else ''
    bloc = (f'\n<section class="vitrine" data-q="{e(q)}" data-m="{EBAY[l][0]}"{sport} hidden><div class="tete"><h3>{e(t)}</h3>'
            f'<span class="part">{e(PART[l])}</span><a class="tout" href="{e(ebay_url(l, q))}" rel="sponsored nofollow noopener" target="_blank">{e(tout)} ↗</a></div>'
            f'<ul></ul><p class="small">{e(note)}</p></section>')
    return html[:fin] + bloc + html[fin:]


# En bas des guides Pokémon (02/01/2027) : une ligne vers les pages des derniers sets, toujours à jour. Les derniers « vrais » sets : ceux qui ont une ETB.
GSETS = {'fr': ('Liste des cartes, top chase et prix :', 'tous les sets'), 'en': ('Card lists, chase cards and prices:', 'every set'),
         'de': ('Kartenlisten, teuerste Karten und Preise:', 'alle Sets'), 'es': ('Listas de cartas, chase cards y precios:', 'todos los sets'),
         'it': ('Liste delle carte, chase card e prezzi:', 'tutti i set')}
GSANS = {'one-piece', 'magic-yugioh', 'sport', 'selection-accessoires'}


def ligne_sets(g, l):
    if g['id'] in GSANS:
        return ''
    sis = [si for si in order_sets if l in set_langs[si] and SETS[si]['id'] != '30th-c' and any(x[0] == 'etb' for x in SCELLES.get(si, []))][:4]
    return (f'<p>{e(GSETS[l][0])} ' + ', '.join(f'<a href="{set_path(si, l)}">{e(" ".join(set_name(SETS[si], l).split()))}</a>' for si in sis)
            + f', <a href="/{l}/set/">{e(GSETS[l][1])}</a>.</p>\n')


GUIDES = defaultdict(list)  # langue -> [guide]
for l in LANGS:
    gd = os.path.join(ROOT, 'guides', l)
    for fn in sorted(os.listdir(gd)) if os.path.isdir(gd) else []:
        if fn.endswith('.html'):
            m = re.match(r'\s*<!--(.*?)-->\s*(.*)$', open(os.path.join(gd, fn), encoding='utf-8').read(), re.S)
            g = json.loads(m.group(1))
            g.update(body=m.group(2).strip(), path=f"/{l}/{GDIR[l][0]}/{fn[:-5]}.html")
            GUIDES[l].append(g)
    GUIDES[l].sort(key=lambda g: (g.get('ordre', 99), g['h1']))
guide_alts = defaultdict(dict)  # id -> {langue: chemin}
AMZQ = defaultdict(dict)  # id -> {langue: [recherches Amazon du texte, dans l'ordre]} (les traductions gardent le même ordre)
for l in LANGS:
    for g in GUIDES[l]:
        AMZQ[g['id']][l] = re.findall(r'<a data-amazon="([^"]+)">', g['body'])
for l in LANGS:
    for g in GUIDES[l]:
        guide_alts[g['id']][l] = g['path']
for l in LANGS:
    gs, gt = GUIDES[l], GT[l]
    if not gs:
        continue
    oubli = [g['id'] for g in gs if g['id'] not in GCOURT or not os.path.exists(os.path.join(ROOT, f'img/guides/{g["id"]}.webp'))]
    if oubli:
        raise SystemExit(f'Guides sans titre court (GPARTIES) ou sans image (img/guides/) : {oubli}')
    for g in gs:
        crumbs = [('CallIt!', f'/{l}/'), (gt['name'], f"/{l}/{gt['dir']}/"), (g['h1'], g['path'])]
        ld = [{'@context': 'https://schema.org', '@type': 'Article', 'headline': g['h1'], 'description': g['description'], 'inLanguage': l,
               'datePublished': g['date'], 'dateModified': g.get('maj', g['date']), 'mainEntityOfPage': SITE + g['path'],
               'author': {'@type': 'Organization', 'name': 'CallIt!', 'url': SITE + '/'},
               'publisher': {'@type': 'Organization', 'name': 'CallIt!', 'logo': {'@type': 'ImageObject', 'url': SITE + '/icons/icon-512.png'}}}]
        ici = next(gp for _, gp in GPARTIES if g['id'] in gp)
        autres = sorted((x for x in gs if x is not g and x['id'] not in GCACHES), key=lambda x: x['id'] not in ici)[:3]  # la même partie d'abord
        plus = f'<section class="gs ga"><h2>{e(gt["all"])}</h2>{lignes_guides(autres, l)}</section>\n' if autres else ''
        body = (f'<article class="guide ga"><div class="tetea"><img style="background:#0d0b1e url(/img/guides/{g["id"]}.webp) center/cover" fetchpriority="high" src="/img/guides/{g["id"]}-l.webp" width="1068" height="600" alt=""><div><h1>{e(g["h1"])}</h1>'
                f'<p class="chapo">{e(g["chapo"])}</p></div></div>\n{vitrine_ebay(liens_partenaires(g["body"], l, g["id"]), g, l)}\n{ligne_sets(g, l)}'
                f'{bloc_equipement(l) if g.get("accessoires", True) else ""}<p class="small maj">{e(gt["upd"].format(date_longue(g.get("maj", g["date"]), l)))}</p></article>\n{plus}'
                f'<script src="/amazon-pays.js?v={ver("amazon-pays.js")}" defer></script><script src="/guides-vitrine.js?v={ver("guides-vitrine.js")}" defer></script><script src="/guide-geste.js?v={ver("guide-geste.js")}" defer></script>')
        if g['body'] == '<!--materiel-->':
            body = bloc_materiel(l, g['h1']) + f'<script src="/amazon-pays.js?v={ver("amazon-pays.js")}" defer></script>'
        write(g['path'], page(l, guide_alts[g['id']], g['titre'], g['description'], body, crumbs, ld=ld, ogtype='article'), l)
    idx_alts = {x: f"/{x}/{GT[x]['dir']}/" for x in LANGS if GUIDES[x]}
    par_id = {g['id']: g for g in gs}
    parties = ''.join(f'<section class="gs"><h2>{e(nom[l])}</h2>{lignes_guides([par_id[i] for i in gp if i in par_id and i not in GCACHES], l)}</section>' for nom, gp in GPARTIES)
    write(f"/{l}/{gt['dir']}/index.html", page(l, idx_alts, gt['t_index'], gt['d_index'], f'<div class="guides"><h1>{e(gt["name"])}</h1>{parties}</div>',
                                                [('CallIt!', f'/{l}/'), (gt['name'], f"/{l}/{gt['dir']}/")]), l)
    sitemap[l][-1] = f"{SITE}/{l}/{gt['dir']}/"

# ---------- Outil de centrage ----------
# question du 29/12/2026 : « si quelqu'un demande à ChatGPT, Claude ou Grok un outil de centrage gratuit, comment sortir en premier ? ».
# L'outil était à /#/centrage, sans page à lui (ce qui suit un # n'est pas une adresse pour les moteurs). La photo choisie ici
# s'ouvre directement dans l'outil (centrage-depot.js). En anglais : « centering », le mot que tapent les collectionneurs.
# Seuils : les mêmes que l'appli (PSA_CTR, BGS_CTR, CGC et TAG_CTR dans app/centrage-notes.js, sources officielles notées à côté).
CTO_SEUILS = [('PSA', '55/45', '75/25', '60/40', '90/10'), ('BGS', '50/50', '55/45', '55/45', '70/30'),
              ('CGC', '55/45', '75/25', '60/40', '90/10'), ('TAG', '55/45', '65/35', '60/40', '75/25')]
cto_carte = next(k for k in cards if k.set['id'] == 'base1' and k.num == '4')  # Dracaufeu du Set de Base : un cadre jaune bien visible


def pages_outil(textes, vers, milieu, guides, autre):
    """Une page par langue : photo envoyée directement dans l'outil « vers » (route de l'appli), ce qu'il donne, étapes, questions."""
    alts = {l: f"/{l}/{textes[l]['nom']}.html" for l in LANGS}
    for l in LANGS:
        x = textes[l]
        # Nom et numéro écrits à la main, comme sur Cardmarket (30/12/2026) : ouvre la recherche de l'appli
        rech = (f'<form class="rech" action="/"><input type="search" name="q" id="ctq" placeholder="{e(x["rech"][0])}" aria-label="{e(x["rech"][1])}" autocomplete="off" enterkeyhint="search">'
                f'<button class="cta">{e(x["rech"][2])}</button></form>') if x.get('rech') else ''
        coins = '<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i>'
        liens = [(guide_alts[g][l], next(y['h1'] for y in GUIDES[l] if y['id'] == g)) for g in guides] + [(f"/{l}/{autre[l]['nom']}.html", autre[l]['court'])]
        body = (f'<div class="outil"><section class="hero2"><div class="htx"><h1>{e(x["h1"])}</h1><p class="chapo">{e(x["chapo"])}</p>'
                f'<p class="acts"><label class="cta big vert" for="ctphoto">{e(x["bouton"])}</label><span class="small">{e(x["gratuit"])}</span></p>'
                f'<input type="file" accept="image/*" id="ctphoto" class="sr" data-vers="{vers}">{rech}</div>'
                f'<label class="neb" for="ctphoto" aria-hidden="true"><span class="cw"><img src="{e(img_url(cto_carte, l, "high"))}" width="245" height="342" alt="" onerror="this.remove()">'
                f'{coins}<span class="ln"></span></span></label></section>'
                f'{milieu(x)}'
                f'<h2>{e(x["h_etapes"])}</h2><ol>{"".join(f"<li>{e(y)}</li>" for y in x["etapes"])}</ol>'
                f'<h2>{e(x["h_faq"])}</h2>{"".join(f"<h3>{e(q)}</h3><p>{e(r)}</p>" for q, r in x["faq"])}'
                f'<p>{"<br>".join(f"""<a href="{h}">{e(n)} ›</a>""" for h, n in liens)}</p></div>'
                f'<script src="/centrage-depot.js?v={ver("centrage-depot.js")}" defer></script>')
        ld = [{'@context': 'https://schema.org', '@type': 'WebApplication', 'name': x['app'], 'url': SITE + alts[l], 'description': x['desc'],
               'applicationCategory': 'UtilitiesApplication', 'operatingSystem': 'Web', 'browserRequirements': 'JavaScript', 'inLanguage': l, 'isAccessibleForFree': True,
               'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'EUR'},
               'publisher': {'@type': 'Organization', 'name': 'CallIt!', 'url': SITE + '/'}},
              {'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': l, 'mainEntity': [
                  {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': r}} for q, r in x['faq']]}]
        write(alts[l], page(l, alts, x['titre'], x['desc'], body, [('CallIt!', f'/{l}/'), (x['court'], alts[l])], ld=ld), l)


def seuils_centrage(x):
    lignes = ''.join(f'<tr><th>{s_}</th><td>{a}</td><td>{b}</td><td>{c}</td><td>{d}</td></tr>' for s_, a, b, c, d in CTO_SEUILS)
    return (f'<h2>{e(x["h_seuils"])}</h2><table class="seuils"><thead><tr><th></th><th colspan="2">{e(x["n10"])}</th><th colspan="2">{e(x["n9"])}</th></tr>'
            f'<tr><th></th><th>{e(x["recto"])}</th><th>{e(x["verso"])}</th><th>{e(x["recto"])}</th><th>{e(x["verso"])}</th></tr></thead><tbody>{lignes}</tbody></table>'
            f'<p class="small">{e(x["seuils_note"])}</p>')


pages_outil(CTO, 'centrage', seuils_centrage, ['gradation'], SCO)
# 30/12/2026 (« faut faire pareil pour les collections et tout ») : scanner une carte pour connaître son prix
pages_outil(SCO, 'scanner', lambda x: f'<h2>{e(x["h_liste"])}</h2><ul>{"".join(f"<li>{e(y)}</li>" for y in x["liste"])}</ul>', ['valeur-carte', 'fausse-carte'], CTO)

# ---------- Pages des cartes ----------
# 10/12/2026 (demande : « être en top résultat quand quelqu'un cherche une carte ») : chaque fiche a sa cote
# du jour, la moyenne des ventes sur 7 jours, une phrase propre à la carte (rang dans le set, carte la plus chère du
# même Pokémon), les autres cartes du Pokémon avec leur cote, et les offres eBay (lien partenaire) puis Cardmarket.
# Les pages sont servies depuis R2 (outils/r2_sync.py) et refaites chaque lundi avec la cote de ce jour-là.
FICHE = {
    'fr': dict(t='{name} {num} {set} : prix et cote ({mois}) | CallIt!', sub='prix et cote', cote='cote CallIt! du {date}', v7='ventes 7 jours : {v}',
               d='{name} {num} du set {set} ({year}) : prix {cote} au {date}.',
               d0='{name} {num} du set {set} ({year}){ill}.',
               p1='{name} est la carte n° {num} du set {set}{date}{ill}.', date=', sorti le {0}', ill=', illustrée par {0}',
               p2='Avec une cote de {cote}, elle se place {rang} sur les {n} cartes cotées du set.', p2top='Avec une cote de {cote}, c\'est la carte la plus chère du set.',
               p2b=' La plus chère est {top} ({ctop}).',
               p3='Il existe {n} cartes {esp} cotées : la plus chère est {top} {num} du set {set} ({ctop}).', p3top='C\'est la plus chère des {n} cartes {esp} cotées.',
               add='Ajouter à ma collection', add_d='Gratuit, centrage compris', part='lien partenaire', autres='Les autres cartes {esp} et leur cote', toutes='Toutes les cartes {esp}'),
    'en': dict(t='{name} {num} {set}: price and value ({mois}) | CallIt!', sub='price and value', cote='CallIt! price on {date}', v7='7-day sales: {v}',
               d='{name} {num} from {set} ({year}): worth {cote} on {date}.',
               d0='{name} {num} from {set} ({year}){ill}.',
               p1='{name} is card no. {num} from the {set} set{date}{ill}.', date=', released on {0}', ill=', illustrated by {0}',
               p2='At {cote}, it ranks {rang} of the {n} priced cards in the set.', p2top='At {cote}, it is the most valuable card in the set.',
               p2b=' The most valuable is {top} ({ctop}).',
               p3='There are {n} priced {esp} cards: the most valuable is {top} {num} from {set} ({ctop}).', p3top='It is the most valuable of the {n} priced {esp} cards.',
               add='Add to my collection', add_d='Free, centring included', part='affiliate link', autres='Other {esp} cards and their prices', toutes='All {esp} cards'),
    'de': dict(t='{name} {num} {set}: Preis und Wert ({mois}) | CallIt!', sub='Preis und Wert', cote='CallIt!-Preis vom {date}', v7='Verkäufe 7 Tage: {v}',
               d='{name} {num} aus {set} ({year}): Wert {cote} am {date}.',
               d0='{name} {num} aus {set} ({year}){ill}.',
               p1='{name} ist die Karte Nr. {num} aus dem Set {set}{date}{ill}.', date=', erschienen am {0}', ill=', illustriert von {0}',
               p2='Mit einem Wert von {cote} liegt sie auf Platz {rang} der {n} bewerteten Karten des Sets.', p2top='Mit einem Wert von {cote} ist sie die teuerste Karte des Sets.',
               p2b=' Die teuerste ist {top} ({ctop}).',
               p3='Es gibt {n} bewertete {esp}-Karten: die teuerste ist {top} {num} aus {set} ({ctop}).', p3top='Sie ist die teuerste der {n} bewerteten {esp}-Karten.',
               add='Zu meiner Sammlung hinzufügen', add_d='Kostenlos, Zentrierung inklusive', part='Partnerlink', autres='Weitere {esp}-Karten und ihr Preis', toutes='Alle {esp}-Karten'),
    'es': dict(t='{name} {num} {set}: precio y valor ({mois}) | CallIt!', sub='precio y valor', cote='precio CallIt! del {date}', v7='ventas 7 días: {v}',
               d='{name} {num} del set {set} ({year}): vale {cote} a {date}.',
               d0='{name} {num} del set {set} ({year}){ill}.',
               p1='{name} es la carta n.º {num} del set {set}{date}{ill}.', date=', salido el {0}', ill=', ilustrada por {0}',
               p2='Con un precio de {cote}, ocupa el puesto {rang} de las {n} cartas con precio del set.', p2top='Con un precio de {cote}, es la carta más cara del set.',
               p2b=' La más cara es {top} ({ctop}).',
               p3='Hay {n} cartas {esp} con precio: la más cara es {top} {num} del set {set} ({ctop}).', p3top='Es la más cara de las {n} cartas {esp} con precio.',
               add='Añadir a mi colección', add_d='Gratis, centrado incluido', part='enlace de afiliado', autres='Otras cartas {esp} y su precio', toutes='Todas las cartas {esp}'),
    'it': dict(t='{name} {num} {set}: prezzo e valore ({mois}) | CallIt!', sub='prezzo e valore', cote='quotazione CallIt! del {date}', v7='vendite 7 giorni: {v}',
               d='{name} {num} del set {set} ({year}): vale {cote} al {date}.',
               d0='{name} {num} del set {set} ({year}){ill}.',
               p1='{name} è la carta n. {num} del set {set}{date}{ill}.', date=', uscito il {0}', ill=', illustrata da {0}',
               p2='Con una quotazione di {cote}, è al {rang} posto tra le {n} carte quotate del set.', p2top='Con una quotazione di {cote}, è la carta più cara del set.',
               p2b=' La più cara è {top} ({ctop}).',
               p3='Esistono {n} carte {esp} quotate: la più cara è {top} {num} del set {set} ({ctop}).', p3top='È la più cara delle {n} carte {esp} quotate.',
               add='Aggiungi alla mia collezione', add_d='Gratis, centratura inclusa', part='link di affiliazione', autres='Le altre carte {esp} e la loro quotazione', toutes='Tutte le carte {esp}'),
}


def rang_txt(r, l):
    if l == 'fr':
        return '1re' if r == 1 else f'{r}e'
    if l == 'en':
        return f'{r}{"th" if 10 <= r % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(r % 10, "th")}'
    if l == 'it':
        return f'{r}°'
    return f'{r}.' if l == 'de' else f'{r}'


def mois_annee(d, l):
    a, m = d.split('-')[:2]
    mo = MOIS[l].split()[int(m) - 1]
    if l == 'es':
        return f'{mo} de {a}'
    return f'{mo} {a}'


# Moyenne des ventes sur 7 jours, dans la même famille (normale ou holo) que la cote
V7 = {}
try:
    from releve_prix import cote_produit
    _ids, _v = _prix['ids'], _prix.get('v') or {}

    def _c(c, i):
        x = _v.get(c)
        return None if not isinstance(x, list) or len(x) != len(_ids) or x[i] is None else x[i] / 100
    for i, cm in enumerate(_ids):
        if _cm.get(cm) != 1:
            continue
        r = cote_produit((_c('low', i), _c('trend', i), _c('avg1', i), _c('avg7', i), _c('avg30', i)),
                         (_c('lowHolo', i), _c('trendHolo', i), _c('avg1Holo', i), _c('avg7Holo', i), _c('avg30Holo', i)))
        if r:
            v7 = _c('avg7Holo' if r.get('holo') else 'avg7', i)
            if v7:
                V7[cm] = int(round(v7 * 100))
except Exception:
    V7 = {}

# Rang de chaque carte cotée dans son set, et cartes cotées de chaque Pokémon (de la plus chère à la moins chère)
for ks in by_set.values():
    for r, k in enumerate(sorted((k for k in ks if k.cote), key=lambda k: -k.cote)):
        k.rang = r + 1
V_RELIEF = ver('fiche-relief.js')
AUTRES_LANGUES = {'fr': 'Autres langues', 'en': 'Other languages', 'de': 'Andere Sprachen', 'es': 'Otros idiomas', 'it': 'Altre lingue'}
species_cotees = {dex: sorted((k for k in ks if k.cote), key=lambda k: -k.cote) for dex, ks in species.items()}


def du_pokemon(sc, esp, l):
    """Cartes cotées dont le nom contient celui du Pokémon (sans les cartes Dresseur qui le montrent seulement)."""
    m = esp.lower()
    return [x for x in sc if m in (x.names.get(l) or x.names.get('en') or '').lower()]


def sans_mot_set(txt, sn):
    """« du set Set de Base », « the Base Set set » : le mot « set » n'est pas répété quand il est déjà dans le nom."""
    if not re.search(r'(^|\W)set(\W|$)|set$', sn, re.I):
        return txt
    for a, b in ((f'set {sn}', sn), (f'Set {sn}', sn), (f'{sn} set', sn)):
        txt = txt.replace(a, b)
    return txt


def ref_carte(k, l):
    """Lien HTML vers la fiche d'une carte, avec son nom dans la langue de la page (sinon anglais)."""
    if l in k.page_langs:
        n, h = k.names[l], card_path(k, l)
    else:
        n = k.names.get('en') or next(iter(k.names.values()), k.num)
        h = card_path(k, 'en') if 'en' in k.page_langs else None
    return f'<a href="{h}">{e(n)}</a>' if h else e(n)


# ---------- Caractère des fiches (demande du 10/12/2026 : « la page manque de caractère ») ----------
# Symbole de rareté (dessiné par nous, à côté du nom de la rareté), icône du type, photo du set, petite courbe de la cote.
_OR, _NOIR, _ARG = '#c9a227', 'currentColor', '#9aa4ad'
RAR_SYM = {'Common': ('●', _NOIR), 'Uncommon': ('◆', _NOIR), 'Double rare': ('★★', _NOIR), 'Ultra Rare': ('★★', _ARG),
           'Triple Rare': ('★★★', _NOIR), 'Illustration rare': ('★', _OR), 'Special illustration rare': ('★★', _OR),
           'Hyper rare': ('★★★', _OR), 'Mega Hyper Rare': ('★★★', _OR), 'Secret Rare': ('★', _OR), 'Character Rare': ('★', _OR),
           'Character Super Rare': ('★★', _OR), 'Shiny rare': ('✦', _OR), 'Shiny Ultra Rare': ('✦✦', _OR),
           'Shiny rare V': ('✦', _OR), 'Shiny rare VMAX': ('✦', _OR), 'Promo': ('', _NOIR), 'None': ('', _NOIR)}


def rar_badge(r, l):
    txt = rar_txt(r, l)
    if not txt:
        return ''
    sym, col = RAR_SYM.get(r, ('★', _NOIR))
    s_ = f'<span class="rs" style="color:{col}" aria-hidden="true">{sym}</span>' if sym else ''
    return f'{s_}{e(txt)}'


# Icônes des types : dessins simples à nous (pas les symboles officiels), blanc sur la couleur du type
TYPE_ICO = {
    0: ('#3f9b4f', '<path d="M12 4c-5 2-7 7-5 13 6-1 10-5 9-12-1 0-3 0-4-1z"/><path d="M7 17c2-4 4-6 7-8"/>'),                 # Plante
    1: ('#e0582b', '<path d="M12 3c1 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>'),                    # Feu
    2: ('#8e5bb5', '<circle cx="12" cy="12" r="3"/><path d="M3 12c4-6 14-6 18 0-4 6-14 6-18 0z"/>'),                          # Psy
    3: ('#2f86d6', '<path d="M12 3c3 5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6 6-11z"/>'),                                           # Eau
    4: ('#a8a8a0', '<path d="M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z"/>'),                                # Incolore
    5: ('#e5b800', '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>'),                                                                 # Électrique
    6: ('#b5612b', '<rect x="6" y="8" width="12" height="9" rx="3"/><path d="M9 8V6M12 8V5M15 8V6"/>'),                       # Combat
    7: ('#7d8a96', '<path d="M12 4l7 4v8l-7 4-7-4V8z"/><circle cx="12" cy="12" r="2.5"/>'),                                  # Métal
    8: ('#a88a1e', '<path d="M5 15c3-1 4-4 4-8 2 2 3 4 3 6 1-2 3-3 5-3-1 2-1 5-3 7-3 2-6 1-9-2z"/>'),                         # Dragon
    9: ('#3b3b4c', '<path d="M15 4a8 8 0 1 0 5 12A7 7 0 0 1 15 4z"/>'),                                                       # Obscurité
    10: ('#df6aa3', '<path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/><circle cx="18" cy="18" r="1.5"/>'),  # Fée
}


def type_badge(ti, l):
    c, d = TYPE_ICO.get(ti, ('#888', ''))
    ico = (f'<span class="ty" style="background:{c}" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" '
           f'stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{d}</svg></span>')
    return ico + e(TYPES[l][ti])


# Historique de la cote (historique/NN.json, relevé chaque matin depuis le 25/11/2026, outils/releve_prix.py)
_HIST = {}


def histo(cm):
    n = f'{cm % 100:02d}'
    if n not in _HIST:
        try:
            _HIST[n] = json.load(open(os.path.join(ROOT, 'historique', n + '.json'), encoding='utf-8'))
        except Exception:
            _HIST[n] = None
    h = _HIST[n]
    if not h:
        return None, []
    pts = [(i, v) for i, v in enumerate(h['p'].get(str(cm)) or []) if v]
    # Même nettoyage que la courbe de l'appli (cleanSeries) : un point à plus de 50 % de la médiane de ses voisins est écarté
    if len(pts) >= 5:
        garde = []
        for i, (j, v) in enumerate(pts):
            w = sorted(x[1] for x in pts[max(0, i - 3):i + 4])
            m = w[len(w) // 2]
            if abs(v - m) <= .5 * m:
                garde.append((j, v))
        pts = garde
    return h['start'], pts


HX = {'fr': ('depuis le {0}', 'stable depuis le {0}'), 'en': ('since {0}', 'stable since {0}'), 'de': ('seit {0}', 'stabil seit {0}'),
      'es': ('desde el {0}', 'estable desde el {0}'), 'it': ('dal {0}', 'stabile dal {0}')}


def courbe(cm, l):
    """Petite courbe de la cote relevée chaque matin, avec l'écart depuis le premier relevé."""
    start, pts = histo(cm) if cm else (None, [])
    if len(pts) < 4:
        return ''
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    W, H = 110, 30
    sx = lambda x: 2 + (x - x0) / ((x1 - x0) or 1) * (W - 4)
    sy = lambda y: H - 3 - ((y - y0) / ((y1 - y0) or 1) * (H - 6) if y1 > y0 else (H - 6) / 2)
    d = ' '.join(f'{sx(x):.1f},{sy(y):.1f}' for x, y in pts)
    pc = (ys[-1] - ys[0]) / ys[0] * 100
    import datetime
    jour = (datetime.date.fromisoformat(start) + datetime.timedelta(days=xs[0])).isoformat()
    dl = date_longue(jour, l).rsplit(' ', 1)[0]   # sans l'année
    dl = dl[:-3] if dl.endswith(' de') else dl
    if abs(pc) < 1:
        txt, cls = HX[l][1].format(dl), 'eq'
    else:
        txt, cls = ('+' if pc > 0 else '−') + f'{abs(pc):.0f} % ' + HX[l][0].format(dl), 'up' if pc > 0 else 'dn'
    if l == 'en':
        txt = txt.replace(' %', '%')
    return (f'<span class="cb {cls}"><svg viewBox="0 0 {W} {H}" width="{W}" height="{H}" aria-hidden="true"><polyline points="{d}" fill="none" '
            f'stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg><span>{e(txt)}</span></span>')


SX = {'fr': dict(lien='Toutes les cartes du set', n='{n} cartes', v='valeur du set {v}', ill='{ill} a illustré {n} cartes Pokémon recensées sur CallIt!, dont {m} dans ce set.', ill1='C\'est la seule carte de {ill} recensée sur CallIt!.'),
      'en': dict(lien='All cards in the set', n='{n} cards', v='set value {v}', ill='{ill} has illustrated {n} Pokémon cards listed on CallIt!, {m} of them in this set.', ill1='It is the only card by {ill} listed on CallIt!.'),
      'de': dict(lien='Alle Karten des Sets', n='{n} Karten', v='Wert des Sets {v}', ill='{ill} hat {n} auf CallIt! erfasste Pokémon-Karten illustriert, davon {m} in diesem Set.', ill1='Es ist die einzige auf CallIt! erfasste Karte von {ill}.'),
      'es': dict(lien='Todas las cartas del set', n='{n} cartas', v='valor del set {v}', ill='{ill} ha ilustrado {n} cartas Pokémon registradas en CallIt!, {m} de ellas en este set.', ill1='Es la única carta de {ill} registrada en CallIt!.'),
      'it': dict(lien='Tutte le carte del set', n='{n} carte', v='valore del set {v}', ill='{ill} ha illustrato {n} carte Pokémon censite su CallIt!, di cui {m} in questo set.', ill1='È l\'unica carta di {ill} censita su CallIt!.')}


# Phrase courte du haut des fiches cotées (11/12/2026 : « phrase longue interminable ») : le rang dans le set et la plus chère du Pokémon
FC = {'fr': dict(r2='{rang} carte la plus chère du set {set}, derrière {top} ({ctop}).', r2top='La carte la plus chère du set {set}.',
                 r3='Le {esp} le plus cher est celui de {set} ({ctop}).', r3top='C\'est le {esp} le plus cher des {n} cotés.',
                 du='Ventes depuis :', tout='Tout', j7='7 j', m1='1 mois', m3='3 mois', a1='1 an'),
      'en': dict(r2='The {rang} most valuable card in {set}, behind {top} ({ctop}).', r2top='The most valuable card in {set}.',
                 r3='The most valuable {esp} is the one from {set} ({ctop}).', r3top='The most valuable of the {n} priced {esp} cards.',
                 du='Sales since:', tout='All', j7='7 d', m1='1 mo', m3='3 mo', a1='1 yr'),
      'de': dict(r2='Platz {rang} der teuersten Karten aus {set}, hinter {top} ({ctop}).', r2top='Die teuerste Karte aus {set}.',
                 r3='Die teuerste {esp}-Karte stammt aus {set} ({ctop}).', r3top='Die teuerste der {n} bewerteten {esp}-Karten.',
                 du='Verkäufe seit:', tout='Alle', j7='7 T', m1='1 Mon.', m3='3 Mon.', a1='1 J.'),
      'es': dict(r2='Puesto {rang} entre las cartas más caras de {set}, detrás de {top} ({ctop}).', r2top='La carta más cara de {set}.',
                 r3='La carta {esp} más cara es la de {set} ({ctop}).', r3top='La más cara de las {n} cartas {esp} con precio.',
                 du='Ventas desde:', tout='Todo', j7='7 d', m1='1 mes', m3='3 meses', a1='1 año'),
      'it': dict(r2='{rang} carta più cara di {set}, dietro a {top} ({ctop}).', r2top='La carta più cara di {set}.',
                 r3='La carta {esp} più cara è quella di {set} ({ctop}).', r3top='La più cara delle {n} carte {esp} quotate.',
                 du='Vendite dal:', tout='Tutto', j7='7 g', m1='1 mese', m3='3 mesi', a1='1 anno')}


def rang_court(r, l):
    return {'fr': f'{r}<sup>e</sup>', 'it': f'{r}ª', 'en': rang_txt(r, 'en'), 'de': f'{r}.', 'es': f'{r}.º'}[l]


def graphe(cm, l):
    """Courbe de la cote dans son cadre, avec le choix de la durée (11/12/2026). Sans JavaScript : toute la période.
    fiche-relief.js redessine selon la durée choisie (7 j, 1 mois, 3 mois, 1 an, tout ; seulement les durées couvertes par le relevé)."""
    start, pts = histo(cm) if cm else (None, [])
    if len(pts) < 4:
        return ''
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1, y0, y1 = xs[0], xs[-1], min(ys), max(ys)
    X = lambda i: 3 + (i - x0) / ((x1 - x0) or 1) * 294
    Y = lambda v: 64 - (v - y0) / (y1 - y0) * 58 if y1 > y0 else 35
    ln = ' '.join(f'{X(i):.1f},{Y(v):.1f}' for i, v in pts)
    pc = (ys[-1] - ys[0]) / ys[0] * 100
    cl = 'eq' if abs(pc) < 1 else 'up' if pc > 0 else 'dn'
    import datetime
    dl = date_longue((datetime.date.fromisoformat(start) + datetime.timedelta(days=x0)).isoformat(), l).rsplit(' ', 1)[0]
    dl = dl[:-3] if dl.endswith(' de') else dl
    txt = HX[l][1].format(dl) if cl == 'eq' else ('+' if pc > 0 else '−') + f'{abs(pc):.0f} % ' + HX[l][0].format(dl)
    if l == 'en':
        txt = txt.replace(' %', '%')
    f = FC[l]
    lab = '|'.join(f[x] for x in ('j7', 'm1', 'm3', 'a1', 'tout'))
    return (f'<div class="gr {cl}" data-start="{start}" data-l="{l}" data-lab="{e(lab)}" data-p="{",".join(f"{i}:{v}" for i, v in pts)}">'
            f'<div class="gh"><span>{e(f["du"])}</span><span class="du" role="group"></span></div>'
            f'<svg viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true"><polygon points="{X(x0):.1f},70 {ln} {X(x1):.1f},70"/>'
            f'<polyline points="{ln}" vector-effect="non-scaling-stroke"/></svg><div class="gp">{e(txt)}</div></div>')


def teinte_type(ti):
    """Teinte de secours de la nébuleuse (couleur du type), quand la carte ne peut pas être lue."""
    import colorsys
    c = TYPE_ICO.get(ti, ('#8e5bb5',))[0]
    h = colorsys.rgb_to_hsv(*(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)))[0] * 360
    return int(h)


def bloc_set(si, l, n, valeur):
    """Le set de la carte : photo du produit (celle des pages des sets), nom, date, nombre de cartes, valeur."""
    s_ = SETS[si]
    b = BOITE.get(si)
    im = (f'<span class="bx"><img class="{b[2]}" loading="lazy" src="{b[0]}" style="aspect-ratio:{b[1]:.3f}" alt="{e(set_name(s_, l))}" onerror="this.remove()"></span>'
          if b else '')
    x = SX[l]
    meta = [e(date_longue(s_['date'], l))] if s_.get('date') else []
    meta.append(e(x['n'].format(n=n)))
    if valeur:
        meta.append(e(x['v'].format(v=euros(valeur, l))))
    return (f'<a class="leset" href="{set_path(si, l)}">{im}<span class="lt"><span class="sn">{e(set_name(s_, l))}</span>'
            f'<span class="sd">{" · ".join(meta)}</span><span class="sl">{e(x["lien"])} ›</span></span></a>')



NB_NOINDEX = {l: 0 for l in LANGS}
for si, ks in by_set.items():
    s = SETS[si]
    n_cotees = sum(1 for k in ks if k.cote)
    top_set = max((k for k in ks if k.cote), key=lambda k: k.cote, default=None)
    valeur_set = sum(k.cote for k in ks if k.cote)
    for pos, k in enumerate(ks):
        alts = {l: card_path(k, l) for l in k.page_langs}
        for l in k.page_langs:
            t, f = T[l], FICHE[l]
            name, sn = k.names[l], set_name(s, l)
            esp = species_name.get(k.dex, {}).get(l) if k.dex else None
            ill = f['ill'].format(k.ill) if k.ill else ''
            cote_ok = bool(k.cote and COTE_JOUR)
            if cote_ok:
                title = f['t'].format(name=name, num=k.numlabel, set=sn, mois=mois_annee(COTE_JOUR, l))
                desc = f['d'].format(name=name, num=k.numlabel, set=sn, year=year(s), cote=euros(k.cote, l), date=date_cote(l), esp=esp or name)
            else:
                title = t['t_card'].format(name=name, num=k.numlabel, set=sn, year=year(s))
                desc = f['d0'].format(name=name, num=k.numlabel, set=sn, year=year(s), ill=ill, esp=esp or name)
            desc = sans_mot_set(desc, sn) + ' ' + APPLI[l]
            im = img_url(k, l)
            rows = [(t['number'], e(k.numlabel))]
            chips = []
            if rar_txt(k.rar, l):
                chips.append(rar_badge(k.rar, l))
            if k.type is not None:
                chips.append(type_badge(k.type, l))
            if k.ill:
                rows.append((t['illustrator'], f'<a href="{ill_path(k.ill, l)}">{e(k.ill)}</a>'))
            if s.get('date'):
                rows.append((t['released'], e(date_longue(s['date'], l))))
            if esp:
                rows.append((t['pokemon'], f'<a href="{poke_path(k.dex, l)}">{e(esp)}</a> (#{k.dex})'))
            # Noms dans les autres langues : une ligne du tableau, les noms identiques regroupés (« Vulpix (EN, DE, ES, IT) »)
            others = [(x, k.names[x]) for x in ['fr', 'en', 'de', 'es', 'it', 'pt'] if x != l and k.names.get(x)]
            oth = ''
            if others:
                grp = {}
                for x, n in others:
                    grp.setdefault(n, []).append(x)
                rows.append((AUTRES_LANGUES[l], ', '.join(f'<span lang="{xs[0]}">{e(n)}</span> ({", ".join(x.upper() for x in xs)})' for n, xs in grp.items())))
            # Phrase propre à la carte (seulement des faits tirés des données). Fiche cotée : une phrase courte, le rang dans le set
            # et la plus chère du Pokémon (11/12/2026) ; sinon la présentation (set, date, illustrateur).
            fc = FC[l]
            sl = f'<a href="{set_path(si, l)}">{e(sn)}</a>'
            sc = du_pokemon(species_cotees.get(k.dex) or [], esp, l) if esp else []
            txt = []
            if cote_ok:
                if k.rang == 1:
                    txt.append(fc['r2top'].format(set=sl))
                else:
                    txt.append(fc['r2'].format(rang=rang_court(k.rang, l), set=sl, top=ref_carte(top_set, l), ctop=euros(top_set.cote, l)))
                txt[0] = sans_mot_set(txt[0], sl) if re.search(r'(^|\W)set(\W|$)|set$', sn, re.I) else txt[0]
                if esp and len(sc) > 1:
                    if sc[0] is k:
                        txt.append(fc['r3top'].format(n=len(sc), esp=e(esp)))
                    else:
                        h0 = card_path(sc[0], l) if l in sc[0].page_langs else None
                        n0 = e(set_name(sc[0].set, l))
                        txt.append(fc['r3'].format(esp=e(esp), set=f'<a href="{h0}">{n0}</a>' if h0 else n0, ctop=euros(sc[0].cote, l)))
            else:
                txt.append(f['p1'].format(name=e(name), num=e(k.numlabel), set=sl,
                                          date=e(f['date'].format(date_longue(s['date'], l))) if s.get('date') else '', ill=e(ill)))
                txt[0] = sans_mot_set(txt[0], sl) if re.search(r'(^|\W)set(\W|$)|set$', sn, re.I) else txt[0]
            if k.ill and k.ill in ill_cards:
                rows[1] = (rows[1][0], rows[1][1] + f' <span class="nb">({e(SX[l]["n"].format(n=fmt_n(len(ill_cards[k.ill]), l)))})</span>')
            cote = ''
            if cote_ok:
                v7 = V7.get(k.raw.get('cm'))
                cote = (f'<div class="cote"><div class="px"><span class="v">{e(euros(k.cote, l))}</span><span class="d">{e(f["cote"].format(date=date_cote(l)))}'
                        + (f'<br>{e(f["v7"].format(v=euros(v7, l)))}' if v7 else '') + '</span></div>' + graphe(k.raw.get('cm'), l) + '</div>')
            cm = k.raw.get('cm')
            cml = (f'<a class="btn" href="https://www.cardmarket.com/{l}/Pokemon/Products?idProduct={cm}" rel="nofollow noopener" target="_blank">Cardmarket</a>'
                   if cm and _cm[cm] == 1 else '')
            achat = (f'<div class="achat"><a class="btn" href="{e(ebay_url(l, f"{name} {k.numlabel} {sn}"))}" rel="sponsored nofollow noopener" target="_blank">eBay</a>'
                     f'<span class="part">{e(f["part"])}</span>{cml}</div>')
            # Autres cartes du même Pokémon (les plus chères d'abord)
            autres = ''
            lst = [x for x in sc if x is not k][:6] if esp else []
            if lst:
                autres = (f'<h2>{e(f["autres"].format(esp=esp))}</h2><ul class="cards liste">{"".join(card_li(x, l) for x in lst)}</ul>'
                          f'<p class="small">{e(t["source"].format(date=date_cote(l)))} <a href="{poke_path(k.dex, l)}">{e(f["toutes"].format(esp=esp))}</a></p>')
            nb = ''
            prev_k = ks[pos - 1] if pos > 0 else None
            next_k = ks[pos + 1] if pos + 1 < len(ks) else None
            for kk, lab, cls in ((prev_k, t['prev'], 'prev'), (next_k, t['next'], 'next')):
                if kk and l in kk.page_langs:
                    nb += f'<a class="{cls}" href="{card_path(kk, l)}">{e(lab)} · {e(kk.num)} {e(kk.names[l])}</a>'
            fig = f'<img src="{e(im)}" width="245" height="342" alt="{e(name)} {e(k.numlabel)} {e(sn)}" onerror="this.remove()">' if im else ''
            dl = ''.join(f'<dt>{e(a_)}</dt><dd>{b_}</dd>' for a_, b_ in rows)
            crumbs = [('CallIt!', f'/{l}/'), (t['sets'], f'/{l}/set/'), (sn, set_path(si, l)), (f'{name} {k.numlabel}', card_path(k, l))]
            bc = '<nav class="bc">' + ' › '.join(f'<a href="{p_}">{e(n_)}</a>' if i < len(crumbs) - 1 else f'<span>{e(n_)}</span>' for i, (n_, p_) in enumerate(crumbs)) + '</nav>'
            # Bandeau nébuleuse (11/12/2026, maquette validée) : carte en relief, nom, set, rareté, type, cote dans un cadre sombre
            # avec la courbe et sa durée, bouton. La nébuleuse prend les couleurs de la carte (fiche-relief.js), sinon celle du type.
            th = teinte_type(k.type) if k.type is not None else 265
            body = (f'<section class="vit" style="--h1:{th}">{bc}\n<div class="in"><div class="pic">{f'<span class="rel">{fig}<i class="gl"></i></span>' if fig else ''}</div>\n'
                    f'<div class="tx"><h1>{e(name)}<span class="num">{e(k.numlabel)}</span></h1>\n<p class="sub">{sl}, {year(s)}</p>\n'
                    f'{('<p class="chips">' + ''.join(f'<span class="chip">{c}</span>' for c in chips) + '</p>') if chips else ''}{cote}</div>\n'
                    f'<div class="act"><a class="btn vert" href="{app_link(k)}" rel="nofollow">{e(f["add"])}</a><span class="small">{e(f["add_d"])}</span></div>\n</div></section>\n'
                    f'<div class="corps"><div><p class="intro">{" ".join(txt)}</p>\n<dl>{dl}</dl>\n{achat}</div>\n'
                    f'<aside class="side">{bloc_set(si, l, len(ks), valeur_set)}</aside></div>\n'
                    f'{autres}\n<nav class="pn">{nb}</nav>\n<script src="/fiche-relief.js?v={V_RELIEF}" defer></script>')
            big = img_url(k, l, 'high')
            # Sitemap resserré (10/12/2026) : seules les fiches cotées à 1 € ou plus, dans les 5 langues (allemand et espagnol ajoutés le 11/12),
            # sont proposées à Google, pour qu'il lise d'abord les plus recherchées. Les autres fiches existent toujours et
            # restent liées depuis les pages des sets et des Pokémon.
            # Prix sous le lien Google (16/12/2026) : la cote du jour comme prix du marché (AggregateOffer), seulement pour les fiches cotées
            ld = [{'@context': 'https://schema.org', '@type': 'Product', 'name': f'{name} {k.numlabel} {sn}', **({'image': big} if big else {}), 'description': desc,
                   'brand': {'@type': 'Brand', 'name': 'Pokémon'}, 'url': SITE + card_path(k, l),
                   'offers': {'@type': 'AggregateOffer', 'priceCurrency': 'EUR', 'lowPrice': f'{k.cote / 100:.2f}'}}] if cote_ok else None
            # 24/12/2026 : les fiches sans prix ou à moins de 1 € sortent de Google (noindex), elles restent sur le site et liées.
            # Les impressions sont tombées de 95 % début décembre : 100 000 pages très proches font juger le site « peu utile ».
            dans_google = cote_ok and k.cote >= 100   # même règle que le sitemap : fiches cotées à 1 € ou plus
            NB_NOINDEX[l] += not dans_google
            write(card_path(k, l), page(l, alts, title, desc, body, None, image=big, light=True, ld=ld, noindex=not dans_google), l,
                  sm=dans_google)

print("fiches noindex (sans prix ou < 1 €) :", NB_NOINDEX, sum(NB_NOINDEX.values()))

# ---------- Gem Pack et 151C chinois (demande du 25/12/2026 : « beaucoup de recherches sur les 151c, gem pack chase card ») ----------
# Cartes : data/cards.json (sets CBB1C…CBB7C et 151C, ajoutés depuis CardCorpus, CC BY 4.0), images CardCorpus (data/images.json « cc »).
# Cote de chaque carte : même règle CallIt! (releve_prix.cotes_de) sur data/prix_plus.json (cartes hors base), via le lien Cardmarket « cm ».
# Prix du booster et de la boîte : offre la moins chère du guide Cardmarket du jour (prix_plus, champ low).
CN = {
    'fr': dict(t_gem='Gem Pack Vol. {v} : liste des cartes, cartes les plus chères et prix de la boîte | CallIt!',
               t_151='151C (Pokémon 151 chinois) : liste des cartes, cartes les plus chères et prix de la boîte | CallIt!',
               d='Les {n} cartes du {nom} (Pokémon chinois, {an}) avec leur prix, les plus chères en tête, et le prix du booster et de la boîte.',
               ti='Gem Pack et 151C chinois : cartes et prix | CallIt!', di='Les Gem Pack (Vol. 1 à {n}) et le 151C, Pokémon en chinois simplifié : liste des cartes, cartes les plus chères et prix des boosters et des boîtes.',
               h1i='Gem Pack et 151C chinois', sub='{an} · {n}',
               px='Booster dès {b}, boîte dès {x} (Cardmarket)', pxb='Booster dès {b} (Cardmarket)',
               chers='Les plus chères', rares='Les plus rares', rares_d='Classées par rareté : pas encore de prix pour ces cartes.',
               toutes='Toutes les cartes', voir='Voir les cartes dans l\'appli', src='Liste des cartes et images : CardCorpus (CC BY 4.0).', cartes='{n} cartes'),
    'en': dict(t_gem='Gem Pack Vol. {v}: card list, chase cards and booster box price | CallIt!',
               t_151='151C (Chinese Pokémon 151): card list, chase cards and booster box price | CallIt!',
               d='All {n} cards of the Chinese Pokémon {nom} ({an}) with prices, the most valuable first, plus booster and box prices.',
               ti='Chinese Gem Pack and 151C: cards and prices | CallIt!', di='Every Chinese Pokémon Gem Pack (Vol. 1 to {n}) and 151C: card lists, chase cards and booster and box prices.',
               h1i='Chinese Gem Pack and 151C', sub='{an} · {n}',
               px='Booster from {b}, box from {x} (Cardmarket)', pxb='Booster from {b} (Cardmarket)',
               chers='Chase cards', rares='Rarest cards', rares_d='Sorted by rarity: no prices for these cards yet.',
               toutes='All cards', voir='See the cards in the app', src='Card list and pictures: CardCorpus (CC BY 4.0).', cartes='{n} cards'),
    'de': dict(t_gem='Gem Pack Vol. {v}: Kartenliste, teuerste Karten und Display-Preis | CallIt!',
               t_151='151C (chinesisches Pokémon 151): Kartenliste, teuerste Karten und Display-Preis | CallIt!',
               d='Alle {n} Karten des chinesischen Pokémon {nom} ({an}) mit Preisen, die teuersten zuerst, dazu Booster- und Display-Preis.',
               ti='Chinesisches Gem Pack und 151C: Karten und Preise | CallIt!', di='Alle chinesischen Pokémon Gem Packs (Vol. 1 bis {n}) und 151C: Kartenlisten, teuerste Karten, Booster- und Display-Preise.',
               h1i='Chinesisches Gem Pack und 151C', sub='{an} · {n}',
               px='Booster ab {b}, Display ab {x} (Cardmarket)', pxb='Booster ab {b} (Cardmarket)',
               chers='Die teuersten Karten', rares='Die seltensten Karten', rares_d='Nach Seltenheit sortiert: noch keine Preise für diese Karten.',
               toutes='Alle Karten', voir='Karten in der App ansehen', src='Kartenliste und Bilder: CardCorpus (CC BY 4.0).', cartes='{n} Karten'),
    'es': dict(t_gem='Gem Pack Vol. {v}: lista de cartas, cartas más caras y precio de la caja | CallIt!',
               t_151='151C (Pokémon 151 chino): lista de cartas, cartas más caras y precio de la caja | CallIt!',
               d='Las {n} cartas del {nom} (Pokémon chino, {an}) con su precio, las más caras primero, y el precio del sobre y de la caja.',
               ti='Gem Pack y 151C chinos: cartas y precios | CallIt!', di='Todos los Gem Pack Pokémon chinos (Vol. 1 al {n}) y el 151C: lista de cartas, cartas más caras y precios de sobres y cajas.',
               h1i='Gem Pack y 151C chinos', sub='{an} · {n}',
               px='Sobre desde {b}, caja desde {x} (Cardmarket)', pxb='Sobre desde {b} (Cardmarket)',
               chers='Las más caras', rares='Las más raras', rares_d='Ordenadas por rareza: todavía sin precio para estas cartas.',
               toutes='Todas las cartas', voir='Ver las cartas en la app', src='Lista de cartas e imágenes: CardCorpus (CC BY 4.0).', cartes='{n} cartas'),
    'it': dict(t_gem='Gem Pack Vol. {v}: lista delle carte, carte più care e prezzo del box | CallIt!',
               t_151='151C (Pokémon 151 cinese): lista delle carte, carte più care e prezzo del box | CallIt!',
               d='Le {n} carte del {nom} (Pokémon cinese, {an}) con il loro prezzo, le più care in cima, e il prezzo della busta e del box.',
               ti='Gem Pack e 151C cinesi: carte e prezzi | CallIt!', di='Tutti i Gem Pack Pokémon cinesi (Vol. 1 al {n}) e il 151C: lista delle carte, carte più care e prezzi di buste e box.',
               h1i='Gem Pack e 151C cinesi', sub='{an} · {n}',
               px='Busta da {b}, box da {x} (Cardmarket)', pxb='Busta da {b} (Cardmarket)',
               chers='Le più care', rares='Le più rare', rares_d='Ordinate per rarità: ancora nessun prezzo per queste carte.',
               toutes='Tutte le carte', voir='Vedi le carte nell\'app', src='Lista delle carte e immagini: CardCorpus (CC BY 4.0).', cartes='{n} carte'),
}
RANG_RAR = {'Common': 0, 'Uncommon': 1, 'Rare': 2, 'Double rare': 3, 'Triple Rare': 4, 'Illustration rare': 5, 'Special illustration rare': 6, 'Hyper rare': 7}


def _chinois():
    try:
        pp = json.load(open(os.path.join(ROOT, 'data/prix_plus.json'), encoding='utf-8'))
        pos = {x: i for i, x in enumerate(pp['ids'])}
        low = lambda id_: (pp['v']['low'][pos[id_]] or None) if id_ in pos else None
        cotes = cotes_de(pp)
        sc = json.load(open(os.path.join(ROOT, 'data/sealed.json'), encoding='utf-8'))['items']
        cc = (imgs or {}).get('cc', {}) if 'imgs' in globals() else {}
    except Exception:
        return [], None
    out = []
    for i, s in enumerate(SETS):
        m = re.fullmatch(r'CBB(\d+)C', s['id'])
        if not m and s['id'] != '151C':
            continue
        ks = [(j, c, cotes.get(c['cm']) if c.get('cm') else None) for j, c in enumerate(db['cards']) if c['s'] == i]
        if not ks:
            continue
        pre = s['id'] + ':'
        boo = [x for x in sc if x[1].startswith(pre) and x[1].endswith(' Booster') and 'Jumbo' not in x[1] and low(x[0])]
        box = [x for x in sc if x[1].startswith(pre) and x[1].endswith('Booster Box') and 'Jumbo' not in x[1] and low(x[0])]
        boo = min(boo, key=lambda x: low(x[0]), default=None)
        box = min(box, key=lambda x: low(x[0]), default=None)
        g = dict(s=s, ks=ks, boo=boo, box=box, pb=low(boo[0]) if boo else None, px=low(box[0]) if box else None)
        if m:
            g.update(v=int(m.group(1)), slug=f'gem-pack-vol-{m.group(1)}', nom=f'Gem Pack Vol. {m.group(1)}')
        else:
            g.update(v=0, slug='151c', nom='151C')
        out.append(g)
    return sorted(out, key=lambda x: (x['v'] == 0, x['v'])), (pp.get('jour') or '', cc)


CHINOIS, _cn_info = _chinois()
if CHINOIS:
    CN_JOUR, CN_CC = _cn_info
    ROCKET = {'fr': '{n} de la Team Rocket', 'en': "Team Rocket's {n}", 'de': '{n} von Team Rocket', 'es': '{n} del Team Rocket', 'it': '{n} del Team Rocket'}

    def cn_nom(c, l):
        zh = next(iter(c['n'].values()), '')
        if zh.isascii():
            return zh   # nom déjà en anglais dans CardCorpus (« Captain Pikachu »)
        nm = species_name.get(c.get('dex'), {}).get(l)
        if not nm:
            return zh
        m_ = re.search(r'(VMAX|VSTAR|V-UNION|V|GX|EX|ex)$', zh)
        if m_:
            nm += ' ' + m_.group(1)
        return ROCKET[l].format(n=nm) if zh.startswith('火箭队的') else nm

    def cn_img(j, q=480):
        h = CN_CC.get(str(j))
        return f'https://img.cardcorpus.com/s1/{q}/{h}.avif' if h else None

    def cn_num(c):
        return c['num'] + ('/' + c['tot'] if c.get('tot') and not re.fullmatch(r'\d{4}', c['num']) else '')

    def cn_lien(s, c):
        return '/#/carte/' + e(urllib.parse.quote('ja:' + s['id'] + ':' + c['num']))

    ngem = sum(1 for g in CHINOIS if g['v'])
    for g in CHINOIS:
        s, nom = g['s'], g['nom']
        alts = {l: f'/{l}/chinois/{g["slug"]}.html' for l in LANGS}
        cotees = sorted((x for x in g['ks'] if x[2]), key=lambda x: -x[2])
        for l in LANGS:
            x, n = CN[l], len(g['ks'])
            dt = date_longue(s['date'], l) if s.get('date') else ''
            title = x['t_gem'].format(v=g['v']) if g['v'] else x['t_151']
            desc = x['d'].format(nom=nom, n=n, an=year(s)) + ' ' + APPLI[l]
            pxt = (x['px'].format(b=euros(g['pb'], l), x=euros(g['px'], l)) if g['pb'] and g['px'] else
                   x['pxb'].format(b=euros(g['pb'], l)) if g['pb'] else '')
            if cotees:
                top, h2, note = [y for y in cotees if cn_img(y[0])][:6], x['chers'], ''
            else:
                par_rar = sorted(g['ks'], key=lambda y: -RANG_RAR.get(RARS[y[1]['r']] if y[1].get('r') is not None else '', 0))
                top, h2, note = [y for y in par_rar if cn_img(y[0])][:6], x['rares'], x['rares_d']

            def vign(y):
                j, c, ct = y
                nm = cn_nom(c, l)
                lab = euros(ct, l) if ct else rar_txt(RARS[c['r']], l) if c.get('r') is not None else ''
                return (f'<a href="{cn_lien(s, c)}" rel="nofollow"><img loading="lazy" src="{e(cn_img(j))}" width="120" height="167" alt="{e(nm)}" onerror="this.remove()">'
                        f'<span class="tn">{e(nm)}</span><span class="p">{e(lab)}</span></a>')

            def ligne(y):
                j, c, ct = y
                nm = cn_nom(c, l)
                im = cn_img(j)
                mini = f'<img class="mini" loading="lazy" src="{e(im)}" width="30" height="42" alt="" onerror="this.remove()">' if im else '<span class="mini"></span>'
                r = rar_txt(RARS[c['r']], l) if c.get('r') is not None else ''
                return (f'<li data-p="{ct or 0}">{mini}<span class="c"><span class="n">{e(cn_num(c))}</span> <a href="{cn_lien(s, c)}" rel="nofollow">{e(nm)}</a>'
                        + f'</span><span class="m">{e(r)}</span>'
                        + f'<span class="p">{e(euros(ct, l)) if ct else ""}</span></li>')
            app = f'/#/scelle/{(g["box"] or g["boo"])[0]}' if (g['box'] or g['boo']) else '/'
            tri = (f'<p class="tri" hidden>{e(T[l]["tri"])} <button type="button" data-tri="o" aria-pressed="true">{e(T[l]["t_num"])}</button>'
                   f'<button type="button" data-tri="p" aria-pressed="false">{e(T[l]["t_cote"])}</button></p>') if cotees else ''
            autres = [h for h in CHINOIS if h is not g]
            body = (f'<h1>{e(nom)}</h1><p class="sub"><span lang="zh">{e(s["name"].get("zh-cn", ""))}</span> · {e(x["sub"].format(an=year(s), n=x["cartes"].format(n=n)))}</p>'
                    + f'<p class="acts"><a class="btn vert" href="{app}" rel="nofollow">{e(x["voir"])}</a>' + (f'<span class="small">{e(pxt)}</span>' if pxt else '') + '</p>'
                    + (f'<h2>{e(h2)}</h2>' + (f'<p class="small">{e(note)}</p>' if note else '') + f'<div class="thumbs top">{"".join(vign(y) for y in top)}</div>' if top else '')
                    + f'<h2>{e(x["toutes"])}</h2>{tri}<ul class="cards liste">{"".join(ligne(y) for y in g["ks"])}</ul>'
                    + (f'<p class="small">{e(T[l]["source"].format(date=date_longue(CN_JOUR, l)))}</p>' if cotees and CN_JOUR else '')
                    + f'<p class="small">{e(x["src"])}</p>'
                    + '<p>' + ' · '.join(f'<a href="/{l}/chinois/{h["slug"]}.html">{e(h["nom"])}</a>' for h in autres) + '</p>'
                    + (f'<script src="/pages.js?v={ver("pages.js")}" defer></script>' if cotees else ''))
            crumbs = [('CallIt!', f'/{l}/'), (x['h1i'], f'/{l}/chinois/'), (nom, alts[l])]
            prix = [p_ for p_ in (g['pb'], g['px']) if p_]
            ld = [{'@context': 'https://schema.org', '@type': 'Product', 'name': f'Pokémon {nom} (Chinese)', 'brand': {'@type': 'Brand', 'name': 'Pokémon'},
                   'description': desc, 'url': SITE + alts[l],
                   'offers': {'@type': 'AggregateOffer', 'priceCurrency': 'EUR', 'lowPrice': f'{min(prix) / 100:.2f}',
                              **({'highPrice': f'{max(prix) / 100:.2f}'} if len(prix) > 1 else {})}}] if prix else None
            write(alts[l], page(l, alts, title, desc, body, crumbs, ld=ld), l)
    alts = {l: f'/{l}/chinois/' for l in LANGS}
    for l in LANGS:
        x = CN[l]
        li = ''.join(f'<li><a href="/{l}/chinois/{g["slug"]}.html">{e(g["nom"])}</a><span class="m">{year(g["s"])} · {e(x["cartes"].format(n=len(g["ks"])))}'
                     + (f' · {e(euros(g["px"], l))}' if g['px'] else '') + '</span></li>' for g in sorted(CHINOIS, key=lambda g: g['s'].get('date') or '', reverse=True))
        body = f'<h1>{e(x["h1i"])}</h1><ul class="cards">{li}</ul><p class="small">{e(x["src"])}</p>'
        write(alts[l] + 'index.html', page(l, alts, x['ti'], x['di'].format(n=ngem) + ' ' + APPLI[l], body,
                                         [('CallIt!', f'/{l}/'), (x['h1i'], alts[l])]), l)
        sitemap[l][-1] = SITE + alts[l]

# ---------- Index et accueil ----------
for l in LANGS:
    t = T[l]
    alts = {x: f'/{x}/set/' for x in LANGS}
    li = []
    for si in order_sets:
        if l in set_langs[si]:
            s = SETS[si]
            li.append(set_tuile(si, l, len(by_set[si])))
    write(f'/{l}/set/index.html', page(l, alts, t['t_sets'], t['d_sets'].format(n=len(li)), f'<h1>{e(t["allsets"])}</h1><ul class="tuiles">{"".join(li)}</ul>' + (f'<p><a href="/{l}/chinois/">{e(CN[l]["h1i"])} ›</a></p>' if CHINOIS else ''),
                                       [('CallIt!', f'/{l}/'), (t['sets'], f'/{l}/set/')]), l)
    sitemap[l][-1] = f'{SITE}/{l}/set/'

    alts = {x: f'/{x}/pokemon/' for x in LANGS}
    li = [f'<li><span class="n">#{dex}</span> <a href="{poke_path(dex, l)}">{e(species_name[dex][l])}</a><span class="m">{e(combien(t, len(species[dex])))}</span></li>'
          for dex in sorted(species) if l in species_name[dex] and any(l in k.page_langs for k in species[dex])]
    write(f'/{l}/pokemon/index.html', page(l, alts, t['t_pokes'], t['d_pokes'], f'<h1>{e(t["allpoke"])}</h1><ul class="cards cols">{"".join(li)}</ul>',
                                           [('CallIt!', f'/{l}/'), (t['pokemons'], f'/{l}/pokemon/')]), l)
    sitemap[l][-1] = f'{SITE}/{l}/pokemon/'

    alts = {x: f'/{x}/{T[x]["ill"]}/' for x in LANGS}
    li = [f'<li><a href="{ill_path(n, l)}">{e(n)}</a><span class="m">{e(combien(t, len(ill_cards[n])))}</span></li>' for n in ill_list]
    write(f'/{l}/{t["ill"]}/index.html', page(l, alts, t['t_ills'], t['d_ills'], f'<h1>{e(t["allill"])}</h1><ul class="cards cols">{"".join(li)}</ul>',
                                              [('CallIt!', f'/{l}/'), (t['illustrators'], f'/{l}/{t["ill"]}/')]), l)
    sitemap[l][-1] = f'{SITE}/{l}/{t["ill"]}/'

    alts = {x: f'/{x}/' for x in LANGS}
    recent = [si for si in order_sets if l in set_langs[si]][:12]
    pop = sorted((d for d in species if l in species_name[d]), key=lambda d: -len(species[d]))[:24]
    # Carte de la nébuleuse : la plus chère du set le plus récent qui a des cotes
    vedette = None
    for si_ in order_sets:
        ks_ = [k for k in by_set[si_] if k.cote and img_url(k, l)]
        if ks_:
            vedette = max(ks_, key=lambda k: k.cote)
            break
    sc_txt, and_txt = SCAN_TXT[l]
    neb = ''
    if vedette:
        neb = (f'<a class="neb" href="/#/scanner"><span class="cw"><img src="{e(img_url(vedette, l, "high"))}" width="245" height="342" alt="{e(vedette.names.get(l) or vedette.names.get("en") or "")}" onerror="this.remove()">'
               f'<i class="a"></i><i class="b"></i><i class="c"></i><i class="d"></i><span class="ln"></span></span>'
               f'<span class="nl">{picto("scan")}{e(sc_txt)}</span></a>')
    body = f'''<section class="hero2"><div class="htx"><h1>{e(t['h_home'])}</h1>
<ul class="pitch pictos-acc">{''.join(f'<li>{picto(PITCH_PICTO[i])}<span>{e(x)}</span></li>' for i, x in enumerate(t['pitch']))}</ul>
<p class="acts"><a class="cta big vert" href="/">{e(t['openapp'])}</a><a class="cta2" href="/#/testeur"><svg class="pico" viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ANDROID}</svg>{e(and_txt)}</a></p></div>{neb}</section>
<h2>{e(t['feat'])}</h2><ul class="feats">{''.join(f'<li><a href="{h}">{picto(FEAT_PICTO[i])}<span class="t">{e(n)}</span><span class="d">{e(d)}</span></a></li>' for i, (n, h, d) in enumerate(t['feats']))}</ul>
<h2>{e(t['recent'])}</h2><ul class="tuiles">{''.join(set_tuile(si, l, len(by_set[si])) for si in recent)}</ul>
<p><a href="/{l}/set/">{e(t['allsets'])} ›</a></p>
<h2>{e(t['popular'])}</h2><ul class="cards cols">{''.join(f'<li><a href="{poke_path(d, l)}">{e(species_name[d][l])}</a><span class="m">{e(combien(t, len(species[d])))}</span></li>' for d in pop)}</ul>
<p><a href="/{l}/pokemon/">{e(t['allpoke'])} ›</a></p>'''
    if GUIDES[l]:
        body += f'''<h2>{e(GT[l]['home'])}</h2><ul class="cards">{''.join(f'<li><a href="{g["path"]}">{e(g["h1"])}</a></li>' for g in GUIDES[l][:6])}</ul>
<p><a href="/{l}/{GDIR[l][0]}/">{e(GT[l]['all'] if len(GUIDES[l]) > 6 else GT[l]['name'])} ›</a></p>'''
    ld = [{'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'CallIt!', 'alternateName': ['CallIt! Cards', 'CallIt Cards', 'Call It Cards', 'callitcards', 'callitcards.com'], 'url': SITE + '/', 'inLanguage': l},
          {'@context': 'https://schema.org', '@type': 'Organization', 'name': 'CallIt!', 'alternateName': ['CallIt! Cards', 'callitcards'], 'url': SITE + '/', 'logo': SITE + '/icons/icon-512.png', 'email': 'request@callitcards.com'}]
    write(f'/{l}/index.html', page(l, alts, t['t_home'], t['d_home'], body, ld=ld), l)
    sitemap[l][-1] = f'{SITE}/{l}/'

# ---------- Ménage : pages qui n'existent plus ----------
removed = 0
for l in LANGS:
    for dp, dn, fn in os.walk(os.path.join(ROOT, l)):
        for f in fn:
            p = os.path.join(dp, f)
            if f.endswith('.html') and p not in written:
                os.remove(p)
                removed += 1

# ---------- Sitemaps ----------
smdir = os.path.join(ROOT, 'sitemaps')
shutil.rmtree(smdir, ignore_errors=True)
os.makedirs(smdir)
files = []
for l in LANGS:
    urls = sorted(set(sitemap[l]), key=lambda u: (u.count('/'), u))
    for i in range(0, len(urls), 40000):
        name = f'{l}-{i // 40000 + 1}.xml'
        with open(os.path.join(smdir, name), 'w', encoding='utf-8') as f:
            f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
            f.write(''.join(f'<url><loc>{e(u)}</loc></url>\n' for u in urls[i:i + 40000]))
            f.write('</urlset>\n')
        files.append(name)
with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    f.write(f'<sitemap><loc>{SITE}/sitemaps/racine.xml</loc></sitemap>\n')
    f.write(''.join(f'<sitemap><loc>{SITE}/sitemaps/{n}</loc></sitemap>\n' for n in files))
    f.write('</sitemapindex>\n')
with open(os.path.join(smdir, 'racine.xml'), 'w', encoding='utf-8') as f:
    f.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>{SITE}/</loc></url>\n<url><loc>{SITE}/confidentialite.html</loc></url>\n</urlset>\n')

# ---------- Anciennes adresses ----------
# Quand un nom d'illustrateur est corrigé (outils/corrections.json), sa page change d'adresse et l'ancienne
# donne « Page introuvable » à Google. Le Worker (cloudflare/worker.js) renvoie l'ancienne adresse vers la
# nouvelle (301) grâce à cette liste. On ne garde que les cibles qui existent vraiment.
anciennes = {}
try:
    corr = json.load(open(os.path.join(ROOT, 'outils/corrections.json'), encoding='utf-8'))
except Exception:
    corr = {}
for c in corr.get('illustrateurs', []):
    for l in LANGS:
        vieux, neuf = ill_path(c['faux'], l), ill_path(c['vrai'], l)
        if vieux != neuf and os.path.join(ROOT, neuf.lstrip('/')) in written \
                and os.path.join(ROOT, vieux.lstrip('/')) not in written:
            anciennes[vieux] = neuf
with open(os.path.join(ROOT, 'cloudflare/anciennes-adresses.json'), 'w', encoding='utf-8') as f:
    json.dump(dict(sorted(anciennes.items())), f, ensure_ascii=False, indent=0)
    f.write('\n')

total = sum(len(v) for v in sitemap.values())
print(f'pages : {total} · inchangées : {kept} · supprimées : {removed}', {l: len(v) for l, v in sitemap.items()})
