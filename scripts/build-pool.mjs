// Which uniques can drop at random (and so can be worn by a Rogue Exile)?
// Source: ExileDB's Orb of Chance page, read from the game files + Path of Building
// drop notes. Run by hand after a patch: `npm run pool`.
import { writeFile } from 'node:fs/promises';

const URL_ = 'https://exiledb.com/md/tools/chance';
const res = await fetch(URL_, { headers: { 'user-agent': 'poe2-exile-optimizer' } });
if (!res.ok) throw new Error(`${URL_} -> HTTP ${res.status}`);
const md = await res.text();

const items = {};
let section = '';
for (const line of md.split('\n')) {
  if (line.startsWith('## ')) { section = line.slice(3).trim(); continue; }
  const base = line.match(/^- \[([^\]]+)\]\(https:\/\/exiledb\.com\/bases\//);
  if (!base) continue;
  for (const m of line.matchAll(/\[([^\]]+)\]\(https:\/\/exiledb\.com\/uniques\/([^)]+)\)/g)) {
    let name = m[1], status = 'random', league = null;
    const cut = (re) => { const x = name.match(re); if (x) name = name.replace(re, '').trim(); return x; };
    if (cut(/ boss drop, not from chance/)) status = 'boss';
    if (cut(/ no longer obtainable.*/)) status = 'removed';
    if (cut(/ no normal base to chance/)) status = 'special-base';
    const l = cut(/ added in (.+)$/); if (l) league = l[1];
    (items[name] ??= { section, status, league, bases: [] }).bases.push(base[1]);
  }
}
const n = Object.keys(items).length;
if (n < 300) throw new Error(`Only parsed ${n} uniques; the page layout probably changed.`);
const patch = md.match(/game version ([\d.]+)/)?.[1]?.replace(/\.$/, '') ?? null;
await writeFile(new URL('../site/data/drop-pool.json', import.meta.url),
  JSON.stringify({ source: 'https://exiledb.com/tools/chance', patch, builtAt: new Date().toISOString(), items }, null, 1) + '\n');
const by = {}; for (const i of Object.values(items)) by[i.status] = (by[i.status] ?? 0) + 1;
console.log(`patch ${patch}: ${n} uniques`, by);
