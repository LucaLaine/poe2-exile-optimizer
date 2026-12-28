// Pure model for the Azmeri spirit tab: no DOM, no network. Shared by the page, the report and the tests.

export const TYPES = { vivid: 'Vivid', wild: 'Wild', primal: 'Primal' };
export const BIOMES = { forest: 'Forest', mountain: 'Mountain', grass: 'Grass', water: 'Water', swamp: 'Swamp', desert: 'Desert' };
export const SAPS = { purified: 'Purified', commingled: 'Commingled', distilled: 'Distilled' };

// Atlas values: PoE2 1.0.1 game data (passives 7211/28124/36282, 7874, 62781, 38378, 47897, 28601, 9447, 3229).
export const NODES = {
  unseenRivers: 1,           // +100% chance for the chosen type
  unseenRiversSacred: 0.33,  // hidden stat that keeps the sacred share level when a type is favoured
  purified: 0.25,            // Sacred Sap: +25% chance to be sacred
  grassSacred: 0.2,          // Grass Adept: +20% chance to be sacred in Grass maps
  grassSpirits: 1,           // Grass Adept: +100% chance of spirits in Grass maps
  otherSpiritChance: 6,      // Delwyn's Tracking and The Chosen Path, +300% each
  spoils: 0.5,               // Spirit-Touched Spoils: +50% chance to drop idols
  divinePower: 0.08,         // Divine Power: 8% chance to not consume tablet uses
  viridi: 0.25,              // Viridi's Sacrifice: +25% empowerment
  distilled: 0.5,            // Sacred Sap: +50% empowerment
};

export const DEFAULTS = {
  ordinary: 0.15,        // chance of an idol per possessed monster, before atlas: our reading of an unlabelled game value
  sacred: 1,             // the same for sacred spirits
  split: 'weights',      // 'weights' (game table) | 'equal'
  spoils: true,
  empowerment: false,    // true: idol chance grows in step with empowerment (nobody has shown this)
  primate: false,        // Spirit of the Primate can spawn
  minTrades: 5,          // idols traded per day below this = price not trusted
  flatShare: 0.5,        // ASSUMPTION: share of spirits from flat '+1 spirit' sources, which Grass Adept does not raise
  spiritsPerMap: 8,      // ASSUMPTION: only used to compare with Bloodbound Feeder maps
  batsPerMap: 0.2,       // one player's report: about one Bat Idol per five Feeder maps
  tabletPrice: null,     // what you pay for the Feeder tablet, in divines; null: poe.ninja's price for all versions
  tabletUses: null,      // uses left on it; null: a fresh tablet
  divinePower: false,
};
export const TIE = 0.03; // closer than this, the model cannot separate two options

/** poe.ninja lines keyed by idol name. */
export const priceMap = (snap) => new Map(snap.items.map((i) => [i.name, i]));
const trusted = (p, o) => !!p && p.trades >= o.minTrades;

/** What one possession by each spirit drops: [{ ...spirit, chance, rows: [{ name, rate, div, ev }], ev }]. */
export function spiritValues(data, prices, o) {
  return data.spirits.map((s) => {
    const base = (s.type === 'sacred' ? o.sacred : o.ordinary) * (o.spoils ? 1 + NODES.spoils : 1) * (o.boost ?? 1);
    const chance = Math.min(1, base);
    const names = Object.keys(s.idols);
    const total = names.reduce((a, n) => a + (o.split === 'equal' ? 1 : s.idols[n]), 0);
    const rows = names.map((name) => {
      const p = prices.get(name), rate = chance * (o.split === 'equal' ? 1 : s.idols[name]) / total;
      return { name, spirit: s.id, rate, div: p?.div ?? null, trusted: trusted(p, o), ev: trusted(p, o) ? rate * p.div : 0 };
    });
    return { ...s, chance, rows, ev: rows.reduce((a, r) => a + r.ev, 0) };
  });
}

/** Share of spirits that turn out to be each spirit, for one setup. */
export function shares(data, setup, o) {
  const sacred = 1 + (setup.type ? NODES.unseenRiversSacred : 0) + (setup.sap === 'purified' ? NODES.purified : 0) + (setup.biome === 'grass' ? NODES.grassSacred : 0) + (setup.extraSacred ?? 0);
  const w = data.spirits.map((s) => {
    const base = s.weight || (o.primate ? s.weightWhenEnabled ?? 0 : 0);
    if (s.type === 'sacred') return base * sacred;
    return base * (s.biomes.includes(setup.biome) ? data.biomeBoost : 1) * (s.type === setup.type ? 1 + NODES.unseenRivers : 1);
  });
  const total = w.reduce((a, b) => a + b, 0);
  return Object.fromEntries(data.spirits.map((s, i) => [s.id, w[i] / total]));
}

/** Expected divines per 100 spirits for one { type, biome, sap }. */
export function evaluate(data, prices, setup, o) {
  // Distilled only matters if empowerment feeds the idol chance. The gain is measured against Viridi's Sacrifice alone.
  const boost = o.empowerment && setup.sap === 'distilled' ? 1 + NODES.distilled / (1 + NODES.viridi) : 1;
  const values = spiritValues(data, prices, { ...o, boost });
  const share = shares(data, setup, o);
  const sacredShare = values.reduce((a, s) => a + (s.type === 'sacred' ? share[s.id] : 0), 0);
  // Grass Adept adds to the other increases to spirit chance, so it is worth less than its 100% suggests.
  const count = setup.biome === 'grass' ? 1 + (1 - o.flatShare) * NODES.grassSpirits / (1 + NODES.otherSpiritChance) : 1;
  const rows = [];
  for (const s of values) {
    let n = share[s.id];
    // Commingled: monsters with a sacred spirit are possessed by another random, ordinary spirit as well.
    if (setup.sap === 'commingled' && s.type !== 'sacred') n += sacredShare * n / (1 - sacredShare);
    for (const r of s.rows) rows.push({ ...r, rate: r.rate * n * count, ev: r.ev * n * count * 100 });
  }
  rows.sort((a, b) => b.ev - a.ev);
  return { ...setup, ev: rows.reduce((a, r) => a + r.ev, 0), rows, share, sacredShare };
}

