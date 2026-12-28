import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as A from '../site/atlas-model.js';
import * as T from '../site/tablets-model.js';
import { atlasInputs, load } from '../scripts/atlas-inputs.mjs';
import { tradeId } from '../scripts/build-tablets.mjs';

const fixture = async (f) => (/^(prices|idol-prices|atlas-prices)\.json$/.test(f) ? JSON.parse(await readFile(new URL(`fixtures/${f}`, import.meta.url), 'utf8')) : load(f));
const { ctx } = await atlasInputs(A.DEFAULTS, fixture), data = await load('tablets.json'), mods = T.modList(data);
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const envOf = (setup = {}, a = {}, own = {}) => T.environment(ctx, { ...A.DEFAULTS, ...a }, data, { ...T.SETUP, ...setup }, { ...T.DEFAULTS, ...own });
const id = (stat) => mods.find((m) => m.stat === stat).id, mod = (stat) => mods.find((m) => m.stat === stat);
const EXILE = 'map_spawn_extra_exiles', EXILES = 'map_rogue_exile_chance_+%', EFFECT = 'map_monster_potency_+%', SPIRITS = 'map_tormented_spirit_chance_+%';
const tab = (...stats) => ({ base: T.ANY, mods: stats.map((s) => ({ id: id(s), roll: T.middle(mod(s)) })) });
const value = (env, stat) => T.modValues(env, mods).find((m) => m.stat === stat);

test('the pool is the 24 base modifiers, 13 prefixes and 11 suffixes, and the model knows them all', () => {
  assert.equal(mods.filter((m) => m.affix === 'prefix').length, 13);
  assert.equal(mods.filter((m) => m.affix === 'suffix').length, 11);
  assert.deepEqual(mods.filter((m) => !m.key), []);
  assert.equal(new Set(mods.map((m) => m.key)).size, 24);
  assert.equal(data.bases.length, 8);
});

test('trade ids follow from the stat names', () => {
  for (const m of mods) assert.equal(m.trade, tradeId(m.stat));
  assert.equal(tradeId(EFFECT), 'explicit.stat_2065500219'); // both read off the trade site's own list
  assert.equal(tradeId(EXILE), 'explicit.stat_3550168289');
});

test('an additional encounter is worth what the Atlas Tree tab says one is', () => {
  const env = envOf(), e = A.gains(ctx, env.x).info.encounters;
  for (const [stat, m] of [[EXILE, 'exile'], ['map_num_extra_shrines', 'shrine'], ['map_num_extra_strongboxes', 'box'], ['map_extra_monoliths', 'essence'], ['map_num_extra_stone_circles', 'circle'], ['map_spawn_extra_torment_spirits', 'spirit']]) near(value(env, stat).avg, e[m].own + e[m].monsters, 1e-6);
});

test('increased chance multiplies the base chance, grows with tablet effect and stops at 100%', () => {
  const env = envOf({ slots: 1, chosen: 'exile' }), one = value(env, EXILE).avg;
  near(value(env, EXILES).avg, 0.06 * 0.85 * 1.05 * one, 1e-6);
  near(value(envOf({ slots: 3, chosen: 'exile' }), EXILES).avg, 0.06 * 0.85 * 1.15 * one, 1e-6);
  const spirit = envOf({ chosen: 'spirit' }), t = tab(SPIRITS), stack = [1, 2, 3].map((n) => T.evaluate(spirit, mods, Array(n).fill(t), 3).gain);
  assert.ok(stack[2] - stack[1] < stack[1] - stack[0]);
  for (const e of spirit.mechanics) assert.ok(e.rate <= 1);
});

test('percent bonuses match the atlas model, and further ones are worth less', () => {
  const env = envOf({ matriarch: false }), x = env.x;
  const loot = T.evaluate(env, mods, [{ base: T.ANY, mods: [{ id: id(EFFECT), roll: 10 }] }]).parts.loot;
  near(loot, (x.income + env.own.leagueLoot) * 0.05 / (1 + 0.5 * x.effectiveness), 1e-9);
  assert.ok(value(envOf({}, { packSize: 1 }), 'map_pack_size_+%').avg < value(envOf({}, { packSize: 0.1 }), 'map_pack_size_+%').avg);
  const m = value(envOf(), EFFECT); assert.ok(m.lo < m.avg && m.avg < m.hi);
});

