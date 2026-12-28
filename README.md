# PoE2 Farming Optimizer

Works out which atlas choices earn the most in Path of Exile 2, one tab per mechanic, from live poe.ninja prices.

**Rogue Exiles** ranks:

- **Legendary Duels**: unique weapons, armour or jewellery
- **Well-equipped Opponents**: Strength, Dexterity or Intelligence items

It combines live poe.ninja unique prices, unique rarity and exceptional base prices.

A second tab, [Azmeri Spirits](https://lucalaine.github.io/poe2-exile-optimizer/#spirits), works out which spirit setup earns the most from idols: Unseen Rivers type, map biome, Sacred Sap option and Bloodbound Feeder tablets.

The [Atlas Tree](https://lucalaine.github.io/poe2-exile-optimizer/#atlas) tab picks the best option on all 30 multi-choice wheels of the core atlas tree, taking Rogue Exiles, Azmeri Spirits, Shrines, Essences, Strongboxes and Summoning Circles together, and says how firm each pick is.

The [Tablets](https://lucalaine.github.io/poe2-exile-optimizer/#tablets) tab prices every modifier any tablet can roll, lets you build a set mod by mod within the crafting rules, and steps through one weighted trade search per tablet. Each search scores every modifier that has a value, so cheaper mixes of equal value show up, and a pasted listing can be checked against its price.

GitHub Actions refreshes the prices every three hours and redeploys the page.

## Run it

Needs Node 20 or newer; there are no dependencies.

```
npm run fetch    # new poe.ninja snapshot (LEAGUE="Standard" to pick a league)
npm run report   # recommendation in the terminal
npm run serve    # page on http://127.0.0.1:4173
npm test
npm run pool     # after a game patch: refresh which uniques can drop anywhere
npm run tablets  # after a game patch: refresh tablet modifiers and trade ids
```

## Model

An exile drops everything it wears. For each worn slot:

`base unique chance × (1 + 0.2 Dressed in Fineries + 2.0 Legendary Duels) × share of that unique in its slot × price`

Items that require the chosen attribute count double in the share. Exceptional bases use the same attribute weighting. The node values come from the 1.0.1 game data.

## What is measured and what is assumed

| Input | Status |
| --- | --- |
| Unique prices and listings | poe.ninja, live. Listings stop at 10,000 |
| Which uniques can drop anywhere | PoE2 wiki drop flags, cross-checked with RankedBoost and ExileDB. Conflicts are left out |
| Atlas node values | Game data, patch 1.0.1 |
| Rarity class per unique | 14 chase uniques from the 1.0 rite odds and guides. The rest are estimated from listings |
| Weight of each class | Assumed. Mythic is bounded by Orb of Chance reports |
| Base chance to wear a unique (3%) | Assumed. Does not change which gear type wins on uniques |
| Chance of a sellable exceptional base (0.1%) | Assumed |
| Exceptional base prices | Old 0.3.0 quotes, meant to be replaced on the page |

## Azmeri spirit model

`monsters possessed per spirit × (idols + Rite of Passage + extra loot)`, where idols are `share of spirits that are this animal × chance of an idol × that idol's share of the animal's drops × price`

A possessed monster with empowerment E releases its spirit with a chance of 0.1% × E (Spirit-Touched Spoils). The spirit then appears with a chance of E / 200, shared between the spirits in that monster, and starts again at half of E. `chains()` in `site/spirits-model.js` follows this until the chain dies out.

| Input | Status |
| --- | --- |
| Idol prices and daily trades | poe.ninja currency exchange, live |
| Which spirit drops which idol, and the split | Game table `TormentSpirits`, 1.0.1.2.2. The idol lists match Raiddex |
| Spawn weights and 1.5× biome bonuses | Same table. The Primate has weight 0 since patch 1.0.1 |
| Chance of an idol per possessed monster (15%, Sacred 100%) | A guess: two unlabelled numbers in the same table |
| Release chances, half empowerment on return, what Viridi's Sacrifice, Sacred Sap, Forest Adept and Gift of the Cleansed add | Game passives and keyword texts; the 1% per 2% rule from the 0.5.5 patch notes |
| +100% rarity and 2 more items per possession | Game data: mods `SpiritPossessed*` and `SpiritPossessedAdditionalDrops` |
| Empowerment adds item rarity | Game data (buff `tormented_spirit_power`). The size, 1% per point, is assumed |
| Maximum empowerment before passives (200) | Inferred: a 0.5.2 guide lists 50 to 300 with +50 minimum and +50% maximum |
| Empowerment gathered per spirit (120), share left for a released spirit (50%), Beasts in Forest maps (30%) | Assumed |
| Rite of Passage price | poe.ninja, live. If its page fails, the last price is kept |
| Possessed monsters per Rite of Passage (4,500 before the atlas bonus) | A rough estimate. At the end of December 2026, 546 were listed while about 590 Idols of Sirrius traded a day; one Rite per ten of those idols gives this rate. Plausible from 1,500 to 30,000 |
| Loot of a Rare monster (0.025 div, 6 items) | Assumed, the same as on the atlas tab |
| Bat Idol chance per touched monster (2% Rare, 10% Unique) | Game data |
| Bat Idols per Bloodbound Feeder map (0.2) | One player's report |
| Uses on an Anoint in Blood tablet (3) | Game data |
| Price of the Feeder version of that tablet | poe.ninja's price for all versions, or what the user enters. With neither, the net value stays unknown |
| Ordinary spirits per map (8), share from "+1 spirit" sources (50%) | Assumed |

After a patch, check `site/data/spirits.json`: export `TormentSpirits` with [pathofexile-dat](https://github.com/SnosMe/poe-dat-viewer) (columns `SpawnWeight`, `SpawnTags`, `SpawnWeights`, `DropsBaseItems` and the unnamed ones after it). If the Primate has its weight back, set `weight` to 100. The report step warns about priced idols that have no known source.

## Atlas tree model

The core tree has exactly 75 passives (23 white, 29 yellow, 23 red) for 75 points, so only the wheels are a choice. A mechanic is worth

`min(100%, base chance × (1 + 300% own passive + 300% Chosen Path + 100% per biome, city, Cleansed or Corrupted bonus)) × value of one encounter`

Exile and spirit values come from the other two models; spirits also use this tab's loot, rarity and empowerment assumptions in every test run. Every input nobody publishes has a usual value and a range in `ASSUMPTIONS` (`site/atlas-model.js`). A pick is firm when it wins at least 90% of random draws from those ranges, and likely at 65%.

| Input | Status |
| --- | --- |
| Base chance per map: exile 6%, spirit, shrine and strongbox 12%, essence 8%, circle 4% | Game table `WorldAreaLeagueChances`, row `Maps`. Only the circle column is named in the community schema; the others are matched through rows such as `MapsMoreShrines` |
| Essence spawn weights and wheel tags | Game table `Essences` |
| 2% effectiveness gives 1% more items, chances stop at 100%, what Citadels and Outskirts do | Game keyword texts |
| Currency, essence, fragment and Lineage Support prices | poe.ninja, live |
| Lineage Supports that drop anywhere | PoE2DB and note.com, only those both agree on |
| Vaal Orb outcomes on essence monsters | A community estimate with no sample size |
| Loot per map, pack counts, strongbox contents, circle boss loot, orb counts | Assumed and editable |

After a patch, check `site/data/atlas.json` against the same tables. If one price category fails to load, the fetch keeps the committed prices for it, prints a warning, and the page says which ones are old.

## Tablet model

`gain = loot of the map with the tablets − loot of the same map without any`

Encounters are worth what the Atlas Tree model says, on a map whose ordinary loot is first reduced by the share that tablets bring. The league content on the tablets adds its own monster loot, which rarity, effectiveness and monster modifiers also raise. Percent stats add up across tablets and with what you already have; chances stop at 100%. The search weights are what one point of each stat adds on top of the tablets already bought, in thousandths of a divine.

| Input | Status |
| --- | --- |
| The 24 modifiers without a mechanic tag: ranges, groups, equal weights | Game data, 1.0.1.2.2 |
| 10 uses, 8% chance to keep one, 5% effect per tablet, 25% less with Cartography | Game data |
| What "1 additional random Modifier" brings | Game data: the average of the 32 Tier 16 waystone modifiers |
| An Overseer Tablet triggers Overlord's Influence and Domain | Game data. That 20% of maps have a Powerful Map Boss anyway is a reading of `PowerfulMapBossChance` |
| Slots per waystone modifier, 2 modifiers plus 1 per atlas node, same modifier on several tablets adds up | Reported in 1.0 guides |
| Gear, map and monster rarity are separate pools that multiply | Reported by the community wiki and two tool sites; no official formula. Tablet rarity adds to the atlas's 12% (Matriarch's Power), which is game data |
| League content on the tablets drops 0.5 div a map | Assumed. Players report 0.3 to 3 div for whole maps |
| Trade stat ids | Hashed from the game's stat names, as Path of Building does. All 24 are in a trade stat list saved on 2026-12-27 |
| Tablet effect does not raise an "additional 1" | Assumed |
| A Rare Chest holds 0.005 div | Assumed |
| Waystones, gold and experience | No value unless you enter one |
| Tablet prices | Not published. The page shows a break-even price until you enter what you paid |

The trade links have not been tested, because the trade site blocks automated checks. The query format follows Path of Building and Exiled Exchange 2.

## Unique drop pool

`npm run pool` prints every change and every conflict between sources. To correct one by hand, add it to `site/data/pool-overrides.json`, for example `{ "items": { "Some Unique": { "status": "restricted", "why": "Drops from X" } } }`.

The drop flags in `site/data/drop-pool.json` come from the PoE2 wiki, licensed CC BY-NC-SA 3.0.

To improve the other defaults, edit `site/data/rarity-tiers.json` and `site/data/exceptional-prices.json`.

GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it in the Actions tab.

Fan-made. Not affiliated with Grinding Gear Games, poe.ninja or ExileDB.
