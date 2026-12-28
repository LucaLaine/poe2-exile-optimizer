import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as S from '../site/spirits-model.js';
import { normaliseExchange, normaliseTablet, riteFrom } from '../scripts/fetch-prices.mjs';

const load = async (f) => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'));
const [data, snap] = await Promise.all(['../site/data/spirits.json', 'fixtures/idol-prices.json'].map(load));
const prices = S.priceMap(snap), o = S.DEFAULTS;
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const flat = (div) => new Map([...prices.keys()].map((name) => [name, { name, div, trades: 1000 }]));
const setup = { type: 'vivid', biome: 'mountain', sap: 'purified' };

test('idols that spirits do not drop never earn anything, and are listed with a reason', () => {
  const rows = S.evaluateAll(data, prices, o).flatMap((c) => c.rows).filter((r) => r.ev > 0).map((r) => r.name);
  const out = new Map(S.leftOut(data, prices, o).map((i) => [i.name, i.why]));
  for (const n of ['Idol of Ralakesh', 'Idol of Greust', 'Primate Idol', 'Bat Idol', 'Idol of the Sycophant', 'Idol of the Martyr', 'Idol of the Pharisee',
    'Carved Majesty', 'Carved Tenacity', 'Carved Cunning', 'Carved Mischief']) {
    assert.ok(!rows.includes(n), n);
    assert.ok(out.has(n) && out.get(n) !== 'Source not known yet', n);
  }
});

test('every priced idol is either dropped by exactly one spirit or explained', () => {
  const dropped = data.spirits.flatMap((s) => Object.keys(s.idols));
  assert.equal(new Set(dropped).size, dropped.length);
  for (const n of prices.keys()) if (n !== S.RITE) assert.ok(dropped.includes(n) || data.leftOut[n], n);
  const unknown = S.leftOut(data, new Map([['New Idol', { name: 'New Idol', div: 1, trades: 9 }]]), o);
  assert.equal(unknown[0].why, 'Source not known yet');
});

test('spirit shares follow the weights', () => {
  const s = S.shares(data, setup, o);
  near(Object.values(s).reduce((a, b) => a + b, 0), 1);
  assert.equal(s.primate, 0);
  near(s.wolf / s.stag, 1.5);           // Mountain suits the Wolf, not the Stag
  near(s.stag / s.serpent, 2);          // Vivid is favoured
  near(s.rabbit / s.serpent, 0.35 * (1 + 0.33 + 0.25));
  // The hidden sacred bonus exists to keep their share level when a type is favoured.
  const all = { ...o, primate: true }, none = S.shares(data, { type: null, biome: null, sap: null }, all);
  near(S.shares(data, { type: 'wild', biome: null, sap: null }, all).rabbit, none.rabbit, 0.01);
});

test('one possession drops at most one idol, split by the game weights', () => {
  const v = Object.fromEntries(S.spiritValues(data, flat(1), o).map((s) => [s.id, s]));
  near(v.wolf.ev, 0.15 * 1.5);
  near(v.wolf.rows.find((r) => r.name === 'Idol of Sirrius').rate, 0.15 * 1.5 / 10);
  near(v.rabbit.ev, 1);                 // 100% cannot be raised by Spirit-Touched Spoils
  near(S.spiritValues(data, flat(1), { ...o, split: 'equal' }).find((s) => s.id === 'wolf').rows[0].rate, 0.225 / 3);
});

test('Sacred Sap options do what they say', () => {
  const at = (sap, x = {}) => S.evaluate(data, flat(1), { ...setup, sap }, { ...o, ...x });
  assert.ok(at('purified').sacredShare > at('commingled').sacredShare);
  // With releases off (no Spoils), Commingled is one more ordinary roll per sacred spirit and Distilled only adds rarity.
  const still = { spoils: false }, d = at('distilled', still), c = at('commingled', still);
  near(c.idols - d.idols, 100 * d.sacredShare * 0.15);
  assert.ok(d.loot > at('purified', still).loot && d.monsters === 1);
  assert.ok(at('distilled').monsters > at('purified').monsters);
  assert.ok(at('distilled', { empowerment: true }).idols > at('distilled').idols);
  // At the maximum, more empowerment does nothing.
  const full = { gain: 9999 };
  near(at('distilled', full).monsters, at('purified', full).monsters);
  assert.ok(at('purified', full).ev > at('distilled', full).ev);
});