test('tablet rarity adds only to map rarity, and lifts league loot and strongboxes', () => {
  const env = envOf({ matriarch: false }), x = env.x, RARITY = 'map_item_drop_rarity_+%', r = T.evaluate(env, mods, [{ base: T.ANY, mods: [{ id: id(RARITY), roll: 10 }] }]);
  const more = x.rarityPull * 0.1 / 1.12; // Matriarch's Power is the 12
  near(r.parts.loot, (x.income + env.own.leagueLoot) * more);
  assert.ok(r.parts.box > 0 && r.parts.circle > 0);
  const rich = envOf({}, {}, { leagueLoot: 3 });
  assert.ok(value(rich, RARITY).avg > value(rich, EXILE).avg && value(rich, EFFECT).avg > value(rich, EXILE).avg);
});

test('the turning point is where the best tablets really change', () => {
  const poor = { ...T.DEFAULTS, leagueLoot: 0.15 }, plan = T.best(envOf({}, {}, poor), mods), t = T.turningPoint(ctx, A.DEFAULTS, data, T.SETUP, poor, mods, plan);
  const lead = (leagueLoot) => { const env = envOf({}, {}, { leagueLoot }); return T.evaluate(env, mods, t.plan).gain - T.evaluate(env, mods, plan).gain; };
  assert.ok(t.loot > 0.15 && lead(t.loot + 0.02) > 0 && lead(t.loot - 0.02) < 0);
  assert.equal(T.turningPoint(ctx, A.DEFAULTS, data, T.SETUP, { ...T.DEFAULTS, leagueLoot: 5 }, mods, plan), null);
});

test('Waystones, gold and experience are worth nothing until the visitor says so', () => {
  const env = envOf();
  for (const k of Object.keys(T.UNVALUED)) { const m = mods.find((x) => x.key === k); assert.equal(value(env, m.stat).avg, 0); assert.ok(!env.valued(m)); near(value(envOf({}, {}, { [k]: 0.2 }), m.stat).avg, 0.2, 1e-6); }
  assert.ok(T.modValues(env, mods).filter((m) => m.valued).every((m) => m.avg > 0));
});

test('no bonus counts before a tablet is in the map', () => {
  const env = envOf(), r = T.evaluate(env, mods, []);
  near(r.gain, 0); near(r.parts.loot, 0);
  near(T.income(env, T.empty()).loot, A.DEFAULTS.income * (1 - A.DEFAULTS.tabletShare) + T.DEFAULTS.leagueLoot);
});

test('crafting rules: two of each affix, one of a group, roll range, room from the passives', () => {
  const full = T.SETUP, t = tab(EXILE, EFFECT);
  assert.match(T.blocked(mods, t, mod('map_pack_size_+%'), full), /Only 2 prefixes/);
  assert.equal(T.blocked(mods, t, mod('map_num_extra_shrines'), full), null);
  assert.match(T.blocked(mods, t, mod(EXILES), full), /Cannot roll with/);
  assert.match(T.blocked(mods, t, mod(EXILE), full), /Already/);
  assert.match(T.blocked(mods, tab(EXILE, EFFECT, 'map_num_extra_shrines'), mod(SPIRITS), { ...full, divine: false }), /Full: 3/);
  assert.match(T.blocked(mods, tab(EXILE), mod(EFFECT), { ...full, divine: false, exceptional: false }), /Only 1 prefix/);
  assert.ok(T.valid(mods, t, full));
  assert.ok(!T.valid(mods, { mods: [{ id: id(EFFECT), roll: 16 }] }, full));
  assert.ok(!T.valid(mods, tab(EXILE, EXILES), full));
});

