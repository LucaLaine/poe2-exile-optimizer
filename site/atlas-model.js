// Pure model for the atlas tree tab: no DOM, no network. Shared by the page, the report and the tests.
// The core tree has 75 passives and 30 multi-choice wheels. With all 75 points spent, only the wheels are a decision.
import * as M from './model.js';
import * as S from './spirits-model.js';

export const MECHANICS = { exile: 'Rogue Exiles', spirit: 'Azmeri Spirits', shrine: 'Shrines', essence: 'Essences', box: 'Strongboxes', circle: 'Summoning Circles' };
export const BIOMES = S.BIOMES;
/** Which mechanic each biome's Adept passive makes 100% more likely. */
export const ADEPT = { desert: 'essence', water: 'shrine', grass: 'spirit', mountain: 'box', swamp: 'circle', forest: 'exile' };

// Atlas values: PoE2 1.0.1 game data. All of these passives are taken once the core tree is full.
export const NODES = {
  small: 3, chosen: 3, adept: 1, city: 1, cleansed: 1, corrupted: 1, // increased chance of a mechanic
  extraEssence: 0.15, essencePerMod: 0.1, corruptTwice: 0.37,
  mapMods: 6,                 // modifiers on a waystone that takes three tablets
  exilePairs: 0.1, openTwice: 0.15, doubleBoss: 0.1, encrusted: 0.1, shrineSpirit: 0.1, circleSpirit: 0.1,
  bossModifier: 0.25, cleansedModifier: 0.25, fracturing: 0.05,
  rareIncrease: 0.75, magicIncrease: 1.1, rareModifiers: 1.3, perfect: 0.3,
  mapRarity: 0.12,            // Matriarch's Power: the only general increased map rarity outside the wheels
  monsterRarity: 0.42,        // Patriarch's Power at six map modifiers, Eons of Escalation at three tablet types
  tabletPerTablet: 0.05, cartography: -0.25, tablets: 3,
};
export const DROPS_PER_EFFECTIVENESS = 0.5; // game text: every 2% effectiveness gives 1% more items
export const BOSS_SHARE = 0.1;              // ASSUMPTION: share of ordinary income from map bosses

/**
 * Inputs nobody has published. v is used for the picks, lo and hi are the ends of the range the stress test draws from.
 * Percentages are stored as fractions.
 */
