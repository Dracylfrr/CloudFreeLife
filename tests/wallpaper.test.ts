// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { buildCatalog, loadCatalog } from '../src/core/content/registry';
import { MapTree } from '../src/core/content/tree';
import { DEFAULT_SETTINGS, __resetSettingsForTests, getSettings, sanitizeSettings } from '../src/core/settings';
import { MemoryStorage, setStorage } from '../src/core/storage';
import {
  CLOUD_START, CLOUD_TRAVEL, MAX_CLOUDS, MAX_MOTES, MAX_STARS, WASH_DEFAULT, WASH_MAX, WASH_MIN,
  buildScene, defaultLook, effectiveWash, mixHex, resolveLook, sanitizeWallpaperLooks, seeded, validateWallpaper, wallpaperStatus, washFloor, type WallpaperManifest
} from '../src/core/wallpaper';
import { contrastRatio, themeById } from '../src/core/themes';
import { installPack, parsePack, validatePackContents } from '../src/features/updates/packs';
import { __enableStoryProgressForTests, __resetStoryProgressForTests, recordEnding, saveStoryPlace } from '../src/features/stories/progress';
import { activeWallpaper, changeLook, chooseWallpaper, matchThemeToLook, wallpapers } from '../src/features/wallpaper/state';
import { toasts } from '../src/core/feedback';
import { lookIsDark, skyBrightness } from '../src/core/wallpaper';
import { updateSettings } from '../src/core/settings';

const good = (over: Record<string, unknown> = {}) => ({
  id: 'test_dusk',
  name: 'Test Dusk',
  description: 'A test.',
  version: '1.0.0',
  minAppVersion: '2.6.0',
  unlock: null,
  variants: [
    { id: 'one', name: 'One', sky: ['#112233', '#223344', '#334455'], cloud: '#ffffff', glow: '#fff0c0', ground: '#102030', light: '#ffeeaa' },
    { id: 'two', name: 'Two', sky: ['#aabbcc', '#bbccdd', '#ccddee'], cloud: '#fafafa', glow: '#fff0c0', ground: '#405060', light: '#ffeeaa' }
  ],
  clouds: { style: 'puffy', min: 1, max: 8, start: 4 },
  orb: 'moon',
  stars: 30,
  hills: 2,
  motes: { kind: 'fireflies', count: 12 },
  ...over
});
const ok = (raw: unknown) => {
  const r = validateWallpaper(raw, 't.json');
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.value;
};
const errors = (raw: unknown) => {
  const r = validateWallpaper(raw, 't.json');
  return r.ok ? [] : r.errors;
};

