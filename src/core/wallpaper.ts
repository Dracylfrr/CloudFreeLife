/**
 * Wallpapers: soft scenes drawn behind the whole app (a sky, a glowing sun or moon, drifting clouds, hills and
 * floating lights). A wallpaper is one small JSON file (`wallpapers/<id>.json`) that only chooses from a fixed
 * list of things the app already knows how to draw, so it can never contain code or pictures. It is checked
 * before use and a wallpaper that fails is skipped.
 *
 * A wallpaper has a few named variants (different colors of the same scene) and the reader can choose how many
 * clouds there are, how soft the wash over it is and whether it drifts or stays still. Some wallpapers are
 * open as soon as the pack they came in is installed; others are earned by reading every story of a series.
 *
 * Everything here is plain data and pure functions. The same wallpaper and the same choices always give the
 * same scene, so switching variants never rearranges the clouds.
 */
import { Errs, HEX_RE, ID_RE, done, isObj, reqId, reqString, reqVersion, type Result } from './manifests';
import { contrastRatio, luminance } from './themes';

export const CLOUD_STYLES = ['puffy', 'wisps', 'banks'] as const;
export type CloudStyle = (typeof CLOUD_STYLES)[number];
export const ORBS = ['sun', 'moon', 'none'] as const;
export type Orb = (typeof ORBS)[number];
export const MOTES = ['none', 'fireflies', 'snow', 'petals', 'lanterns', 'bubbles'] as const;
export type Mote = (typeof MOTES)[number];

export const MAX_CLOUDS = 12;
export const MAX_STARS = 150;
export const MAX_HILLS = 3;
export const MAX_MOTES = 60;
export const MAX_VARIANTS = 6;
export const MAX_UNLOCK_ITEMS = 40;

/** The drawing is made on a 1600 x 900 canvas and scaled to fill the window. */
export const VIEW_W = 1600;
export const VIEW_H = 900;

export interface WallpaperVariant {
  id: string;
  name: string;
  /** Top, middle and bottom of the sky. */
  sky: [string, string, string];
  cloud: string;
  /** The color of the sun or moon and its glow. */
  glow: string;
  /** The nearest hill; farther hills fade toward the sky. */
  ground: string;
  /** Stars and the floating lights. */
  light: string;
}

/** What has to be read to earn a wallpaper: every story in `stories` finished, and an ending found in each adventure. */
export interface WallpaperUnlock {
  /** Shown to the reader, such as "Lantern Lane". */
  label: string;
  stories: string[];
  adventures: string[];
}

export interface WallpaperManifest {
  id: string;
  name: string;
  description: string;
  version: string;
  minAppVersion: string;
  /** null: open as soon as it is installed. */
  unlock: WallpaperUnlock | null;
  variants: WallpaperVariant[];
  clouds: { style: CloudStyle; min: number; max: number; start: number };
  orb: Orb;
  stars: number;
  hills: number;
  motes: { kind: Mote; count: number };
}

/** What the reader chose for one wallpaper. */
export interface WallpaperLook {
  variant: string;
  clouds: number;
  /** How much of the page color is laid over the scene, 0.15 (clear) to 0.9 (very soft). */
  wash: number;
  still: boolean;
}

export const WASH_MIN = 0.15;
export const WASH_MAX = 0.9;
export const WASH_DEFAULT = 0.45;

const hex = (v: unknown): v is string => typeof v === 'string' && HEX_RE.test(v);
const count = (v: unknown, lo: number, hi: number, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : fallback);
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => ((list as readonly string[]).includes(v as string) ? (v as T) : fallback);

/** A whole number from `lo` to `hi`; anything else is reported, not quietly corrected. */
function whole(v: unknown, lo: number, hi: number, label: string, e: Errs, fallback: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) {
    e.add(`"${label}" must be a whole number from ${lo} to ${hi}`);
    return fallback;
  }
  return v;
}

function colorsOf(o: Record<string, unknown>, key: string, n: number, e: Errs, where: string): string[] {
  const v = o[key];
  if (!Array.isArray(v) || v.length !== n || !v.every(hex)) {
    e.add(`${where} "${key}" must list exactly ${n} #rrggbb colors`);
    return Array(n).fill('#888888');
  }
  return v as string[];
}
function colorOf(o: Record<string, unknown>, key: string, e: Errs, where: string): string {
  const v = o[key];
  if (!hex(v)) {
    e.add(`${where} "${key}" must be a #rrggbb color`);
    return '#888888';
  }
  return v;
}

function ids(raw: unknown, key: string, e: Errs): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_UNLOCK_ITEMS || !raw.every((x) => typeof x === 'string' && ID_RE.test(x))) {
    e.add(`unlock "${key}" must be a list of up to ${MAX_UNLOCK_ITEMS} story ids`);
    return [];
  }
  return [...new Set(raw as string[])];
}

