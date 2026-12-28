// Pure model for the tablet tab: no DOM, no network. Shared by the page, the report and the tests.
// Everything a map pays comes from the Atlas Tree model, so a shrine or an exile is worth the same on both tabs.
import * as A from './atlas-model.js';

// Game data, patch 1.0.1, and rules checked against two 1.0 guides.
export const RULES = {
  affix: { prefix: 2, suffix: 2 }, baseMods: 2, // Magic: one of each. Each atlas node makes room for one more, up to two of each
  keep: 0.08,                 // Divine Power: chance not to use up a tablet
  perTablet: A.NODES.tabletPerTablet, city: A.NODES.cartography,
  jado: 0.2,                  // Partial Translations: 0 to 40% at random, counted as the middle
  rarityPerMapMod: 0.02,      // Patriarch's Power: monster rarity per map modifier
  modifierRarity: 1,          // each monster modifier gives at least 100% increased rarity
};
export const OVERSEER = 'Overseer Tablet', ANY = 'any';
export const SETUP = { slots: 3, exceptional: true, divine: true, matriarch: true, jado: false, chosen: 'auto' };

/** Inputs only this tab needs. Everything else comes from the Atlas Tree tab's assumptions. */
export const ASSUMPTIONS = {
  leagueLoot: { v: 0.5, lo: 0.15, hi: 2, label: 'Loot from the league content on your tablets (div per map)', hint: 'What Breach, Abyss, Delirium and other added monsters drop, without tablet modifiers. Rarity and effectiveness raise this too.' },
  rareChest: { v: 0.005, lo: 0.001, hi: 0.02, label: 'Contents of one additional Rare Chest (div)', hint: 'All ordinary chests of a map together come to about 0.02 on the Atlas Tree tab’s numbers.' },
  waystones: { v: 0, label: 'Your own value for a Waystone Quantity modifier (div per map)', hint: 'Zero unless you run out of Waystones or sell them.' },
  gold: { v: 0, label: 'Your own value for a Gold modifier (div per map)' },
  experience: { v: 0, label: 'Your own value for an Experience modifier (div per map)' },
};
export const DEFAULTS = Object.fromEntries(Object.entries(ASSUMPTIONS).map(([k, x]) => [k, x.v]));

/** What each tablet stat feeds. pct: rolled in percent and scaled by tablet effect. The rest are whole numbers. */
const STATS = {
  'map_monster_potency_+%': { key: 'effect', pct: 1 }, 'map_item_drop_rarity_+%': { key: 'rarity', pct: 1 }, 'map_pack_size_+%': { key: 'pack', pct: 1 },
  'map_number_of_magic_packs_+%': { key: 'magic', pct: 1 }, 'map_number_of_rare_packs_+%': { key: 'rare', pct: 1 },
  'map_number_of_magic_and_rare_packs_+%_and_rare_monster_modifiers_chance_%': { key: 'monsterRarity', pct: 1 },
  'map_extra_gold_piles_chance_%': { key: 'gold', pct: 1, own: 1 }, 'map_experience_gain_+%': { key: 'experience', pct: 1, own: 1 }, 'map_map_item_drop_chance_+%': { key: 'waystones', pct: 1, own: 1 },
  map_addtional_rare_chest_amount: { key: 'chests' }, map_number_of_additional_mods: { key: 'mapMods' }, map_unique_monster_num_additional_modifiers: { key: 'uniqueMods' },
  map_num_extra_shrines: { key: 'add_shrine' }, map_num_extra_strongboxes: { key: 'add_box' }, map_extra_monoliths: { key: 'add_essence' },
  map_spawn_extra_torment_spirits: { key: 'add_spirit' }, map_spawn_extra_exiles: { key: 'add_exile' }, map_num_extra_stone_circles: { key: 'add_circle' },
  'map_shrine_chance_+%': { key: 'more_shrine', pct: 1 }, 'map_strongbox_chance_+%': { key: 'more_box', pct: 1 }, 'map_monolith_chance_+%': { key: 'more_essence', pct: 1 },
  'map_tormented_spirit_chance_+%': { key: 'more_spirit', pct: 1 }, 'map_rogue_exile_chance_+%': { key: 'more_exile', pct: 1 }, 'map_stone_circle_chance_+%': { key: 'more_circle', pct: 1 },
};
export const UNVALUED = {
  waystones: 'You cannot sell the Waystones you need to keep mapping. One guide says it also raises tablet drops, which this leaves out.',
  gold: 'Gold cannot be traded.',
  experience: 'Experience cannot be sold.',
};
const KEYS = Object.values(STATS).map((s) => s.key);
export const mean = (m) => (m.min + m.max) / 2;
/** The roll a new modifier starts at: the middle, rounded down. */
export const middle = (m) => Math.floor(mean(m));
/** The game's mods with their model key. An unknown stat means a patch added one: it is kept, worth nothing, and reported. */
export const modList = (data) => data.mods.map((m) => ({ ...m, ...(STATS[m.stat] ?? { key: null }) }));

