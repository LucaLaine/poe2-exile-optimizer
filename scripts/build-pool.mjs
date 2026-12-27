// Which uniques can a Rogue Exile wear? Only ones that drop at random anywhere ("world drops").
// Run by hand after a patch: `npm run pool`, then review the printed changes.
//
// Allow-list, not block-list: a unique needs positive evidence of being a world drop, and no
// source may contradict it.
//   1. PoE2 wiki drop flags (primary), via the weekly sync in guybnd/woke-poe-trade.
//   2. RankedBoost's per-item "How to get it" label (cross-check).
//   3. ExileDB's boss/removed flags (cross-check). Its "random" is only a default for "no source
//      recorded", so it never counts as evidence.
//   4. site/data/pool-overrides.json: manual corrections, which win over everything.
import { readFile, writeFile } from 'node:fs/promises';

const DATA = new URL('../site/data/', import.meta.url);
const read = async (f) => JSON.parse(await readFile(new URL(f, DATA), 'utf8'));
const UA = { 'user-agent': 'poe2-exile-optimizer' };
const EXDB = 'https://exiledb.com/md/tools/chance';
const WIKI = 'https://raw.githubusercontent.com/guybnd/woke-poe-trade/master/renderer/public/data/poe2/uniques.json';
const RB = 'https://rankedboost.com/path-of-exile-2/uniques/';

export const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-');

export function parseLabel(page) {
  const t = page.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&#0?39;|&#8217;|’/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  return t.match(/How to get it (.{1,160}?)(?: How to farm it| Where it drops| How it works| Details| How ↓| Base drop level)/)?.[1].trim() ?? null;
}

export function parseExileDb(md) {
  const items = {};
  for (const line of md.split('\n')) {
    const base = line.match(/^- \[([^\]]+)\]\(https:\/\/exiledb\.com\/bases\//);
    if (!base) continue;
    for (const m of line.matchAll(/\[([^\]]+)\]\(https:\/\/exiledb\.com\/uniques\/([^)]+)\)/g)) {
      let name = m[1], flag = null;
      const cut = (re) => { const hit = re.test(name); name = name.replace(re, '').trim(); return hit; };
      if (cut(/ boss drop, not from chance/)) flag = 'boss';
      if (cut(/ no longer obtainable.*/)) flag = 'removed';
      if (cut(/ no normal base to chance/)) flag = 'special-base';
      if (cut(/ how it drops isn't known yet/)) flag = 'unknown';
      cut(/ added in .+$/);
      (items[name] ??= { flag, bases: [] }).bases.push(base[1]);
    }
  }
  return items;
}

/** Combine the evidence for one unique into { status, why }. */
export function classify({ wiki, label, flag, override }) {
  if (override) return { status: override.status, why: override.why };
  const rb = !label || /^Not yet documented/i.test(label) ? null : /^World drop/i.test(label) ? 'world' : 'restricted';
  // Prices inside RankedBoost labels go stale; keep the source only.
  const rbWhy = label?.replace(/\s+\S+(?: \S+){0,4} [\d,.]+ ex .*$/, '');
  if (wiki?.removed || flag === 'removed') return { status: 'removed', why: 'No longer in the game' };
  if (wiki?.noDrop) return { status: 'crafted', why: wiki.drop ?? 'Never drops' };
  if (wiki?.restricted) return { status: /^Obtained by/.test(wiki.drop ?? '') ? 'crafted' : 'restricted', why: wiki.drop ?? (rb && rbWhy) ?? 'Restricted drop, source not known' };
  if (rb === 'restricted') return { status: /not a drop/i.test(label) ? 'crafted' : 'restricted', why: rbWhy };
  if (flag === 'boss') return { status: 'restricted', why: 'Boss drop (ExileDB)' };
  if (wiki) return { status: 'world', why: rb ? 'Wiki and RankedBoost: world drop' : 'Wiki: can drop anywhere' };
  return { status: 'unknown', why: rb ? 'Not on the wiki list; RankedBoost: world drop' : 'No source found' };
}

async function main() {
  const [prices, overrides, old] = await Promise.all([read('prices.json'), read('pool-overrides.json'), read('drop-pool.json').catch(() => ({ items: {} }))]);
  const [r, w] = await Promise.all([EXDB, WIKI].map((u) => fetch(u, { headers: UA })));
  for (const x of [r, w]) if (!x.ok) throw new Error(`${x.url} -> HTTP ${x.status}`);
  const wikiFile = await w.json(), wiki = wikiFile.uniques;
  if (Object.keys(wiki).length < 300) throw new Error('Wiki drop flags look incomplete.');
  const md = await r.text(), exdb = parseExileDb(md);
  if (Object.keys(exdb).length < 300) throw new Error('ExileDB page layout changed.');

  const names = [...new Set([...Object.keys(exdb), ...Object.keys(wiki), ...prices.items.map((i) => i.name)])].sort();
  const labels = {}, queue = [...names], failed = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let n; (n = queue.shift());) {
      try {
        const p = await fetch(`${RB}${slug(n)}/`, { headers: UA, signal: AbortSignal.timeout(20000) });
        if (p.status === 404) labels[n] = null;
        else if (!p.ok) throw new Error(`HTTP ${p.status}`);
        else labels[n] = parseLabel(await p.text());
      } catch (e) { failed.push(`${n}: ${e.message}`); }
    }
  }));
  if (failed.length > 10) throw new Error(`${failed.length} pages failed, e.g. ${failed[0]}`);
  if (Object.values(labels).filter(Boolean).length < 300) throw new Error('RankedBoost page layout changed.');

  const items = {};
  for (const n of names) items[n] = { ...classify({ wiki: wiki[n], label: labels[n], flag: exdb[n]?.flag, override: overrides.items[n] }), bases: exdb[n]?.bases ?? (wiki[n] ? [wiki[n].base] : []) };
  await writeFile(new URL('drop-pool.json', DATA), JSON.stringify({
    sources: [wikiFile.source, WIKI, 'https://rankedboost.com/path-of-exile-2/uniques/', 'https://exiledb.com/tools/chance'],
    wikiDate: wikiFile.fetched, patch: md.match(/game version (\d+(?:\.\d+)*)/)?.[1] ?? null, builtAt: new Date().toISOString(), items,
  }, null, 1) + '\n');

  const by = {}; for (const i of Object.values(items)) (by[i.status] ??= []).push(1);
  console.log(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])), 'failed:', failed);
  // Where the cross-check and the wiki disagree, so a person can look.
  for (const n of names) {
    const rbWorld = /^World drop/i.test(labels[n] ?? ''), known = labels[n] && !/^Not yet/i.test(labels[n]);
    if (wiki[n] && known && rbWorld !== !(wiki[n].restricted || wiki[n].noDrop || wiki[n].removed)) console.log(`CONFLICT ${n}: wiki "${wiki[n].drop ?? 'anywhere'}" vs RankedBoost "${labels[n].slice(0, 70)}" -> ${items[n].status}`);
  }
  const priced = new Map(prices.items.map((i) => [i.name, i.div]));
  for (const n of names) if (old.items[n]?.status !== items[n].status) console.log(`${n} (${priced.get(n) ?? '-'} div): ${old.items[n]?.status ?? 'new'} -> ${items[n].status} | ${items[n].why.slice(0, 90)}`);
}
if (process.argv[1]?.endsWith('build-pool.mjs')) await main();