export const ASSUMPTIONS = {
  income: { v: 0.5, lo: 0.15, hi: 2, group: 'maps', label: 'Loot per map without extra content (div)', hint: 'Everything ordinary monsters and the boss drop that you would sell.' },
  packs: { v: 40, lo: 25, hi: 60, group: 'maps', label: 'Monster packs per map' },
  rares: { v: 10, lo: 6, hi: 20, group: 'maps', label: 'Rare monsters per map' },
  rareShare: { v: 0.5, lo: 0.3, hi: 0.7, pct: 1, group: 'maps', label: 'Loot that comes from Rare monsters (%)' },
  magicShare: { v: 0.6, lo: 0.4, hi: 0.8, pct: 1, group: 'maps', label: 'Share of the remaining monster loot from Magic packs (%)' },
  packSize: { v: 0.3, lo: 0.1, hi: 0.8, pct: 1, group: 'maps', label: 'Increased pack size you already have (%)', hint: 'Bonuses of one kind add up, so each new one is worth less.' },
  effectiveness: { v: 0.2, lo: 0.05, hi: 0.8, pct: 1, group: 'maps', label: 'Increased effectiveness you already have (%)' },
  mapRarity: { v: 0.12, lo: 0.06, hi: 0.3, pct: 1, group: 'maps', label: 'Increased map rarity from your atlas (%)', hint: 'Matriarch’s Power gives 12. Do not add gear or Waystones: those multiply separately, so they are already in your loot per map.' },
  rarityPull: { v: 0.6, lo: 0.3, hi: 1, pct: 1, group: 'maps', label: 'Loot value that follows rarity (%)', hint: 'At 100, 1% more rarity means 1% more income.' },
  mods: { v: 3, lo: 2, hi: 4.5, group: 'maps', label: 'Modifiers per Rare monster' },
  extraRare: { v: 0.1, lo: 0.03, hi: 0.25, pct: 1, group: 'maps', label: 'Base chance of an additional Rare in a Rare pack (%)' },
  exileScale: { v: 1, lo: 0.33, hi: 2, group: 'mech', label: 'Exile value, times the Rogue Exiles tab', hint: 'Covers the unpublished chance that an exile wears a unique.' },
  exileCorrupt: { v: 0.8, lo: 0.5, hi: 1.1, pct: 1, group: 'mech', label: 'Value of corrupted exile gear (% of normal)' },
  rareDrops: { v: 6, lo: 3, hi: 12, group: 'maps', label: 'Items a Rare monster drops', hint: 'A possessed monster drops two more.' },
  spiritScale: { v: 1, lo: 0.3, hi: 2, group: 'mech', label: 'Idol income from spirits, times the Azmeri Spirits tab' },
  spiritGain: { v: 1, lo: 0.4, hi: 2.5, group: 'mech', label: 'Empowerment a spirit gathers, times the Azmeri Spirits tab', hint: 'Empowerment raises rarity and the chance that the spirit is released to possess again.' },
  riteScale: { v: 1, lo: 0.15, hi: 3, group: 'mech', label: 'Rites of Passage, times the Azmeri Spirits tab', hint: 'The drop chance is estimated from how many are for sale.' },
  shrinePacks: { v: 3, lo: 2, hi: 4, group: 'mech', label: 'Packs worshipping a shrine, before passives' },
  boxLoot: { v: 0.01, lo: 0.001, hi: 0.05, group: 'mech', label: 'Contents of one strongbox (div)', hint: 'An old 60-map test came to about 0.3 Exalted Orbs a box. The current tree improves boxes, by an unknown amount.' },
  boxPacks: { v: 4, lo: 2, hi: 6, group: 'mech', label: 'Packs guarding a strongbox, before passives' },
  boxCorrupt: { v: 1.4, lo: 1, hi: 2.5, group: 'mech', label: 'Contents of a Rare, corrupted, full-modifier box (times normal)' },
  circleBoss: { v: 0.05, lo: 0.015, hi: 0.3, group: 'mech', label: 'Loot from a summoning circle boss (div)', hint: 'No drop list is published. The default equals an ordinary map boss.' },
  corruptOdds: { v: 0.01, lo: 0.003, hi: 0.03, pct: 1, group: 'mech', label: 'Corrupting gives a corrupted essence (%)', hint: 'A community estimate with no sample size.' },
  exalted: { v: 5, lo: 2, hi: 15, group: 'drops', label: 'Exalted Orbs per map' },
  chaos: { v: 1, lo: 0.3, hi: 3, group: 'drops', label: 'Chaos Orbs per map' },
  regal: { v: 4, lo: 1, hi: 12, group: 'drops', label: 'Regal Orbs per map' },
  alchemy: { v: 3, lo: 1, hi: 10, group: 'drops', label: 'Orbs of Alchemy per map' },
  minor: { v: 8, lo: 3, hi: 20, group: 'drops', label: 'Transmutation and Augmentation Orbs per map, each' },
  greater: { v: 0.08, lo: 0.02, hi: 0.2, pct: 1, group: 'drops', label: 'Greater orbs for every 100 basic ones' },
  uncut: { v: 2, lo: 0.5, hi: 6, group: 'drops', label: 'Uncut gems per map' },
  uncutValue: { v: 0.03, lo: 0.01, hi: 0.1, group: 'drops', label: 'Average uncut gem (div)', hint: 'Level 20 gems sell for about 3.5 div, most others for almost nothing.' },
  lineage: { v: 0.01, lo: 0.002, hi: 0.03, group: 'drops', label: 'Lineage Supports per map from ordinary monsters' },
  lineageTop: { v: 0.5, lo: 0.1, hi: 1, pct: 1, group: 'drops', label: 'How far trades reflect drops for costly Lineage Supports (%)', hint: 'Expensive gems are resold more often than cheap ones.' },
  runes: { v: 1.5, lo: 0.5, hi: 5, group: 'drops', label: 'Runes per map' },
  runeValue: { v: 0.01, lo: 0.003, hi: 0.04, group: 'drops', label: 'Average rune (div)' },
  tablets: { v: 0.4, lo: 0.15, hi: 1, group: 'drops', label: 'Tablets per map' },
  tabletValue: { v: 0.03, lo: 0.008, hi: 0.15, group: 'drops', label: 'Average tablet (div)' },
  tabletShare: { v: 0.3, lo: 0.1, hi: 0.5, pct: 1, group: 'drops', label: 'Income that comes from tablet bonuses (%)' },
  chestShare: { v: 0.05, lo: 0.02, hi: 0.1, pct: 1, group: 'drops', label: 'Loot that comes from ordinary chests (%)' },
  chestCurrency: { v: 0.5, lo: 0.3, hi: 0.7, pct: 1, group: 'drops', label: 'Chest loot value that is currency (%)' },
  chestJewellery: { v: 0.1, lo: 0.03, hi: 0.3, pct: 1, group: 'drops', label: 'Chest loot value that is jewellery (%)' },
  cityMaps: { v: 15, lo: 10, hi: 30, group: 'city', label: 'Maps you run per city' },
  citadel: { v: 0.5, lo: 0.2, hi: 1, pct: 1, group: 'city', label: 'Cities where you get the Citadel bonus and kill its boss (%)' },
  mapModifier: { v: 0.08, lo: 0.02, hi: 0.3, group: 'city', label: 'Worth of one modifier added to a nearby map (div)' },
};
export const DEFAULTS = {
  ...Object.fromEntries(Object.entries(ASSUMPTIONS).map(([k, x]) => [k, x.v])),
  biome: 'mix', cityPct: 0.2, corruptedPct: 0.15, cleansedPct: 0.1,
  jackpots: true,        // false: count very rare drops by the chance to see one within HORIZON maps or exiles
  essenceCap: true,      // a lower tier never counts for more than the next tier up
};
export const HORIZON = 1000;

const opt = (id, name, text) => ({ id, name, text });
const six = (n) => Object.entries(MECHANICS).map(([id, name]) => opt(id, name, `${n}% increased chance`));
/**
 * kind: 'calc' priced here; 'exiles' / 'spirits' priced by that tab's model; 'only' one option adds loot, by its text alone;
 * 'open' affects loot but cannot be priced; 'free' behaviour only.
 */
