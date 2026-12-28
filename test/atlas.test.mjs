import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as A from '../site/atlas-model.js';
import * as M from '../site/model.js';
import * as S from '../site/spirits-model.js';
import { atlasInputs, load } from '../scripts/atlas-inputs.mjs';
import { mergeAtlas } from '../scripts/fetch-prices.mjs';

// Fixed prices, so a market move cannot fail the scheduled refresh.
const fixture = async (f) => (/^(prices|idol-prices|atlas-prices)\.json$/.test(f) ? JSON.parse(await readFile(new URL(`fixtures/${f}`, import.meta.url), 'utf8')) : load(f));
const { data, prices, exile, spirit, ctx } = await atlasInputs(A.DEFAULTS, fixture);
const o = A.DEFAULTS, near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const best = (g) => Object.keys(g).reduce((x, y) => (g[y] > g[x] ? y : x));
const repriced = (set) => { const p = new Map(prices); for (const [n, div] of Object.entries(set)) p.set(n, { name: n, div, trades: 1000 }); return A.prepare(data, p, exile, spirit, o); };

test('there are 30 wheels with unique ids, and every one gets a verdict', () => {
  assert.equal(A.WHEELS.length, 30);
  assert.equal(new Set(A.WHEELS.map((w) => w.id)).size, 30);
  const { list } = A.recommend(ctx, o, 40);
  assert.equal(list.length, 30);
  for (const w of list) {
    assert.ok(['firm', 'likely', 'toss', 'only', 'open', 'free'].includes(w.status), w.id);
    if (w.gain) { assert.deepEqual(Object.keys(w.gain).sort(), w.options.map((x) => x.id).sort(), w.id); near(Object.values(w.share).reduce((a, b) => a + b, 0), 1, 1e-6); }
  }
  assert.equal(list.find((w) => w.id === 'wind').pick, null);
});

test('exile and spirit wheels repeat the other tabs', () => {
  const { list } = A.recommend(ctx, o, 10), get = (id) => list.find((w) => w.id === id);
  const e = M.best(M.evaluateAll(exile.items, exile.exc, exile.opts)), s = S.evaluateAll(spirit.data, spirit.prices, spirit.opts);
  assert.equal(get('duels').pick, e.gear); assert.equal(get('equipped').pick, e.attr);
  assert.deepEqual([get('rivers').pick, ...get('rivers').ties].sort(), [...new Set(S.tied(s, 'type'))].sort());
  assert.deepEqual([get('sap').pick, ...get('sap').ties].sort(), [...new Set(S.tied(s, 'sap'))].sort());
});

test('chances add up and stop at 100%', () => {
  const e = A.gains(ctx, o).info.encounters;
  near(A.gains(ctx, { ...o, biome: 'swamp' }).info.encounters.box.rate, 0.12 * 4);
  near(A.gains(ctx, { ...o, biome: 'mountain' }).info.encounters.box.rateChosen, 0.12 * 8);
  for (const m of Object.values(e)) assert.ok(m.rate < m.rateChosen && m.rateChosen <= 1);
  const often = A.prepare({ ...data, baseChance: { ...data.baseChance, box: 0.5 } }, prices, exile, spirit, o);
  assert.equal(A.gains(often, o).info.encounters.box.rate, 1);
  near(A.gains(often, o).chosen.box, 0);
});

test('The Chosen Path follows the value of an encounter', () => {
  const plain = { ...o, cityPct: 0, corruptedPct: 0, cleansedPct: 0, biome: 'swamp' }, g = A.gains(ctx, plain), e = g.info.encounters;
  for (const m of Object.keys(A.MECHANICS)) near(g.chosen[m], 3 * data.baseChance[m] * (e[m].own + e[m].monsters));
  assert.equal(best(A.gains(ctx, { ...plain, boxLoot: 1 }).chosen), 'box');
  assert.equal(best(A.gains(ctx, { ...plain, circleBoss: 3 }).chosen), 'circle');
});