test('the best strategy is legal and nothing beats it by swapping one tablet', () => {
  for (const setup of [{}, { slots: 4 }, { slots: 1, exceptional: false, divine: false }, { chosen: 'spirit', jado: true }]) {
    const env = envOf(setup), plan = T.best(env, mods), top = T.evaluate(env, mods, plan).gain;
    assert.equal(plan.length, env.setup.slots);
    for (const t of plan) { assert.ok(T.valid(mods, t, env.setup)); assert.equal(t.mods.length, T.maxMods(env.setup)); }
    assert.equal(plan.filter((t) => t.base === T.OVERSEER).length, 1);
    for (const p of mods.filter(env.valued)) { // a single better mod in any place would show up here
      for (const [i, t] of plan.entries()) for (const j of t.mods.keys()) {
        const swapped = { ...t, mods: t.mods.map((m, k) => (k === j ? { id: p.id, roll: T.middle(p) } : m)) };
        if (T.valid(mods, swapped, env.setup)) assert.ok(T.evaluate(env, mods, plan.map((x, k) => (k === i ? swapped : x))).gain <= top + 1e-9);
      }
    }
  }
});

test('bought tablets stay put when the rest is optimised again', () => {
  const env = envOf(), mine = { ...tab(EFFECT), bought: true, price: 2 }, plan = T.best(env, mods, [null, mine, null]);
  assert.equal(plan[1], mine);
  assert.ok(plan[0].mods.length === 4 && plan[2].mods.length === 4);
});

test('a second Overseer adds nothing, and City maps weaken percent modifiers', () => {
  const env = envOf(), o = { base: T.OVERSEER, mods: [] };
  near(T.evaluate(env, mods, [o], 3).gain, T.evaluate(env, mods, [o, o], 3).gain);
  near(T.evaluate(env, mods, [o], 3).gain, 0.8 * (Math.max(...Object.values(env.influence)) + Math.max(...Object.values(env.domain))), 1e-9);
  near(T.tabletEffect({ ...T.SETUP, slots: 4 }, 4), 0.95); near(T.tabletEffect(T.SETUP, 3), 1.15);
});

test('uses and costs', () => {
  near(T.life(data, T.SETUP), 10 / 0.92); near(T.life(data, { ...T.SETUP, divine: false }), 10);
  const c = T.cost(data, T.SETUP, [{ price: 1 }, { price: 2 }, {}]);
  near(c.perMap, 3 * 0.92 / 10); assert.equal(c.missing, 1);
});

test('searches step through the plan, and weights follow what is already bought', () => {
  const env = envOf({ chosen: 'spirit' }), t = tab(SPIRITS, EFFECT), plan = [t, t, t].map((x) => ({ ...x }));
  const w = () => T.nextSearch(env, mods, plan).weights.find((x) => x.id === id(SPIRITS))?.weight ?? 0; // no weight once the chance is at 100%
  const seen = [];
  for (let i = 0; i < 3; i++) { const s = T.nextSearch(env, mods, plan); assert.equal(s.index, i); assert.equal(s.done, i); assert.equal(s.left, 3 - i); seen.push(w()); plan[i].bought = true; }
  assert.ok(seen[2] < seen[0], `${seen}`);
  assert.equal(T.nextSearch(env, mods, plan), null);
  assert.equal(T.nextSearch(env, mods, [t, t, t], { index: 2 }).index, 2);
});

test('a weight times the roll is the value of the modifier', () => {
  const env = envOf(), s = T.nextSearch(env, mods, [tab(EXILE, EFFECT)].concat(tab(), tab()), { exact: true });
  const got = s.weights.find((w) => w.id === id(EXILE)).weight; near(got, value(env, EXILE).avg * 1000, 5e-3);
  near(s.weights.find((w) => w.id === id(EFFECT)).weight * 12.5, value(env, EFFECT).avg * 1000, 5e-3);
  near(s.min, s.sum * 0.8, 5e-3);
});

