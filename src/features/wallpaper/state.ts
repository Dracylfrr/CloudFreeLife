/**
 * The wallpapers a person has and which one is showing. A wallpaper arrives inside a pack (the premium story
 * packs carry them); some are open straight away and some are earned by reading every story of a series.
 * Nothing here is a score or a timer: once a wallpaper is earned it stays earned.
 */
import { derived, get } from 'svelte/store';
import { catalog } from '../../core/content/registry';
import { toast } from '../../core/feedback';
import { navigate } from '../../core/router';
import { getSettings, settings, updateSettings } from '../../core/settings';
import { DEFAULT_DARK_THEME, DEFAULT_THEME, findTheme, resolveTheme, systemPrefersDark, themeById, type Theme } from '../../core/themes';
import { WASH_MIN, lookIsDark, resolveLook, wallpaperStatus, washFloor, type WallpaperLook, type WallpaperManifest, type WallpaperStatus, type WallpaperVariant } from '../../core/wallpaper';
import { storyProgress } from '../stories/progress';

export interface WallpaperEntry {
  w: WallpaperManifest;
  status: WallpaperStatus;
}

/** Every wallpaper that is installed, open or not yet earned. */
export const wallpapers = derived([catalog, storyProgress], ([c, p]): WallpaperEntry[] => c.wallpapers.map((l) => ({ w: l.manifest, status: wallpaperStatus(l.manifest, p) })));

export interface ActiveWallpaper {
  w: WallpaperManifest;
  look: WallpaperLook;
}

/** The wallpaper to draw now, or null: none chosen, its pack was removed, or it has not been earned. */
export const activeWallpaper = derived([wallpapers, settings], ([list, s]): ActiveWallpaper | null => {
  if (s.wallpaper === 'none') return null;
  const e = list.find((x) => x.w.id === s.wallpaper);
  if (!e || !e.status.unlocked) return null;
  return { w: e.w, look: resolveLook(e.w, s.wallpaperLooks[e.w.id]) };
});

/** The least wash that keeps the small text readable on this look in the theme that is showing. */
export function wallpaperFloor(v: WallpaperVariant, themeChoice: string): number {
  const t = resolveTheme(themeChoice, systemPrefersDark());
  const page = t.vars['--bg-a'];
  const ink = t.vars['--ink-soft'];
  const isHex = (s: string | undefined): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
  if (!isHex(page) || !isHex(ink)) return WASH_MIN;
  return washFloor([...v.sky, v.cloud, v.ground], page, ink);
}

/** Chooses a wallpaper ('none' for the plain colors). A wallpaper that is not yet earned cannot be chosen. */
export function chooseWallpaper(id: string): boolean {
  if (id !== 'none') {
    const e = get(wallpapers).find((x) => x.w.id === id);
    if (!e || !e.status.unlocked) return false;
  }
  updateSettings({ wallpaper: id });
  if (id !== 'none') {
    const e = get(wallpapers).find((x) => x.w.id === id);
    if (e) matchThemeToLook(e.w);
  }
  return true;
}

/** Changes some of the choices for one wallpaper and keeps the rest. */
export function changeLook(w: WallpaperManifest, patch: Partial<WallpaperLook>) {
  const s = getSettings();
  const now = resolveLook(w, s.wallpaperLooks[w.id]);
  updateSettings({ wallpaperLooks: { ...s.wallpaperLooks, [w.id]: resolveLook(w, { ...now, ...patch }) } });
  if (patch.variant && getSettings().wallpaper === w.id) matchThemeToLook(w);
}

/**
 * When a wallpaper or one of its looks is chosen, the theme follows it: a night look brings back the dark theme used
 * last, and a day look the light one. Nothing changes when the theme already suits the look, or when the person turned
 * this off. Returns the theme it switched to, or null.
 */
export function matchThemeToLook(w: WallpaperManifest): Theme | null {
  const s = getSettings();
  if (!s.themeFollowsWallpaper) return null;
  const look = resolveLook(w, s.wallpaperLooks[w.id]);
  const v = w.variants.find((x) => x.id === look.variant) ?? w.variants[0];
  if (!v) return null;
  const wantDark = lookIsDark(v);
  const now = resolveTheme(s.theme, systemPrefersDark());
  if (now.dark === wantDark) return null;
  const remembered = findTheme(wantDark ? s.lastDarkTheme : s.lastLightTheme);
  const target = remembered && remembered.dark === wantDark ? remembered : themeById(wantDark ? DEFAULT_DARK_THEME : DEFAULT_THEME);
  const before = s.theme;
  // the theme being left is remembered too (Follow System is not a theme of its own), so the other kind of look brings it back
  const keep = s.theme === 'system' ? {} : now.dark ? { lastDarkTheme: now.id } : { lastLightTheme: now.id };
  updateSettings({ ...keep, theme: target.id });
  toast(`Switched to ${target.name} to suit this look`, 'info', 6000, { label: 'Undo', run: () => updateSettings({ theme: before }) });
  return target;
}

/**
 * Starts watching for newly earned wallpapers and says so, once each. The first time it sees any wallpaper
 * it only notes what is already open, so someone who has read for a long time is not met by a pile of messages.
 */
export function startWallpaperWatcher(): () => void {
  return wallpapers.subscribe((list) => {
    if (!list.length) return;
    const open = list.filter((e) => e.status.unlocked).map((e) => e.w.id);
    const seen = getSettings().wallpapersSeen;
    if (seen === null) {
      updateSettings({ wallpapersSeen: open });
      return;
    }
    const fresh = list.filter((e) => e.status.unlocked && !seen.includes(e.w.id));
    if (!fresh.length) return;
    updateSettings({ wallpapersSeen: [...seen, ...fresh.map((e) => e.w.id)] });
    // only the ones that were earned by reading are announced; ones that simply came with a pack are just there
    const earned = fresh.filter((e) => e.w.unlock);
    if (!earned.length) return;
    const text = earned.length === 1 ? `New wallpaper unlocked: ${earned[0].w.name}` : `${earned.length} new wallpapers unlocked: ${earned.map((e) => e.w.name).join(', ')}`;
    toast(text, 'success', 8000, { label: 'See wallpapers', run: () => navigate({ name: 'settings', tab: 'display' }) });
  });
}