test('a released spirit possesses again with half its empowerment', () => {
  // 0.1% per point to release, 1% per 2 points to appear. With nothing left to influence, each step halves.
  const run = (x, s = {}) => S.chains({ ...o, again: 0, ...x }, { sap: 'purified', biome: 'mountain', ...s }).ordinary;
  const a = run({ gain: 200 / 1.5 }); // 200 empowerment with Viridi's Sacrifice
  near(a.empowerment, 200); near(a.release, 0.2 * 1);
  let monsters = 0, w = 1; for (let i = 0, e = 200; i < 12; i++) { monsters += w; w *= 0.001 * e * Math.min(1, e / 200); e = Math.max(50, e / 2); }
  near(a.monsters, monsters, 1e-4);
  near(run({ gain: 9999 }).empowerment, 300);          // maximum 200, +50%
  near(run({ gain: 0 }).empowerment, 50);              // Spirit-Touched Spoils
  near(run({ gain: 0, spoils: false }).monsters, 1);
  assert.ok(run({}, { biome: 'forest' }).release > run({}).release);
  assert.ok(run({}, { extraGain: 0.5 }).empowerment > run({}).empowerment);
  assert.ok(Number.isFinite(run({ gain: 9999, maximum: 1e6, again: 1 }).monsters));
});

test('two spirits in one monster share the chance to appear', () => {
  const s = (sap) => S.chains({ ...o, gain: 9999 }, { sap, biome: 'mountain' }).sacred;
  near(s('purified').release, 0.3);
  near(s('commingled').release, 0.3 * 0.8 * 300 / 200 / 2);
});

test('a spirit is worth its idols, Rites of Passage and extra loot', () => {
  const e = S.evaluate(data, prices, setup, o);
  near(e.ev, e.idols + e.rites + e.loot);
  near(e.idols, e.rows.reduce((a, r) => a + r.ev, 0));
  near(e.rites, 100 * e.monsters * 1.5 / o.riteOdds * 177);
  assert.equal(S.evaluate(data, prices, setup, { ...o, rites: false }).rites, 0);
  const none = new Map(prices); none.delete(S.RITE);
  assert.equal(S.evaluate(data, none, setup, o).rites, 0);
  assert.equal(S.evaluate(data, prices, setup, { ...o, rareValue: 0 }).loot, 0);
});

test('the Rite of Passage price survives a failed page, but not a new league', () => {
  const line = { name: S.RITE, primaryValue: 9, listingCount: 3 }, old = { league: 'A', rite: { name: S.RITE, div: 5 } };
  assert.equal(riteFrom({ lines: [{ ...line, corrupted: true, primaryValue: 1 }, line] }, old, 'A', 'now').div, 9);
  assert.equal(riteFrom(null, old, 'A', 'now').div, 5);
  assert.equal(riteFrom(null, old, 'B', 'now'), null);
  assert.equal(riteFrom({ lines: [] }, null, 'A', 'now'), null);
});

test('Grass Adept only adds spirits that come from chance', () => {
  const g = (flatShare) => S.evaluate(data, flat(1), { ...setup, biome: 'grass' }, { ...o, flatShare }).ev;
  near(g(0) / g(1), 8 / 7);
});

test('near-equal options are reported as a tie', () => {
  const even = S.evaluateAll(data, flat(1), { ...o, sacred: 0.15, flatShare: 1 });
  assert.deepEqual(S.tied(even, 'type').sort(), ['primal', 'vivid', 'wild']);
  const rich = new Map(prices); rich.set('Idol of Sirrius', { name: 'Idol of Sirrius', div: 50, trades: 1000 });
  const all = S.evaluateAll(data, rich, o);
  assert.deepEqual(S.tied(all, 'type'), ['vivid']);
  assert.equal(S.keyIdol(data, all[0]), 'Idol of Sirrius');
});

test('break-even price flips the type', () => {
  const p = S.breakEven(data, prices, o, 'Idol of Sirrius');
  const at = (div) => S.evaluateAll(data, new Map(prices).set('Idol of Sirrius', { name: 'Idol of Sirrius', div, trades: 1000 }), o)[0].type;
  assert.ok(p > 0);
  assert.notEqual(at(p * 0.99), at(p * 1.01));
});

