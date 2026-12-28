// Snapshot poe.ninja's PoE2 prices into site/data: prices.json (uniques), idol-prices.json and atlas-prices.json.
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://poe.ninja/poe2/api';
const TYPES = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories'];
const OUT = new URL('../site/data/prices.json', import.meta.url);
const IDOLS_OUT = new URL('../site/data/idol-prices.json', import.meta.url);
const ATLAS_OUT = new URL('../site/data/atlas-prices.json', import.meta.url);
/** Exchange categories the atlas tab needs, with the fewest items a healthy answer has. */
const ATLAS_TYPES = { Currency: 30, Essences: 50, Fragments: 10, LineageSupportGems: 30 };
const FEEDER_TABLET = 'Anoint in Blood', RITE = 'Rite of Passage';

async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'poe2-exile-optimizer' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      last = new Error(`${url} -> HTTP ${r.status}`);
    } catch (e) { last = e; }
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
  throw last;
}

const SLOTS = [
  [/amulet/i, 'amulet'], [/^ring$/i, 'ring'], [/belt/i, 'belt'], [/body armour/i, 'body'],
  [/boots/i, 'boots'], [/gloves/i, 'gloves'], [/helmet/i, 'helmet'],
  [/shield|buckler|targe|focus|quiver/i, 'offhand'],
];
const plain = (s = '') => s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2').replace(/\[([^\]]+)\]/g, '$1');

export function normalise(line, type) {
  const category = plain(line.category);
  const slot = type === 'UniqueWeapons' ? 'weapon' : SLOTS.find(([re]) => re.test(category))?.[1];
  const attrs = [];
  for (const { text } of line.requirementModifiers ?? []) {
    const t = plain(text);
    if (/^(str|strength)/i.test(t)) attrs.push('str');
    if (/^(dex|dexterity)/i.test(t)) attrs.push('dex');
    if (/^(int|intelligence)/i.test(t)) attrs.push('int');
  }
  return {
    id: line.detailsId, name: line.name, base: line.baseType, category, slot,
    attrs: [...new Set(attrs)], div: line.primaryValue, listings: line.listingCount,
    trend: line.sparkLine?.totalChange ?? null, icon: line.icon,
  };
}

/** The currency exchange keeps names apart from prices, and volume (in divines) replaces listings. */
export function normaliseExchange({ items, lines }) {
  const names = new Map(items.map((i) => [i.id, i.name]));
  return lines.filter((l) => names.has(l.id) && l.primaryValue > 0).map((l) => ({
    name: names.get(l.id), div: l.primaryValue,
    trades: Math.round((l.volumePrimaryValue ?? 0) / l.primaryValue * 10) / 10,
    trend: l.sparkline?.totalChange ?? null,
  }));
}

/** One price covers every version of the tablet, so also note whether the Feeder version is among those listed. */
export function normaliseTablet(line) {
  if (!line) return null;
  const mods = (line.explicitModifiers ?? []).map((m) => plain(m.text));
  return { name: line.name, div: line.primaryValue, listings: line.listingCount, feederListed: mods.length ? mods.some((t) => /Bloodbound Feeder/i.test(t)) : null };
}

/** Rite of Passage, a charm only possessed monsters drop. If its page fails, the same league's last price stays. */
export function riteFrom(page, old, league, now) {
  const l = page?.lines?.find((x) => x.name === RITE && !x.corrupted && x.primaryValue > 0);
  if (l) return { name: RITE, div: l.primaryValue, listings: l.listingCount, trend: l.sparkLine?.totalChange ?? null, fetchedAt: now };
  return old?.league === league ? old.rite ?? null : null;
}

/**
 * Each category stands alone: if one fails, its last good prices stay in place under their own date and the run says so,
 * so the unique and idol prices still get through.
 */