test('the generated queries', () => {
  const env = envOf(), plan = T.best(env, mods), s = T.nextSearch(env, mods, plan, { exact: true }), q = T.weightedQuery(s, { maxExalted: 700.4 });
  const [sum, uses] = q.query.stats;
  assert.equal(sum.type, 'weight'); assert.equal(sum.value.min, s.min); assert.equal(sum.filters.length, 4);
  for (const f of sum.filters) { assert.ok(f.value.weight > 0); assert.ok(mods.some((m) => m.trade === f.id)); }
  assert.deepEqual(uses, { type: 'and', filters: [{ id: 'pseudo.pseudo_number_of_uses_remaining', value: { min: 10 } }] });
  assert.equal(q.query.type, T.OVERSEER);
  assert.deepEqual(q.query.filters.type_filters.filters, { category: { option: 'map.tablet' }, rarity: { option: 'nonunique' } });
  assert.deepEqual(q.query.filters.trade_filters.filters.price, { max: 700 }); // no currency, so nothing is hidden
  assert.deepEqual(q.sort, { price: 'asc' });
  assert.deepEqual(T.weightedQuery(s, { sort: 'value' }).sort, { 'statgroup.0': 'desc' });
  const wide = T.nextSearch(env, mods, plan); // the default weighs everything, so a different mix of equal value also passes
  assert.equal(wide.weights.length, 21); near(wide.sum, s.sum, 1e-6);
  assert.ok(!('type' in T.weightedQuery(T.nextSearch(env, mods, plan, { index: 1 })).query));
  const exact = T.exactQuery(tab(EXILE, EFFECT), mods);
  assert.deepEqual(exact.query.stats[0].filters.slice(1), [{ id: mod(EXILE).trade }, { id: mod(EFFECT).trade, value: { min: 10 } }]);
  const url = new URL(T.tradeUrl('Conquerors of Wraeclast', q));
  assert.equal(url.pathname, '/trade2/search/poe2/Conquerors%20of%20Wraeclast'); assert.deepEqual(JSON.parse(url.searchParams.get('q')), JSON.parse(JSON.stringify(q)));
});

test('a copied listing is read and valued like the same tablet built by hand', () => {
  const text = 'Item Class: Tablets\nRarity: Rare\nDoom Slate\nBreach Tablet\n--------\nItem Level: 80\n--------\nAdds an Otherworldy Breach to a Map\n7 uses remaining\n--------\n9% increased Rarity of Items found in Map\n6(5-7)% increased Pack Size in Map\nMap contains an additional Strongbox\nMap has 72% increased chance to contain Azmeri Spirits\n--------';
  const got = T.parseTablet(data, mods, text), env = envOf();
  assert.equal(got.base, 'Breach Tablet'); assert.equal(got.uses, 7);
  assert.deepEqual(got.mods, [['map_item_drop_rarity_+%', 9], ['map_pack_size_+%', 6], ['map_num_extra_strongboxes', 1], [SPIRITS, 72]].map(([s, roll]) => ({ id: id(s), roll })));
  const v = T.tabletValue(env, mods, data, [], got, 3, got.uses); near(v.perMap, T.evaluate(env, mods, [got], 3).gain); near(v.life, v.perMap * 7 / 0.92);
  for (const m of mods) assert.deepEqual(T.parseTablet(data, mods, T.line(m, m.max))?.mods, [{ id: m.id, roll: m.max }], m.text);
  assert.equal(T.parseTablet(data, mods, 'Rarity: Currency\nDivine Orb'), null);
});

test('the stress test is repeatable and its ranges make sense', () => {
  const run = () => T.stress(ctx, A.DEFAULTS, data, T.SETUP, T.DEFAULTS, mods, { draws: 12, plans: [[tab(EXILE)]] }), a = run();
  assert.deepEqual(a, run());
  assert.deepEqual(a.plans[0], { lo: a.mods.get(id(EXILE)).lo, hi: a.mods.get(id(EXILE)).hi });
  for (const r of a.mods.values()) assert.ok(r.lo <= r.hi && r.top >= 0 && r.top <= 1 + 1e-9);
});