export const maxMods = (s) => RULES.baseMods + (s.exceptional ? 1 : 0) + (s.divine ? 1 : 0);
/** Per-affix limits: a Magic tablet holds one of each, a Rare one two of each. */
export const affixLimit = (s) => (maxMods(s) > 2 ? RULES.affix.prefix : 1);
/** Why a mod cannot go on a tablet, or null if it can. */
export function blocked(mods, tablet, mod, setup) {
  const on = tablet.mods.map((x) => mods.find((m) => m.id === x.id)), limit = affixLimit(setup);
  if (on.some((m) => m.id === mod.id)) return 'Already on this tablet';
  const clash = on.find((m) => m.group === mod.group);
  if (clash) return `Cannot roll with “${label(clash)}”`;
  if (on.length >= maxMods(setup)) return `Full: ${maxMods(setup)} modifiers`;
  if (on.filter((m) => m.affix === mod.affix).length >= limit) return `Only ${limit} ${mod.affix}${limit > 1 ? 'es' : ''}`;
  return null;
}
export const valid = (mods, tablet, setup) => tablet.mods.every((x, i) => {
  const m = mods.find((k) => k.id === x.id);
  return m && x.roll >= m.min && x.roll <= m.max && !blocked(mods, { mods: tablet.mods.slice(0, i) }, m, setup);
});
export const label = (m) => m.text.replace(/#% /, '').replace('# additional', 'additional').replace(/^Map (has|contains|is inhabited by) /, '').replace(/^Monsters have increased/, 'Monster').replace(/ (found )?in Map$/, '').replace('Monsters have additional Rare Modifier', 'Monsters have an additional Modifier').replace(/^\w/, (c) => c.toUpperCase());
export const line = (m, roll) => m.text.replace('#', roll);

/** Strength of percent modifiers with n tablets in the map. */
export const tabletEffect = (setup, n) => 1 + (setup.matriarch ? RULES.perTablet * n : 0) + (setup.slots > 3 ? RULES.city : 0) + (setup.jado ? RULES.jado : 0);
export const life = (data, setup) => data.uses / (1 - (setup.divine ? RULES.keep : 0));

/** Everything about the map that tablets do not change. ctx and a are the Atlas Tree model's inputs; own is this tab's. */
export function environment(ctx, a, data, setup, own = DEFAULTS) {
  // “Loot per map” there includes what tablets add. Here the map starts with none.
  const x = { ...a, income: a.income * (1 - a.tabletShare) }, mix = A.gains(ctx, x), g = mix.chosen;
  const top = (o) => Object.keys(o).reduce((p, q) => (o[q] > o[p] ? q : p));
  const chosen = setup.chosen === 'auto' ? top(g) : setup.chosen, city = setup.slots > 3;
  const biomes = (a.biome === 'mix' ? Object.keys(A.BIOMES) : [a.biome]).map((biome) => A.gains(ctx, { ...x, biome }).info.encounters);
  const mechanics = Object.keys(A.MECHANICS).flatMap((m) => biomes.map((e) => ({ m, base: ctx.data.baseChance[m], own: e[m].own, monsters: e[m].monsters,
    rate: Math.min(1, (m === chosen ? e[m].rateChosen : e[m].rate) + (city && (m === 'exile' || m === 'circle') ? A.NODES.city * ctx.data.baseChance[m] : 0)) })));
  const boss = { influence: top(mix.influence), domain: top(mix.domain) };
  return {
    a, x, own, setup, chosen, mechanics, biomes: biomes.length, average: data.mapModifier, boss, encounters: mix.info.encounters,
    overseer: (1 - data.powerfulBossChance) * (mix.influence[boss.influence] + mix.domain[boss.domain]), influence: mix.influence, domain: mix.domain,
    essence: mix.info.ess.ev, valued: (m) => m.key && (!m.own || own[m.key] > 0),
  };
}

export const empty = () => Object.fromEntries([...KEYS, 'overseer'].map((k) => [k, 0]));
/** Adds a tablet's stats onto s. Percent stats become fractions scaled by tablet effect; whole numbers are not scaled. */
export function addTablet(s, tablet, byId, effect) {
  for (const { id, roll } of tablet.mods) { const m = byId.get(id); if (m?.key) s[m.key] += m.own ? roll / mean(m) : m.pct ? roll / 100 * effect : roll; }
  if (tablet.base === OVERSEER) s.overseer = 1; // a map has one boss to empower, so a second Overseer adds nothing here
  return s;
}
/** Divines per map with these stats, split by source. */
export function income(env, s) {
  const { x, average: avg } = env, D = x.income, L = env.own.leagueLoot, k = s.mapMods, more = (v) => (1 + v) ** k;
  // League monsters count like the map's own: the same split between Rares and packs, and no map boss.
  const rareLoot = (D + L) * x.rareShare, bossLoot = D * A.BOSS_SHARE, packLoot = Math.max(0, D - D * x.rareShare - bossLoot) + L * (1 - x.rareShare), magicLoot = packLoot * x.magicShare;
  const pull = x.rarityPull, H = A.DROPS_PER_EFFECTIVENESS, N = A.NODES;
  const effect = (1 + H * ((1 + x.effectiveness + s.effect) * more(avg.effect) - 1)) / (1 + H * x.effectiveness);
  // Tablet rarity adds to the atlas's map rarity. Gear is a separate multiplier, so it does not make tablets weaker.
  const own = 1 + N.monsterRarity + x.rareShare * x.mods;
  const rarity = 1 + pull * ((1 + x.mapRarity + s.rarity) * more(avg.rarity) / (1 + x.mapRarity) * (own + RULES.rarityPerMapMod * k) / own - 1);
  const pack = (1 + x.packSize + s.pack) * more(avg.pack) / (1 + x.packSize);
  const magic = (1 + N.magicIncrease + s.magic + s.monsterRarity) * more(avg.monsterRarity) / (1 + N.magicIncrease);
  const rare = (1 + N.rareIncrease + s.rare + s.monsterRarity) * more(avg.monsterRarity) / (1 + N.rareIncrease);
  const modifiers = (1 + N.rareModifiers + s.monsterRarity) * more(avg.monsterRarity) / (1 + N.rareModifiers) - 1;
  const rareWorth = 1 + x.mods * modifiers / (1 + N.monsterRarity + x.mods) * pull;
  const bossWorth = 1 + pull * RULES.modifierRarity * s.uniqueMods / (1 + N.monsterRarity + x.mods); // a boss's own rarity is not published; taken as a Rare's
  const monsters = effect * rarity;
  const out = { loot: monsters * ((packLoot - magicLoot) * pack + magicLoot * pack * magic + rareLoot * rare * rareWorth + bossLoot * bossWorth) };
  for (const m in A.MECHANICS) out[m] = 0;
  for (const e of env.mechanics) {
    const count = Math.min(1, e.rate + e.base * s[`more_${e.m}`]) + s[`add_${e.m}`];
    out[e.m] += count * (e.own * (e.m === 'box' ? rarity : 1) + (e.m === 'essence' ? N.essencePerMod * k * env.essence : 0) + e.monsters * monsters) / env.biomes;
  }
  out.chests = s.chests * env.own.rareChest * rarity;
  out.overseer = s.overseer * env.overseer;
  out.own = s.waystones * env.own.waystones + s.gold * env.own.gold + s.experience * env.own.experience;
  return out;
}
const total = (o) => { let t = 0; for (const k in o) t += o[k]; return t; };
export const worth = (env, s) => total(income(env, s));

/** Gain of a set of tablets over the same map without their modifiers. n: how many will share the map, for tablet effect. */
export function evaluate(env, mods, tablets, n = tablets.length) {
  const byId = mods instanceof Map ? mods : new Map(mods.map((m) => [m.id, m])), effect = tabletEffect(env.setup, n), stats = empty();
  for (const t of tablets) addTablet(stats, t, byId, effect);
  const now = income(env, stats), none = income(env, empty()), parts = Object.fromEntries(Object.keys(now).map((k) => [k, now[k] - none[k]]));
  return { effect, stats, parts, none: total(none), total: total(now), gain: total(now) - total(none) };
}

/** Every mod alone on a map that already has its tablets' effect bonus but no other bonus: low, average and high roll. */
export function modValues(env, mods, slots = env.setup.slots) {
  const base = evaluate(env, mods, [], slots).total;
  const at = (m, roll) => evaluate(env, mods, [{ base: ANY, mods: [{ id: m.id, roll }] }], slots).total - base;
  const list = mods.map((m) => ({ ...m, lo: at(m, m.min), avg: at(m, mean(m)), hi: at(m, m.max), unit: at(m, mean(m)) / mean(m), valued: !!env.valued(m) })).sort((a, b) => b.avg - a.avg);
  // Values within TIE of the first in their group share a rank: the inputs cannot separate them.
  let first = null, rank = 0;
  list.forEach((m, i) => { if (!first || m.avg < first.avg * (1 - TIE)) { first = m; rank = i + 1; } m.rank = rank; });
  for (const m of list) m.tied = list.filter((k) => k.rank === m.rank).length > 1;
  return list;
}
export const TIE = 0.05;

/** All legal sets of valued mods for one tablet, as id lists. Only full tablets: no valued mod is ever negative. */
function candidates(env, mods) {
  const good = mods.filter(env.valued), limit = affixLimit(env.setup), max = maxMods(env.setup);
  const sets = (affix) => { const l = good.filter((m) => m.affix === affix), out = [[], ...l.map((m) => [m])];
    if (limit > 1) l.forEach((p, i) => l.slice(i + 1).forEach((q) => { if (p.group !== q.group) out.push([p, q]); }));
    return out; };
  const suffixes = sets('suffix');
  return sets('prefix').flatMap((p) => suffixes.filter((q) => p.length + q.length === max && !p.some((a) => q.some((b) => a.group === b.group))).map((q) => [...p, ...q]));
}
/** Best tablets for the open places, around the fixed ones. Improves one tablet at a time until none can get better. */
export function best(env, mods, fixed = []) {
  const n = env.setup.slots, byId = new Map(mods.map((m) => [m.id, m])), effect = tabletEffect(env.setup, n);
  const options = candidates(env, mods).map((c) => ({ base: ANY, mods: c.map((m) => ({ id: m.id, roll: middle(m) })) }));
  const plan = Array.from({ length: n }, (_, i) => fixed[i] ?? null), open = plan.flatMap((t, i) => (t ? [] : [i]));
  if (open.length && !fixed.some((t) => t?.base === OVERSEER)) plan[open[0]] = { base: OVERSEER, mods: [] };
  for (let round = 0; round < 8; round++) {
    let changed = false;
    for (const i of open) {
      const rest = empty(); plan.forEach((t, j) => { if (t && j !== i) addTablet(rest, t, byId, effect); });
      const base = plan[i]?.base ?? ANY, value = (t) => worth(env, addTablet({ ...rest }, { ...t, base }, byId, effect));
      let top = plan[i] ? value(plan[i]) : -1, pick = null;
      for (const o of options) { const v = value(o); if (v > top * (1 + 1e-9)) { top = v; pick = o; } }
      if (pick) { plan[i] = { base, mods: pick.mods.map((m) => ({ ...m })) }; changed = true; }
    }
    if (!changed) break;
  }
  return plan;
}

/** The league loot per map above which the tablets that are best on a rich map (limit) beat the plan. Null if none do. */
export function turningPoint(ctx, a, data, setup, own, mods, plan, limit = 4) {
  if (own.leagueLoot >= limit) return null;
  const at = (leagueLoot) => environment(ctx, a, data, setup, { ...own, leagueLoot }), rich = best(at(limit), mods);
  const lead = (loot) => { const env = at(loot); return evaluate(env, mods, rich, setup.slots).total - evaluate(env, mods, plan, setup.slots).total; };
  if (lead(limit) < 1e-6) return null;
  let lo = own.leagueLoot, hi = limit;
  while (hi - lo > 0.005) { const mid = (lo + hi) / 2; if (lead(mid) > 0) hi = mid; else lo = mid; }
  return { loot: hi, plan: rich };
}

/** What each tablet adds on top of the others, per map and over its life. The bonus for running n tablets stays in place. */
export function tabletWorth(env, mods, data, tablets, n = env.setup.slots) {
  const all = evaluate(env, mods, tablets, n).total;
  return tablets.map((_, i) => { const perMap = all - evaluate(env, mods, tablets.filter((_, j) => j !== i), n).total; return { perMap, life: perMap * life(data, env.setup) }; });
}
/** Cost per map of the tablets that have a price, and how many still have none. */
export function cost(data, setup, tablets) {
  const l = life(data, setup), priced = tablets.filter((t) => t.price > 0);
  return { perMap: priced.reduce((s, t) => s + t.price, 0) / l, missing: tablets.length - priced.length };
}

/** Weights for the next search: what one point of each stat adds on top of the tablets already bought, in thousandths of a divine. */
export function weights(env, mods, bought, n, only = null) {
  const byId = new Map(mods.map((m) => [m.id, m])), effect = tabletEffect(env.setup, n), have = empty();
  for (const t of bought) addTablet(have, t, byId, effect);
  const now = worth(env, have);
  return mods.filter((m) => env.valued(m) && (!only || only.includes(m.id))).map((m) => ({ id: m.id, trade: m.trade, text: m.text,
    weight: +((worth(env, addTablet({ ...have }, { base: ANY, mods: [{ id: m.id, roll: mean(m) }] }, byId, effect)) - now) / mean(m) * 1000).toPrecision(3) })).filter((w) => w.weight > 0).sort((p, q) => q.weight - p.weight);
}
/** The tablets still to buy, in order, with the weights and minimum sum for the first of them.
 * Every modifier with a value is weighed, so any mix worth as much shows up. exact: weigh only the ones planned. */
export function nextSearch(env, mods, tablets, { exact = false, quality = 0.8, index = null } = {}) {
  const left = tablets.flatMap((t, i) => (t.bought ? [] : [i]));
  if (!left.length) return null;
  const i = left.includes(index) ? index : left[0], t = tablets[i], bought = tablets.filter((k) => k.bought);
  const w = weights(env, mods, bought, tablets.length, exact ? t.mods.map((m) => m.id) : null);
  const sum = t.mods.reduce((s, m) => s + m.roll * (w.find((k) => k.id === m.id)?.weight ?? 0), 0);
  return { index: i, left: left.length, done: bought.length, tablet: t, weights: w, sum, min: +(sum * quality).toPrecision(3) };
}

/** What one tablet adds on top of those already bought, in a map that will hold n: per map, and over the uses it has left. */
export function tabletValue(env, mods, data, bought, tablet, n, uses = data.uses) {
  const byId = new Map(mods.map((m) => [m.id, m])), effect = tabletEffect(env.setup, n), have = empty();
  for (const t of bought) addTablet(have, t, byId, effect);
  const perMap = worth(env, addTablet({ ...have }, tablet, byId, effect)) - worth(env, have);
  return { perMap, life: perMap * life({ uses }, env.setup) };
}
const plain = (t) => t.toLowerCase().replace(/\(\d+[-–]\d+\)/g, '').replace(/\ban? additional/, '1 additional').replace(/\d+/, '#').replace(/ (found )?in map\b/, '').replace(/s\b/g, '').replace(/\s+/g, ' ').trim();
/** Reads a tablet copied from the game or the trade site. Only modifiers of the base pool are kept. Null if it is not a tablet. */
export function parseTablet(data, mods, text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()), base = data.bases.find((b) => lines.some((l) => l.includes(b.name)))?.name, found = [];
  for (const l of lines) {
    const m = mods.find((k) => plain(k.text.replace('#', '1')) === plain(l)); if (!m || found.some((x) => x.id === m.id)) continue;
    const roll = +(l.match(/\d+/)?.[0] ?? 1); found.push({ id: m.id, roll: Math.min(m.max, Math.max(m.min, roll)) });
  }
  if (!base && !found.length) return null;
  const uses = text.match(/(\d+) uses? remaining/i);
  return { base: base ?? ANY, mods: found, uses: uses ? +uses[1] : null };
}