test('one spirit is worth the same here as on the spirits tab', () => {
  const same = { ...o, biome: 'mountain' }, c = A.prepare(data, prices, exile, spirit, same), e = A.gains(c, same).info.encounters.spirit;
  near((e.own + e.monsters) * 100, S.evaluate(spirit.data, spirit.prices, { type: c.spirit.top.type, sap: c.spirit.top.sap, biome: 'mountain' }, spirit.opts).ev);
  const at = (x) => { const s = A.gains(c, { ...same, ...x }).info.encounters.spirit; return s.own + s.monsters; };
  assert.ok(at({ spiritGain: 2 }) > at({}) && at({ spiritGain: 0.5 }) < at({}));
  assert.ok(at({ riteScale: 0.2 }) < at({}) && at({ jackpots: false }) < at({}));
  const i = A.gains(c, { ...same, spiritGain: 0.5 }).info;
  assert.ok(i.spiritCleansed.possessed > i.spirit.possessed);
});

test('corrupting every exile costs more than the extra exiles bring', () => {
  assert.ok(A.gains(ctx, { ...o, exileCorrupt: 0.5 }).corrupted.exile < 0);
  assert.ok(A.gains(ctx, { ...o, exileCorrupt: 1 }).corrupted.exile > 0);
});

test('orb masteries follow prices', () => {
  assert.equal(best(A.gains(repriced({ 'Regal Orb': 5, 'Orb of Alchemy': 0.001 }), o).desert), 'regal');
  assert.equal(best(A.gains(repriced({ 'Chaos Orb': 0.001, 'Exalted Orb': 5 }), o).swamp), 'exalted');
  assert.equal(best(A.gains(repriced(Object.fromEntries([...prices.keys()].filter((n) => /^Perfect .*Orb/.test(n)).map((n) => [n, 0.0001]))), { ...o, income: 0.01 }).grass), 'greater');
});

test('both essence wheels are solved together, against every combination', () => {
  const pool = ctx.pools.truefalse, all = [];
  for (const x of A.WHEELS.find((w) => w.id === 'dowsing').options) for (const y of A.WHEELS.find((w) => w.id === 'patterns').options) all.push([A.essenceAverage(pool, x.id, y.id), x.id, y.id]);
  const [ev, x, y] = all.sort((a, b) => b[0] - a[0])[0], { ess } = A.gains(ctx, o).info;
  near(ess.ev, ev); assert.equal(ess.x, x); assert.equal(ess.y, y);
  assert.equal(new Set(data.essences.map((e) => e.option)).size, 15);
});

test('a thinly traded low tier cannot outweigh the tier above it', () => {
  const price = (n) => (n.startsWith('Lesser') ? 9 : 1);
  for (const t of Object.values(A.essencePool(data, price))) near(t.v / t.w, 1);
  assert.ok(Object.values(A.essencePool(data, price, { cap: false })).every((t) => t.v / t.w > 1));
});

test('increases of one kind are worth less the more you have', () => {
  const g = (x) => A.gains(ctx, { ...o, ...x }).journey;
  assert.ok(g({ mapRarity: 1 }).rarity < g({ mapRarity: 0.1 }).rarity);
  near(g({ effectiveness: 0 }).effect, 0.125 * o.income);
});

test('four weaker tablets still beat three', () => near(A.gains(ctx, o).info.fourth, (4 * 0.95) / (3 * 1.15) - 1));

test('flips name an input that really changes the pick', () => {
  const f = A.flips(ctx, o);
  assert.ok(f.mountain.length > 0);
  for (const [id, l] of Object.entries(f)) for (const { key, at, to } of l.slice(0, 2)) assert.equal(best(A.gains(ctx, { ...o, [key]: at })[id]), to, `${id} ${key}`);
});

test('the stress test is repeatable', () => assert.deepEqual(A.stress(ctx, o, 20), A.stress(ctx, o, 20)));

test('every price the model names exists', () => assert.deepEqual(A.missingPrices(data, prices), []));

test('one failed price category keeps its old prices and is reported', () => {
  const page = (n) => ({ items: Array.from({ length: n }, (_, i) => ({ id: i, name: `x${i}` })), lines: Array.from({ length: n }, (_, id) => ({ id, primaryValue: 1, volumePrimaryValue: 9 })) });
  const old = { groups: { Essences: { league: 'L', fetchedAt: 'then', items: [{ name: 'kept' }] } } };
  const { snap, failed } = mergeAtlas(old, 'L', 'now', { Currency: { page: page(40) }, Essences: { error: 'HTTP 500' }, Fragments: { page: page(2) } });
  assert.equal(snap.groups.Currency.fetchedAt, 'now');
  assert.equal(snap.groups.Essences.fetchedAt, 'then');
  assert.equal(snap.groups.Fragments, undefined);
  assert.equal(failed.length, 2);
});