export const WHEELS = [
  { id: 'chosen', name: 'The Chosen Path', group: 'Which content to favour', kind: 'calc', unit: 'map', options: six(300) },
  { id: 'influence', name: "Overlord's Influence", group: 'Which content to favour', kind: 'calc', unit: 'map with a Powerful Map Boss', options: [opt('box', 'Strongbox'), opt('shrine', 'Shrine'), opt('spirit', 'Azmeri Spirit')] },
  { id: 'domain', name: "Overlord's Domain", group: 'Which content to favour', kind: 'calc', unit: 'map with a Powerful Map Boss', options: [opt('essence', 'Essence'), opt('circle', 'Summoning Circle'), opt('exile', 'Rogue Exile')] },
  { id: 'cleansed', name: 'Gift of the Cleansed', group: 'Which content to favour', kind: 'calc', unit: 'Cleansed map', options: [opt('shrine', 'Shrines'), opt('circle', 'Summoning Stones'), opt('spirit', 'Azmeri Spirits')] },
  { id: 'corrupted', name: 'Heart of Corruption', group: 'Which content to favour', kind: 'calc', unit: 'Corrupted map', options: [opt('exile', 'Rogue Exiles'), opt('essence', 'Essences'), opt('box', 'Strongboxes')] },

  { id: 'journey', name: 'The Journey Ahead', group: 'Monsters', kind: 'calc', unit: 'map', options: [opt('pack', 'Pack Size', '10%'), opt('effect', 'Effectiveness', '25%'), opt('rarity', 'Rarity', '15%')] },
  { id: 'throngs', name: 'Evolving Throngs', group: 'Monsters', kind: 'calc', unit: 'map', options: [opt('adapt', 'Adaptation', '25% chance of another modifier'), opt('swarm', 'Swarm', '30% magic pack size')] },
  { id: 'nemesis', name: 'Nemesis Rising', group: 'Monsters', kind: 'calc', unit: 'map', options: [opt('effect', 'Effectiveness', '25%'), opt('mods', 'Monster Modifiers', '50%'), opt('extra', 'Additional Rare Monster', '75%'), opt('rarity', 'Rarity', '15%')] },

  { id: 'desert', name: 'Desert Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Desert map', options: [opt('alchemy', 'Alchemy', '20% of Regals become Alchemy'), opt('regal', 'Regal', '20% of Alchemy become Regals'), opt('effect', 'Effectiveness', '10%')] },
  { id: 'water', name: 'Water Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Water map', options: [opt('currency', 'Currency', '20% more in chests'), opt('jewellery', 'Jewellery', '20% more in chests'), opt('gold', 'Gold', '60%, cannot be sold')] },
  { id: 'grass', name: 'Grass Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Grass map', options: [opt('greater', 'Greater Currency', '12% of basic orbs'), opt('perfect', 'Perfect Currency', '6% of Greater orbs'), opt('effect', 'Effectiveness', '20%')] },
  { id: 'mountain', name: 'Mountain Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Mountain map', options: [opt('tablets', 'Tablets', '60%'), opt('runes', 'Runes', '60%'), opt('rarity', 'Rarity', '8%')] },
  { id: 'swamp', name: 'Swamp Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Swamp map', options: [opt('exalted', 'Exalted', '30% of Chaos become Exalted'), opt('chaos', 'Chaos', '15% of Exalted become Chaos'), opt('pack', 'Pack Size', '8%')] },
  { id: 'forest', name: 'Forest Mastery', group: 'Biome masteries', kind: 'calc', unit: 'Forest map', options: [opt('uncut', 'Uncut Gems', '60%'), opt('lineage', 'Lineage Gems', '60%'), opt('rares', 'Rare Monsters', '18%')] },

  { id: 'ezomyte', name: 'History of the Ezomytes', group: 'Cities', kind: 'calc', unit: 'Ezomyte City map', options: [opt('grass', 'Eastern Phaaryl', 'also Grass'), opt('swamp', 'Northern Ezomyr', 'also Swamp')] },
  { id: 'faridun', name: 'History of the Faridun', group: 'Cities', kind: 'calc', unit: 'Faridun City map', options: [opt('desert', 'Vastiri Woes', 'also Desert'), opt('mountain', 'Mutewind Alliance', 'also Mountain')] },
  { id: 'vaal', name: 'History of the Vaal', group: 'Cities', kind: 'calc', unit: 'Vaal City map', options: [opt('forest', 'Reign of the First Queen', 'also Forest'), opt('water', 'Grand Waterways', 'also Water')] },
  { id: 'precursors', name: 'History of the Precursors', group: 'Cities', kind: 'calc', unit: 'City map', options: [opt('cartography', 'Cartography', 'a fourth tablet, all 25% weaker'), opt('citadels', 'Citadels', 'five Powerful Map Bosses empower the Citadel boss'), opt('outskirts', 'Outskirts', 'the Citadel boss adds modifiers to maps nearby')] },

  { id: 'duels', name: 'Legendary Duels', group: 'Rogue Exiles', kind: 'exiles', key: 'gear', unit: 'exile', options: [opt('weapons', 'Renowned Weapons'), opt('armour', 'Renowned Armours'), opt('jewellery', 'Renowned Jewelry')] },
  { id: 'equipped', name: 'Well-equipped Opponents', group: 'Rogue Exiles', kind: 'exiles', key: 'attr', unit: 'exile', options: [opt('str', 'Strength'), opt('dex', 'Dexterity'), opt('int', 'Intelligence')] },

  { id: 'rivers', name: 'Unseen Rivers', group: 'Azmeri Spirits', kind: 'spirits', key: 'type', unit: 'spirit', options: [opt('primal', 'Primal'), opt('wild', 'Wild'), opt('vivid', 'Vivid')] },
  { id: 'sap', name: 'Sacred Sap', group: 'Azmeri Spirits', kind: 'spirits', key: 'sap', unit: 'spirit', options: [opt('purified', 'Purified', '25% more often Sacred'), opt('commingled', 'Commingled', 'a second spirit joins'), opt('distilled', 'Distilled', '50% empowerment')] },
  { id: 'wind', name: 'On the Wind', group: 'Azmeri Spirits', kind: 'free', options: [opt('speed', 'Speed'), opt('stability', 'Stability'), opt('trapped', 'Trapped')] },

  { id: 'dowsing', name: 'Essence Dowsing', group: 'Essences', kind: 'calc', unit: 'essence', options: ['Body', 'Mind', 'Enhancement', 'Abrasion', 'Flames', 'Ice', 'Electricity', 'Ruin'].map((n) => opt(n.toLowerCase(), n)) },
  { id: 'patterns', name: 'Crystalline Patterns', group: 'Essences', kind: 'calc', unit: 'essence', options: ['Battle', 'Sorcery', 'Alacrity', 'Infinite', 'Seeking', 'Opulence', 'Command'].map((n) => opt(n.toLowerCase(), n)) },
  { id: 'lattices', name: 'Corrupted Lattices', group: 'Essences', kind: 'calc', unit: 'essence monster you corrupt', options: [opt('stable', 'Stable Prison', 'never releases at once'), opt('duplicate', 'Duplication', '25% chance of a second monster'), opt('deep', 'Deepened Corruption', 'one more corruption'), opt('ruptured', 'Ruptured Flesh', 'kills instead of releasing')] },

  { id: 'blessing', name: 'Divined Blessing', group: 'Shrines', kind: 'only', pick: 'seeking', options: [opt('seeking', 'Seeking Shrine'), opt('enlightening', 'Enlightening Shrine'), opt('gloom', 'Gloom Shrine')] },
  { id: 'showdown', name: 'Fabled Showdown', group: 'Shrines', kind: 'only', pick: 'villain', options: [opt('hero', 'Favour the Hero'), opt('villain', 'Favour the Villain')] },
  { id: 'blood', name: 'Blood on the Stones', group: 'Summoning Circles', kind: 'open', pick: 'bosses', options: [opt('bosses', 'Bosses'), opt('guardians', 'Guardians')] },
  { id: 'creed', name: "Craftsman's Creed", group: 'Strongboxes', kind: 'open', pick: null, options: [opt('str', 'Strength of Arm'), opt('dex', 'Skill of Hand'), opt('int', 'Sharpness of Mind'), opt('none', 'Starkness of Heart')] },
];
export const CITIES = { ezomyte: ['grass', 'swamp'], faridun: ['desert', 'mountain'], vaal: ['forest', 'water'] };