/** Trade search bodies. maxExalted: price cap in Exalted Orb equivalents, the only cap that keeps listings in every currency. */
const filters = (tablet, maxExalted) => ({
  type_filters: { filters: { category: { option: 'map.tablet' }, rarity: { option: 'nonunique' } } },
  ...(maxExalted ? { trade_filters: { filters: { price: { max: Math.max(1, Math.round(maxExalted)) } } } } : {}),
});
const fullUses = (uses) => ({ type: 'and', filters: [{ id: 'pseudo.pseudo_number_of_uses_remaining', value: { min: uses } }] });
const typed = (t) => (t.base && t.base !== ANY ? { type: t.base } : {});
export const weightedQuery = (search, { uses = 10, maxExalted = null, sort = 'price' } = {}) => ({
  query: { status: { option: 'available' }, ...typed(search.tablet),
    stats: [{ type: 'weight', value: { min: search.min }, filters: search.weights.map((w) => ({ id: w.trade, value: { weight: w.weight } })) }, fullUses(uses)],
    filters: filters(search.tablet, maxExalted) },
  sort: sort === 'price' ? { price: 'asc' } : { 'statgroup.0': 'desc' },
});
/** Same mods without weights. It does not depend on how the site counts mods that have no number. */
export const exactQuery = (tablet, mods, { uses = 10, maxExalted = null } = {}) => {
  const and = fullUses(uses);
  for (const { id } of tablet.mods) { const m = mods.find((k) => k.id === id); and.filters.push(m.pct ? { id: m.trade, value: { min: m.min } } : { id: m.trade }); }
  return { query: { status: { option: 'available' }, ...typed(tablet), stats: [and], filters: filters(tablet, maxExalted) }, sort: { price: 'asc' } };
};
export const tradeUrl = (league, body) => `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(league)}?q=${encodeURIComponent(JSON.stringify(body))}`;

