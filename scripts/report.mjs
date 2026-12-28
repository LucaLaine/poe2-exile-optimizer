// Print the recommendation from the current snapshot: `npm run report`.
import { readFile } from 'node:fs/promises';
import * as M from '../site/model.js';
import * as S from '../site/spirits-model.js';
import * as A from '../site/atlas-model.js';
import * as T from '../site/tablets-model.js';
import { atlasInputs } from './atlas-inputs.mjs';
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
for (const r of top.rows.slice(0, 6)) console.log(`  ${r.name.padEnd(20)} ${String(r.div).padStart(8)} div  1 in ${Math.round(1 / r.rate)} spirits  ${(r.ev / top.ev * 100).toFixed(0)}% of the total`);
console.log(`Per 100 spirits: ${top.idols.toFixed(2)} idols, ${top.rites.toFixed(2)} Rites of Passage (${idolSnap.rite?.div ?? 'no price'} div, 1 in ${Math.round(1 / top.riteRate)} spirits, estimated), ${top.loot.toFixed(2)} other loot`);
console.log(`Empowerment ${Math.round(top.chain.ordinary.empowerment)}, ${(top.chain.ordinary.release * 100).toFixed(0)}% come back, ${top.monsters.toFixed(2)} monsters possessed per spirit`);
const key = S.keyIdol(spirits, top), rb = S.robustness(spirits, ip, so);
console.log(`Type rests on ${key}; it flips below ${S.breakEven(spirits, ip, so, key)?.toFixed(2)} div`);
console.log(`Wins across ${rb.total} assumption sets:`, rb.type, rb.biome, rb.sap);
console.log('Feeder tablet, div per map (netPerMap is after its cost):', S.feeder(spirits, ip, top, so, idolSnap.tablet));
const unknown = S.leftOut(spirits, ip, so).filter((i) => i.why === 'Source not known yet');
if (unknown.length) console.log(`::warning::Idols without a known source: ${unknown.map((i) => i.name).join(', ')}`);

const { data: atlasData, ap, ctx } = await atlasInputs();
console.log(`\nAtlas wheels, ${ap.fetchedAt}`);
for (const w of A.recommend(ctx, A.DEFAULTS).list) console.log(`  ${w.name.padEnd(26)} ${w.status.padEnd(7)} ${[w.pick, ...w.ties].filter(Boolean).join(' or ').padEnd(34)} ${w.gain ? Object.entries(w.gain).map(([k, v]) => `${k} ${(v * 100).toFixed(2)} (${Math.round((w.share[k] ?? 0) * 100)}%)`).join(', ') : ''}`);
const missing = A.missingPrices(atlasData, A.priceMap(ap));
if (missing.length) console.log(`::warning::No price for: ${missing.join(', ')}`);

const tabletData = await load('tablets.json'), mods = T.modList(tabletData), env = T.environment(ctx, A.DEFAULTS, tabletData, T.SETUP), plan = T.best(env, mods), set = T.evaluate(env, mods, plan);
console.log(`\nTablets: the best ${plan.length} add ${set.gain.toFixed(3)} div per map before their cost, ${set.parts.overseer.toFixed(3)} of it from the Overseer base`);
for (const t of plan) console.log(`  ${t.base}: ${t.mods.map((x) => T.label(mods.find((m) => m.id === x.id))).join(', ')}`);
for (const m of T.modValues(env, mods).filter((x) => x.valued)) console.log(`  ${String(m.rank).padStart(2)}${m.tied ? '=' : ' '} ${T.label(m).padEnd(46)} ${m.lo.toFixed(4)} ${m.avg.toFixed(4)} ${m.hi.toFixed(4)}`);
const strange = mods.filter((m) => !m.key);
if (strange.length) console.log(`::warning::Tablet modifiers the model does not know: ${strange.map((m) => m.text).join('; ')}`);
export { items, all };