describe('wallpaper files: what is accepted', () => {
  it('accepts a good wallpaper and keeps what it says', () => {
    const w = ok(good());
    expect(w.id).toBe('test_dusk');
    expect(w.variants).toHaveLength(2);
    expect(w.clouds).toEqual({ style: 'puffy', min: 1, max: 8, start: 4 });
    expect(w.unlock).toBeNull();
    expect(w.motes).toEqual({ kind: 'fireflies', count: 12 });
  });
  it('accepts a wallpaper that is earned by reading', () => {
    const w = ok(good({ unlock: { label: 'Lantern Lane', stories: ['story_a', 'story_b'] } }));
    expect(w.unlock).toEqual({ label: 'Lantern Lane', stories: ['story_a', 'story_b'], adventures: [] });
  });
  it('rejects things that are not colors, and a wallpaper with no variants or too many', () => {
    const bad = good();
    (bad.variants[0] as { sky: string[] }).sky = ['red', '#223344', '#334455'];
    expect(errors(bad).join(' ')).toMatch(/sky/);
    expect(errors(good({ variants: [] })).join(' ')).toMatch(/variants/);
    const seven = Array.from({ length: 7 }, (_, i) => ({ ...good().variants[0], id: `v${i}` }));
    expect(errors(good({ variants: seven })).join(' ')).toMatch(/variants/);
  });
  it('rejects two variants with the same id', () => {
    const v = good().variants;
    expect(errors(good({ variants: [v[0], { ...v[1], id: v[0].id }] })).join(' ')).toMatch(/repeats/);
  });
  it('keeps clouds, stars, hills and lights within sensible numbers', () => {
    expect(errors(good({ clouds: { style: 'puffy', min: 5, max: 3, start: 4 } })).join(' ')).toMatch(/min <= start <= max/);
    expect(errors(good({ clouds: { style: 'puffy', min: 0, max: 40, start: 4 } })).join(' ')).toMatch(/clouds\.max/);
    expect(errors(good({ clouds: { style: 'thunder', min: 0, max: 4, start: 2 } })).join(' ')).toMatch(/style/);
    expect(errors(good({ stars: 9999 })).join(' ')).toMatch(/stars/);
    expect(errors(good({ hills: 12 })).join(' ')).toMatch(/hills/);
    expect(errors(good({ motes: { kind: 'fireflies', count: 500 } })).join(' ')).toMatch(/motes\.count/);
    expect(errors(good({ clouds: { style: 'puffy', min: 0, max: 4.5, start: 2 } })).join(' ')).toMatch(/whole number/);
    expect(ok(good({ stars: MAX_STARS, motes: { kind: 'snow', count: MAX_MOTES } })).stars).toBe(MAX_STARS);
    expect(errors(good({ motes: { kind: 'fireworks', count: 3 } })).join(' ')).toMatch(/motes/);
    expect(errors(good({ orb: 'comet' })).join(' ')).toMatch(/orb/);
  });
  it('needs a reading to earn it to name at least one real story id', () => {
    expect(errors(good({ unlock: { label: 'X', stories: [], adventures: [] } })).join(' ')).toMatch(/at least one/);
    expect(errors(good({ unlock: { label: 'X', stories: ['../etc'] } })).join(' ')).toMatch(/story ids/);
    expect(errors(good({ unlock: { label: '', stories: ['a'] } })).length).toBeGreaterThan(0);
    expect(errors('nope')).not.toHaveLength(0);
  });
  it('has no way to carry a picture, a link or any code', () => {
    const w = JSON.stringify(ok(good({ evil: '<script>alert(1)</script>', image: 'https://example.com/x.png' })));
    expect(w).not.toMatch(/alert|example\.com|evil|image/);
  });
});

describe('wallpaper choices', () => {
  const w = ok(good());
  it('starts at the first variant, the suggested clouds and the usual softness', () => {
    expect(defaultLook(w)).toEqual({ variant: 'one', clouds: 4, wash: WASH_DEFAULT, still: false });
    expect(resolveLook(w, undefined)).toEqual(defaultLook(w));
  });
  it('keeps good choices and fits the rest', () => {
    expect(resolveLook(w, { variant: 'two', clouds: 6, wash: 0.7, still: true })).toEqual({ variant: 'two', clouds: 6, wash: 0.7, still: true });
    expect(resolveLook(w, { variant: 'gone', clouds: 99, wash: 9, still: false })).toEqual({ variant: 'one', clouds: 8, wash: WASH_MAX, still: false });
    expect(resolveLook(w, { clouds: 0, wash: 0 }).clouds).toBe(1); // this wallpaper never has fewer than 1
    expect(resolveLook(w, { wash: 0 }).wash).toBe(WASH_MIN);
  });
  it('cleans what was saved in the settings file', () => {
    const l = sanitizeWallpaperLooks({ test_dusk: { variant: 'two', clouds: 99, wash: 'x', still: 1 }, 'Bad Id': { variant: 'one' }, other: 5 });
    expect(Object.keys(l)).toEqual(['test_dusk']);
    expect(l.test_dusk).toEqual({ variant: 'two', clouds: MAX_CLOUDS, wash: WASH_DEFAULT, still: false });
    expect(sanitizeWallpaperLooks(null)).toEqual({});
    expect(sanitizeWallpaperLooks([1, 2])).toEqual({});
  });
  it('is part of the settings, with safe defaults', () => {
    expect(DEFAULT_SETTINGS.wallpaper).toBe('none');
    expect(DEFAULT_SETTINGS.wallpaperLooks).toEqual({});
    expect(DEFAULT_SETTINGS.wallpapersSeen).toBeNull();
    const s = sanitizeSettings({ wallpaper: '../../x', wallpaperLooks: 'no', wallpapersSeen: [1, 'ok_one', 'Bad'] });
    expect(s.wallpaper).toBe('none');
    expect(s.wallpaperLooks).toEqual({});
    expect(s.wallpapersSeen).toEqual(['ok_one']);
    expect(sanitizeSettings({ wallpaper: 'test_dusk' }).wallpaper).toBe('test_dusk');
  });
});

