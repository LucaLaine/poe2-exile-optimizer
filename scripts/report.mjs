// Print the recommendation from the current snapshot: `npm run report`.
import { readFile } from 'node:fs/promises';
import * as M from '../site/model.js';
import * as S from '../site/spirits-model.js';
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

const [spirits, idolSnap] = await Promise.all([load('spirits.json'), load('idol-prices.json')]);
const ip = S.priceMap(idolSnap), so = S.DEFAULTS, setups = S.evaluateAll(spirits, ip, so), top = setups[0];
console.log(`\nAzmeri spirits, ${idolSnap.fetchedAt}. Divines per 100 spirits, Sacred Sap: ${top.sap}`);
console.table(Object.fromEntries(Object.keys(S.TYPES).map((t) => [t, Object.fromEntries(Object.keys(S.BIOMES).map((b) => [b, +setups.find((c) => c.type === t && c.biome === b && c.sap === top.sap).ev.toFixed(2)]))])));
for (const k of ['type', 'biome', 'sap']) console.log(`${k}: ${S.tied(setups, k).join(' or ')}`);
for (const r of top.rows.slice(0, 6)) console.log(`  ${r.name.padEnd(20)} ${String(r.div).padStart(8)} div  1 in ${Math.round(1 / r.rate)} spirits  ${(r.ev / top.ev * 100).toFixed(0)}%`);
const key = S.keyIdol(spirits, top), rb = S.robustness(spirits, ip, so);
console.log(`Type rests on ${key}; it flips below ${S.breakEven(spirits, ip, so, key)?.toFixed(2)} div`);
console.log(`Wins across ${rb.total} assumption sets:`, rb.type, rb.biome, rb.sap);
console.log('Feeder tablet, div per map (netPerMap is after its cost):', S.feeder(spirits, ip, top, so, idolSnap.tablet));
const unknown = S.leftOut(spirits, ip, so).filter((i) => i.why === 'Source not known yet');
if (unknown.length) console.log(`::warning::Idols without a known source: ${unknown.map((i) => i.name).join(', ')}`);
export { items, all };
