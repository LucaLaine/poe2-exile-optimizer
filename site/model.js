// Pure model: no DOM, no network. Shared by the page, the CLI report and the tests.

export const SLOTS = ['weapon', 'offhand', 'body', 'helmet', 'gloves', 'boots', 'amulet', 'ring', 'belt'];
export const GEAR = {
  weapons: { label: 'Weapons', slots: ['weapon'] },
  armour: { label: 'Armour', slots: ['offhand', 'body', 'helmet', 'gloves', 'boots'] },
  jewellery: { label: 'Jewellery', slots: ['amulet', 'ring', 'belt'] },
};
export const ATTRS = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' };
export const LISTING_CAP = 10000; // poe.ninja stops counting here
export const EXC_SLOTS = ['weapon', 'offhand', 'body', 'helmet', 'gloves', 'boots'];

// Node values: PoE2 1.0.1 game data (atlas passives 64253, 1242, 8064, 16378).
export const NODES = {
  legendaryDuels: 2.0,       // +200% chance for the chosen unique type
  wellEquipped: 1.0,         // +100% chance to use items requiring the chosen attribute
  dressedInFineries: 0.2,    // +20% chance to have unique items equipped
  famousLocals: 1.0,         // +100% chance to drop Exceptional Items
};

export const DEFAULTS = {
  slotCounts: { weapon: 1, offhand: 0.5, body: 1, helmet: 1, gloves: 1, boots: 1, amulet: 1, ring: 2, belt: 1 },
  baseUnique: 0.03,          // ASSUMPTION: chance per worn slot to be unique, before atlas
  baseExceptional: 0.001,    // ASSUMPTION: chance per worn weapon/armour slot to drop a *sellable* exceptional base
  dressed: true,
  famous: true,
  beltsAreJewellery: true,
  includeSpecial: false,     // uniques on league/special bases that can't be chanced
  poolMode: 'slot',          // 'slot': each worn slot rolls its own unique; 'global': one shared pool
  rarityMode: 'tiers',       // 'tiers' (reported class where known, supply otherwise) | 'supply'
  supplyExponent: 1,         // >1: rare items are rarer than listings suggest
  minListings: 5,            // fewer listings than this = price not trusted
  exiles: 100,
  horizon: 1000,             // 'steady' income: how many exiles you are willing to wait for a drop
  mythicWeight: null,        // overrides TIER_WEIGHTS.mythic
};

// Relative drop weight per reported rarity class. The classes are GGG's, the weights are not
// published. Mythic is pinned by Orb of Chance reports on belts: roughly 5% of orbs give any
// unique, and estimates for a top-tier hit run from 0.05-0.1% per orb (weight 10-20) to 6
// Headhunters in 1,152 orbs (weight ~113). 25 sits inside that range; the page tests 10 and 113.
// Uncommon and rare are spaced evenly (geometrically) between common and mythic.
export const TIER_WEIGHTS = { common: 1000, uncommon: 300, rare: 85, mythic: 25 };

/** Collapse poe.ninja lines (reforged variants, several bases) into one droppable entry per unique. */
export function buildItems(prices, pool, tiers = {}) {
  const byName = new Map();
  for (const l of prices.items) {
    if (/^Rune(forged|mastered) /.test(l.base)) continue; // crafted after the drop
    const known = pool.items[l.name];
    const cur = byName.get(l.name);
    // Several plain bases: trust the one the game files name, then the most listed.
    const score = (known?.bases.includes(l.base) ? 1e6 : 0) + l.listings;
    if (cur && cur.score >= score) continue;
    byName.set(l.name, { ...l, score, status: known?.status ?? 'unknown', tier: tiers[l.name] ?? null });
  }
  return [...byName.values()].map(({ score, ...i }) => i);
}

