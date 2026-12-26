"""Produits scellés sortis seulement en Asie (japonais, coréen, chinois, thaï, indonésien), pour data/sealed.json.

Cardmarket les range avec les autres, sous un nom anglais, et rien ne le dit dans son catalogue : « VSTAR Universe Booster Box » était montrée
comme une boîte européenne, à choisir en français ou en allemand (24/12/2026). Quatre façons de les reconnaître :
  1. le nom le dit (« Japanese », « JP », « CSV3C: … ») ; 2. c'est un genre de produit qui n'existe pas en Europe (« Starter Set », « Gift Box ») ;
  3. le nom commence par celui d'une extension de la liste ci-dessous ;
  4. les cartes à l'unité de la même extension Cardmarket sont japonaises dans data/cards.json (par_extension : les prochaines, sans rien faire).
Marquer un fichier déjà fait : python3 outils/scelles_asie.py data/sealed.json
"""
import collections, json, re, sys

MOT = re.compile(r'\b(japanese|jp|chinese|korean|thai|indonesian|simplified|traditional|taiwan|id/th|s-ch|t-ch)\b|^(?:cs|cbb|cm|151)[a-z\d.]*c\b', re.I)
# Produits que The Pokémon Company ne fait qu'en Asie : decks et coffrets japonais, coffrets cadeaux chinois. Liste relue le 25/12/2026 avec le
# catalogue anglais de TCGplayer : Tempest, Thunderstorm et Starter Gift Box, Trainer's Legendary Box, EX Battle Stadium et EX Master Trainer Deck n'en sont pas
FAMILLE = re.compile(r'''
(?<!^Starter[ ])(?<!Tempest[ ])(?<!Thunderstorm[ ])\bGift[ ](?:Box|Set)\b | \bSpecial[ ]Box\b | \bPromo[ ](?:Card[ ]|Booster[ ])?Pack\b | \bPremium[ ]Trainer[ ]Box\b | \bStarter[ ](?:Decks?|Pack)\b | \bStart[ ]Decks?\b | \bSpecial[ ]Set\b(?!.*Horizons)
| (?<!2-Player[ ])(?<!CD-ROM[ ])(?<!Kalos[ ])\bStarter[ ]Set\b | \bSpecial[ ](?:Jumbo[ ])?(?:Card|Deck|Battle)[ ](?:Set|Pack)\b | \bSpecial[ ]Case\b(?![ ]File) | \bDeck[ ]Build | \bHigh[- ]Class[ ]Deck\b
| \bDeck[ ]Kit\b | \b(?:Expert|Combo|Half|Blind|Perfect[ ]Battle|Full[ ]Power|Metal[ ]Chain|Gym[ ]Trainer[ ]Battle|Battle[ ]Master|Constructed[ ]Standard)[ ]Deck\b | ^Battle[ ]Theme[ ]Deck\b | ^Arceus[ ]LV\.X[ ]Deck\b | ^M[A-Z][a-z]+[ ]EX[ ]Mega[ ]Battle[ ]Deck
| \bBattle[ ]Strength[ ](?:Set|Deck)\b | \bQuick[ ]Construction[ ]Pack\b | [ ]Evolution[ ]Pack$ | ^(?:Entry|Intro)[ ]Pack\b | \bLV\.X[ ]Collection[ ]Pack\b | \bBeginning[ ]Set\b | \b(?:Collection|Expansion)[ ]Sheet\b
| ^(?:Grass|Fire|Water|Lightning|Psychic|Fighting|Darkness|Metal|Fairy)[ ]\w+[ ]GX[ ]Deck$ | \b(?:City|Town)[ ]Gym\b | ^Gym[ ]Promo | ^(?:Tropical|Rainbow)[ ]Island | ^Neo[ ]Premium[ ]File | \bTrainer[ ]Card[ ]Collection$
| ^(?:Master[ ]Kit|Extra[ ]Regulation[ ]Box|Everyone's[ ]Exciting|Super[ ]Legend[ ]Set|Limited[ ]Collection[ ]Master|25th[ ]Anniversary[ ]Golden[ ]Box|Zacian[ ]\+[ ]Zamazenta|Rampardos[ ]the|Bastiodon[ ]the|PikaPika)
| \b(?:Japan|Tokyo|Family[ ]?Mart|Pikachu[ ]World[ ]Collection|10th[ ]Movie|Pokémon[ ]Movie|Movie[ ]Koko)\b | \bNagaba\b | \bNAKANO\b | \bGET!?[ ]Campaign | \bExtra[ ]Battle[ ]Day\b | \bMinimum[ ]Pack\b | \bPokémon[ ]Card[ ]Game\b | \bYokohama[ ]Deck\b | \bKanazawa\b | \bGet[ ]Challenge\b | \bPlaymat[ ]Set\b | \bCard[ ]File[ ]Set\b | \bAnytime,[ ]Anywhere\b
| \bEnhanced[ ]Expansion[ ]Pack\b | ^20th[ ]Anniversary[ ]Special[ ]Pack | ^Random[ ]Basic[ ]Pack\b | ^(?:Art[ ]Illustration|Pikachu[ ]Legendary)[ ]Celebration\b | ^Meowth's[ ]Little[ ]Tricks\b | ^Illustration[ ]Rare[ ]Metal[ ]Deck[ ]Box
| ^Scarlet[ ]&[ ]Violet[ ]Battle[ ]Academy\b | \bPrecious[ ]Collector[ ]Box\b | \bPremium[ ]Deck[ ]Set\b
| \b(?:Scorbunny[ ]&[ ]Sobble|Stamp|Frame[ ]Collection|Keychain|Treasure)[ ](?:Card[ ])?Box\b | \bReturn[ ]of[ ]the[ ]Dragon\b | \bPokémon[ ]Card[ ]Display[ ]Set\b | \bCollect[ ]151\b | \bDream[ ]Painting\b | \bGem[ ]Pack\b
| \bCharizard[ ]Collector's[ ]Figure[ ]Box\b | \bMission[ ]Reward\b | \bLunar[ ]New[ ]Year\b | \bMagnetic[ ]Coin[ ]Set\b | \bPaldea[ ]Trainer[ ]\w+[ ]Box\b | \bBlade[ ]Awakening\b | ^(?:First[ ]Impact|Hidden[ ]Shadow|Sky[ ]Ruler|Tag[ ]Team[ ]Collection)[ ]Booster
''', re.X)
LISTE = """
Scarlet ex|Violet ex|Triplet Beat|Snow Hazard|Clay Burst|Pokémon Card 151|Ruler of the Black Flame|Raging Surf|Ancient Roar|Future Flash|Shiny Treasure ex|Wild Force|Cyber Judge
Crimson Haze|Mask of Change|Night Wanderer|Stellar Miracle|Paradise Dragona|Super Electric Breaker|Terastal Festival ex|Battle Partners|Heat Wave Arena|The Glory of Team Rocket
Mega Brave|Mega Symphonia|Inferno X|MEGA Dream ex|Nihil Zero|Ninja Spinner|Abyss Eye|Storm Emeralda|Aura Seeker|Black Sparkle|Paradox Encounters|Ace Paradox|Transfiguration Mask
Stellar Guidance|Shadow Threat|Void Blast|Stellar Lightning|Indigo Flame|Bonds of Destiny|Presence of Champions|Aura Storm
VSTAR Universe|Paradigm Trigger|Incandescent Arcana|Lost Abyss|Dark Phantasma|Time Gazer|Space Juggler|Battle Region|Star Birth|VMAX Climax|Fusion Arts|25th Anniversary Edition|25th Anniversary Collection
Blue Sky Stream|Towering Perfection|Eevee Heroes|Silver Lance|Jet Black Spirit|Matchless Fighters|Single Strike Master|Rapid Strike Master|Single Strike & Rapid Strike Master|Shiny Star V
Shocking Volt Tackle|Legendary Heartbeat|Infinity Zone|Explosive Flame Walker|Rebellion Crash|VMAX Rising|Sword Booster|Shield Booster
Collection Sun|Collection Moon|Strength Expansion Pack Sun & Moon|Islands Await You|Alolan Moonlight|Facing a New Trial|To Have Seen the Battle Rainbow|Darkness that Consumes Light|Awakened Heroes
Ultradimensional Beasts|GX Battle Boost|Ultra Sun|Ultra Moon|Ultra Force|Champion Road|Sky-Splitting Charisma|Thunderclap Spark|Fairy Rise|Super-Burst Impact|Dark Order|GX Ultra Shiny|Tag Bolt
Night Unison|Full Metal Wall|Great Detective Pikachu|Double Blaze|GG End|Sky Legend|Miracle Twin|Remix Bout|Dream League|Alter Genesis|Tag Team GX: Tag All Stars|Dragon Storm
Collection X|Collection Y|Wild Blaze|Rising Fist|Phantom Gate|Gaia Volcano|Tidal Storm|Magma Gang VS Aqua Gang|Bandit Ring|Legendary Shine Collection|Emerald Break|Red Flash|Blue Shock
Rage of the Broken Heavens|PokéKyun Collection|Awakening Psychic King|Premium Champion Pack|Fever-Burst Fighter|Cruel Traitor|Mythical & Legendary Dream Shine Collection
Expansion Pack 20th Anniversary|The Best of XY|Black Collection|White Collection|Red Collection|Psycho Drive|Hail Blizzard|Dark Rush|Dragon Selection|Freeze Bolt|Cold Flare|Dragon Blade|Dragon Blast
Plasma Gale|Spiral Force|Thunder Knuckle|Megalo Cannon|EX Battle Boost|Shiny Collection|HeartGold Collection|SoulSilver Collection|Reviving Legends|Lost Link|Clash at the Summit|Galactic's Conquest
Bonds to the End of Time|Beat of the Frontier|Advent of Arceus|Movie Commemoration Random Pack|Diamond Collection|Pearl Collection|Secret of the Lakes|Shining Darkness|Moonlit Pursuit|Dawn Dash
Cry from the Mysterious|Temple of Anger|Intense Fight in the Destroyed Sky|Expansion Pack|Pokémon Card VS|Mystery of the Fossils|Rocket Gang|Leaders' Stadium|Challenge from the Darkness
Gold, Silver, to a New World...|Crossing the Ruins...|Awakening Legends|Darkness, and to Light...|Base Expansion Pack|The Town on No Map|Wind from the Sea|Split Earth|Mysterious Mountains
Pokémon Jungle|ADV Expansion Pack|Miracle of the Desert|Rulers of the Heavens|Magma VS Aqua|Undone Seal|Flight of Legends|Clash of the Blue Sky|Golden Sky, Silvery Ocean|Mirage Forest|Holon Research Tower
Holon Phantom|Miracle Crystal|Shiny VMAX Collection|Offense and Defense of the Furthest Ends|Pokémon Card Gym Promo
""".strip().replace('\n', '|').split('|')
DEBUT = re.compile(r'^(?:\d+(?:st|nd|rd|th) )?(?:' + '|'.join(re.escape(n) for n in sorted(LISTE, key=len, reverse=True)) + r')(?![A-Za-z0-9])', re.I)


def asie(nom):
    nom = nom.replace('’', "'")
    return bool(MOT.search(nom) or DEBUT.match(nom) or FAMILLE.search(nom))


def par_extension(singles, cartes):
    """Les extensions Cardmarket (idExpansion) dont les cartes sont japonaises dans data/cards.json."""
    langue = {c['cm']: cartes['sets'][c['s']]['reg'] for c in cartes['cards'] if c.get('cm')}
    vues = collections.defaultdict(collections.Counter)
    for p in singles:
        if p['idProduct'] in langue:
            vues[p['idExpansion']][langue[p['idProduct']]] += 1
    return {e for e, n in vues.items() if n['ja'] > n['en']}


def marquer(ligne, oui):
    """Neuvième case d'un produit de data/sealed.json : 1 s'il est asiatique, absente sinon."""
    return ligne[:8] + [1] if oui else ligne[:8]


if __name__ == '__main__':
    f = sys.argv[1]
    d = json.load(open(f, encoding='utf-8'))
    d['items'] = [marquer(i, asie(i[1])) for i in d['items']]
    open(f, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
    print(sum(len(i) > 8 for i in d['items']), 'produits asiatiques sur', len(d['items']))