/** How the mods hold up when every unpublished input moves at once: 80% range of each value, and how often it is among the two best of its affix.
 * plans: sets of tablets whose gain is tested the same way. */
export function stress(ctx, a, data, setup, own, mods, { draws = 60, seed = 11, plans = [] } = {}) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = new Map(mods.map((m) => [m.id, { values: [], top: 0 }])), gains = plans.map(() => ({ values: [] }));
  for (let i = 0; i < draws; i++) {
    const x = { ...a }, o = { ...own };
    // The range moves with the user's own value, as on the Atlas Tree tab.
    const draw = (v, r) => (v / r.v || 0) * r.lo * (r.hi / r.lo) ** rnd();
    for (const [k, r] of Object.entries(A.ASSUMPTIONS)) { x[k] = draw(a[k], r); if (r.pct && r.hi <= 1) x[k] = Math.min(1, x[k]); }
    if (x.rareShare > 1 - A.BOSS_SHARE) x.rareShare = 1 - A.BOSS_SHARE;
    for (const [k, r] of Object.entries(ASSUMPTIONS)) if (r.lo) o[k] = draw(own[k], r);
    const env = environment(ctx, x, data, setup, o), list = modValues(env, mods), seen = { prefix: 0, suffix: 0 };
    for (const m of list) { const r = out.get(m.id); r.values.push(m.avg); if (seen[m.affix]++ < 2) r.top += 1 / draws; }
    plans.forEach((p, j) => gains[j].values.push(evaluate(env, mods, p, setup.slots).gain));
  }
  for (const r of [...out.values(), ...gains]) { r.values.sort((p, q) => p - q); r.lo = r.values[Math.floor(draws * 0.1)]; r.hi = r.values[Math.ceil(draws * 0.9) - 1]; delete r.values; }
  return { mods: out, plans: gains };
}