describe('wallpaper: earning it by reading', () => {
  const open = ok(good());
  const series = ok(good({ id: 'series', unlock: { label: 'The Series', stories: ['a', 'b', 'c'] } }));
  const quests = ok(good({ id: 'quests', unlock: { label: 'The Quests', adventures: ['x', 'y'] } }));
  const both = ok(good({ id: 'both', unlock: { label: 'Both', stories: ['a'], adventures: ['x'] } }));
  const none = { stories: {}, adventures: {} };

  it('is open when it needs nothing', () => {
    expect(wallpaperStatus(open, none)).toMatchObject({ unlocked: true, have: 0, need: 0 });
  });
  it('counts finished stories, and says how far along it is', () => {
    expect(wallpaperStatus(series, none)).toMatchObject({ unlocked: false, have: 0, need: 3, counter: '0 of 3 stories read', task: 'Read every story of The Series to the end' });
    const two = { stories: { a: { finished: true }, b: { finished: true }, c: { finished: false } }, adventures: {} };
    expect(wallpaperStatus(series, two)).toMatchObject({ unlocked: false, have: 2 });
    expect(wallpaperStatus(series, { stories: { ...two.stories, c: { finished: true } }, adventures: {} }).unlocked).toBe(true);
  });
  it('ignores stories that are not part of the series', () => {
    expect(wallpaperStatus(series, { stories: { z: { finished: true }, y: { finished: true }, w: { finished: true } }, adventures: {} }).have).toBe(0);
  });
  it('counts an adventure once an ending has been found, however many runs', () => {
    expect(wallpaperStatus(quests, { stories: {}, adventures: { x: { endings: [] }, y: { endings: ['e1', 'e2'] } } })).toMatchObject({ have: 1, need: 2, unlocked: false, counter: '1 of 2 adventures read', task: 'Reach an ending in every adventure of The Quests' });
    expect(wallpaperStatus(quests, { stories: {}, adventures: { x: { endings: ['a'] }, y: { endings: ['b'] } } }).unlocked).toBe(true);
  });
  it('can ask for stories and adventures together', () => {
    expect(wallpaperStatus(both, { stories: { a: { finished: true } }, adventures: {} })).toMatchObject({ have: 1, need: 2, unlocked: false, counter: '1 of 2 stories and adventures read' });
    expect(wallpaperStatus(both, { stories: { a: { finished: true } }, adventures: { x: { endings: ['e'] } } }).unlocked).toBe(true);
  });
});

