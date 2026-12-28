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
  spoils: 0.5,               // Spirit-Touched Spoils: +50% chance to drop Idols and Rites of Passage
  spoilsRelease: 0.001,      // Spirit-Touched Spoils: 0.1% chance per empowerment to release spirits on death
  spoilsMinimum: 50,         // Spirit-Touched Spoils: empowerment is at least 50
  forestRelease: 0.001,      // Forest Adept: the same for possessed Beasts in Forest maps
  divinePower: 0.08,         // Divine Power: 8% chance to not consume tablet uses
  viridi: 0.25,              // Viridi's Sacrifice: +25% empowerment from influenced monsters
  viridiMagic: 0.5,          // Viridi's Sacrifice: another +50% from Magic ones
  viridiMaximum: 0.5,        // Viridi's Sacrifice: +50% maximum empowerment
  distilled: 0.5,            // Sacred Sap: +50% empowerment
  commingledRelease: -0.2,   // Sacred Sap: 20% reduced chance to release from Sacred spirits
  possessedRarity: 1,        // every possession: +100% item rarity (mod SpiritPossessed...)
  possessedDrops: 2,         // every possession: 2 more items (mod SpiritPossessedAdditionalDrops)
  draiocht: 0.2,             // Light of the Draiocht: +20% rarity from possessed monsters
  unseenRiversRarity: 0.15,  // Unseen Rivers: +15% rarity from monsters possessed by the chosen type
};
export const MANIFEST = 200;        // game text: a released spirit has a 1% chance to appear per 2% empowerment
const MAGIC_INFLUENCED = 0.5;       // ASSUMPTION: share of empowerment that comes from Magic monsters
const GENERATIONS = 12;             // a map runs out of monsters, so no chain is followed further than this
export const RITE = 'Rite of Passage';

const MONSTER_RARITY = 0.42; // Patriarch's Power and Eons of Escalation, as on the atlas tab