/** Average value per tag of the essence pool. Weights are the game's; a tag is one wheel option. */
export function essencePool(data, price, { cap = true, perfect = NODES.perfect } = {}) {
  const by = new Map(data.essences.map((e) => [e.name, e]));
  const worth = (e) => { const p = price(e.name); return cap && e.upgrade ? Math.min(p, worth(by.get(e.upgrade))) : p; };
  const tags = {};
  for (const e of data.essences) {
    const t = (tags[e.option] ??= { w: 0, v: 0 }), w = e.weight * (e.perfect ? 1 + perfect : 1);
    t.w += w; t.v += w * worth(e);
  }
  return tags;
}
/** Average essence with one option favoured on each wheel (+150% weight each). */
export function essenceAverage(tags, a, b, noise = {}) {
  let w = 0, v = 0;
  for (const k in tags) { const m = k === a || k === b ? 2.5 : 1; w += tags[k].w * m; v += tags[k].v * m * (noise[k] ?? 1); }
  return w ? v / w : 0;
}
const DOWSING = WHEELS.find((w) => w.id === 'dowsing').options.map((o) => o.id);
const PATTERNS = WHEELS.find((w) => w.id === 'patterns').options.map((o) => o.id);

/** Expected value of one ordinary-monster Lineage Support. Trades stand in for drop shares. */
export function lineageValue(data, get, a) {
  const g = data.globalLineage.map((n) => get(n)).filter((p) => p?.trades >= 5).map((p) => ({ div: p.div, w: p.trades * (p.div > 10 ? a.lineageTop : 1) }));
  const t = g.reduce((s, x) => s + x.w, 0);
  return t ? g.reduce((s, x) => { const n = a.lineage * x.w / t * HORIZON; return s + x.w / t * x.div * (a.jackpots ? 1 : 1 - Math.exp(-n)); }, 0) : 0;
}