describe('wallpaper: the scene', () => {
  const w = ok(good());
  it('is the same every time for the same wallpaper and choices', () => {
    const look = defaultLook(w);
    expect(buildScene(w, look)).toEqual(buildScene(w, look));
    expect(seeded('a')()).toBe(seeded('a')());
    expect(seeded('a')()).not.toBe(seeded('b')());
  });
  it('makes the amounts the wallpaper asks for', () => {
    const s = buildScene(w, defaultLook(w));
    expect(s.clouds).toHaveLength(4);
    expect(s.stars).toHaveLength(30);
    expect(s.hills).toHaveLength(2);
    expect(s.motes).toHaveLength(12);
    expect(buildScene(ok(good({ motes: { kind: 'none', count: 20 } })), defaultLook(w)).motes).toHaveLength(0);
  });
  it('keeps the clouds that were already there when more are asked for, and a change of variant moves nothing', () => {
    const few = buildScene(w, { ...defaultLook(w), clouds: 3 });
    const many = buildScene(w, { ...defaultLook(w), clouds: 8 });
    expect(many.clouds.slice(0, 3)).toEqual(few.clouds);
    const other = buildScene(w, { ...defaultLook(w), variant: 'two' });
    expect(other.clouds).toEqual(buildScene(w, defaultLook(w)).clouds);
    expect(other.hills.map((h) => h.d)).toEqual(buildScene(w, defaultLook(w)).hills.map((h) => h.d));
    expect(other.variant.id).toBe('two');
    expect(other.hills[0].fill).not.toBe(buildScene(w, defaultLook(w)).hills[0].fill);
  });
  it('starts every cloud somewhere it can drift from, and rests the lights inside the picture', () => {
    const s = buildScene(w, { ...defaultLook(w), clouds: 8 });
    for (const c of s.clouds) {
      expect(c.x).toBeGreaterThanOrEqual(CLOUD_START);
      expect(c.x).toBeLessThanOrEqual(CLOUD_START + CLOUD_TRAVEL);
      expect(c.duration).toBeGreaterThan(100);
    }
    for (const m of s.motes) {
      expect(m.y).toBeGreaterThan(0);
      expect(m.y).toBeLessThan(900);
    }
  });
  it('draws nearer hills in the ground color and farther ones paler', () => {
    const s = buildScene(w, defaultLook(w));
    expect(s.hills[s.hills.length - 1].fill).toBe(w.variants[0].ground);
    expect(s.hills[0].fill).not.toBe(s.hills[1].fill);
    expect(s.hills[0].d.startsWith('M0 900')).toBe(true);
  });
  it('mixes colors', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#102030', '#102030', 0.7)).toBe('#102030');
  });
});

describe('wallpaper: keeping the text readable', () => {
  it('needs hardly any wash over a light scene under dark text, and a strong one over a dark scene', () => {
    expect(washFloor(['#f0f4ff', '#ffffff'], '#f4f6ff', '#3a3a6a')).toBe(WASH_MIN);
    expect(washFloor(['#0b1230', '#1b2a5e'], '#f4f6ff', '#3a3a6a')).toBeGreaterThan(0.5);
  });
  it('wants a dark wash over a dark scene when the text is light', () => {
    expect(washFloor(['#0b1230', '#1b2a5e'], '#101428', '#d8dcff')).toBe(WASH_MIN);
  });
  it('gives the wash that was chosen, unless the floor is higher, and never more than the most', () => {
    expect(effectiveWash(0.45, 0.2)).toBe(0.45);
    expect(effectiveWash(0.3, 0.6)).toBe(0.6);
    expect(effectiveWash(0.99, 0.2)).toBe(WASH_MAX);
    expect(effectiveWash(0.2, 5)).toBe(WASH_MAX);
  });
});

describe('wallpaper: packs and the catalog', () => {
  it('lets a pack carry wallpapers, and nothing else under that name', () => {
    const file = (path: string) => ({ format: 1, kind: 'stories', id: 'p', name: 'P', version: '1.0.0', minAppVersion: '2.6.0', files: { [path]: { encoding: 'utf8', data: '{}' } } });
    const parse = (path: string) => parsePack(new TextEncoder().encode(JSON.stringify(file(path))));
    expect(parse('wallpapers/lantern_evening.json').ok).toBe(true);
    expect(parse('wallpapers/Bad Name.json').ok).toBe(false);
    expect(parse('wallpapers/deep/x.json').ok).toBe(false);
    expect(parse('wallpapers/x.exe').ok).toBe(false);
  });
  it('counts a pack that only holds a wallpaper as real content, and refuses one with a broken wallpaper', async () => {
    const pack = (data: unknown) => {
      const p = parsePack(new TextEncoder().encode(JSON.stringify({ format: 1, kind: 'stories', id: 'p', name: 'P', version: '1.0.0', minAppVersion: '2.6.0', files: { 'wallpapers/test_dusk.json': { encoding: 'utf8', data: JSON.stringify(data) } } })));
      if (!p.ok) throw new Error(p.error);
      return p.value;
    };
    expect((await validatePackContents(pack(good()), '2.6.0')).ok).toBe(true);
    const broken = await validatePackContents(pack(good({ orb: 'comet' })), '2.6.0');
    expect(broken.ok).toBe(false);
  });
  it('lists valid wallpapers, skips broken ones and ones for a newer app, and keeps the newest of two', async () => {
    const tree = new MapTree('installed', {
      'wallpapers/test_dusk.json': JSON.stringify(good()),
      'wallpapers/broken.json': JSON.stringify(good({ id: 'broken', variants: [] })),
      'wallpapers/future.json': JSON.stringify(good({ id: 'future', minAppVersion: '9.0.0' })),
      'wallpapers/notes.txt': 'hello'
    });
    const newer = new MapTree('bundled', { 'wallpapers/test_dusk.json': JSON.stringify(good({ version: '1.2.0', name: 'Newer' })) });
    const cat = await buildCatalog([tree, newer], '2.6.0');
    expect(cat.wallpapers.map((x) => x.manifest.id)).toEqual(['test_dusk']);
    expect(cat.wallpapers[0].manifest.name).toBe('Newer');
    expect(cat.skipped.map((s) => s.where).sort()).toEqual(['wallpapers/broken.json', 'wallpapers/future.json']);
  });
});