export function weigh(items, o) {
  const pool = items.filter((i) => i.status === 'random' || (o.includeSpecial && i.status === 'special-base'));
  const w = pool.map((i) => Math.pow(Math.max(1, i.listings) / LISTING_CAP, o.supplyExponent));
  if (o.rarityMode === 'tiers') {
    // Put reported tiers on the supply scale: common = the median weight of unreported items.
    const free = pool.map((i, k) => (i.tier ? null : w[k])).filter((x) => x != null).sort((a, b) => a - b);
    const unit = (free.length ? free[free.length >> 1] : 1) / TIER_WEIGHTS.common;
    const tw = { ...TIER_WEIGHTS, ...(o.mythicWeight ? { mythic: o.mythicWeight } : {}) };
    pool.forEach((i, k) => { if (i.tier) w[k] = tw[i.tier] * unit; });
  }
  return pool.map((i, k) => ({ ...i, weight: w[k], trusted: i.listings >= o.minListings }));
}

/** Expected number of each unique per exile, for one (gear, attribute) atlas choice. */
export function dropRates(weighted, gear, attr, o) {
  const boosted = new Set(GEAR[gear]?.slots ?? []);
  if (!o.beltsAreJewellery) boosted.delete('belt');
  const slotUnique = (s) =>
    Math.min(1, o.baseUnique * (1 + (o.dressed ? NODES.dressedInFineries : 0) + (boosted.has(s) ? NODES.legendaryDuels : 0)));
  const aw = (i) => i.weight * (attr && i.attrs.includes(attr) ? 1 + NODES.wellEquipped : 1);

  const sum = {}; let total = 0;
  for (const i of weighted) { sum[i.slot] = (sum[i.slot] ?? 0) + aw(i); total += aw(i); }
  const nSlots = SLOTS.reduce((a, s) => a + o.slotCounts[s], 0);
  return weighted.map((i) => {
    const p = o.poolMode === 'slot'
      ? o.slotCounts[i.slot] * slotUnique(i.slot) * aw(i) / sum[i.slot]
      : nSlots * slotUnique(i.slot) * aw(i) / total;
    return { ...i, rate: p };
  });
}

const reqs = (key) => key.split('/');
/** Exceptional bases. prices: { slot: { 'str'|'dex/int'|...: div } }. Unpriced cells count as 0. */
export function exceptionalValue(prices, attr, o) {
  let ev = 0; const cells = [];
  const chance = o.baseExceptional * (1 + (o.famous ? NODES.famousLocals : 0));
  for (const slot of EXC_SLOTS) {
    const keys = ['str', 'dex', 'int', 'str/dex', 'str/int', 'dex/int'];
    const w = keys.map((k) => (attr && reqs(k).includes(attr) ? 1 + NODES.wellEquipped : 1));
    const t = w.reduce((a, b) => a + b, 0);
    keys.forEach((k, n) => {
      const rate = o.slotCounts[slot] * chance * w[n] / t;
      const v = rate * (prices?.[slot]?.[k] ?? 0);
      ev += v; cells.push({ slot, key: k, rate, ev: v });
    });
  }
  return { ev, cells };
}

export function evaluate(weighted, gear, attr, excPrices, opts) {
  const rows = dropRates(weighted, gear, attr, opts)
    .map((i) => ({ ...i, ev: i.trusted ? i.rate * i.div : 0 }))
    .sort((a, b) => b.ev - a.ev);
  const uniqueEv = rows.reduce((a, r) => a + r.ev, 0);
  const exc = exceptionalValue(excPrices, attr, opts);
  // Steady income: each unique counts by the chance you see at least one within `horizon` exiles.
  const steadyEv = rows.reduce((a, r) => a + r.ev * (1 - Math.exp(-r.rate * opts.horizon)), 0) + exc.ev;
  return { gear, attr, ev: uniqueEv + exc.ev, uniqueEv, excEv: exc.ev, steadyEv, rows };
}

export function evaluateAll(items, excPrices, opts) {
  const weighted = weigh(items, opts);
  const out = [];
  for (const gear of Object.keys(GEAR)) for (const attr of Object.keys(ATTRS)) out.push(evaluate(weighted, gear, attr, excPrices, opts));
  return out.sort((a, b) => b.ev - a.ev);
}