export function validateWallpaper(raw: unknown, where = 'wallpaper.json'): Result<WallpaperManifest> {
  const e = new Errs(where);
  if (!isObj(raw)) {
    e.add('must be a JSON object');
    return done(e, null as never);
  }

  const variants: WallpaperVariant[] = [];
  if (!Array.isArray(raw.variants) || raw.variants.length < 1 || raw.variants.length > MAX_VARIANTS) e.add(`"variants" must list 1 to ${MAX_VARIANTS} variants`);
  else {
    const seen = new Set<string>();
    raw.variants.forEach((v, i) => {
      const at = `variant ${i + 1}`;
      if (!isObj(v)) return void e.add(`${at} must be an object`);
      const id = reqId(v, 'id', e);
      if (seen.has(id)) e.add(`${at} repeats the id "${id}"`);
      seen.add(id);
      variants.push({
        id,
        name: reqString(v, 'name', e, 30),
        sky: colorsOf(v, 'sky', 3, e, at) as [string, string, string],
        cloud: colorOf(v, 'cloud', e, at),
        glow: colorOf(v, 'glow', e, at),
        ground: colorOf(v, 'ground', e, at),
        light: colorOf(v, 'light', e, at)
      });
    });
  }

  const c = isObj(raw.clouds) ? raw.clouds : {};
  if (!isObj(raw.clouds)) e.add('"clouds" is missing');
  else if (!(CLOUD_STYLES as readonly string[]).includes(c.style as string)) e.add(`"clouds.style" must be one of ${CLOUD_STYLES.join(', ')}`);
  const cmin = isObj(raw.clouds) ? whole(c.min, 0, MAX_CLOUDS, 'clouds.min', e, 0) : 0;
  const cmax = isObj(raw.clouds) ? whole(c.max, 0, MAX_CLOUDS, 'clouds.max', e, 6) : 6;
  const cstart = isObj(raw.clouds) ? whole(c.start, 0, MAX_CLOUDS, 'clouds.start', e, 3) : 3;
  if (isObj(raw.clouds) && (cmin > cmax || cstart < cmin || cstart > cmax)) e.add('"clouds" needs min <= start <= max');

  const m = isObj(raw.motes) ? raw.motes : { kind: 'none', count: 0 };
  if (raw.motes !== undefined && !(MOTES as readonly string[]).includes(m.kind as string)) e.add(`"motes.kind" must be one of ${MOTES.join(', ')}`);
  if (raw.orb !== undefined && !(ORBS as readonly string[]).includes(raw.orb as string)) e.add(`"orb" must be one of ${ORBS.join(', ')}`);

  let unlock: WallpaperUnlock | null = null;
  if (raw.unlock !== undefined && raw.unlock !== null) {
    if (!isObj(raw.unlock)) e.add('"unlock" must be an object or null');
    else {
      const stories = ids(raw.unlock.stories, 'stories', e);
      const adventures = ids(raw.unlock.adventures, 'adventures', e);
      if (stories.length + adventures.length === 0) e.add('"unlock" must name at least one story or adventure');
      unlock = { label: reqString(raw.unlock, 'label', e, 40), stories, adventures };
    }
  }

  const manifest: WallpaperManifest = {
    id: reqId(raw, 'id', e),
    name: reqString(raw, 'name', e, 40),
    description: typeof raw.description === 'string' ? raw.description.slice(0, 160) : '',
    version: reqVersion(raw, 'version', e),
    minAppVersion: reqVersion(raw, 'minAppVersion', e),
    unlock,
    variants,
    clouds: { style: oneOf(CLOUD_STYLES, c.style, 'puffy'), min: cmin, max: cmax, start: cstart },
    orb: oneOf(ORBS, raw.orb, 'none'),
    stars: raw.stars === undefined ? 0 : whole(raw.stars, 0, MAX_STARS, 'stars', e, 0),
    hills: raw.hills === undefined ? 0 : whole(raw.hills, 0, MAX_HILLS, 'hills', e, 0),
    motes: { kind: oneOf(MOTES, m.kind, 'none'), count: raw.motes === undefined ? 0 : whole(m.count, 0, MAX_MOTES, 'motes.count', e, 0) }
  };
  return done(e, manifest);
}

// ------------------------------------------------------------------ choices

export function defaultLook(w: WallpaperManifest): WallpaperLook {
  return { variant: w.variants[0].id, clouds: w.clouds.start, wash: WASH_DEFAULT, still: false };
}

