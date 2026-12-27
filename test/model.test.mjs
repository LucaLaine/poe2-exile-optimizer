import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as M from '../site/model.js';
import { normalise } from '../scripts/fetch-prices.mjs';

// Prices are a frozen snapshot: CI refreshes the live file first, and a new league must not break the build.
const load = async (f) => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'));
const [prices, pool, tiers, exc] = await Promise.all(['fixtures/prices.json', ...['drop-pool', 'rarity-tiers', 'exceptional-prices'].map((f) => `../site/data/${f}.json`)].map(load));
const items = M.buildItems(prices, pool, tiers.items);
const o = M.DEFAULTS;
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const sum = (rows, f) => rows.filter(f).reduce((a, r) => a + r.rate, 0);

test('boss-only and crafted-base items are never worn', () => {
  const names = new Set(M.weigh(items, o).map((i) => i.name));
  for (const n of ['Temporalis', 'Morior Invictus', 'Ingenuity']) assert.ok(!names.has(n), n);
  assert.ok(names.has('Headhunter') && names.has('Mageblood'));
  assert.ok(!items.some((i) => /^Rune(forged|mastered) /.test(i.base)));
  assert.equal(new Set(items.map((i) => i.name)).size, items.length);
});

test('slot totals equal the stated chances, with the bonuses additive', () => {
  const w = M.weigh(items, o);
  const r = M.dropRates(w, 'jewellery', 'dex', o);
  near(sum(r, (i) => i.slot === 'ring'), 2 * o.baseUnique * (1 + 0.2 + 2));
  near(sum(r, (i) => i.slot === 'body'), o.baseUnique * 1.2);
  const nb = M.dropRates(w, 'jewellery', 'dex', { ...o, beltsAreJewellery: false });
  near(sum(nb, (i) => i.slot === 'belt'), o.baseUnique * 1.2);
});

test('alignment doubles matching items relative to the rest and leaves jewellery alone', () => {
  const w = M.weigh(items, o);
  const rate = (a, n) => M.dropRates(w, 'armour', a, o).find((i) => i.name === n).rate;
  const body = w.filter((i) => i.slot === 'body');
  const dex = body.find((i) => i.attrs.includes('dex')).name, not = body.find((i) => !i.attrs.includes('dex')).name;
  near(rate('dex', dex) / rate('dex', not), 2 * rate(null, dex) / rate(null, not));
  near(rate('dex', 'Headhunter'), rate('str', 'Headhunter'));
});

test('the gear choice does not depend on the unmeasured base unique chance', () => {
  const win = (b) => M.best(M.evaluateAll(items, {}, { ...o, baseUnique: b }));
  assert.equal(win(0.005).gear, win(0.1).gear);
  assert.equal(win(0.005).attr, win(0.1).attr);
});

test('mythic weight is within the reported Headhunter:Waistgate range', () => {
  const w = M.weigh(items, o), g = (n) => w.find((i) => i.name === n).weight;
  const ratio = g('Waistgate') / g('Headhunter');
  assert.ok(ratio >= 53 / 6 && ratio <= 100, `1:${ratio.toFixed(1)}`);
});

test('break-even price really is the crossing point', () => {
  const w = M.weigh(items, o);
  const p = M.breakEven(items, exc.prices, o, 'jewellery', 'dex', 'str');
  assert.ok(p > 0);
  const e = structuredClone(exc.prices);
  for (const s of M.EXC_SLOTS) (e[s] ??= {}).str = p;
  near(M.evaluate(w, 'jewellery', 'str', e, o).ev, M.evaluate(w, 'jewellery', 'dex', e, o).ev, 1e-9);
});

test('exceptional chances add up and Famous Locals doubles them', () => {
  const tot = (x) => M.exceptionalValue({}, 'int', x).cells.reduce((a, c) => a + c.rate, 0);
  near(tot(o), 5.5 * o.baseExceptional * 2);
  near(tot({ ...o, famous: false }), 5.5 * o.baseExceptional);
});

test('simulation mean agrees with the closed-form mean', () => {
  const cheap = items.filter((i) => i.div < 5); // no jackpots, so the sample mean converges
  const c = M.evaluate(M.weigh(cheap, o), 'armour', 'str', {}, { ...o, exiles: 400 });
  const s = M.simulate(c, { ...o, exiles: 400 }, 4000);
  assert.ok(s.p10 <= s.median && s.median <= s.p90);
  assert.ok(Math.abs(s.median / (c.ev * 400) - 1) < 0.25, `${s.median} vs ${c.ev * 400}`);
});

test('pasted tier tables are understood', () => {
  const t = M.parseTiers("Headhunter\tHeavy Belt\tT0\nMjolner – Rare\nVentor\u2019s Gamble | T3?\nnonsense T1", items.map((i) => i.name));
  assert.deepEqual(t, { Headhunter: 'mythic', 'Mjölner': 'rare', "Ventor's Gamble": 'uncommon' });
});

test('poe.ninja markup is cleaned', () => {
  const n = normalise({ category: '[TowerShield|Tower Shield]', requirementModifiers: [{ text: 'Level: 65' }, { text: '[Strength|Str]: (68-114)' }], sparkLine: {} }, 'UniqueArmours');
  assert.equal(n.slot, 'offhand'); assert.deepEqual(n.attrs, ['str']);
});