/** Everything that does not change between stress-test draws. exileIn / spiritIn carry the other tabs' own data and settings. */
export function prepare(data, prices, exileIn, spiritIn, o) {
  const get = (n) => prices.get(n);
  const exiles = M.evaluateAll(exileIn.items, exileIn.exc, exileIn.opts), exile = M.best(exiles, exileIn.metric ?? 'ev');
  // The number of spirits is handled here, so the spirit model must not add Grass Adept's extra spirits again.
  const so = { ...spiritIn.opts, flatShare: 1 }, biomes = Object.keys(BIOMES);
  // Same ranking as the spirits tab, narrowed to the chosen biome if there is one.
  const ranked = S.evaluateAll(spiritIn.data, spiritIn.prices, spiritIn.opts).filter((c) => o.biome === 'mix' || c.biome === o.biome), top = ranked[0];
  const spiritEv = (x) => Object.fromEntries(biomes.map((biome) => [biome, S.evaluate(spiritIn.data, spiritIn.prices, { type: top.type, sap: top.sap, biome, ...x }, so).ev / 100]));
  // For the stress test: who turns up per biome, kept apart from what empowerment does with them.
  const spiritMix = (x) => Object.fromEntries(biomes.map((biome) => [biome, S.mixOf(spiritIn.data, spiritIn.prices, { type: top.type, biome, sap: top.sap, ...x }, so)]));
  const cleansedSpirit = { extraSacred: 1, extraGain: 0.5 }; // Gift of the Cleansed
  const pools = {};
  for (const cap of [true, false]) for (const desert of [false, true]) pools[`${cap}${desert}`] = essencePool(data, (n) => get(n)?.div ?? 0, { cap, perfect: NODES.perfect * (desert ? 2 : 1) });
  return { data, get, pools, exiles, exile, spirit: { ranked, top, opts: so, rite: S.riteDiv(spiritIn.prices), ev: spiritEv({}), cleansed: spiritEv(cleansedSpirit), mix: spiritMix({}), cleansedMix: spiritMix(cleansedSpirit), extraGain: cleansedSpirit.extraGain }, exileIn, spiritIn };
}

