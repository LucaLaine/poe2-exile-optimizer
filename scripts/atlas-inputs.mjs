// Loads everything the atlas model needs, with every tab on its default settings. Used by the report and the tests.
import { readFile } from 'node:fs/promises';
import * as M from '../site/model.js';
import * as S from '../site/spirits-model.js';
import * as A from '../site/atlas-model.js';
export const load = async (f) => JSON.parse(await readFile(new URL(`../site/data/${f}`, import.meta.url), 'utf8'));
export async function atlasInputs(o = A.DEFAULTS, read = load) {
  const [data, ap, prices, pool, tiers, exc, spirits, idols] = await Promise.all(['atlas.json', 'atlas-prices.json', 'prices.json', 'drop-pool.json', 'rarity-tiers.json', 'exceptional-prices.json', 'spirits.json', 'idol-prices.json'].map(read));
  const exile = { items: M.buildItems(prices, pool, tiers.items), exc: exc.prices, opts: M.DEFAULTS, metric: 'ev' };
  const spirit = { data: spirits, prices: S.priceMap(idols), opts: S.DEFAULTS };
  return { data, ap, prices: A.priceMap(ap), exile, spirit, ctx: A.prepare(data, A.priceMap(ap), exile, spirit, o) };
}