describe('wallpaper: choosing and unlocking in the app', () => {
  beforeEach(async () => {
    setStorage(new MemoryStorage());
    __resetSettingsForTests();
    __resetStoryProgressForTests();
    __enableStoryProgressForTests();
    const files: Record<string, { encoding: 'utf8'; data: string }> = {
      'wallpapers/open_one.json': { encoding: 'utf8', data: JSON.stringify(good({ id: 'open_one', name: 'Open One' })) },
      'wallpapers/earned_one.json': { encoding: 'utf8', data: JSON.stringify(good({ id: 'earned_one', name: 'Earned One', unlock: { label: 'The Pack', stories: ['s1', 's2'], adventures: ['a1'] } })) }
    };
    const p = parsePack(new TextEncoder().encode(JSON.stringify({ format: 1, kind: 'stories', id: 'pk', name: 'Pk', version: '1.0.0', minAppVersion: '2.6.0', files })));
    if (!p.ok) throw new Error(p.error);
    const r = await installPack(p.value);
    if (!r.ok) throw new Error(r.error);
    await loadCatalog();
  });
  afterEach(() => setStorage(null));

  it('finds both wallpapers, one open and one not yet earned', () => {
    const list = get(wallpapers);
    expect(list.map((e) => e.w.id).sort()).toEqual(['earned_one', 'open_one']);
    expect(list.find((e) => e.w.id === 'open_one')?.status.unlocked).toBe(true);
    expect(list.find((e) => e.w.id === 'earned_one')?.status.unlocked).toBe(false);
  });
  it('shows nothing until one is chosen, then the chosen one with its own looks', () => {
    expect(get(activeWallpaper)).toBeNull();
    expect(chooseWallpaper('open_one')).toBe(true);
    expect(get(activeWallpaper)?.w.id).toBe('open_one');
    changeLook(get(activeWallpaper)!.w, { variant: 'two', clouds: 7 });
    expect(get(activeWallpaper)?.look).toMatchObject({ variant: 'two', clouds: 7 });
    expect(getSettings().wallpaperLooks.open_one).toMatchObject({ variant: 'two', clouds: 7 });
    expect(chooseWallpaper('none')).toBe(true);
    expect(get(activeWallpaper)).toBeNull();
  });
  it('will not show or choose a wallpaper that has not been earned', () => {
    expect(chooseWallpaper('earned_one')).toBe(false);
    expect(getSettings().wallpaper).toBe('none');
    expect(chooseWallpaper('missing')).toBe(false);
  });
  it('unlocks once every story is finished and an ending is found, and then it can be chosen', () => {
    saveStoryPlace('s1', 2, true);
    saveStoryPlace('s2', 1, false);
    recordEnding('a1', 'end_1');
    expect(get(wallpapers).find((e) => e.w.id === 'earned_one')?.status).toMatchObject({ have: 2, need: 3, unlocked: false });
    saveStoryPlace('s2', 2, true);
    expect(get(wallpapers).find((e) => e.w.id === 'earned_one')?.status.unlocked).toBe(true);
    expect(chooseWallpaper('earned_one')).toBe(true);
    expect(get(activeWallpaper)?.w.id).toBe('earned_one');
  });
  it('falls back to the plain background if the chosen wallpaper goes away', async () => {
    chooseWallpaper('open_one');
    setStorage(new MemoryStorage()); // the pack is gone
    await loadCatalog();
    expect(get(activeWallpaper)).toBeNull();
    expect(getSettings().wallpaper).toBe('open_one'); // remembered, in case the pack comes back
  });

  it('tells night looks from day looks by how bright the sky is', () => {
    const w = get(wallpapers).find((e) => e.w.id === 'open_one')!.w;
    expect(lookIsDark(w.variants[0])).toBe(true);
    expect(lookIsDark(w.variants[1])).toBe(false);
    expect(skyBrightness(w.variants[0])).toBeLessThan(0.45);
  });
  it('a night look brings back the last dark theme, and a day look the last light one', () => {
    updateSettings({ theme: 'peach_sunset' });
    updateSettings({ theme: 'forest_night' });
    updateSettings({ theme: 'peach_sunset' });
    expect(getSettings()).toMatchObject({ lastLightTheme: 'peach_sunset', lastDarkTheme: 'forest_night' });
    chooseWallpaper('open_one'); // its first look is a night sky
    expect(getSettings().theme).toBe('forest_night');
    changeLook(get(activeWallpaper)!.w, { variant: 'two' });
    expect(getSettings().theme).toBe('peach_sunset');
    changeLook(get(activeWallpaper)!.w, { variant: 'one' });
    expect(getSettings().theme).toBe('forest_night');
  });
  it('remembers a theme chosen before this existed when it moves away from it', () => {
    // a settings file from 2.7 knows only the theme, not the last light or dark one
    updateSettings({ theme: 'midnight', lastDarkTheme: 'moonlight' });
    updateSettings({ lastDarkTheme: 'moonlight' });
    chooseWallpaper('open_one');
    changeLook(get(activeWallpaper)!.w, { variant: 'two' });
    expect(getSettings().theme).toBe('cloud_morning');
    changeLook(get(activeWallpaper)!.w, { variant: 'one' });
    expect(getSettings().theme).toBe('midnight');
  });
  it('leaves the theme alone when it already suits the look, when the look only changes clouds, or when turned off', () => {
    updateSettings({ theme: 'ember_hearth' });
    chooseWallpaper('open_one');
    expect(getSettings().theme).toBe('ember_hearth');
    changeLook(get(activeWallpaper)!.w, { clouds: 3 });
    expect(getSettings().theme).toBe('ember_hearth');
    updateSettings({ themeFollowsWallpaper: false });
    changeLook(get(activeWallpaper)!.w, { variant: 'two' });
    expect(getSettings().theme).toBe('ember_hearth');
    expect(matchThemeToLook(get(activeWallpaper)!.w)).toBeNull();
  });
  it('says what it switched to, with Undo', () => {
    updateSettings({ theme: 'system' });
    chooseWallpaper('open_one');
    expect(getSettings().theme).toBe('moonlight');
    const t = get(toasts).at(-1)!;
    expect(t.text).toBe('Switched to Moonlight to suit this look');
    t.action!.run();
    expect(getSettings().theme).toBe('system');
  });
});