/** The gain of every option on every priced wheel, in divines per unit, for one set of inputs. */
export function gains(ctx, a, noise = {}) {
  const { data } = ctx, p = (n) => (ctx.get(n)?.div ?? 0) * (noise[n] ?? 1), out = {};
  const mean = (l) => l.reduce((s, x) => s + x, 0) / l.length;
  const argmax = (g) => Object.keys(g).reduce((x, y) => (g[y] > g[x] ? y : x));
  const D = a.income, rest = Math.max(0, 1 - BOSS_SHARE - a.rareShare), packLoot = D * rest, rareLoot = D * a.rareShare, magicLoot = packLoot * a.magicShare;
  const pack = packLoot / a.packs, rare = rareLoot / a.rares;

  // Monster bonuses: increases of one kind add up, so a new one is divided by what is already there.
  // Rarity has three pools that multiply with each other: the player's gear, the map (atlas, tablets, waystones) and the monster.
  const more = {
    pack: (x) => x / (1 + a.packSize), rarity: (x) => x / (1 + a.mapRarity) * a.rarityPull,
    effect: (x) => DROPS_PER_EFFECTIVENESS * x / (1 + DROPS_PER_EFFECTIVENESS * a.effectiveness),
    mods: (x) => a.mods * x / (1 + NODES.rareModifiers) / (1 + NODES.monsterRarity + a.mods) * a.rarityPull, // each modifier: +100% rarity
    extraRare: (x) => a.extraRare * x / (1 + a.extraRare),
    rarePacks: (x) => x / (1 + NODES.rareIncrease),
  };
  out.journey = { pack: more.pack(0.1) * packLoot, effect: more.effect(0.25) * D, rarity: more.rarity(0.15) * D };
  out.throngs = { adapt: 0.25 / (2 + NODES.monsterRarity) * a.rarityPull * magicLoot, swarm: more.pack(0.3) * magicLoot };
  out.nemesis = { effect: more.effect(0.25) * rareLoot, mods: more.mods(0.5) * rareLoot, extra: more.extraRare(0.75) * rareLoot, rarity: 0.15 / (1 + NODES.monsterRarity + a.mods) * a.rarityPull * rareLoot };

  // Essences: both wheels change the same pool, so they are solved together.
  const pool = ctx.pools[`${a.essenceCap}false`], ess = { ev: -1 }, all = { w: 0, v: 0 };
  for (const k in pool) { all.w += pool[k].w; all.v += pool[k].v * (noise[k] ?? 1); }
  for (const x of DOWSING) for (const y of PATTERNS) {
    const ev = (all.v + 1.5 * (pool[x].v * (noise[x] ?? 1) + pool[y].v * (noise[y] ?? 1))) / (all.w + 1.5 * (pool[x].w + pool[y].w));
    if (ev > ess.ev) Object.assign(ess, { ev, x, y });
  }
  const essNone = essenceAverage(pool, null, null, noise);
  out.dowsing = Object.fromEntries(DOWSING.map((x) => [x, essenceAverage(pool, x, ess.y, noise) - essNone]));
  out.patterns = Object.fromEntries(PATTERNS.map((y) => [y, essenceAverage(pool, ess.x, y, noise) - essNone]));
  const essDesert = essenceAverage(ctx.pools[`${a.essenceCap}true`], ess.x, ess.y, noise);
  const perMonster = 1 + NODES.extraEssence + NODES.essencePerMod * NODES.mapMods;
  const corrupted = mean(data.corruptedEssences.map(p)), perRoll = a.corruptOdds * corrupted + 0.25 * ess.ev; // 25%: adds a random essence
  const corruption = { rolls: 1 + NODES.corruptTwice, perRoll, orb: p('Vaal Orb') };
  out.lattices = { stable: 0.35 / 0.65 * corruption.rolls * perRoll, duplicate: 0.25 * (perMonster * ess.ev + rare), deep: perRoll, ruptured: 0 };

  // One encounter with each mechanic. Everything but its own drops is monster loot, so it scales with income per map.
  const exile = (a.jackpots ? ctx.exile.ev : ctx.exile.steadyEv) * a.exileScale * (1 + NODES.exilePairs);
  const sp = ctx.spirit, so = { ...sp.opts, gain: sp.opts.gain * a.spiritGain, rareValue: rare, rareDrops: a.rareDrops, mods: a.mods, rarityPull: a.rarityPull }, spirits = {};
  /** One spirit: idols and Rites are its own drops, the rest is extra loot from the monsters it possesses. */
  const spirit = (b, clean) => (spirits[`${b}|${clean}`] ??= b ? oneSpirit(b, clean) : meanOf(Object.keys(BIOMES).map((x) => spirit(x, clean))));
  const meanOf = (l) => Object.fromEntries(['own', 'monsters', 'possessed', 'rites'].map((k) => [k, mean(l.map((x) => x[k]))]));
  const oneSpirit = (biome, clean) => {
    const c = (spirits[`c${biome === 'forest'}|${clean}`] ??= S.chains(so, { sap: sp.top.sap, biome, extraGain: clean ? sp.extraGain : 0 }));
    const r = S.pay((clean ? sp.cleansedMix : sp.mix)[biome], c, sp.rite, so), n = r.riteRate * a.riteScale * HORIZON;
    const rites = r.rites * a.riteScale * (a.jackpots ? 1 : 1 - Math.exp(-n));
    return { own: r.idols * a.spiritScale + rites, monsters: r.loot, possessed: r.monsters, rites };
  };
  const fracturing = (NODES.bossModifier + NODES.cleansedModifier) * NODES.fracturing * p('Fracturing Orb');
  /** { own, monsters } for one encounter. b: biome or null; pick: the cleansed or corrupted option in force. */
  const encounter = (m, b = null, state = '', pick = '') => {
    const on = pick === m;
    switch (m) {
      case 'exile': return { own: exile * (on && state === 'corrupted' ? a.exileCorrupt : 1), monsters: 0 };
      case 'spirit': return spirit(b, on && state === 'cleansed');
      case 'shrine': return { own: NODES.shrineSpirit * spirit(b, false).own, monsters: (a.shrinePacks + 1 + (b === 'water' ? 1 : 0)) * pack + rare + NODES.shrineSpirit * spirit(b, false).monsters };
      case 'essence': return { own: (perMonster + (on && state === 'corrupted' ? 1 : 0)) * (b === 'desert' ? essDesert : ess.ev), monsters: rare };
      case 'box': return { own: a.boxLoot * (1 + NODES.openTwice) * (on && state === 'corrupted' ? a.boxCorrupt : 1), monsters: (a.boxPacks + 1) * pack + 0.4 * rare }; // 20% Secured, about two Rare packs
      case 'circle': return { own: NODES.encrusted * 3 * ess.ev + (b === 'grass' ? NODES.circleSpirit * spirit(b, false).own : 0) +
        (on && state === 'cleansed' ? fracturing * (1 + NODES.doubleBoss) : 0), monsters: a.circleBoss * (1 + NODES.doubleBoss) + (b === 'grass' ? NODES.circleSpirit * spirit(b, false).monsters : 0) };
    }
  };
  const total = (e) => e.own + e.monsters, seen = {};
  const worth = (m, b, state = '', pick = '') => (seen[`${m}|${b}|${pick === m ? state : ''}`] ??= total(encounter(m, b, state, pick)));
  /** Encounters per map. Chances add up and stop at 100%: only "Surpassing" ones can go past it. */
  const rate = (m, chosen, b, city, state, pick) => Math.min(1, data.baseChance[m] * (1 + NODES.small + (chosen === m ? NODES.chosen : 0) + (ADEPT[b] === m ? NODES.adept : 0) +
    (city && (m === 'exile' || m === 'circle') ? NODES.city : 0) + (state && pick === m ? 1 : 0)));
  const content = (chosen, b, city = false) => Object.keys(MECHANICS).reduce((s, m) => s + rate(m, chosen, b, city) * worth(m, b), 0);

  // Biome masteries, then what a whole second biome brings a city.
  const orbs = { 'Exalted Orb': a.exalted, 'Chaos Orb': a.chaos, 'Regal Orb': a.regal, 'Orb of Transmutation': a.minor, 'Orb of Augmentation': a.minor };
  const step = (from, to, k) => Object.entries(orbs).reduce((s, [n, count]) => s + (p(to + n) && p(from + n) ? count * k * Math.max(0, p(to + n) - p(from + n)) : 0), 0);
  const lineage = lineageValue(data, (n) => { const x = ctx.get(n); return x && { ...x, div: p(n) }; }, a);
  out.desert = { alchemy: 0.2 * a.regal * (p('Orb of Alchemy') - p('Regal Orb')), regal: 0.2 * a.alchemy * (p('Regal Orb') - p('Orb of Alchemy')), effect: more.effect(0.1) * D };
  out.water = { currency: 0.2 * a.chestShare * D * a.chestCurrency, jewellery: 0.2 * a.chestShare * D * a.chestJewellery, gold: 0 };
  out.grass = { greater: 0.12 * step('', 'Greater ', 1), perfect: 0.06 * step('Greater ', 'Perfect ', a.greater), effect: more.effect(0.2) * D };
  out.mountain = { tablets: 0.6 * a.tablets * a.tabletValue, runes: 0.6 * a.runes * a.runeValue, rarity: more.rarity(0.08) * D };
  out.swamp = { exalted: 0.3 * a.chaos * (p('Exalted Orb') - p('Chaos Orb')), chaos: 0.15 * a.exalted * (p('Chaos Orb') - p('Exalted Orb')), pack: more.pack(0.08) * packLoot };
  out.forest = { uncut: 0.6 * a.uncut * a.uncutValue, lineage: 0.6 * a.lineage * lineage, rares: 0.18 / (1 + NODES.rareIncrease + 0.3) * rareLoot };
  const adept = {
    desert: more.mods(0.2) * rareLoot + more.extraRare(0.15) * rareLoot,
    water: 0.2 / (1 + NODES.magicIncrease) * magicLoot + 0.25 / (2 + NODES.monsterRarity) * a.rarityPull * magicLoot,
    grass: more.pack(0.06) * packLoot,
    mountain: 0.2 * a.chestShare * D,
    swamp: 0.15 * Math.max(0, BOSS_SHARE * D - rare),
    forest: more.rarePacks(0.3) * rareLoot + 0.1 * (2 * exile + 5 * rare),
  };

  // The Chosen Path with the best cleansed, corrupted and city picks for each of its options.
  const biomes = a.biome === 'mix' ? Object.keys(BIOMES) : [a.biome], ordinary = Math.max(0, 1 - a.corruptedPct - a.cleansedPct);
  const solve = (chosen) => {
    // An option only touches its own mechanic, so the others cancel out.
    const state = (name, options) => Object.fromEntries(options.map((o) => [o, mean(biomes.map((b) => rate(o, chosen, b, false, name, o) * worth(o, b, name, o) - rate(o, chosen, b) * worth(o, b)))]));
    const cleansed = state('cleansed', ['shrine', 'circle', 'spirit']), corrupted = state('corrupted', ['exile', 'essence', 'box']), cities = {};
    const plain = content(chosen, null, true);
    let city = 0;
    for (const [id, options] of Object.entries(CITIES)) {
      cities[id] = Object.fromEntries(options.map((b) => [b, content(chosen, b, true) - plain + adept[b] + Math.max(...Object.values(out[b]))]));
      city += (plain + Math.max(...Object.values(cities[id]))) / 3;
    }
    const land = mean(biomes.map((b) => content(chosen, b))) + a.corruptedPct * corrupted[argmax(corrupted)] + a.cleansedPct * cleansed[argmax(cleansed)];
    return { total: (1 - a.cityPct) * land + a.cityPct * city, cleansed, corrupted, cities };
  };
  const base = solve(null).total, solved = Object.fromEntries(Object.keys(MECHANICS).map((m) => [m, solve(m)]));
  out.chosen = Object.fromEntries(Object.entries(solved).map(([m, s]) => [m, s.total - base]));
  const best = argmax(out.chosen);
  out.cleansed = solved[best].cleansed; out.corrupted = solved[best].corrupted; Object.assign(out, solved[best].cities);
  const one = (m) => mean(biomes.map((b) => total(encounter(m, b))));
  out.influence = { box: one('box'), shrine: one('shrine'), spirit: one('spirit') };
  out.domain = { essence: one('essence'), circle: one('circle'), exile: one('exile') };

  // Precursor energy. Citadel lineage supports are not counted: nobody lists which ones drop.
  const tabletPower = (n, less = 0) => n * (1 + NODES.tabletPerTablet * n + less);
  const fourth = tabletPower(NODES.tablets + 1, NODES.cartography) / tabletPower(NODES.tablets) - 1;
  out.precursors = {
    cartography: fourth * a.tabletShare * D - a.tabletValue / 10,
    citadels: a.citadel * mean(data.fragments.map(p)) / a.cityMaps,
    outskirts: a.citadel * 0.5 * a.mapModifier,
  };
  out.info = { ess, essNone, perMonster, corruption, corrupted, fourth, lineage, fracturing, spirit: spirit(null, false), spiritCleansed: spirit(null, true), encounters: Object.fromEntries(Object.keys(MECHANICS).map((m) => [m, {
    ...['own', 'monsters'].reduce((r, k) => ({ ...r, [k]: mean(biomes.map((b) => encounter(m, b)[k])) }), {}), rate: mean(biomes.map((b) => rate(m, null, b))), rateChosen: mean(biomes.map((b) => rate(m, m, b))) }])) };
  return out;
}

