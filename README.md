# PoE2 Rogue Exile Optimizer

Works out which atlas options pay best for Rogue Exile farming in Path of Exile 2:

- **Legendary Duels**: unique weapons, armour or jewellery
- **Well-equipped Opponents**: Strength, Dexterity or Intelligence items

It combines live poe.ninja unique prices, unique rarity and exceptional base prices. GitHub Actions refreshes the prices every three hours and redeploys the page.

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

`npm run pool` prints every change and every conflict between sources. To correct one by hand, add it to `site/data/pool-overrides.json`, for example `{ "items": { "Some Unique": { "status": "restricted", "why": "Drops from X" } } }`.

The drop flags in `site/data/drop-pool.json` come from the PoE2 wiki, licensed CC BY-NC-SA 3.0.

To improve the other defaults, edit `site/data/rarity-tiers.json` and `site/data/exceptional-prices.json`.

GitHub pauses scheduled workflows after 60 days without repository activity; re-enable it in the Actions tab.

Fan-made. Not affiliated with Grinding Gear Games, poe.ninja or ExileDB.
