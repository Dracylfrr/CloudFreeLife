import { writable } from 'svelte/store';
import { getSettings, updateSettings } from '../../core/settings';
import { NARRATOR_ID, isVoice, withoutNarrator } from './casts';

/** The window for choosing the voice (and speed) of one story. Mounted once, in the app shell. */
export interface VoicesTarget {
  storyId: string;
  title: string;
}
export const voicesPanel = writable<VoicesTarget | null>(null);
export const openVoices = (t: VoicesTarget) => voicesPanel.set(t);
export const closeVoices = () => voicesPanel.set(null);

/** The voice that reads a story: the one chosen for that story, or else the one chosen for every story. */
export function narratorFor(storyId: string): string {
  const s = getSettings();
  const own = s.voiceCasts[storyId]?.[NARRATOR_ID]?.voice;
  return isVoice(own) ? own : s.voiceNarrator;
}

/** True when this story has a voice of its own. */
export const hasOwnNarrator = (storyId: string): boolean => isVoice(getSettings().voiceCasts[storyId]?.[NARRATOR_ID]?.voice);

/** Chooses the voice for this one story (saved at once; nothing to press). */
export function saveNarrator(storyId: string, voice: string) {
  const all = getSettings().voiceCasts;
  updateSettings({ voiceCasts: { ...all, [storyId]: { ...(all[storyId] ?? {}), [NARRATOR_ID]: { voice, speed: 1 } } } });
}

/** Chooses the voice for every story and adventure, and forgets the ones chosen for single stories. */
export function saveNarratorForAll(voice: string) {
  updateSettings({ voiceNarrator: voice, voiceCasts: withoutNarrator(getSettings().voiceCasts) });
}

/** Forgets the voice chosen for one story, so the one for every story reads it again. */
export function resetNarrator(storyId: string) {
  const all = getSettings().voiceCasts;
  const mine = all[storyId];
  if (!mine) return;
  const { [NARRATOR_ID]: _gone, ...rest } = mine;
  const { [storyId]: _story, ...others } = all;
  updateSettings({ voiceCasts: Object.keys(rest).length ? { ...others, [storyId]: rest } : others });
}