const CALC = WHEELS.filter((w) => w.kind === 'calc').map((w) => w.id);
const top = (g) => Object.keys(g).reduce((x, y) => (g[y] > g[x] ? y : x));

/** How often each option wins when every unpublished input and price moves at once (seeded, so repeatable). */
export function stress(ctx, a, draws = 400, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const names = ['Exalted Orb', 'Chaos Orb', 'Regal Orb', 'Orb of Alchemy', 'Fracturing Orb', 'Vaal Orb', 'Greater Exalted Orb', 'Perfect Exalted Orb', 'Greater Chaos Orb', 'Perfect Chaos Orb', "Dialla's Desire",
    ...ctx.data.corruptedEssences, ...ctx.data.fragments, ...DOWSING, ...PATTERNS];
  const tally = Object.fromEntries(CALC.map((id) => [id, {}]));
  for (let i = 0; i < draws; i++) {
    const x = { ...a, essenceCap: rnd() < 0.5 };
    for (const [k, r] of Object.entries(ASSUMPTIONS)) {
      // The range moves with the user's own value, so an edited input is not dragged back to the default.
      const f = a[k] / r.v || 0; x[k] = f * r.lo * (r.hi / r.lo) ** rnd();
      if (r.pct && r.hi <= 1) x[k] = Math.min(1, x[k]);
    }
    if (x.rareShare > 1 - BOSS_SHARE) x.rareShare = 1 - BOSS_SHARE;
    const noise = Object.fromEntries(names.map((n) => [n, 1.5 ** (2 * rnd() - 1)])); // prices up to 1.5x either way
    const g = gains(ctx, x, noise);
    for (const id of CALC) { const w = top(g[id]); tally[id][w] = (tally[id][w] ?? 0) + 1 / draws; }
  }
  return tally;
}

