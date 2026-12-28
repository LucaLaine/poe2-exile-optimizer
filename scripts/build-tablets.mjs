// After a game patch: refresh the tablet mod pool in site/data/tablets.json from RePoE. Run with `npm run tablets`.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const SOURCE = 'https://repoe-fork.github.io/poe2/', OUT = new URL('../site/data/tablets.json', import.meta.url);
/** Trade stat ids are two rounds of MurmurHash2 over the game's stat names. Seeds as in Path of Building (Common.lua). */
export function murmur(bytes, seed) {
  const M = 0x5bd1e995, read = (i, n) => { let v = 0; for (let j = 0; j < n; j++) v |= bytes[i + j] << (8 * j); return v; };
  let len = bytes.length, h = (seed ^ len) >>> 0, i = 0;
  for (; len >= 4; i += 4, len -= 4) { let k = Math.imul(read(i, 4), M); k ^= k >>> 24; h = Math.imul(h, M) ^ Math.imul(k, M); }
  if (len) h = Math.imul(h ^ read(i, len), M);
  h ^= h >>> 13; h = Math.imul(h, M); h ^= h >>> 15;
  return h >>> 0;
}
export function tradeId(stat) {
  const h = murmur(new TextEncoder().encode(stat), 0xC58F1A7B);
  return `explicit.stat_${murmur([0, 8, 16, 24].map((s) => (h >>> s) & 255), 0x02312233)}`;
}
const plain = (t) => t.replace(/\[([^\]|]*\|)?([^\]]*)\]/g, '$2').replace(/\s+/g, ' ').trim();

export function pool(mods) {
  return Object.entries(mods).filter(([, m]) => m.domain === 'tablet' && ['prefix', 'suffix'].includes(m.generation_type) && m.spawn_weights[0]?.tag === 'default' && m.spawn_weights[0].weight > 0)
    .map(([id, m]) => ({ id, name: m.name, affix: m.generation_type, group: m.groups[0], stat: m.stats[0].id, min: m.stats[0].min, max: m.stats[0].max,
      text: plain(m.text).replace(/\(\d+-\d+\)/, '#').replace(/ contains (an|1) additional /, ' contains # additional ').replace(/ (has|have|by) 1 additional /, ' $1 # additional '), trade: tradeId(m.stats[0].id) }));
}
/** What an average random modifier brings on a Tier 16 waystone, as "more" multipliers. All modifiers weigh the same. */
export function mapModifier(mods) {
  const tags = ['map_key_highest', 'high_level_map', 'map', 'default'];
  const keys = { rarity: 'map_item_drop_rarity_+%_final_from_map', effect: 'map_monster_potency_+%_final_from_map', pack: 'map_pack_size_+%_final_from_map', monsterRarity: 'map_number_of_magic_and_rare_packs_+%_final_and_rare_monster_modifiers_chance_+%_final_from_map', waystones: 'map_map_item_drop_chance_+%_final_from_map' };
  let w = 0; const sum = Object.fromEntries(Object.keys(keys).map((k) => [k, 0]));
  for (const m of Object.values(mods)) {
    if (m.domain !== 'area' || !['prefix', 'suffix'].includes(m.generation_type)) continue;
    const weight = m.spawn_weights.find((s) => tags.includes(s.tag))?.weight ?? 0;
    if (!weight || !m.stats.some((s) => s.id === keys.waystones)) continue;
    w += weight; for (const k in keys) { const s = m.stats.find((x) => x.id === keys[k]); if (s) sum[k] += weight * (s.min + s.max) / 200; }
  }
  return { pool: w, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / w).toFixed(5)])) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const get = async (f) => { const r = await fetch(SOURCE + f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.json(); };
  const [mods, bases] = await Promise.all([get('mods.min.json'), get('base_items.min.json')]);
  const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{"mods":[]}'));
  const next = {
    checked: new Date().toISOString().slice(0, 10), source: 'RePoE export of the game files: tablet mods and bases, waystone mods. Trade ids are hashed from the stat names.',
    uses: 10, powerfulBossChance: 0.2,
    note: 'powerfulBossChance is EndgameMapConstants.PowerfulMapBossChance (2000 of 10000), read as the chance of a map having one.',
    bases: Object.values(bases).filter((b) => b.item_class === 'TowerAugmentation' && b.release_state === 'released').map((b) => ({ name: b.name, adds: plain(mods[b.implicits[0]].text).replace(/ ?\d+ uses? remaining/, '') })),
    mapModifier: mapModifier(mods), mods: pool(mods),
  };
  const was = new Map(old.mods.map((m) => [m.id, JSON.stringify(m)]));
  for (const m of next.mods) if (was.get(m.id) !== JSON.stringify(m)) console.log(`${was.has(m.id) ? 'changed' : 'new'}: ${m.text} (${m.min}-${m.max}) ${m.trade}`);
  for (const id of was.keys()) if (!next.mods.some((m) => m.id === id)) console.log(`gone: ${id}`);
  const { bases: b, mods: m, ...rest } = next, rows = (l) => `[\n${l.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`;
  await writeFile(OUT, `${JSON.stringify(rest, null, 1).slice(0, -2)},\n "bases": ${rows(b)},\n "mods": ${rows(m)}\n}\n`);
  console.log(`${next.mods.length} mods, ${next.bases.length} tablet types, average map modifier over ${next.mapModifier.pool}:`, next.mapModifier);
}
