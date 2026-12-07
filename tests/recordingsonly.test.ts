// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetSettingsForTests, getSettings } from '../src/core/settings';
import { MemoryStorage, setStorage } from '../src/core/storage';
import { VOICES } from '../src/features/voices/casts';
import { clampSpeed, SPEED_HIGH, SPEED_LOW } from '../src/features/voices/player';
import { hasOwnNarrator, narratorFor, resetNarrator, saveNarrator, saveNarratorForAll } from '../src/features/voices/state';
import { measureFootprint } from '../src/features/settings/footprint';

const read = (f: string) => readFileSync(f, 'utf8');

beforeEach(() => {
  setStorage(new MemoryStorage());
  __resetSettingsForTests();
});

describe('Voices are recordings only', () => {
  it('the app no longer has a speech engine, a speech model download or a graphics-chip path', () => {
    for (const f of ['engine.ts', 'tts.worker.ts', 'acceleration.ts', 'model.ts', 'VoiceSetup.svelte']) {
      expect(existsSync(`src/features/voices/${f}`), f).toBe(false);
    }
    // the code that makes recordings stays with the author's tools, not in the app
    expect(existsSync('scripts/voices/synth.ts')).toBe(true);
    expect(existsSync('src/features/voices/synth.ts')).toBe(false);
  });

  it('nothing in the app imports the speech engine packages', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.dependencies?.['onnxruntime-web']).toBeUndefined();
    expect(pkg.dependencies?.phonemizer).toBeUndefined();
    expect(pkg.devDependencies['onnxruntime-web']).toBeDefined(); // the recording tool still needs them
    expect(pkg.scripts.build).toContain('copy-tts.mjs --remove'); // so the installer never carries the engine files
  });

  it('Listen plays a recording, downloading it on the first press', () => {
    const bar = read('src/features/voices/ListenBar.svelte');
    expect(bar).toContain('downloadPacks(');
    expect(bar).toContain('listenRecorded(');
    expect(bar).toContain('Customize');
    expect(bar).not.toContain('get voices');
    expect(bar).not.toMatch(/speakLine|startEngine|modelReady/);
  });

  it('Listen looks on this computer before going online, so a recording that is here plays even offline', () => {
    const bar = read('src/features/voices/ListenBar.svelte');
    const start = bar.slice(bar.indexOf('async function start()'));
    expect(start.indexOf('await loadPack(voice, storyId)')).toBeGreaterThan(-1);
    expect(start.indexOf('await loadPack(voice, storyId)')).toBeLessThan(start.indexOf('await getManifest(voice)'));
  });

  it('the readers do not hand the bar a cast or extra lines any more', () => {
    for (const f of ['src/features/stories/StoryReader.svelte', 'src/features/stories/AdventurePlayer.svelte']) {
      const src = read(f);
      expect(src, f).toContain('<ListenBar');
      expect(src, f).not.toMatch(/<ListenBar[^>]*(cast=|extras=)/);
    }
  });
});

describe('Speed from half to double', () => {
  it('is limited to 0.5x to 2x', () => {
    expect([SPEED_LOW, SPEED_HIGH]).toEqual([0.5, 2]);
    expect(clampSpeed(0.1)).toBe(0.5);
    expect(clampSpeed(9)).toBe(2);
    expect(clampSpeed(1.25)).toBe(1.25);
    expect(clampSpeed('fast')).toBe(1);
  });
  it('the Customize window and Settings both offer the whole range', () => {
    for (const f of ['src/features/voices/VoicesPanel.svelte', 'src/features/settings/Settings.svelte']) {
      const src = read(f);
      expect(src, f).toContain('min={SPEED_LOW}');
      expect(src, f).toContain('max={SPEED_HIGH}');
      expect(src, f).toContain('setRecordingSpeed');
    }
  });
});

describe('Choosing the voice for one story or for all', () => {
  it('starts with the voice chosen for every story', () => {
    expect(narratorFor('some_story')).toBe(getSettings().voiceNarrator);
    expect(hasOwnNarrator('some_story')).toBe(false);
  });
  it('a voice for one story changes only that story', () => {
    const other = VOICES.find((v) => v.id !== getSettings().voiceNarrator)!.id;
    saveNarrator('story_a', other);
    expect(narratorFor('story_a')).toBe(other);
    expect(hasOwnNarrator('story_a')).toBe(true);
    expect(narratorFor('story_b')).toBe(getSettings().voiceNarrator);
  });
  it('a voice for all stories (and adventures) changes every one, and forgets single-story choices', () => {
    const [a, b] = VOICES.filter((v) => v.id !== getSettings().voiceNarrator);
    saveNarrator('story_a', a.id);
    saveNarratorForAll(b.id);
    expect(narratorFor('story_a')).toBe(b.id);
    expect(narratorFor('an_adventure')).toBe(b.id);
    expect(hasOwnNarrator('story_a')).toBe(false);
  });
  it('going back to the voice for all stories forgets the one for this story only', () => {
    const other = VOICES.find((v) => v.id !== getSettings().voiceNarrator)!.id;
    saveNarrator('story_a', other);
    saveNarrator('story_b', other);
    resetNarrator('story_a');
    expect(hasOwnNarrator('story_a')).toBe(false);
    expect(narratorFor('story_b')).toBe(other);
    expect(() => resetNarrator('never_seen')).not.toThrow();
  });
  it('the Customize window offers both choices', () => {
    const panel = read('src/features/voices/VoicesPanel.svelte');
    expect(panel).toContain('Only this story');
    expect(panel).toContain('All stories and adventures');
    expect(panel).toContain('saveNarrator(');
    expect(panel).toContain('saveNarratorForAll(');
  });
});

describe('Storage', () => {
  it('offers to remove the old on-computer voices, and lists them only when they are there', async () => {
    const st = new MemoryStorage();
    setStorage(st);
    expect((await measureFootprint()).parts.find((p) => p.id === 'old-voices')).toBeUndefined();
    await st.writeBytes('voices/model.onnx', new Uint8Array(1000));
    const part = (await measureFootprint()).parts.find((p) => p.id === 'old-voices');
    expect(part?.bytes).toBe(1000);
    expect(part?.remedy).toBe('old-voices');
    const settings = read('src/features/settings/Settings.svelte');
    expect(settings).toContain("remove('voices')");
  });
  it('the Settings voices tab keeps the Kokoro notice but no longer carries the eSpeak one', () => {
    const settings = read('src/features/settings/Settings.svelte');
    expect(settings).toContain('Kokoro-82M');
    expect(settings).not.toContain('eSpeak');
  });
});
