import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as S from '../site/spirits-model.js';
import { normaliseExchange, normaliseTablet } from '../scripts/fetch-prices.mjs';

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
  for (const n of prices.keys()) assert.ok(dropped.includes(n) || data.leftOut[n], n);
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
  const d = at('distilled'), c = at('commingled');
  near(c.ev - d.ev, 100 * d.sacredShare * 0.225); // one more ordinary roll per sacred spirit
  assert.ok(at('distilled', { empowerment: true }).ev > d.ev);
  near(at('commingled', { empowerment: true }).ev, c.ev);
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