/** Inputs that change a wheel's pick on their own within their range, with the value where it happens. */
export function flips(ctx, a, ids = CALC) {
  const now = gains(ctx, a), out = Object.fromEntries(ids.map((id) => [id, []]));
  for (const [k, r] of Object.entries(ASSUMPTIONS)) for (const end of [r.lo, r.hi]) {
    if (end === a[k]) continue;
    const at = (v) => gains(ctx, { ...a, [k]: v }), far = at(end);
    for (const id of ids) {
      const pick = top(now[id]);
      if (top(far[id]) === pick) continue;
      let near = a[k], away = end;
      for (let i = 0; i < 14; i++) { const m = (near + away) / 2; if (top(at(m)[id]) === pick) near = m; else away = m; }
      out[id].push({ key: k, at: away, above: end > a[k], to: top(at(away)[id]) });
    }
  }
  return out;
}

export const FIRM = 0.9, LIKELY = 0.65, TIE = 0.03;
function settle(w, pick, gain, share, near, rivals = []) {
  const won = share[pick] ?? 0, ties = [...near, ...rivals].sort((x, y) => (share[y] ?? 0) - (share[x] ?? 0));
  return { ...w, pick, gain, share, ties, status: ties.length || won < LIKELY ? 'toss' : won < FIRM ? 'likely' : 'firm' };
}
/** Every wheel with its pick, the runner-up options worth naming, and how firm it is. */
export function recommend(ctx, a, draws = 400) {
  const g = gains(ctx, a), tally = stress(ctx, a, draws);
  const er = M.robustness(ctx.exileIn.items, ctx.exileIn.exc, ctx.exileIn.opts), sr = S.robustness(ctx.spiritIn.data, ctx.spiritIn.prices, ctx.spiritIn.opts);
  const metric = ctx.exileIn.metric ?? 'ev';
  const list = WHEELS.map((w) => {
    if (w.kind === 'free' || w.kind === 'open' || w.kind === 'only') return { ...w, pick: w.pick ?? null, status: w.kind, share: null, gain: null, ties: [] };
    let gain, share;
    if (w.kind === 'calc') { gain = g[w.id]; share = tally[w.id]; }
    if (w.kind === 'exiles') {
      // The other wheel stays on the winner, and only the attribute wheel can tie: the same rules as the exiles tab.
      const other = w.key === 'gear' ? 'attr' : 'gear', win = ctx.exile;
      gain = Object.fromEntries(w.options.map((o) => [o.id, ctx.exiles.find((c) => c[w.key] === o.id && c[other] === win[other])[metric]]));
      share = Object.fromEntries(Object.entries(er[w.key]).map(([k, n]) => [k, n / er.total]));
      return settle(w, win[w.key], gain, share, w.key === 'attr' ? w.options.map((o) => o.id).filter((o) => o !== win.attr && gain[win.attr] / gain[o] - 1 < 0.02) : []);
    }
    if (w.kind === 'spirits') {
      const { ranked, top: win } = ctx.spirit;
      gain = Object.fromEntries(w.options.map((o) => [o.id, ranked.find((c) => c.biome === win.biome && ['type', 'sap'].every((k) => c[k] === (k === w.key ? o.id : win[k]))).ev / 100]));
      share = Object.fromEntries(Object.entries(sr[w.key]).map(([k, n]) => [k, n / sr.total]));
      return settle(w, win[w.key], gain, share, S.tied(ranked, w.key).filter((o) => o !== win[w.key]));
    }
    const pick = top(gain), won = share[pick] ?? 0;
    const near = w.options.map((o) => o.id).filter((o) => o !== pick && gain[pick] > 0 && gain[o] / gain[pick] > 1 - TIE);
    // Not a tie on the usual values, but one the stress test cannot settle either.
    const rivals = won < LIKELY ? w.options.map((o) => o.id).filter((o) => o !== pick && !near.includes(o) && (share[o] ?? 0) >= 0.2) : [];
    return settle(w, pick, gain, share, near, rivals);
  });
  return { list, info: g.info, gains: g };
}

/** All exchange categories in one map: name -> { div, trades }. */
export const priceMap = (snap) => new Map(Object.values(snap.groups).flatMap((g) => g.items).map((i) => [i.name, i]));

const ORBS = ['Exalted Orb', 'Chaos Orb', 'Regal Orb', 'Orb of Transmutation', 'Orb of Augmentation'];
/** Names the model relies on that have no price, for example after a rename. They would silently count as zero. */
export const missingPrices = (data, prices) => [...ORBS.flatMap((o) => [o, `Greater ${o}`, `Perfect ${o}`]), 'Orb of Alchemy', 'Vaal Orb', 'Fracturing Orb', ...data.corruptedEssences, ...data.fragments, "Dialla's Desire"].filter((n) => !(prices.get(n)?.div > 0));
