import { isAmbienceKind, type AmbienceKind } from './ambience';
import { get, writable, type Readable } from 'svelte/store';
import { getStorage } from './storage';
import { clamp, debounce } from './util';
import { DEFAULT_DARK_THEME, DEFAULT_THEME, applyTheme, findTheme, isThemeChoice, systemPrefersDark, type ThemeChoice } from './themes';
import { DEFAULT_APP_ICON, isAppIcon, type AppIconId } from './appIcon';
import { sanitizeAvatar, sanitizeLooks, type AvatarConfig, type SavedLook } from '../features/avatar/avatar';
import { cleanFrame, isFrame } from '../features/avatar/frames';
import { DEFAULT_NARRATOR_SPEED, DEFAULT_NARRATOR_VOICE, clampSpeed, isVoice, sanitizeSavedCasts, withoutNarrator, type SavedCasts } from '../features/voices/casts';
import { isPaintMode, modeFromLegacy, type PaintMode } from '../features/painting/paintMode';
import { sanitizeWallpaperLooks, type WallpaperLook } from './wallpaper';
import { ID_RE } from './manifests';

export const SETTINGS_PATH = 'settings.json';
export const SETTINGS_SCHEMA = 3;

export const MOODS = ['default', 'relaxed', 'chill', 'cozy', 'dreamy'] as const;
export type Mood = (typeof MOODS)[number];
export const MUSIC_MOODS = ['morning', 'garden', 'rain', 'night'] as const;
export type MusicMood = (typeof MUSIC_MOODS)[number];

export interface Settings {
  schema: number;
  // General
  stayInsideLines: boolean;
  /** How paint behaves on coloring pages (1.6.1): inside the lines, anywhere, or tap-to-fill. */
  paintMode: PaintMode;
  showBrushCursor: boolean;
  confirmBeforeReset: boolean;
  // Display
  uiScale: number; // 0.85 - 1.4
  lowPowerMode: boolean;
  fps30: boolean;
  /** Reading size in Cozy Stories and Story Adventures (1 = normal). */
  storyFontScale: number; // 0.9 - 1.7
  /** Visual theme (v1.3). 'system' follows the operating system light/dark setting. */
  theme: ThemeChoice;
  /** The light and the dark theme used last, so a wallpaper look can bring back the right one. */
  lastLightTheme: string;
  lastDarkTheme: string;
  /** Choosing a dark wallpaper look switches to the last dark theme, and a light look to the last light one. */
  themeFollowsWallpaper: boolean;
  /** Which little cloud icon to show in the window, taskbar and the app's corner logo (v1.4). */
  appIcon: AppIconId;
  /** The player's avatar, or null until one has been chosen. */
  avatar: AvatarConfig | null;
  /** Show the drawn avatar, or the picture the person chose from their computer. */
  avatarMode: 'drawn' | 'picture';
  /** The frame around the avatar ('none' for no frame). */
  avatarFrame: string;
  /** When the saved picture was made (0 = there is none); used to know when to read it again. */
  avatarPicture: number;
  /** Looks the person saved to come back to. */
  avatarLooks: SavedLook[];
  /** Earned avatar frames the person has already been told about (null until first checked). */
  avatarFramesSeen: string[] | null;
  /** Story voices: the narrator's voice and speed, and what the reader chose for each character of each story. */
  voiceNarrator: string;
  voiceNarratorSpeed: number;
  voiceCasts: SavedCasts;
  /** How fast a ready-made recording is played (1 = as recorded). Pitch stays the same. */
  recordingSpeed: number;
  /** The wallpaper behind the app: an id from an installed pack, or 'none' for the plain colors of the theme. */
  wallpaper: string;
  /** What was chosen for each wallpaper (variant, clouds, softness, still). */
  wallpaperLooks: Record<string, WallpaperLook>;
  /** Wallpapers the person has already been told about (null until first checked). */
  wallpapersSeen: string[] | null;
  /** One-tap feeling preset (v1.3): shapes music, ambience, sound softness and ambient speed. */
  mood: Mood;
  // Accessibility
  reducedMotion: boolean;
  disableParticles: boolean;
  highContrast: boolean;
  // Audio (0..1)
  muted: boolean;
  volumeMaster: number;
  volumeMusic: number;
  volumeAmbience: number;
  volumeEffects: number;
  volumePainting: number;
  musicOn: boolean;
  musicMood: MusicMood;
  /** true: a mood preset (Relaxed, Chill, ...) chooses the track; false: the track picked in Settings plays. */
  musicFollowsMood: boolean;
  ambienceOn: boolean;
  /** Which background sound plays when ambienceOn is true (rain, waves, breeze and so on). */
  ambienceKind: AmbienceKind;
  // Updates
  checkUpdatesOnStartup: boolean;
  lastUpdateCheck: number; // epoch ms, 0 = never
  dismissedUpdates: string[];
  // Painting memory
  paletteId: string;
  lastColor: string;
  brushSize: number;
}