export const DEFAULTS = {
  ordinary: 0.15,        // chance of an idol per possessed monster, before atlas: our reading of an unlabelled game value
  sacred: 1,             // the same for sacred spirits
  split: 'weights',      // 'weights' (game table) | 'equal'
  spoils: true,
  empowerment: false,    // true: each point of empowerment also adds 1% to the idol chance (nobody has shown this)
  gain: 120,             // ASSUMPTION: empowerment from the monsters a spirit influences, before passives
  maximum: 200,          // INFERRED: maximum before passives. Guides saw 50 to 300 with +50 minimum and +50% maximum
  again: 0.5,            // ASSUMPTION: a released spirit finds this share of the monsters the first one did
  riteOdds: 4500,        // ESTIMATE from listings: possessed monsters per Rite of Passage, before the atlas bonus
  rites: true,           // count Rites of Passage
  beasts: 0.3,           // ASSUMPTION: share of possessed monsters in Forest maps that are Beasts
  rareValue: 0.025,      // ASSUMPTION: loot from one ordinary Rare monster, in divines (the atlas tab's 0.5 div a map)
  rareDrops: 6,          // ASSUMPTION: items a Rare monster drops
  mods: 3, rarityPull: 0.6, // the atlas tab's usual values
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
export const priceMap = (snap) => new Map([...snap.items.map((i) => [i.name, i]), ...(snap.rite ? [[RITE, { ...snap.rite, trades: snap.rite.listings }]] : [])]);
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

/**
 * What one spirit leads to, for an ordinary and a sacred one. A spirit possesses a monster; when that dies, it may be
 * released with half its empowerment, gathers more, and possesses again. Counts are per spirit you start with:
 * { empowerment, release, monsters, ordinary, sacred, loot, typeLoot }, where ordinary and sacred are idols,
 * and loot is in ordinary Rare monsters (typeLoot is what the chosen type adds on top).
 */
export function chains(o, { sap, biome, extraGain = 0 } = {}) {
  const gain = o.gain * (1 + NODES.viridi + NODES.viridiMagic * MAGIC_INFLUENCED + (sap === 'distilled' ? NODES.distilled : 0) + extraGain);
  const max = o.maximum * (1 + NODES.viridiMaximum), min = Math.min(max, o.spoils ? NODES.spoilsMinimum : 0);
  const settle = (e) => Math.min(max, Math.max(min, e));
  const perPoint = (o.spoils ? NODES.spoilsRelease : 0) + (biome === 'forest' ? NODES.forestRelease * o.beasts : 0);
  const chance = (base, e) => Math.min(1, base * (1 + (o.spoils ? NODES.spoils : 0) + (o.empowerment ? e / 100 : 0)));
  const pull = o.rarityPull / (1 + MONSTER_RARITY + o.mods); // the monster's own rarity pool; gear and map rarity multiply it
  const run = (startSacred) => {
    const sum = { empowerment: settle(gain), release: 0, monsters: 0, ordinary: 0, sacred: 0, loot: 0, typeLoot: 0 };
    const visit = (weight, e, sacred, depth) => {
      const n = sacred && sap === 'commingled' ? 2 : 1, plain = n - (sacred ? 1 : 0);
      sum.monsters += weight;
      sum.ordinary += weight * plain * chance(o.ordinary, e);
      if (sacred) sum.sacred += weight * chance(o.sacred, e);
      // Empowerment raises the item rarity of the possessed monster, on top of what each possession gives.
      const drops = 1 + n * NODES.possessedDrops / o.rareDrops;
      sum.loot += weight * (drops * (1 + (n * NODES.possessedRarity + NODES.draiocht + e / 100) * pull) - 1);
      sum.typeLoot += weight * plain * drops * NODES.unseenRiversRarity * pull;
      const release = Math.min(1, e * perPoint * (n === 2 ? 1 + NODES.commingledRelease : 1)), appear = Math.min(1, e / MANIFEST / n);
      if (!depth) sum.release = release * appear;
      const next = weight * release * appear;
      if (next < 1e-5 || depth + 1 >= GENERATIONS) return;
      const again = settle(e / 2 / n + gain * o.again);
      visit(next, again, sacred, depth + 1);
      if (n === 2) visit(next, again, false, depth + 1);
    };
    visit(1, settle(gain), startSacred, 0);
    return sum;
  };
  return { ordinary: run(false), sacred: run(true) };
}

/** The part of a setup that does not depend on empowerment: who turns up, and what one idol from them is worth. */
export function mixOf(data, prices, setup, o) {
  const share = shares(data, setup, o), side = (k) => (k === 'sacred' ? (s) => s.type === 'sacred' : (s) => s.type !== 'sacred');
  const of = (test) => data.spirits.reduce((a, s) => a + (test(s) ? share[s.id] : 0), 0);
  const sacredShare = of(side('sacred')), split = {}, unit = { ordinary: 0, sacred: 0 };
  // An idol chance of exactly 1 turns spiritValues into the value of one idol.
  for (const s of spiritValues(data, prices, { ...o, ordinary: 1, sacred: 1, spoils: false, boost: 1 })) {
    const k = s.type === 'sacred' ? 'sacred' : 'ordinary', all = k === 'sacred' ? sacredShare : 1 - sacredShare, part = all ? share[s.id] / all : 0;
    split[s.id] = { part, kind: k, rows: s.rows }; unit[k] += part * s.ev;
  }
  return { share, sacredShare, chosen: sacredShare < 1 ? of((s) => s.type === setup.type) / (1 - sacredShare) : 0, unit, split };
}

/** Divines from one spirit: { idols, rites, loot, total, monsters }. */
export function pay(mix, c, riteDiv, o) {
  const x = mix.sacredShare, sum = (k) => (1 - x) * c.ordinary[k] + x * c.sacred[k];
  const monsters = sum('monsters'), ordinary = sum('ordinary'), sacred = sum('sacred');
  const idols = ordinary * mix.unit.ordinary + sacred * mix.unit.sacred;
  const riteRate = o.rites && o.riteOdds > 0 ? monsters * (1 + (o.spoils ? NODES.spoils : 0)) / o.riteOdds : 0;
  const rites = riteRate * riteDiv, loot = (sum('loot') + mix.chosen * sum('typeLoot')) * o.rareValue;
  return { idols, rites, loot, total: idols + rites + loot, monsters, riteRate, ordinary, sacred };
}
export const riteDiv = (prices) => prices.get(RITE)?.div ?? 0;
// Grass Adept adds to the other increases to spirit chance, so it is worth less than its 100% suggests.
const countIn = (biome, o) => (biome === 'grass' ? 1 + (1 - o.flatShare) * NODES.grassSpirits / (1 + NODES.otherSpiritChance) : 1);

/** Expected divines per 100 spirits for one { type, biome, sap }. ev is everything; idols, rites and loot are its parts. */
export function evaluate(data, prices, setup, o, c = chains(o, setup)) {
  const mix = mixOf(data, prices, setup, o), one = pay(mix, c, riteDiv(prices), o), count = countIn(setup.biome, o), rows = [];
  for (const { part, kind, rows: idols } of Object.values(mix.split))
    for (const r of idols) { const k = one[kind] * part * count; rows.push({ ...r, rate: r.rate * k, ev: r.ev * k * 100 }); }
  rows.sort((a, b) => b.ev - a.ev);
  const k = 100 * count;
  return { ...setup, ev: one.total * k, idols: one.idols * k, rites: one.rites * k, loot: one.loot * k, monsters: one.monsters * count, riteRate: one.riteRate * count, chain: c, rows, share: mix.share, sacredShare: mix.sacredShare };
}

const SETUPS = Object.keys(TYPES).flatMap((type) => Object.keys(BIOMES).flatMap((biome) => Object.keys(SAPS).map((sap) => ({ type, biome, sap }))));
/** chains() only depends on the sap and on whether the map is a Forest, so six runs cover all 54 setups. */
const chainsFor = (o) => { const seen = {}; return (s) => (seen[s.sap + (s.biome === 'forest')] ??= chains(o, s)); };
export function evaluateAll(data, prices, o) {
  const c = chainsFor(o);
  return SETUPS.map((s) => evaluate(data, prices, s, o, c(s))).sort((a, b) => b.ev - a.ev);
}
/** Just the winner, without the per-idol rows. */
function bestSetup(mixes, prices, o) {
  const c = chainsFor(o), rite = riteDiv(prices);
  let best = null, ev = -1;
  SETUPS.forEach((s, i) => { const v = pay(mixes[i], c(s), rite, o).total * countIn(s.biome, o); if (v > ev) { ev = v; best = s; } });
  return best;
}
const mixesFor = (data, prices, o) => SETUPS.map((s) => mixOf(data, prices, s, o));

/**
 * Options of one choice (type, biome or sap) that the model cannot separate, the other two held at the winner's.
 * The gap is measured against idol income: Rites and ordinary loot come with any spirit and would hide a real difference.
 */
export function tied(all, key) {
  const win = all[0], others = ['type', 'biome', 'sap'].filter((k) => k !== key);
  return all.filter((c) => others.every((k) => c[k] === win[k]) && win.ev - c.ev < TIE * (win.idols || win.ev)).map((c) => c[key]);
}

/** Best setup with one choice fixed, e.g. bestWith(all, 'type', 'wild'). */
export const bestWith = (all, key, value) => all.find((c) => c[key] === value);

/** The idol that carries a setup's spirit type: its best earner from a spirit of that type. */
export const keyIdol = (data, setup) => setup.rows.find((r) => data.spirits.find((s) => s.id === r.spirit).type === setup.type)?.name;

/** Price at which `name` would have to trade for another spirit type to catch the winner. Null: it never does. */
export function breakEven(data, prices, o, name) {
  const at = (div) => {
    const p = new Map(prices); p.set(name, { ...p.get(name), name, div, trades: Infinity });
    return bestSetup(mixesFor(data, p, o), p, o).type;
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
    slot: best.ev / 100,                                                // everything from one extra spirit: what a "+1 spirit" tablet would add
  };
}

/** Winners under every combination of the readings nobody has confirmed. */
export function robustness(data, prices, o) {
  const tally = { type: {}, biome: {}, sap: {}, total: 0, cases: [] };
  const top = keyIdol(data, evaluateAll(data, prices, o)[0]);
  const halved = new Map(prices); if (top) halved.set(top, { ...prices.get(top), div: prices.get(top).div / 2 });
  for (const split of ['weights', 'equal']) for (const p of [prices, halved]) {
    const mixes = mixesFor(data, p, { ...o, split });
    for (const chance of [{ ordinary: 0.15, sacred: 1 }, { ordinary: 0.15, sacred: 0.15 }])
      for (const empowerment of [false, true]) for (const flatShare of [0, 1])
        // Three times the empowerment stands for players whose spirits reach the maximum without help.
        for (const gain of [o.gain / 2, o.gain, o.gain * 3]) for (const riteOdds of [o.riteOdds / 2, o.riteOdds * 5]) for (const beasts of [o.beasts / 3, Math.min(1, o.beasts * 2)]) {
          const x = { ...chance, split, empowerment, flatShare, gain, riteOdds, beasts }, w = bestSetup(mixes, p, { ...o, ...x });
          for (const k of ['type', 'biome', 'sap']) tally[k][w[k]] = (tally[k][w[k]] ?? 0) + 1;
          tally.total++;
          tally.cases.push({ ...x, halved: p === halved, ...w });
        }
  }
  return tally;
}

/** Priced idols that spirits do not drop right now, with the reason. New idols show up here until someone files them. */
export function leftOut(data, prices, o) {
  const drops = new Set(data.spirits.filter((s) => s.weight || o.primate).flatMap((s) => Object.keys(s.idols)));
  const off = new Set(data.spirits.filter((s) => !s.weight).flatMap((s) => Object.keys(s.idols)));
  return [...prices.values()].filter((p) => p.name !== RITE && !drops.has(p.name)).map((p) => ({
    ...p, why: off.has(p.name) ? 'Only from the Spirit of the Primate, switched off in patch 1.0.1' : data.leftOut[p.name] ?? 'Source not known yet',
  })).sort((a, b) => b.div - a.div);
}
