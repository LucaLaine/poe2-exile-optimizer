# PoE2 Farming Optimizer

Works out which atlas choices earn the most in Path of Exile 2, one tab per mechanic, from live poe.ninja prices.

**Rogue Exiles** ranks:

- **Legendary Duels**: unique weapons, armour or jewellery
- **Well-equipped Opponents**: Strength, Dexterity or Intelligence items

It combines live poe.ninja unique prices, unique rarity and exceptional base prices.

A second tab, [Azmeri Spirits](https://lucalaine.github.io/poe2-exile-optimizer/#spirits), works out which spirit setup earns the most from idols: Unseen Rivers type, map biome, Sacred Sap option and Bloodbound Feeder tablets.

GitHub Actions refreshes the prices every three hours and redeploys the page.

## Run it

Needs Node 20 or newer; there are no dependencies.

```
npm run fetch    # new poe.ninja snapshot (LEAGUE="Standard" to pick a league)
npm run report   # recommendation in the terminal
npm run serve    # page on http://127.0.0.1:4173
npm test
npm run pool     # after a game patch: refresh which uniques can drop anywhere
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

`share of spirits that are this animal × chance of an idol × that idol's share of the animal's drops × price`

| Input | Status |
| --- | --- |
| Idol prices and daily trades | poe.ninja currency exchange, live |
| Which spirit drops which idol, and the split | Game table `TormentSpirits`, 1.0.1.2.2. The idol lists match Raiddex |
| Spawn weights and 1.5× biome bonuses | Same table. The Primate has weight 0 since patch 1.0.1 |
| Chance of an idol per possessed monster (15%, Sacred 100%) | A guess: two unlabelled numbers in the same table |
| Bat Idol chance per touched monster (2% Rare, 10% Unique) | Game data |
| Bat Idols per Bloodbound Feeder map (0.2) | One player's report |
| Uses on an Anoint in Blood tablet (3) | Game data |
| Price of the Feeder version of that tablet | poe.ninja's price for all versions, or what the user enters. With neither, the net value stays unknown |
| Ordinary spirits per map (8), share from "+1 spirit" sources (50%) | Assumed |

After a patch, check `site/data/spirits.json`: export `TormentSpirits` with [pathofexile-dat](https://github.com/SnosMe/poe-dat-viewer) (columns `SpawnWeight`, `SpawnTags`, `SpawnWeights`, `DropsBaseItems` and the unnamed ones after it). If the Primate has its weight back, set `weight` to 100. The report step warns about priced idols that have no known source.

## Unique drop pool

`npm run pool` prints every change and every conflict between sources. To correct one by hand, add it to `site/data/pool-overrides.json`, for example `{ "items": { "Some Unique": { "status": "restricted", "why": "Drops from X" } } }`.

The drop flags in `site/data/drop-pool.json` come from the PoE2 wiki, licensed CC BY-NC-SA 3.0.

To improve the other defaults, edit `site/data/rarity-tiers.json` and `site/data/exceptional-prices.json`.

GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it in the Actions tab.

Fan-made. Not affiliated with Grinding Gear Games, poe.ninja or ExileDB.
