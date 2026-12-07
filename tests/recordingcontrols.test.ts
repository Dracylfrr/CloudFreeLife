// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { DEFAULT_SETTINGS, __resetSettingsForTests, getSettings, sanitizeSettings } from '../src/core/settings';
import { MemoryStorage, setStorage } from '../src/core/storage';
import { RECORDING_SPEEDS, SKIP_SECONDS, listenRecorded, listenState, nextRecordingSpeed, paragraphNear, pauseListening, recordingActive, setRecordingSpeed, skipRecording, skipTarget, stopListening } from '../src/features/voices/player';

// three paragraphs: 0-10 s, 10-20 s, 20-40 s
const LINES: [number, number, number][] = [
  [0, 0.2, 9.8],
  [1, 10.2, 19.8],
  [2, 20.2, 39.8]
];

/** Stands in for the browser's audio element. */
class FakeAudio {
  static last: FakeAudio;
  volume = 1;
  playbackRate = 1;
  preservesPitch = false;
  currentTime = 0;
  duration = 40;
  paused = true;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeupdate: (() => void) | null = null;
  constructor(public src: string) {
    FakeAudio.last = this;
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute() {}
}

beforeEach(() => {
  setStorage(new MemoryStorage());
  __resetSettingsForTests();
  vi.stubGlobal('Audio', FakeAudio);
  URL.createObjectURL = () => 'blob:fake';
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  stopListening();
  vi.unstubAllGlobals();
});

const start = async () => {
  await listenRecorded(new Uint8Array([1, 2, 3]), LINES);
  return FakeAudio.last;
};

describe('recording controls: pure helpers', () => {
  it('offers speeds from half speed to double speed with the normal one in them, slowest first', () => {
    expect([...RECORDING_SPEEDS]).toEqual([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
    expect(RECORDING_SPEEDS).toContain(DEFAULT_SETTINGS.recordingSpeed);
  });
  it('goes through the speeds one by one and then round again', () => {
    expect(nextRecordingSpeed(0.5)).toBe(0.75);
    expect(nextRecordingSpeed(0.75)).toBe(1);
    expect(nextRecordingSpeed(1)).toBe(1.25);
    expect(nextRecordingSpeed(1.5)).toBe(1.75);
    expect(nextRecordingSpeed(1.75)).toBe(2);
    expect(nextRecordingSpeed(2)).toBe(0.5);
  });
  it('treats a speed that is not on the list as "go to the next one up"', () => {
    expect(nextRecordingSpeed(1.1)).toBe(1.25);
    expect(nextRecordingSpeed(0.6)).toBe(0.75);
    expect(nextRecordingSpeed(1.9)).toBe(2);
  });
  it('never skips before the start or past the end', () => {
    expect(skipTarget(30, -SKIP_SECONDS, 40)).toBe(15);
    expect(skipTarget(5, -SKIP_SECONDS, 40)).toBe(0);
    expect(skipTarget(30, SKIP_SECONDS, 40)).toBe(40);
    expect(skipTarget(10, SKIP_SECONDS, Infinity)).toBe(25);
    expect(skipTarget(0, -SKIP_SECONDS, Infinity)).toBe(0);
  });
});

describe('recording controls: the speed is a saved setting', () => {
  it('starts at the normal speed and keeps a good saved one', () => {
    expect(DEFAULT_SETTINGS.recordingSpeed).toBe(1);
    expect(sanitizeSettings({}).recordingSpeed).toBe(1);
    expect(sanitizeSettings({ recordingSpeed: 1.25 }).recordingSpeed).toBe(1.25);
  });
  it('replaces a speed that makes no sense, and limits an extreme one', () => {
    expect(sanitizeSettings({ recordingSpeed: 'fast' }).recordingSpeed).toBe(1);
    expect(sanitizeSettings({ recordingSpeed: NaN }).recordingSpeed).toBe(1);
    expect(sanitizeSettings({ recordingSpeed: 9 }).recordingSpeed).toBe(2);
    expect(sanitizeSettings({ recordingSpeed: 0.01 }).recordingSpeed).toBe(0.5);
  });
});

describe('recording controls: playing a recording', () => {
  it('plays at the saved speed, keeps the voice at its own pitch, and says a recording is playing', async () => {
    setRecordingSpeed(0.75);
    const a = await start();
    expect(a.playbackRate).toBe(0.75);
    expect(a.preservesPitch).toBe(true);
    expect(get(recordingActive)).toBe(true);
    expect(get(listenState).status).toBe('playing');
  });
  it('changes the speed of what is playing now and remembers it for the next story', async () => {
    const a = await start();
    setRecordingSpeed(1.5);
    expect(a.playbackRate).toBe(1.5);
    expect(getSettings().recordingSpeed).toBe(1.5);
    stopListening();
    const b = await start();
    expect(b.playbackRate).toBe(1.5);
  });
  it('jumps back and forward, and the highlight follows to the paragraph it lands in', async () => {
    const a = await start();
    a.currentTime = 27; // in paragraph 2
    skipRecording(-SKIP_SECONDS);
    expect(a.currentTime).toBe(12);
    expect(get(listenState).para).toBe(1);
    skipRecording(-SKIP_SECONDS);
    expect(a.currentTime).toBe(0);
    expect(get(listenState).para).toBe(0);
    skipRecording(SKIP_SECONDS);
    expect(a.currentTime).toBe(15);
    expect(get(listenState).para).toBe(1);
    skipRecording(SKIP_SECONDS);
    expect(a.currentTime).toBe(30);
    expect(get(listenState).para).toBe(2);
  });
  it('picks the next paragraph when it lands in a pause or before the first one', () => {
    expect(paragraphNear(LINES, 0)).toBe(0); // the first line starts at 0.2 s
    expect(paragraphNear(LINES, 10.0)).toBe(0); // the tail of paragraph 0
    expect(paragraphNear(LINES, 10.1)).toBe(1); // in the pause after it
    expect(paragraphNear(LINES, 20.1)).toBe(2); // in the pause before paragraph 2
    expect(paragraphNear(LINES, 45)).toBe(2); // after everything
    expect(paragraphNear([], 5)).toBe(-1);
  });
  it('does not run past the end when skipping forward near it', async () => {
    const a = await start();
    a.currentTime = 35;
    skipRecording(SKIP_SECONDS);
    expect(a.currentTime).toBe(40);
  });
  it('still works while paused, and stays paused', async () => {
    const a = await start();
    a.currentTime = 30;
    pauseListening();
    expect(get(listenState).status).toBe('paused');
    skipRecording(-SKIP_SECONDS);
    expect(a.currentTime).toBe(15);
    expect(get(listenState).status).toBe('paused');
    expect(get(listenState).para).toBe(1);
    expect(a.paused).toBe(true);
  });
  it('uses the length of the lines when the browser cannot say how long the recording is', async () => {
    const a = await start();
    a.duration = Infinity;
    a.currentTime = 35;
    skipRecording(SKIP_SECONDS);
    expect(a.currentTime).toBe(39.8);
  });
  it('does nothing when no recording is playing, and the controls go away when it stops', async () => {
    expect(() => skipRecording(SKIP_SECONDS)).not.toThrow();
    await start();
    expect(get(recordingActive)).toBe(true);
    stopListening();
    expect(get(recordingActive)).toBe(false);
    expect(() => skipRecording(SKIP_SECONDS)).not.toThrow();
  });
});

describe('recording controls: the Listen bar', () => {
  const bar = readFileSync('src/features/voices/ListenBar.svelte', 'utf8');
  it('shows skip and speed buttons only for a recording that is playing or paused', () => {
    expect(bar).toContain('$recordingActive && (playing || paused)');
    expect(bar).toContain('skipRecording(-SKIP_SECONDS)');
    expect(bar).toContain('skipRecording(SKIP_SECONDS)');
    expect(bar).toContain('nextRecordingSpeed($settings.recordingSpeed)');
  });
  it('gives each button a name a screen reader can say', () => {
    expect(bar).toContain('aria-label="Back {SKIP_SECONDS} seconds"');
    expect(bar).toContain('aria-label="Forward {SKIP_SECONDS} seconds"');
    expect(bar).toMatch(/aria-label="Speed /);
  });
});