export const DEFAULT_SETTINGS: Settings = {
  schema: SETTINGS_SCHEMA,
  stayInsideLines: true,
  paintMode: 'inside',
  showBrushCursor: true,
  confirmBeforeReset: true,
  uiScale: 1,
  lowPowerMode: false,
  fps30: false,
  storyFontScale: 1.1,
  theme: DEFAULT_THEME,
  lastLightTheme: DEFAULT_THEME,
  lastDarkTheme: DEFAULT_DARK_THEME,
  themeFollowsWallpaper: true,
  appIcon: DEFAULT_APP_ICON,
  avatar: null,
  avatarMode: 'drawn',
  avatarFrame: 'none',
  avatarPicture: 0,
  avatarLooks: [],
  avatarFramesSeen: null,
  voiceNarrator: DEFAULT_NARRATOR_VOICE,
  voiceNarratorSpeed: DEFAULT_NARRATOR_SPEED,
  voiceCasts: {},
  recordingSpeed: 1,
  wallpaper: 'none',
  wallpaperLooks: {},
  wallpapersSeen: null,
  mood: 'default',
  reducedMotion: false,
  disableParticles: false,
  highContrast: false,
  muted: false,
  volumeMaster: 0.7,
  volumeMusic: 0.5,
  volumeAmbience: 0.3,
  volumeEffects: 0.6,
  volumePainting: 0.4,
  musicOn: true,
  musicMood: 'morning',
  musicFollowsMood: true,
  ambienceOn: false,
  ambienceKind: 'hush',
  checkUpdatesOnStartup: true,
  lastUpdateCheck: 0,
  dismissedUpdates: [],
  paletteId: 'cloud_morning',
  lastColor: '#a9d4f5',
  brushSize: 18
};

function voiceFields(r: Record<string, unknown>, d: Settings): Pick<Settings, 'voiceNarrator' | 'voiceNarratorSpeed' | 'voiceCasts'> {
  const old = typeof r.schema === 'number' && r.schema < 3;
  let voice = isVoice(r.voiceNarrator) ? r.voiceNarrator : d.voiceNarrator;
  let speed = clampSpeed(r.voiceNarratorSpeed ?? d.voiceNarratorSpeed);
  let casts = sanitizeSavedCasts(r.voiceCasts);
  if (old) {
    if (voice === 'af_nicole') voice = DEFAULT_NARRATOR_VOICE;
    speed = Math.min(speed, DEFAULT_NARRATOR_SPEED);
    casts = withoutNarrator(casts);
  }
  return { voiceNarrator: voice, voiceNarratorSpeed: speed, voiceCasts: casts };
}

