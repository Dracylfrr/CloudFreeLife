// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorage, setStorage } from '../src/core/storage';
import { measureFootprint } from '../src/features/settings/footprint';

let mem: MemoryStorage;
beforeEach(() => {
  mem = new MemoryStorage();
  setStorage(mem);
});
afterEach(() => setStorage(null));

const bytes = (n: number) => new Uint8Array(n);

describe('How big the whole app is', () => {
  it('adds the program to everything in the data folder', async () => {
    await mem.writeBytes('artworks/a/art.png', bytes(5000));
    await mem.writeBytes('settings.json', bytes(300));
    const f = await measureFootprint(12_000_000);
    expect(f.program).toBe(12_000_000);
    expect(f.data).toBe(5300);
    expect(f.total).toBe(12_005_300);
  });
  it('still works when the program folder cannot be measured', async () => {
    await mem.writeBytes('settings.json', bytes(300));
    const f = await measureFootprint(null);
    expect(f.program).toBeNull();
    expect(f.total).toBe(300);
  });
  it('splits the data into the pieces a person can understand, and nothing is counted twice', async () => {
    await mem.writeBytes('artworks/a/art.png', bytes(4000));
    await mem.writeBytes('avatar/picture.png', bytes(700));
    await mem.writeBytes('content/books/x/cover.svg', bytes(2500));
    await mem.writeBytes('voicepacks/elodie/a.dvp', bytes(1200));
    await mem.writeBytes('voices/model.onnx', bytes(800));
    await mem.writeBytes('update/Cloud-Freelife_2.0.0_x64-setup.exe', bytes(9000));
    await mem.writeBytes('premium/owner.lic', bytes(500));
    await mem.writeBytes('settings.json', bytes(300));
    await mem.writeBytes('progress/stories.json', bytes(100));
    const f = await measureFootprint(null);
    const by = Object.fromEntries(f.parts.map((p) => [p.id, p.bytes]));
    expect(by).toMatchObject({ art: 4000, avatar: 700, content: 2500, recordings: 1200, 'old-voices': 800, update: 9000, premium: 500, other: 400 });
    expect(f.parts.reduce((n, p) => n + p.bytes, 0)).toBe(f.data);
  });
  it('offers to remove or clear exactly the things that can be got back or are leftovers', async () => {
    await mem.writeBytes('content/books/x/cover.svg', bytes(10));
    await mem.writeBytes('update/old.exe', bytes(10));
    await mem.writeBytes('artworks/a/art.png', bytes(10));
    await mem.writeBytes('voices/model.onnx', bytes(10));
    const f = await measureFootprint(null);
    const remedy = Object.fromEntries(f.parts.map((p) => [p.id, p.remedy]));
    expect(remedy).toMatchObject({ content: 'content', update: 'update-leftovers', art: 'gallery', 'old-voices': 'old-voices' });
    expect(remedy.other ?? 'none').toBe('none');
  });
  it('an empty data folder is just zero, with nothing invented', async () => {
    const f = await measureFootprint(null);
    expect(f.data).toBe(0);
    expect(f.total).toBe(0);
    expect(f.parts.every((p) => p.bytes === 0)).toBe(true);
  });
});

describe('The storage screen', () => {
  const settings = readFileSync('src/features/settings/Settings.svelte', 'utf8');
  it('shows the total, the pieces, and how to remove or clear each one', () => {
    expect(settings).toContain('Everything {BRAND_NAME} uses on this computer');
    expect(settings).toContain('measureFootprint');
    expect(settings).toContain('programSize');
    expect(settings).toContain('Clear');
  });
  it('asks before removing the old voices', () => {
    expect(settings).toContain('confirmDialog');
    expect(settings).toContain('Remove the old voices?');
  });
  it('the program size comes from the native side, which only counts, never changes anything', () => {
    const rust = readFileSync('src-tauri/src/lib.rs', 'utf8');
    expect(rust).toContain('fn install_size()');
    const body = rust.slice(rust.indexOf('fn install_size()'), rust.indexOf('pub fn run()'));
    expect(body).not.toMatch(/remove_file|remove_dir|write|create/);
  });
});