export const best = (configs, key = 'ev') => configs.reduce((a, b) => (b[key] > a[key] ? b : a));

/** Income percentiles over many simulated sessions of `opts.exiles` kills (seeded, so repeatable). */
export function simulate(config, opts, trials = 2000, seed = 1) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const cum = []; let lambda = 0;
  for (const r of config.rows) { lambda += r.rate * opts.exiles; cum.push(lambda); }
  const poisson = (l) => { let k = 0, t = 0; for (;;) { t -= Math.log(1 - rnd()); if (t > l) return k; k++; } };
  const totals = [];
  for (let n = 0; n < trials; n++) {
    let sum = config.excEv * opts.exiles;
    for (let k = poisson(lambda); k > 0; k--) {
      const x = rnd() * lambda; let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] > x) hi = m; else lo = m + 1; }
      sum += config.rows[lo].trusted ? config.rows[lo].div : 0;
    }
    totals.push(sum);
  }
  totals.sort((x, y) => x - y);
  const q = (p) => totals[Math.min(trials - 1, Math.floor(p * trials))];
  return { p10: q(0.1), median: q(0.5), p90: q(0.9) };
}

/** Re-run the comparison under every combination of the assumptions nobody has measured. */
export function robustness(items, excPrices, opts) {
  const tally = { gear: {}, attr: {}, total: 0, cases: [] };
  const rarity = [{ rarityMode: 'supply' }, ...[10, 25, 113].map((mythicWeight) => ({ rarityMode: 'tiers', mythicWeight }))];
  for (const poolMode of ['slot', 'global'])
    for (const r of rarity)
      for (const includeSpecial of [false, true]) {
        const all = evaluateAll(items, excPrices, { ...opts, ...r, poolMode, includeSpecial });
        for (const metric of ['ev', 'steadyEv']) {
          const b = best(all, metric);
          tally.gear[b.gear] = (tally.gear[b.gear] ?? 0) + 1;
          tally.attr[b.attr] = (tally.attr[b.attr] ?? 0) + 1;
          tally.total++;
          tally.cases.push({ poolMode, ...r, includeSpecial, metric, gear: b.gear, attr: b.attr });
        }
      }
  return tally;
}

/**
 * What would a sellable exceptional base needing only `attr` have to fetch (on average, across
 * all weapon/armour slots) for that alignment to catch the winner? Existing prices for those
 * bases are replaced by the answer. Returns null when no price can do it.
 */
export function breakEven(items, excPrices, opts, gear, winner, attr) {
  const priced = (p) => {
    const e = structuredClone(excPrices ?? {});
    for (const s of EXC_SLOTS) (e[s] ??= {})[attr] = p;
    return e;
  };
  const w = weigh(items, opts);
  const gap = (p) => evaluate(w, gear, winner, priced(p), opts).ev - evaluate(w, gear, attr, priced(p), opts).ev;
  const g0 = gap(0), slope = g0 - gap(1); // linear in price
  if (g0 <= 0) return 0;
  return slope > 1e-12 ? g0 / slope : null;
}

const TIER_WORDS = { t0: 'mythic', t1: 'rare', t2: 'rare', t3: 'uncommon', t4: 'common', t5: 'common', mythic: 'mythic', rare: 'rare', uncommon: 'uncommon', common: 'common' };
/** Read "<unique name> ... T3" or "<unique name> ... Uncommon" lines, e.g. copied from a wiki table. */
export function parseTiers(text, names) {
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'");
  const sorted = [...names].sort((a, b) => b.length - a.length).map((n) => [n, norm(n)]);
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = norm(raw);
    const hit = sorted.find(([, n]) => line.includes(n));
    if (!hit) continue;
    const t = line.replace(hit[1], ' ').match(/\b(t[0-5]|mythic|uncommon|common|rare)\b/);
    if (t) out[hit[0]] = TIER_WORDS[t[1]];
  }
  return out;
}