const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const num = (v: unknown, d: number, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d;
const str = (v: unknown, d: string) => (typeof v === 'string' && v.length > 0 && v.length < 200 ? v : d);

/** Merges untrusted/old data onto the defaults. Unknown keys are dropped. */
export function sanitizeSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    schema: SETTINGS_SCHEMA,
    stayInsideLines: bool(r.stayInsideLines, d.stayInsideLines),
    paintMode: isPaintMode(r.paintMode) ? r.paintMode : modeFromLegacy(r.stayInsideLines),
    showBrushCursor: bool(r.showBrushCursor, d.showBrushCursor),
    confirmBeforeReset: true, // reset confirmation is mandatory
    uiScale: num(r.uiScale, d.uiScale, 0.85, 1.4),
    lowPowerMode: bool(r.lowPowerMode, d.lowPowerMode),
    fps30: bool(r.fps30, d.fps30),
    storyFontScale: num(r.storyFontScale, d.storyFontScale, 0.9, 1.7),
    theme: isThemeChoice(r.theme) ? r.theme : d.theme,
    lastLightTheme: isThemeChoice(r.lastLightTheme) && r.lastLightTheme !== 'system' ? r.lastLightTheme : d.lastLightTheme,
    lastDarkTheme: isThemeChoice(r.lastDarkTheme) && r.lastDarkTheme !== 'system' ? r.lastDarkTheme : d.lastDarkTheme,
    themeFollowsWallpaper: bool(r.themeFollowsWallpaper, d.themeFollowsWallpaper),
    appIcon: isAppIcon(r.appIcon) ? r.appIcon : d.appIcon,
    avatar: sanitizeAvatar(r.avatar),
    avatarMode: r.avatarMode === 'picture' ? 'picture' : 'drawn',
    avatarFrame: cleanFrame(r.avatarFrame),
    avatarPicture: typeof r.avatarPicture === 'number' && Number.isFinite(r.avatarPicture) && r.avatarPicture > 0 ? Math.floor(r.avatarPicture) : 0,
    avatarLooks: sanitizeLooks(r.avatarLooks, isFrame),
    avatarFramesSeen: Array.isArray(r.avatarFramesSeen) ? [...new Set(r.avatarFramesSeen.filter((x): x is string => typeof x === 'string' && isFrame(x)))] : null,
    // Settings saved before 2.2.1 used a faster reading pace and Nicole as the usual voice. Once, when the file is
    // upgraded, the narrator moves to the calm bedtime pace (a pace chosen to be even slower is kept), the old default
    // voice becomes the new one, and the narrator choices made inside single stories are dropped so that the voice and
    // speed chosen in Settings apply to every story again. After that the choices are the person's own.
    ...voiceFields(r, d),
    recordingSpeed: num(r.recordingSpeed, d.recordingSpeed, 0.5, 2),
    wallpaper: typeof r.wallpaper === 'string' && (r.wallpaper === 'none' || ID_RE.test(r.wallpaper)) ? r.wallpaper : d.wallpaper,
    wallpaperLooks: sanitizeWallpaperLooks(r.wallpaperLooks),
    wallpapersSeen: Array.isArray(r.wallpapersSeen) ? [...new Set(r.wallpapersSeen.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)))].slice(0, 100) : null,
    mood: (MOODS as readonly string[]).includes(r.mood as string) ? (r.mood as Mood) : d.mood,
    reducedMotion: bool(r.reducedMotion, d.reducedMotion),
    disableParticles: bool(r.disableParticles, d.disableParticles),
    highContrast: bool(r.highContrast, d.highContrast),
    muted: bool(r.muted, d.muted),
    volumeMaster: num(r.volumeMaster, d.volumeMaster, 0, 1),
    volumeMusic: num(r.volumeMusic, d.volumeMusic, 0, 1),
    volumeAmbience: num(r.volumeAmbience, d.volumeAmbience, 0, 1),
    volumeEffects: num(r.volumeEffects, d.volumeEffects, 0, 1),
    volumePainting: num(r.volumePainting, d.volumePainting, 0, 1),
    // Settings saved by 1.2 or older have music "off" only because it used to be off by default.
    // Background music is a headline feature of 1.3, so it is switched on once, when the file is
    // upgraded; from then on the sidebar toggle (or Settings) is the user's choice and is kept.
    musicOn: typeof r.schema === 'number' && r.schema < 2 ? true : bool(r.musicOn, d.musicOn),
    musicMood: (MUSIC_MOODS as readonly string[]).includes(r.musicMood as string) ? (r.musicMood as MusicMood) : d.musicMood,
    musicFollowsMood: bool(r.musicFollowsMood, d.musicFollowsMood),
    ambienceOn: bool(r.ambienceOn, d.ambienceOn),
    ambienceKind: isAmbienceKind(r.ambienceKind) ? r.ambienceKind : d.ambienceKind,
    checkUpdatesOnStartup: bool(r.checkUpdatesOnStartup, d.checkUpdatesOnStartup),
    lastUpdateCheck: num(r.lastUpdateCheck, 0, 0, Number.MAX_SAFE_INTEGER),
    dismissedUpdates: Array.isArray(r.dismissedUpdates)
      ? r.dismissedUpdates.filter((x): x is string => typeof x === 'string').slice(-50)
      : [],
    paletteId: str(r.paletteId, d.paletteId),
    lastColor: typeof r.lastColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.lastColor) ? r.lastColor : d.lastColor,
    brushSize: num(r.brushSize, d.brushSize, 2, 120)
  };
}