export function mergeAtlas(old, league, now, results) {
  const groups = {}, failed = [];
  for (const [type, r] of Object.entries(results)) {
    const items = r.page ? normaliseExchange(r.page) : [];
    if (items.length >= ATLAS_TYPES[type]) { groups[type] = { league, fetchedAt: now, items }; continue; }
    failed.push(`${type}: ${r.error ?? `only ${items.length} items`}`);
    if (old?.groups?.[type]) groups[type] = old.groups[type];
  }
  return { snap: { source: 'https://poe.ninja/poe2/economy', league, fetchedAt: now, groups }, failed };
}

async function main() {
  const { economyLeagues } = await getJson(`${API}/data/index-state`);
  const wanted = process.env.LEAGUE;
  // The first softcore league poe.ninja marks as indexed is the current challenge league.
  const league = economyLeagues.find((l) => (wanted ? l.name === wanted : l.indexed && !l.hardcore)) ?? economyLeagues[0];
  const q = `league=${encodeURIComponent(league.name)}&type=`;
  const atlasPages = Promise.all(Object.keys(ATLAS_TYPES).map(async (t) => {
    try { return [t, { page: await getJson(`${API}/economy/exchange/current/overview?${q}${t}`) }]; } catch (e) { return [t, { error: e.message }]; }
  }));
  const charmPage = getJson(`${API}/economy/stash/current/item/overview?${q}UniqueCharms`).catch(() => null);
  const [idolPage, tabletPage, ...pages] = await Promise.all([
    getJson(`${API}/economy/exchange/current/overview?${q}Idols`),
    ...['UniqueTablets', ...TYPES].map((t) => getJson(`${API}/economy/stash/current/item/overview?${q}${t}`)),
  ]);
  const items = pages.flatMap((p, i) => p.lines.filter((l) => !l.corrupted).map((l) => normalise(l, TYPES[i])));
  const unknown = items.filter((i) => !i.slot);
  if (unknown.length) throw new Error(`Unknown category: ${[...new Set(unknown.map((u) => u.category))].join(', ')}`);
  // A near-empty answer is an outage or a brand-new league; keep the last good snapshot.
  if (items.length < 100) throw new Error(`Only ${items.length} items for ${league.name}; keeping the old snapshot.`);
  const snap = {
    source: 'https://poe.ninja/poe2/economy', league: league.name, leagueUrl: league.url,
    fetchedAt: new Date().toISOString(), rates: pages[0].core.rates, items,
  };
  const idols = normaliseExchange(idolPage);
  if (idols.length < 20) throw new Error(`Only ${idols.length} idols for ${league.name}; keeping the old snapshot.`);
  const tablet = tabletPage.lines.find((l) => l.name === FEEDER_TABLET);
  const oldIdols = await readFile(IDOLS_OUT, 'utf8').then(JSON.parse, () => null);
  const rite = riteFrom(await charmPage, oldIdols, league.name, snap.fetchedAt);
  if (rite?.fetchedAt !== snap.fetchedAt) console.log(`::warning::${RITE} price not refreshed, ${rite ? 'keeping the committed one' : 'so it counts as zero'}.`);
  const idolSnap = {
    source: 'https://poe.ninja/poe2/economy', league: league.name, fetchedAt: snap.fetchedAt, items: idols,
    tablet: normaliseTablet(tablet), rite,
  };
  const old = await readFile(ATLAS_OUT, 'utf8').then(JSON.parse, () => null);
  const atlas = mergeAtlas(old, league.name, snap.fetchedAt, Object.fromEntries(await atlasPages));
  for (const f of atlas.failed) console.log(`::warning::Atlas prices not refreshed, keeping the committed ones. ${f}`);
  await Promise.all([writeFile(ATLAS_OUT, JSON.stringify(atlas.snap) + '\n'), writeFile(OUT, JSON.stringify(snap) + '\n'), writeFile(IDOLS_OUT, JSON.stringify(idolSnap) + '\n')]);
  console.log(`${league.name}: ${items.length} price lines, ${idols.length} idols, 1 div = ${snap.rates.exalted} ex`);
}
if (process.argv[1]?.endsWith('fetch-prices.mjs')) await main();