export function evaluateAll(data, prices, o) {
  const out = [];
  for (const type of Object.keys(TYPES)) for (const biome of Object.keys(BIOMES)) for (const sap of Object.keys(SAPS)) out.push(evaluate(data, prices, { type, biome, sap }, o));
  return out.sort((a, b) => b.ev - a.ev);
}

/** Options of one choice (type, biome or sap) within TIE of the winner, the other two held at the winner's. */
export function tied(all, key) {
  const win = all[0], others = ['type', 'biome', 'sap'].filter((k) => k !== key);
  return all.filter((c) => others.every((k) => c[k] === win[k]) && win.ev / c.ev - 1 < TIE).map((c) => c[key]);
}

/** Best setup with one choice fixed, e.g. bestWith(all, 'type', 'wild'). */
export const bestWith = (all, key, value) => all.find((c) => c[key] === value);

/** The idol that carries a setup's spirit type: its best earner from a spirit of that type. */
export const keyIdol = (data, setup) => setup.rows.find((r) => data.spirits.find((s) => s.id === r.spirit).type === setup.type)?.name;

/** Price at which `name` would have to trade for another spirit type to catch the winner. Null: it never does. */
export function breakEven(data, prices, o, name) {
  const at = (div) => {
    const p = new Map(prices); p.set(name, { ...p.get(name), name, div, trades: Infinity });
    const all = evaluateAll(data, p, o);
    return all[0].type;
  };
  const now = prices.get(name).div, winner = at(now);
  if (at(0) === winner) return null;
  let lo = 0, hi = now;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (at(m) === winner) hi = m; else lo = m; }
  return hi;
}

/**
 * Bat Idol income from a Bloodbound Feeder against ordinary spirits, per map.
 * perMap is before the tablet's cost (what a Hunting Grounds map brings); netPerMap is after it.
 * With no price for the tablet, costPerMap and netPerMap are null and pays is false: unknown is not free.
 */
export function feeder(data, prices, best, o, tablet) {
  const p = prices.get(data.feeder.idol), div = trusted(p, o) ? p.div : 0;
  const perMap = o.batsPerMap * div, spirits = best.ev / 100 * o.spiritsPerMap;
  // Each use is kept with an 8% chance, so on average it opens 1 / (1 - 0.08) maps.
  const maps = (o.tabletUses ?? data.feeder.tabletUses) / (1 - (o.divinePower ? NODES.divinePower : 0));
  const tabletDiv = tablet?.div > 0 ? tablet.div : null, price = o.tabletPrice ?? tabletDiv;
  const costPerMap = price == null ? null : price / maps, netPerMap = price == null ? null : perMap - costPerMap;
  return {
    div, perMap, spirits, perTablet: perMap * maps, tabletDiv, matchBats: div ? spirits / div : null,
    maps, price, priceSource: o.tabletPrice != null ? 'yours' : tabletDiv != null ? 'poe.ninja' : null,
    costPerMap, netPerMap, pays: netPerMap != null && netPerMap > 0,
    maxPrice: perMap * maps,                                            // highest tablet price worth paying at this drop rate
    minBats: costPerMap == null || !div ? null : costPerMap / div,      // lowest Bat Idols per map that covers this price
    listed: tablet?.feederListed ?? null,                               // is the Feeder version among the listings poe.ninja saw?
    slot: best.ev / 100,                                                // idols from one extra spirit: what a "+1 spirit" tablet would add
  };
}

/** Winners under every combination of the readings nobody has confirmed. */
export function robustness(data, prices, o) {
  const tally = { type: {}, biome: {}, sap: {}, total: 0, cases: [] };
  const top = keyIdol(data, evaluateAll(data, prices, o)[0]);
  const halved = new Map(prices); halved.set(top, { ...prices.get(top), div: prices.get(top).div / 2 });
  for (const chance of [{ ordinary: 0.15, sacred: 1 }, { ordinary: 0.15, sacred: 0.15 }])
    for (const split of ['weights', 'equal'])
      for (const empowerment of [false, true])
        for (const flatShare of [0, 1])
          for (const p of [prices, halved]) {
            const w = evaluateAll(data, p, { ...o, ...chance, split, empowerment, flatShare })[0];
            for (const k of ['type', 'biome', 'sap']) tally[k][w[k]] = (tally[k][w[k]] ?? 0) + 1;
            tally.total++;
            tally.cases.push({ ...chance, split, empowerment, flatShare, halved: p === halved, type: w.type, biome: w.biome, sap: w.sap });
          }
  return tally;
}

/** Priced idols that spirits do not drop right now, with the reason. New idols show up here until someone files them. */
export function leftOut(data, prices, o) {
  const drops = new Set(data.spirits.filter((s) => s.weight || o.primate).flatMap((s) => Object.keys(s.idols)));
  const off = new Set(data.spirits.filter((s) => !s.weight).flatMap((s) => Object.keys(s.idols)));
  return [...prices.values()].filter((p) => !drops.has(p.name)).map((p) => ({
    ...p, why: off.has(p.name) ? 'Only from the Spirit of the Primate, switched off in patch 1.0.1' : data.leftOut[p.name] ?? 'Source not known yet',
  })).sort((a, b) => b.div - a.div);
}
