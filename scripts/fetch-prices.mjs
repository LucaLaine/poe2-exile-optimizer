// Snapshot poe.ninja's PoE2 unique prices into site/data/prices.json.
import { writeFile } from 'node:fs/promises';

const API = 'https://poe.ninja/poe2/api';
const TYPES = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories'];
const OUT = new URL('../site/site/data/prices.json', import.meta.url);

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

async function main() {
  const { economyLeagues } = await getJson(`${API}/data/index-state`);
  const wanted = process.env.LEAGUE;
  // The first softcore league poe.ninja marks as indexed is the current challenge league.
  const league = economyLeagues.find((l) => (wanted ? l.name === wanted : l.indexed && !l.hardcore)) ?? economyLeagues[0];
  const pages = await Promise.all(TYPES.map((t) =>
    getJson(`${API}/economy/stash/current/item/overview?league=${encodeURIComponent(league.name)}&type=${t}`)));
  const items = pages.flatMap((p, i) => p.lines.filter((l) => !l.corrupted).map((l) => normalise(l, TYPES[i])));
  const unknown = items.filter((i) => !i.slot);
  if (unknown.length) throw new Error(`Unknown category: ${[...new Set(unknown.map((u) => u.category))].join(', ')}`);
  // A near-empty answer is an outage or a brand-new league; keep the last good snapshot.
  if (items.length < 100) throw new Error(`Only ${items.length} items for ${league.name}; keeping the old snapshot.`);
  const snap = {
    source: 'https://poe.ninja/poe2/economy', league: league.name, leagueUrl: league.url,
    fetchedAt: new Date().toISOString(), rates: pages[0].core.rates, items,
  };
  await writeFile(OUT, JSON.stringify(snap) + '\n');
  console.log(`${league.name}: ${items.length} price lines, 1 div = ${snap.rates.exalted} ex`);
}
if (process.argv[1]?.endsWith('fetch-prices.mjs')) await main();
