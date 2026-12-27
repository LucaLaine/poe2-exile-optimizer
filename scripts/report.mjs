// Print the recommendation from the current snapshot: `npm run report`.
import { readFile } from 'node:fs/promises';
import * as M from '../site/model.js';
const load = async (f) => JSON.parse(await readFile(new URL(`../site/data/${f}`, import.meta.url), 'utf8'));
const [prices, pool] = await Promise.all([load('prices.json'), load('drop-pool.json')]);
const tiers = (await load('rarity-tiers.json')).items;
const exc = (await load('exceptional-prices.json')).prices;
const items = M.buildItems(prices, pool, tiers);
const o = M.DEFAULTS;
const all = M.evaluateAll(items, exc, o);
console.log(`${prices.league}, ${prices.fetchedAt}. Divines per ${o.exiles} exiles`);
console.table(all.map((c) => ({ gear: c.gear, attr: c.attr, mean: +(c.ev * o.exiles).toFixed(2), steady: +(c.steadyEv * o.exiles).toFixed(2), exceptional: +(c.excEv * o.exiles).toFixed(2), median: +M.simulate(c, o).median.toFixed(2) })));
for (const g of Object.keys(M.GEAR)) {
  const c = all.find((x) => x.gear === g);
  console.log(`\n${g} + ${c.attr}:`);
  for (const r of c.rows.slice(0, 7)) console.log(`  ${r.name.padEnd(24)} ${r.slot.padEnd(8)} ${String(r.div).padStart(8)} div  1 in ${Math.round(1 / r.rate)} exiles  listings ${r.listings}  ${(r.ev / c.ev * 100).toFixed(0)}%`);
}
for (const [label, e] of [['with 0.3.0 exceptional quotes', exc], ['uniques only', {}]]) {
  const r = M.robustness(items, e, o);
  console.log(`\nWins across ${r.total} assumption sets, ${label}:`, r.gear, r.attr);
  const by = {}; for (const c of r.cases) { const k = `pool=${c.poolMode} ${c.metric}`; (by[k] ??= {})[c.gear] = (by[k][c.gear] ?? 0) + 1; }
  console.log(by);
}
export { items, all };