/** Fits a saved choice to a wallpaper: an unknown variant becomes the first one, numbers are kept in range. */
export function resolveLook(w: WallpaperManifest, saved: Partial<WallpaperLook> | undefined): WallpaperLook {
  const d = defaultLook(w);
  if (!saved) return d;
  return {
    variant: w.variants.some((v) => v.id === saved.variant) ? (saved.variant as string) : d.variant,
    clouds: count(saved.clouds, w.clouds.min, w.clouds.max, d.clouds),
    wash: typeof saved.wash === 'number' && Number.isFinite(saved.wash) ? Math.max(WASH_MIN, Math.min(WASH_MAX, saved.wash)) : d.wash,
    still: saved.still === true
  };
}

/** Cleans the saved choices read from the settings file (untrusted). */
export function sanitizeWallpaperLooks(raw: unknown): Record<string, WallpaperLook> {
  const out: Record<string, WallpaperLook> = {};
  if (!isObj(raw)) return out;
  for (const [id, v] of Object.entries(raw).slice(0, 60)) {
    if (!ID_RE.test(id) || !isObj(v)) continue;
    out[id] = {
      variant: typeof v.variant === 'string' && ID_RE.test(v.variant) ? v.variant : '',
      clouds: count(v.clouds, 0, MAX_CLOUDS, 0),
      wash: typeof v.wash === 'number' && Number.isFinite(v.wash) ? Math.max(WASH_MIN, Math.min(WASH_MAX, v.wash)) : WASH_DEFAULT,
      still: v.still === true
    };
  }
  return out;
}

/**
 * The least wash that still keeps `ink` readable on the page: the wash is the page color laid over the scene, so the
 * text sits on a mix of the two. Dark scenes under dark text need a stronger wash, and light scenes need almost none.
 * Looks at every large color of the scene (sky, clouds, ground) and returns the first wash, in steps of 0.05, where
 * all of them are readable; `WASH_MAX` if none is.
 */
export function washFloor(colors: readonly string[], page: string, ink: string, want = 3.5): number {
  // 3.5 is the bar for larger text; the main text and headings are far above it. Even the strongest wash leaves a trace of the scene, so never ask for more than nearly what that gives.
  const best = Math.min(...colors.map((c) => contrastRatio(ink, mixHex(c, page, WASH_MAX))));
  const need = Math.min(want, best * 0.97);
  for (let i = 0; ; i++) {
    const w = Math.round((WASH_MIN + i * 0.05) * 100) / 100;
    if (w >= WASH_MAX) return WASH_MAX;
    if (colors.every((c) => contrastRatio(ink, mixHex(c, page, w)) >= need)) return w;
  }
}

/** How bright a look's sky is on average (0 black to 1 white). Dark looks sit far below 0.45 and light ones far above. */
export function skyBrightness(v: WallpaperVariant): number {
  return (luminance(v.sky[0]) + luminance(v.sky[1]) + luminance(v.sky[2])) / 3;
}

/** A night or dusk look, which suits a dark theme. */
export function lookIsDark(v: WallpaperVariant): boolean {
  return skyBrightness(v) < 0.45;
}

/** The wash a look really gets: what was chosen, but never less than the floor for the theme in use. */
export function effectiveWash(chosen: number, floor: number): number {
  return Math.min(WASH_MAX, Math.max(chosen, floor));
}

// ------------------------------------------------------------------ earning

export interface ReadingDone {
  stories: Record<string, { finished?: boolean } | undefined>;
  adventures: Record<string, { endings?: string[] } | undefined>;
}

export interface WallpaperStatus {
  unlocked: boolean;
  /** How many of the series have been read, and how many there are. */
  have: number;
  need: number;
  /** "1 of 2 stories read" */
  counter: string;
  /** "Read every story of Lantern Lane" */
  task: string;
}

export function wallpaperStatus(w: WallpaperManifest, p: ReadingDone): WallpaperStatus {
  if (!w.unlock) return { unlocked: true, have: 0, need: 0, counter: '', task: '' };
  const { stories, adventures, label } = w.unlock;
  const have = stories.filter((id) => p.stories[id]?.finished === true).length + adventures.filter((id) => (p.adventures[id]?.endings?.length ?? 0) > 0).length;
  const need = stories.length + adventures.length;
  const noun = stories.length && adventures.length ? 'stories and adventures' : adventures.length ? (need === 1 ? 'adventure' : 'adventures') : need === 1 ? 'story' : 'stories';
  return {
    unlocked: have >= need,
    have,
    need,
    counter: `${have} of ${need} ${noun} read`,
    task: adventures.length && !stories.length ? `Reach an ending in every adventure of ${label}` : `Read every story of ${label} to the end`
  };
}

// ------------------------------------------------------------------ the scene

/** A small steady random number generator, so one wallpaper always looks the same. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** `t` of the way from color a to color b. */
export function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + [0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join('');
}

