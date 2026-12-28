// Adds ?v=<version> to every script, import and stylesheet address in a site folder. GitHub Pages lets browsers keep
// files for 10 minutes, so without this a new page can run old scripts. Deploy only: it edits the files in place.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const stamp = (text, v) => text.replace(/(\bfrom '\.\/[\w-]+\.js|\bsrc="[\w-]+\.js|\bhref="[\w-]+\.css)(?=['"])/g, `$1?v=${v}`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, v] = process.argv.slice(2);
  if (!dir || !/^\w+$/.test(v ?? '')) throw new Error('Usage: node scripts/stamp.mjs <site folder> <version>');
  for (const f of readdirSync(dir).filter((f) => /\.(js|html)$/.test(f))) writeFileSync(join(dir, f), stamp(readFileSync(join(dir, f), 'utf8'), v));
}