test('thinly traded and missing prices count as zero', () => {
  const p = new Map(prices).set('Rabbit Idol', { name: 'Rabbit Idol', div: 999, trades: 1 }); p.delete('Fox Idol');
  const rows = S.evaluate(data, p, setup, o).rows;
  assert.equal(rows.find((r) => r.name === 'Rabbit Idol').ev, 0);
  assert.equal(rows.find((r) => r.name === 'Fox Idol').ev, 0);
});

test('Feeder maps are compared per map', () => {
  const f = S.feeder(data, flat(10), { ev: 2 }, { ...o, spiritsPerMap: 10, batsPerMap: 0.2 }, { div: 4 });
  near(f.perMap, 2); near(f.spirits, 0.2); near(f.perTablet, 6); near(f.matchBats, 0.02);
});

const feed = (x = {}, tablet = { div: 4 }) => S.feeder(data, flat(10), { ev: 2 }, { ...o, batsPerMap: 0.2, ...x }, tablet);
test('the tablet is counted net of its cost', () => {
  const f = feed();
  near(f.maps, 3); near(f.costPerMap, 4 / 3); near(f.netPerMap, 2 - 4 / 3);
  assert.equal(f.pays, true); assert.equal(f.priceSource, 'poe.ninja');
  near(f.perMap, 2);                                  // the gross figure stays for Hunting Grounds and other tabs
  near(feed({ tabletUses: 1 }).netPerMap, 2 - 4);
});

test('break-evens are where the net value crosses zero', () => {
  const f = feed();
  near(f.maxPrice, 6); near(f.minBats, 4 / 30);
  near(feed({ tabletPrice: f.maxPrice }).netPerMap, 0);
  near(feed({ batsPerMap: f.minBats }).netPerMap, 0);
  assert.equal(feed({ tabletPrice: f.maxPrice * 1.01 }).pays, false);
  assert.equal(feed({ batsPerMap: f.minBats * 0.99 }).pays, false);
});

test('your own price replaces the live one', () => {
  const f = feed({ tabletPrice: 9 });
  near(f.netPerMap, -1); assert.equal(f.pays, false); assert.equal(f.priceSource, 'yours'); assert.equal(f.tabletDiv, 4);
  assert.equal(feed({ tabletPrice: 5 }, null).pays, true);
  assert.equal(feed({ tabletPrice: 0 }).costPerMap, 0);
});

test('a tablet without a price is unknown, not free', () => {
  for (const t of [null, {}, { div: 0 }, { div: null }]) {
    const f = feed({}, t);
    assert.equal(f.netPerMap, null); assert.equal(f.costPerMap, null); assert.equal(f.pays, false); assert.equal(f.minBats, null);
    near(f.maxPrice, 6);
  }
});

test('Divine Power stretches the tablet, and no Bat Idol price means no profit', () => {
  near(feed({ divinePower: true }).maps, 3 / 0.92);
  const f = S.feeder(data, new Map(), { ev: 2 }, o, { div: 4 });
  assert.equal(f.pays, false); assert.equal(f.minBats, null);
});

test('the tablet line notes whether the Feeder version is listed', () => {
  const line = (...t) => ({ name: 'Anoint in Blood', primaryValue: 4, listingCount: 9, explicitModifiers: t.map((text) => ({ text })) });
  assert.equal(normaliseTablet(line('Map contains a [VampiricAzmeriSpirit|Bloodbound Feeder]')).feederListed, true);
  assert.equal(normaliseTablet(line('Map contains 2 additional Bloodbound [RogueExile|Rogue Exiles]')).feederListed, false);
  assert.equal(normaliseTablet(line()).feederListed, null);
  assert.equal(normaliseTablet(undefined), null);
});

test('switching the Primate back on brings its idols back', () => {
  const on = { ...o, primate: true };
  assert.equal(S.evaluateAll(data, prices, on)[0].type, 'primal');
  assert.ok(!S.leftOut(data, prices, on).some((i) => i.name === 'Idol of Ralakesh'));
});

test('exchange lines are joined to their names', () => {
  const got = normaliseExchange({ items: [{ id: 'a', name: 'A Idol' }], lines: [{ id: 'a', primaryValue: 0.5, volumePrimaryValue: 20, sparkline: { totalChange: -3 } }, { id: 'gone', primaryValue: 1 }, { id: 'a', primaryValue: 0 }] });
  assert.deepEqual(got, [{ name: 'A Idol', div: 0.5, trades: 40, trend: -3 }]);
});
