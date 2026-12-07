/**
 * Plays a ready-made recording of a story or adventure passage, highlighting the paragraph being read.
 * Nothing is made on this computer: a recording starts at once, uses almost no power and works offline.
 * It can be played from 0.5× to 2× without changing the voice, and skipped back and forward.
 */
import { get, writable } from 'svelte/store';
import { getSettings, updateSettings } from '../../core/settings';
import { paragraphAt, startOf } from './packfile';

export interface ListenState {
  status: 'idle' | 'loading' | 'playing' | 'paused' | 'error';
  /** The paragraph being read (for highlighting). */
  para: number;
  /** Which line, and how many in all. */
  index: number;
  total: number;
  message: string;
}
const IDLE: ListenState = { status: 'idle', para: -1, index: 0, total: 0, message: '' };
export const listenState = writable<ListenState>(IDLE);

let generation = 0;

const volume = () => {
  const s = getSettings();
  return s.muted ? 0 : Math.min(1, Math.max(0.05, s.volumeMaster + 0.2));
};

let rec: { audio: HTMLAudioElement; url: string; lines: readonly [number, number, number][] } | null = null;

/** True while a recording is the thing being listened to. */
export const recordingActive = writable(false);

/** The speeds the speed button goes through, slowest first. */
export const RECORDING_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const SPEED_LOW = 0.5;
export const SPEED_HIGH = 2;
/** How far the skip buttons jump, in seconds. */
export const SKIP_SECONDS = 15;

/** The offered speed after `current`, going round to the slowest again. A speed that is not on the list goes to the next one up. */
export function nextRecordingSpeed(current: number): number {
  return RECORDING_SPEEDS.find((s) => s > current + 0.001) ?? RECORDING_SPEEDS[0];
}

/** Where to be after jumping `by` seconds from `now`: never before the start, never past `end`. */
export function skipTarget(now: number, by: number, end: number): number {
  const t = now + by;
  return Math.max(0, Number.isFinite(end) ? Math.min(t, end) : t);
}

function endRecording() {
  recordingActive.set(false);
  if (!rec) return;
  const { audio, url } = rec;
  rec = null;
  audio.onended = audio.onerror = audio.ontimeupdate = null;
  audio.pause();
  audio.removeAttribute('src');
  URL.revokeObjectURL(url);
}

/** Shows that something is being got ready (for example a recording being downloaded) on the Listen strip. */
export function listenPreparing(message = '') {
  generation++;
  endRecording();
  listenState.set({ ...IDLE, status: 'loading', message });
}

/** Shows a problem on the Listen strip. */
export function listenFailed(message: string) {
  generation++;
  endRecording();
  listenState.set({ ...IDLE, status: 'error', message });
}

/** Plays a recording of a passage, from paragraph `from`. */
export async function listenRecorded(bytes: Uint8Array, lines: readonly [number, number, number][], from = 0): Promise<void> {
  const gen = ++generation;
  endRecording();
  listenState.set({ status: 'loading', para: -1, index: 0, total: lines.length, message: '' });
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'audio/ogg; codecs=opus' }));
  const audio = new Audio(url);
  audio.volume = volume();
  audio.preservesPitch = true; // slower or faster, the voice stays the same
  audio.playbackRate = clampSpeed(getSettings().recordingSpeed);
  rec = { audio, url, lines };
  recordingActive.set(true);
  audio.onended = () => {
    if (rec?.audio !== audio) return;
    endRecording();
    if (gen === generation) listenState.set(IDLE);
  };
  audio.onerror = () => {
    if (rec?.audio !== audio) return;
    endRecording();
    if (gen === generation) listenState.set({ ...IDLE, status: 'error', message: 'This recording could not be played.' });
  };
  audio.ontimeupdate = () => {
    if (gen !== generation) return;
    const para = paragraphAt(lines, audio.currentTime);
    listenState.update((s) => (s.status === 'paused' || (s.status === 'playing' && (para < 0 || para === s.para)) ? s : { ...s, status: 'playing', para: para >= 0 ? para : s.para, message: '' }));
  };
  const at = startOf(lines, from);
  if (at > 0) audio.currentTime = at;
  try {
    await audio.play();
    if (gen === generation) listenState.update((s) => (s.status === 'loading' ? { ...s, status: 'playing' } : s));
  } catch {
    if (gen === generation && rec?.audio === audio) {
      endRecording();
      listenState.set({ ...IDLE, status: 'error', message: 'This recording could not be played.' });
    }
  }
}

/** The paragraph heard at `t`, or, in a pause between paragraphs (or before the first), the one that comes next. */
export function paragraphNear(lines: readonly [number, number, number][], t: number): number {
  const at = paragraphAt(lines, t);
  if (at >= 0) return at;
  const next = lines.find(([, a]) => a > t);
  return next ? next[0] : (lines[lines.length - 1]?.[0] ?? -1);
}

/** Jumps the recording forward (or back, with a negative number) by `seconds`, and moves the highlight to where it lands. */
export function skipRecording(seconds: number) {
  if (!rec) return;
  const { audio, lines } = rec;
  const end = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (lines[lines.length - 1]?.[2] ?? Infinity);
  const at = skipTarget(audio.currentTime, seconds, end);
  audio.currentTime = at;
  const para = paragraphNear(lines, at);
  if (para >= 0) listenState.update((s) => (s.status === 'playing' || s.status === 'paused' ? { ...s, para } : s));
}

export const clampSpeed = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(SPEED_HIGH, Math.max(SPEED_LOW, v)) : 1);

/** Plays recordings at `speed` from now on (and remembers it for the next one). */
export function setRecordingSpeed(speed: number) {
  const v = clampSpeed(speed);
  updateSettings({ recordingSpeed: v });
  if (rec) rec.audio.playbackRate = v;
}

export function pauseListening() {
  if (get(listenState).status !== 'playing') return;
  rec?.audio.pause();
  listenState.update((s) => ({ ...s, status: 'paused' }));
}

export function resumeListening() {
  if (get(listenState).status !== 'paused') return;
  void rec?.audio.play();
  listenState.update((s) => ({ ...s, status: 'playing' }));
}

export function stopListening() {
  generation++;
  endRecording();
  listenState.set(IDLE);
}