describe('wallpaper: the screens', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  it('is drawn behind the app, takes the place of the drifting scenery, and stays off the painting screens', () => {
    const app = read('src/App.svelte');
    expect(app).toContain('<WallpaperLayer calm={immersive} />');
    expect(app).toContain('calm={immersive || !!$activeWallpaper}');
    expect(read('src/features/wallpaper/WallpaperLayer.svelte')).toContain('!calm');
  });
  it('stands still for reduced motion and low power, and when the window is hidden', () => {
    const layer = read('src/features/wallpaper/WallpaperLayer.svelte');
    expect(layer).toContain('$settings.reducedMotion || $settings.lowPowerMode');
    const scene = read('src/features/wallpaper/WallpaperScene.svelte');
    expect(scene).toContain('document.hidden');
    expect(scene).toContain('animation-play-state: paused');
  });
  it('the wallpaper picker is on the Display tab and only appears once there is a wallpaper', () => {
    expect(read('src/features/settings/Settings.svelte')).toContain('<WallpaperPicker />');
    expect(read('src/features/settings/WallpaperPicker.svelte')).toContain('{#if $wallpapers.length}');
  });
  it('the scenery clock follows "calm" instead of only starting when it is first shown', () => {
    expect(read('src/ui/AmbientBackground.svelte')).toMatch(/\$effect\(\(\) => \{\s+if \(calm\) return;/);
  });
});

// The real wallpapers of the premium packs, checked when the private resources folder is next to this project.
const PRIVATE = '../projectDreamResources/packs';
describe.skipIf(!existsSync(PRIVATE))('the wallpapers of the premium packs', () => {
  const all: { pack: string; file: string; w: WallpaperManifest }[] = [];
  if (existsSync(PRIVATE)) {
    for (const pack of readdirSync(PRIVATE)) {
      const dir = `${PRIVATE}/${pack}/content/wallpapers`;
      if (!existsSync(dir)) continue;
      for (const file of readdirSync(dir)) {
        const r = validateWallpaper(JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')), file);
        if (r.ok) all.push({ pack, file, w: r.value });
        else throw new Error(r.errors.join('; '));
      }
    }
  }
  const storyIds = (pack: string) => {
    const out = new Set<string>();
    for (const kind of ['relaxing', 'adventures']) {
      const d = `${PRIVATE}/${pack}/content/stories/${kind}`;
      if (existsSync(d)) readdirSync(d).forEach((x) => out.add(x));
    }
    return out;
  };
  it('has two wallpapers in each of the three packs, one open and one earned', () => {
    for (const pack of ['lantern_lane', 'cozy_collection', 'hero_adventures']) {
      const mine = all.filter((x) => x.pack === pack);
      expect(mine, pack).toHaveLength(2);
      expect(mine.filter((x) => x.w.unlock === null)).toHaveLength(1);
      expect(mine.filter((x) => x.w.unlock !== null)).toHaveLength(1);
    }
  });
  it('earns each one by reading exactly the stories of its own pack, all of them', () => {
    for (const x of all.filter((y) => y.w.unlock)) {
      const have = storyIds(x.pack);
      const want = [...x.w.unlock!.stories, ...x.w.unlock!.adventures];
      expect(new Set(want), x.file).toEqual(have);
    }
  });
  it('keeps the small text readable on every look, in a light and in a dark theme', () => {
    for (const themeId of ['cloud_morning', 'moonlight', 'candle_glow']) {
      const vars = themeById(themeId).vars;
      for (const x of all)
        for (const v of x.w.variants) {
          const wash = effectiveWash(WASH_MIN, washFloor([...v.sky, v.cloud, v.ground], vars['--bg-a'], vars['--ink-soft']));
          for (const c of [...v.sky, v.cloud, v.ground]) {
            // 3.5 (the bar for larger text) where the theme allows it, otherwise nearly as readable as the strongest wash can make it
            const best = contrastRatio(vars['--ink-soft'], mixHex(c, vars['--bg-a'], WASH_MAX));
            const want = Math.min(3.5, best * 0.97) - 0.05;
            expect(contrastRatio(vars['--ink-soft'], mixHex(c, vars['--bg-a'], wash)), `${themeId} ${x.w.id} ${v.id} ${c}`).toBeGreaterThanOrEqual(want);
          }
        }
    }
  });
  it('uses ids that match the file names, a version and the app that can show it', () => {
    for (const x of all) {
      expect(x.file).toBe(`${x.w.id}.json`);
      expect(x.w.minAppVersion).toBe('2.6.0');
      expect(x.w.variants.length).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(all.map((x) => x.w.id)).size).toBe(all.length);
  });
});