const store = writable<Settings>({ ...DEFAULT_SETTINGS });
export const settings: Readable<Settings> = { subscribe: store.subscribe };

let loaded = false;
let lastSaveError: unknown = null;

export async function loadSettings(): Promise<Settings> {
  try {
    const storage = await getStorage();
    const text = await storage.readText(SETTINGS_PATH);
    store.set(sanitizeSettings(text ? JSON.parse(text) : {}));
  } catch (err) {
    console.warn('Could not read settings, using defaults', err);
    store.set({ ...DEFAULT_SETTINGS });
  }
  loaded = true;
  return get(store);
}

export async function saveSettingsNow(): Promise<void> {
  try {
    const storage = await getStorage();
    await storage.writeText(SETTINGS_PATH, JSON.stringify(get(store), null, 2));
    lastSaveError = null;
  } catch (err) {
    lastSaveError = err;
    console.warn('Could not save settings', err);
  }
}

const saveSoon = debounce(() => void saveSettingsNow(), 400);

export function updateSettings(patch: Partial<Settings>): void {
  store.update((s) => sanitizeSettings({ ...s, ...rememberTone(patch) }));
  if (loaded) saveSoon();
}

/** Choosing a theme also remembers it as the last light or last dark one. */
function rememberTone(patch: Partial<Settings>): Partial<Settings> {
  if (typeof patch.theme !== 'string' || patch.theme === 'system') return patch;
  const t = findTheme(patch.theme);
  if (!t) return patch;
  return t.dark ? { lastDarkTheme: t.id, ...patch } : { lastLightTheme: t.id, ...patch };
}

export function resetSettings(): void {
  store.set({ ...DEFAULT_SETTINGS });
  saveSoon();
}

export function settingsSaveError() {
  return lastSaveError;
}

/** Test hook. */
export function __resetSettingsForTests() {
  store.set({ ...DEFAULT_SETTINGS });
  loaded = false;
}

export function getSettings(): Settings {
  return get(store);
}

/** True when ambient/decorative motion should be suppressed. */
export function motionReduced(s: Settings = get(store)): boolean {
  return s.reducedMotion;
}

export function applySettingsToDocument(s: Settings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.motion = s.reducedMotion || s.lowPowerMode ? 'reduced' : 'full';
  root.dataset.contrast = s.highContrast ? 'high' : 'normal';
  root.dataset.particles = s.disableParticles || s.lowPowerMode ? 'off' : 'on';
  applyTheme(s.theme, s.highContrast, systemPrefersDark());
}
