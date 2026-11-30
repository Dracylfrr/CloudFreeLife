// Locks the recordings of paid stories, ready to publish (see docs/VOICEPACKS.md, "Paid stories").
//   node scripts/voices/lock-paid.mjs <rendered folder> <private packs folder> [out folder] [free folder]
//
// For every `<voice word>.<story>.dvp` in the rendered folder whose story is in one of the private packs, it runs
// `dlc.mjs lockvoice` with that pack's key. Locked files go to <out>/<voice word>/ (default voicepacks-paid) together with a
// voicepacks.json that lists the voice's free recordings too (copied from <free>/<voice word>/, default voicepacks-release),
// so publishing that folder replaces the voice's list with the complete one and adds only the locked files.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [rendered, packs] = [process.argv[2], process.argv[3]];
if (!rendered || !packs) {
  console.error('Usage: node scripts/voices/lock-paid.mjs <rendered folder> <private packs folder> [out folder] [free folder]');
  process.exit(1);
}
const OUT = resolve(process.argv[4] ?? 'voicepacks-paid');
const FREE = resolve(process.argv[5] ?? 'voicepacks-release');
const here = dirname(fileURLToPath(import.meta.url));
const dlc = join(here, '..', 'dlc.mjs');

// story id -> pack id, from the private packs folder
const packOf = new Map();
for (const p of readdirSync(resolve(packs), { withFileTypes: true })) {
  if (!p.isDirectory()) continue;
  for (const sub of ['relaxing', 'adventures']) {
    const dir = resolve(packs, p.name, 'content', 'stories', sub);
    if (!existsSync(dir)) continue;
    for (const d of readdirSync(dir, { withFileTypes: true })) if (d.isDirectory()) packOf.set(d.name, p.name);
  }
}

// group the recordings by voice and pack
const groups = new Map();
for (const f of readdirSync(resolve(rendered)).filter((n) => n.endsWith('.dvp')).sort()) {
  const [word, ...rest] = f.slice(0, -4).split('.');
  const pack = packOf.get(rest.join('.'));
  if (!pack) continue; // a free story: not ours to lock
  const key = `${word}\n${pack}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(resolve(rendered, f));
}
if (groups.size === 0) {
  console.error('No recordings of paid stories in that folder.');
  process.exit(1);
}
let locked = 0;
for (const [key, files] of groups) {
  const [word, pack] = key.split('\n');
  const dir = join(OUT, word);
  mkdirSync(dir, { recursive: true });
  const list = join(dir, 'voicepacks.json');
  const free = join(FREE, word, 'voicepacks.json');
  if (!existsSync(list) && existsSync(free)) copyFileSync(free, list);
  const r = spawnSync(process.execPath, [dlc, 'lockvoice', ...files, '--pack', pack, '--out', dir], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(1);
  }
  locked += files.length;
  console.log(`${word}: ${files.length} for ${pack}`);
}
console.log(`Locked ${locked} recordings into ${OUT}. Publish each voice folder as described in docs/VOICEPACKS.md.`);