export interface SceneCloud {
  /** Where it starts, across the canvas. */
  x: number;
  y: number;
  scale: number;
  opacity: number;
  /** Seconds for one crossing of the canvas. */
  duration: number;
}
export interface SceneHill {
  d: string;
  fill: string;
}
export interface SceneMote {
  x: number;
  /** Where it hovers (fireflies) or rests when nothing moves; moving lights start from the edge instead. */
  y: number;
  size: number;
  /** Seconds for one loop, and where in the loop it starts (a negative delay). */
  duration: number;
  delay: number;
  /** Sideways wander, in canvas units. */
  sway: number;
}
export interface SceneStar {
  x: number;
  y: number;
  r: number;
  duration: number;
  delay: number;
}
export interface Scene {
  variant: WallpaperVariant;
  style: CloudStyle;
  orb: Orb;
  orbAt: { x: number; y: number; r: number };
  stars: SceneStar[];
  clouds: SceneCloud[];
  hills: SceneHill[];
  mote: Mote;
  motes: SceneMote[];
}

/** How far a cloud travels in one crossing, so it can start and end off screen. */
export const CLOUD_TRAVEL = VIEW_W + 800;
export const CLOUD_START = -400;

function hillPath(rnd: () => number, base: number, amp: number): string {
  const n = 12;
  const phase = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = base + amp * (0.55 * Math.sin(t * 5.2 + phase[0]) + 0.3 * Math.sin(t * 9.7 + phase[1]) + 0.15 * Math.sin(t * 15 + phase[2]));
    pts.push([Math.round(t * VIEW_W), Math.round(y)]);
  }
  let d = `M0 ${VIEW_H} L${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = Math.round((pts[i][0] + pts[i + 1][0]) / 2);
    const my = Math.round((pts[i][1] + pts[i + 1][1]) / 2);
    d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
  }
  d += ` L${pts[n][0]} ${pts[n][1]} L${VIEW_W} ${VIEW_H} Z`;
  return d;
}

/** Works out where everything goes. The clouds are made for the most the wallpaper allows and the first few are kept, so more or fewer clouds never moves the others. */
export function buildScene(w: WallpaperManifest, look: WallpaperLook): Scene {
  const variant = w.variants.find((v) => v.id === look.variant) ?? w.variants[0];
  const rnd = seeded(w.id);

  const orbAt = { x: 1050 + rnd() * 320, y: 150 + rnd() * 110, r: 78 + rnd() * 26 };

  const stars: SceneStar[] = Array.from({ length: w.stars }, () => ({ x: Math.round(rnd() * VIEW_W), y: Math.round(rnd() * VIEW_H * 0.62), r: 0.9 + rnd() * 1.7, duration: 3 + rnd() * 5, delay: -rnd() * 8 }));

  const cloudsAll: SceneCloud[] = Array.from({ length: w.clouds.max }, (_, i) => {
    const row = (i % 6) / 6;
    return {
      x: Math.round(rnd() * VIEW_W),
      y: Math.round(50 + row * 360 + rnd() * 70),
      scale: 0.6 + rnd() * 1.0,
      opacity: 0.55 + rnd() * 0.4,
      duration: 190 + rnd() * 170
    };
  });
  const clouds = cloudsAll.slice(0, Math.max(0, Math.min(look.clouds, w.clouds.max)));

  const hills: SceneHill[] = [];
  for (let i = 0; i < w.hills; i++) {
    const depth = w.hills === 1 ? 1 : i / (w.hills - 1); // 0 = farthest, 1 = nearest
    hills.push({
      d: hillPath(rnd, VIEW_H * (0.66 + 0.1 * i) + 30, 36 + 24 * i),
      fill: mixHex(variant.sky[2], variant.ground, 0.35 + 0.65 * depth)
    });
  }

  const falls = w.motes.kind === 'snow' || w.motes.kind === 'petals';
  const rises = w.motes.kind === 'lanterns' || w.motes.kind === 'bubbles';
  const size = w.motes.kind === 'snow' ? [2, 5] : w.motes.kind === 'petals' ? [5, 9] : w.motes.kind === 'lanterns' ? [9, 16] : w.motes.kind === 'bubbles' ? [7, 20] : [2.5, 5];
  const motes: SceneMote[] = Array.from({ length: w.motes.kind === 'none' ? 0 : w.motes.count }, () => {
    const dur = falls ? 18 + rnd() * 18 : rises ? 26 + rnd() * 22 : 5 + rnd() * 7;
    return {
      x: Math.round(rnd() * VIEW_W),
      // fireflies hover low; falling and rising lights are spread over the height (where they rest when nothing moves)
      y: Math.round(VIEW_H * (falls || rises ? 0.05 + rnd() * 0.9 : 0.45 + rnd() * 0.5)),
      size: size[0] + rnd() * (size[1] - size[0]),
      duration: dur,
      delay: -rnd() * dur,
      sway: 14 + rnd() * 40
    };
  });

  return { variant, style: w.clouds.style, orb: w.orb, orbAt, stars, clouds, hills, mote: w.motes.kind, motes };
}
