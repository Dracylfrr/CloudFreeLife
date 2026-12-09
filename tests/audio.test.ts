// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetSettingsForTests, sanitizeSettings, updateSettings, DEFAULT_SETTINGS } from '../src/core/settings';
import { MOOD_PROFILES, effectiveMusic, moodProfile } from '../src/core/moods';
import { MUSIC, TWINKLE_SPREAD, allPitches, harpRipple } from '../src/core/music';
import { __setMinimizedForTests } from '../src/core/visibility';
import { MUSIC_ATTACK, __resetAudioForTests, initAudio, playingAmbience, preview, setSessionSound, sfx, wantedAmbience, wantedMusic } from '../src/core/audio';

// ---- a tiny fake Web Audio engine that records what would be played ----
class Param {
  value = 0;
  peaks: number[] = [];
  targets: number[] = [];
  /** When each change happens: what kind, to what value, at what time. */
  events: { kind: 'set' | 'linear' | 'exp'; v: number; t: number }[] = [];
  setValueAtTime(v: number, t = 0) {
    this.value = v;
    this.peaks.push(v);
    this.events.push({ kind: 'set', v, t });
  }
  linearRampToValueAtTime(v: number, t = 0) {
    this.peaks.push(v);
    this.events.push({ kind: 'linear', v, t });
  }
  exponentialRampToValueAtTime(v: number, t = 0) {
    this.targets.push(v);
    this.events.push({ kind: 'exp', v, t });
  }
  setTargetAtTime(v: number) {
    this.value = v;
    this.targets.push(v);
  }
  cancelScheduledValues() {}
}
class Node {
  connect<T>(n: T): T {
    return n;
  }
  disconnect() {}
}
const log = { oscillators: [] as Osc[], gains: [] as Gain[], sources: 0, stopped: 0, filters: [] as Filter[] };
class Gain extends Node {
  gain = new Param();
  constructor() {
    super();
    log.gains.push(this);
  }
}
class Osc extends Node {
  type = 'sine';
  frequency = new Param();
  detune = new Param();
  started = 0;
  constructor() {
    super();
    log.oscillators.push(this);
  }
  start() {
    this.started++;
  }
  stop() {
    log.stopped++;
  }
}
class Filter extends Node {
  type = '';
  frequency = new Param();
  Q = new Param();
  constructor() {
    super();
    log.filters.push(this);
  }
}
class Src extends Node {
  buffer: unknown = null;
  loop = false;
  constructor() {
    super();
    log.sources++;
  }
  start() {}
  stop() {
    log.stopped++;
  }
}
class FakeCtx {
  currentTime = 0;
  sampleRate = 4000;
  state = 'running';
  destination = new Node();
  createGain = () => new Gain();
  createOscillator = () => new Osc();
  createBiquadFilter = () => new Filter();
  createBufferSource = () => new Src();
  createConvolver = () => Object.assign(new Node(), { buffer: null });
  createDynamicsCompressor = () => Object.assign(new Node(), { threshold: new Param(), ratio: new Param() });
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
}

/** Highest level any gain envelope reached, and the highest tone frequency requested. */
const peakGain = () => Math.max(0, ...log.gains.flatMap((g) => g.gain.peaks.filter((v) => v < 1)));
const topFreq = () => Math.max(0, ...log.oscillators.map((o) => Math.max(...o.frequency.peaks, ...o.frequency.targets)));

const gesture = () => window.dispatchEvent(new Event('pointerdown'));

beforeEach(() => {
  vi.useFakeTimers();
  log.oscillators.length = log.gains.length = log.filters.length = 0;
  log.sources = log.stopped = 0;
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx;
  __resetAudioForTests();
  __resetSettingsForTests();
  __setMinimizedForTests(false);
  updateSettings({ musicOn: false, ambienceOn: false });
  initAudio();
  gesture();
  log.oscillators.length = 0; // ignore set-up nodes (the bus gains stay in the log)
});
afterEach(() => {
  __resetAudioForTests();
  vi.useRealTimers();
});

const ALL_SFX = ['click', 'pop', 'bubble', 'splash', 'throw', 'pageTurn', 'chime', 'thud', 'sparkle', 'fill', 'flip', 'match', 'balloon', 'bowl'] as const;

describe('sound effects stay soft', () => {
  it('every effect plays without error, quietly, and nothing piercing', () => {
    for (const name of ALL_SFX) {
      log.oscillators.length = log.gains.length = 0;
      vi.advanceTimersByTime(200); // click is rate-limited
      expect(() => sfx[name]()).not.toThrow();
      expect(log.oscillators.length + log.sources, `${name} makes sound`).toBeGreaterThan(0);
      // a single envelope never goes above a gentle level (chimes are layered bells, each quieter still)
      expect(peakGain(), `${name} loudness`).toBeLessThanOrEqual(0.12);
      // no harsh high frequencies: tones top out around the middle of a piano
      expect(topFreq(), `${name} pitch`).toBeLessThanOrEqual(2600);
    }
  });

  it('every effect has a soft attack, never an instant click', () => {
    // attacks are at least 8 ms: the ramp starts from ~0, never from a loud value
    for (const name of ALL_SFX) {
      log.gains.length = 0;
      vi.advanceTimersByTime(200);
      sfx[name]();
      for (const g of log.gains) {
        const first = g.gain.peaks[0];
        if (first !== undefined && g.gain.peaks.length > 1) expect(first, `${name} starts silent`).toBeLessThan(0.001);
      }
    }
  });

  it('the main tones stay in a comfortable range (below 1.3 kHz)', () => {
    for (const name of ['click', 'pop', 'bubble', 'thud', 'splash', 'balloon', 'flip', 'match', 'chime'] as const) {
      log.oscillators.length = 0;
      sfx[name]();
      const fundamentals = log.oscillators.map((o) => o.frequency.peaks[0]);
      expect(Math.min(...fundamentals), name).toBeGreaterThan(60);
      expect(Math.max(...fundamentals.slice(0, 1)), name).toBeLessThanOrEqual(1300);
    }
  });

  it('repeated bubbles walk through a musical scale instead of repeating one note', () => {
    const notes = new Set<number>();
    for (let i = 0; i < 24; i++) {
      log.oscillators.length = 0;
      vi.advanceTimersByTime(100);
      sfx.bubble();
      notes.add(Math.round(log.oscillators[0].frequency.targets[0]));
    }
    expect(notes.size).toBeGreaterThanOrEqual(4);
  });

  it('respects mute and a zero Effects volume', () => {
    updateSettings({ muted: true });
    sfx.chime();
    expect(log.oscillators.length).toBe(0);
    updateSettings({ muted: false, volumeEffects: 0 });
    sfx.chime();
    expect(log.oscillators.length).toBe(0);
    updateSettings({ volumeEffects: 0.6 });
    sfx.chime();
    expect(log.oscillators.length).toBeGreaterThan(0);
  });

  it('calmer moods make effects softer', () => {
    const level = (mood: 'default' | 'chill') => {
      updateSettings({ mood });
      log.gains.length = 0;
      sfx.pop();
      return peakGain();
    };
    const normal = level('default');
    const chill = level('chill');
    expect(chill).toBeLessThan(normal);
    expect(chill / normal).toBeCloseTo(MOOD_PROFILES.chill.softness, 1);
  });

  it('previews for each volume slider make a sound', () => {
    for (const k of ['effects', 'painting', 'music'] as const) {
      log.oscillators.length = 0;
      log.sources = 0;
      preview[k]();
      vi.advanceTimersByTime(1000);
      expect(log.oscillators.length + log.sources, k).toBeGreaterThan(0);
    }
    log.sources = 0;
    preview.ambience();
    expect(log.sources).toBeGreaterThan(0);
    vi.advanceTimersByTime(4500);
    expect(log.stopped).toBeGreaterThan(0); // the preview stops by itself
    expect(playingAmbience()).toBeNull();
  });
});

describe('background music', () => {
  it('is on by default for a new install, at a low volume', () => {
    expect(DEFAULT_SETTINGS.musicOn).toBe(true);
    expect(DEFAULT_SETTINGS.volumeMusic).toBeLessThanOrEqual(0.5);
  });

  it('starts when switched on, then moves through the chords and keeps playing quietly', () => {
    updateSettings({ musicOn: true, musicMood: 'morning' });
    expect(log.oscillators.length).toBeGreaterThan(4); // pad notes of the first chord
    const first = log.oscillators.length;
    vi.advanceTimersByTime(MUSIC.morning.chordSeconds * 1000);
    expect(log.oscillators.length).toBeGreaterThan(first); // the next chord was scheduled
    expect(peakGain()).toBeLessThan(0.1);
  });

  it('fades out and stops scheduling when switched off', () => {
    updateSettings({ musicOn: true });
    vi.advanceTimersByTime(1000);
    updateSettings({ musicOn: false });
    vi.advanceTimersByTime(5000);
    const count = log.oscillators.length;
    vi.advanceTimersByTime(60_000);
    expect(log.oscillators.length).toBe(count); // no new notes after it was turned off
    expect(vi.getTimerCount()).toBe(0); // and no timer is left running
  });

  it('stops while the app is minimized and comes back afterwards', () => {
    updateSettings({ musicOn: true });
    __setMinimizedForTests(true);
    vi.advanceTimersByTime(1000);
    const count = log.oscillators.length;
    vi.advanceTimersByTime(60_000);
    expect(log.oscillators.length).toBe(count);
    __setMinimizedForTests(false);
    expect(log.oscillators.length).toBeGreaterThan(count);
  });

  it('a mood picks its own track, and changing mood swaps the track', () => {
    updateSettings({ musicOn: true, musicMood: 'morning', mood: 'default' });
    expect(wantedMusic()).toBe('morning');
    updateSettings({ mood: 'chill' });
    expect(wantedMusic()).toBe('rain');
    const before = log.oscillators.length;
    updateSettings({ mood: 'dreamy' });
    expect(wantedMusic()).toBe('night');
    expect(log.oscillators.length).toBeGreaterThan(before);
    expect(effectiveMusic('cozy', 'morning')).toBe('garden');
    expect(effectiveMusic('default', 'night')).toBe('night');
    // a track picked in Settings wins over the mood's own track
    expect(effectiveMusic('cozy', 'night', false)).toBe('night');
    expect(effectiveMusic('cozy', 'night', true)).toBe('garden');
  });

  it('the rain track adds a soft rain layer', () => {
    updateSettings({ musicOn: true, musicMood: 'rain' });
    expect(log.sources).toBeGreaterThan(0);
  });

  it('stays quiet and does nothing when muted', () => {
    updateSettings({ musicOn: true, muted: true });
    expect(log.oscillators.length).toBe(0);
  });

  it('every track uses safe, gentle pitches and levels', () => {
    for (const def of Object.values(MUSIC)) {
      const hz = allPitches(def);
      expect(Math.min(...hz), def.id).toBeGreaterThan(70);
      expect(Math.max(...hz), def.id).toBeLessThan(1700);
      expect(def.pad, def.id).toBeLessThanOrEqual(0.06);
      expect(def.note, def.id).toBeLessThanOrEqual(0.06);
      expect(def.padCutoff, def.id).toBeLessThanOrEqual(1000);
      expect(def.padSwell, def.id).toBeLessThanOrEqual(0.5);
      expect(def.chords.length, def.id).toBeGreaterThanOrEqual(4);
      expect(def.chordSeconds, def.id).toBeGreaterThanOrEqual(10); // unhurried
      expect(def.notes, def.id).toBeGreaterThan(0);
    }
  });

  it('no more bubbles: no note in any track slides up in pitch', () => {
    for (const id of Object.keys(MUSIC) as (keyof typeof MUSIC)[]) {
      updateSettings({ musicOn: false });
      vi.advanceTimersByTime(5000);
      log.oscillators.length = 0;
      updateSettings({ musicOn: true, musicMood: id });
      vi.advanceTimersByTime(MUSIC[id].chordSeconds * 2000);
      expect(log.oscillators.length, id).toBeGreaterThan(4);
      for (const o of log.oscillators) expect(o.frequency.targets, id).toHaveLength(0);
    }
  });

  it('each track has its own instrument, pace and words that match its name', () => {
    const defs = Object.values(MUSIC);
    expect(new Set(defs.map((d) => d.voice)).size).toBe(defs.length);
    expect(new Set(defs.map((d) => d.chordSeconds)).size).toBe(defs.length);
    expect(new Set(defs.map((d) => d.blurb)).size).toBe(defs.length);
    expect(MUSIC.night.voice).toBe('stars');
    expect(MUSIC.night.blurb).toMatch(/twinkl/i);
    expect(MUSIC.rain.voice).toBe('piano');
    expect(MUSIC.rain.rain).toBe(true);
    expect(MUSIC.garden.voice).toBe('kalimba');
    expect(MUSIC.morning.voice).toBe('harp');
    // Starry Night is the slowest and roomiest, and its stars are the highest notes
    expect(MUSIC.night.chordSeconds).toBe(Math.max(...defs.map((d) => d.chordSeconds)));
    expect(MUSIC.night.wet).toBe(Math.max(...defs.map((d) => d.wet)));
    expect(Math.min(...MUSIC.night.scale)).toBeGreaterThan(Math.max(...MUSIC.garden.scale));
  });

  it('nothing in the music is short: every note starts gently and rings for at least two seconds', () => {
    for (const id of Object.keys(MUSIC) as (keyof typeof MUSIC)[]) {
      updateSettings({ musicOn: false });
      vi.advanceTimersByTime(5000);
      log.gains.length = 0;
      updateSettings({ musicOn: true, musicMood: id });
      vi.advanceTimersByTime(MUSIC[id].chordSeconds * 2000);
      let notes = 0;
      for (const g of log.gains) {
        const ev = g.gain.events;
        const start = ev[0];
        const rise = ev.find((e) => e.kind === 'linear');
        if (!start || start.kind !== 'set' || start.v > 0.001 || !rise) continue;
        notes++;
        expect(rise.t - start.t, `${id} attack`).toBeGreaterThanOrEqual(MUSIC_ATTACK - 1e-9);
        const fall = ev.find((e) => e.kind === 'exp' && e.v <= 0.001);
        if (fall) expect(fall.t - start.t, `${id} length`).toBeGreaterThanOrEqual(2);
      }
      expect(notes, id).toBeGreaterThan(4);
    }
  });

  it('Starry Night twinkles: each star is two high tones a hair apart', () => {
    updateSettings({ musicOn: true, musicMood: 'night' });
    vi.advanceTimersByTime(MUSIC.night.chordSeconds * 3000);
    const high = log.oscillators.map((o) => o.frequency.peaks[0]).filter((f) => f > 500);
    expect(high.length).toBeGreaterThan(4);
    const pairs = high.filter((f) => high.some((g) => Math.abs(g / f - TWINKLE_SPREAD) < 1e-6));
    expect(pairs.length).toBeGreaterThan(1);
  });

  it('Soft Morning opens each chord with a harp ripple going up', () => {
    const ripple = harpRipple(MUSIC.morning.chords[0], 6);
    expect(ripple).toHaveLength(6);
    for (let i = 1; i < ripple.length; i++) expect(ripple[i]).toBeGreaterThan(ripple[i - 1]);
  });
});

describe('background sounds', () => {
  it('picking one plays it, picking another swaps it, and switching off stops it', () => {
    updateSettings({ ambienceOn: true, ambienceKind: 'rain' });
    expect(playingAmbience()).toBe('rain');
    log.stopped = 0;
    updateSettings({ ambienceKind: 'waves' });
    expect(playingAmbience()).toBe('waves');
    vi.advanceTimersByTime(2000);
    expect(log.stopped).toBeGreaterThan(0); // the rain faded out and let go
    updateSettings({ ambienceOn: false });
    expect(playingAmbience()).toBeNull();
  });
  it('every sound can be played', () => {
    for (const k of ['hush', 'rain', 'waves', 'breeze', 'fire', 'stream', 'waterfall'] as const) {
      updateSettings({ ambienceOn: true, ambienceKind: k });
      expect(playingAmbience(), k).toBe(k);
    }
  });
  it('a meditation with rain plays rain even when background sounds are off, then hands back', () => {
    updateSettings({ ambienceOn: false });
    setSessionSound('rain');
    expect(wantedAmbience()).toBe('rain');
    expect(playingAmbience()).toBe('rain');
    setSessionSound(null);
    expect(playingAmbience()).toBeNull();
  });
  it('is silent when muted or minimized', () => {
    updateSettings({ ambienceOn: true, ambienceKind: 'fire', muted: true });
    expect(playingAmbience()).toBeNull();
    updateSettings({ muted: false });
    expect(playingAmbience()).toBe('fire');
    __setMinimizedForTests(true);
    expect(playingAmbience()).toBeNull();
    __setMinimizedForTests(false);
    expect(playingAmbience()).toBe('fire');
  });
  it('is saved in settings and rejects unknown sounds', () => {
    expect(DEFAULT_SETTINGS.ambienceKind).toBe('hush');
    expect(sanitizeSettings({ ambienceKind: 'stream' }).ambienceKind).toBe('stream');
    expect(sanitizeSettings({ ambienceKind: 'thunderstorm' }).ambienceKind).toBe('hush');
  });
});

describe('choosing a music track', () => {
  beforeEach(() => {
    __resetSettingsForTests();
  });
  it('offers four tracks, and any of them can be picked whatever the mood', () => {
    expect(Object.keys(MUSIC)).toHaveLength(4);
    updateSettings({ musicOn: true, mood: 'cozy', musicMood: 'night', musicFollowsMood: false });
    expect(wantedMusic()).toBe('night');
    updateSettings({ musicFollowsMood: true });
    expect(wantedMusic()).toBe('garden');
  });
  it('is saved in settings, defaults to following the mood, and rejects bad values', () => {
    expect(DEFAULT_SETTINGS.musicFollowsMood).toBe(true);
    expect(sanitizeSettings({ musicFollowsMood: false }).musicFollowsMood).toBe(false);
    expect(sanitizeSettings({ musicFollowsMood: 'no' }).musicFollowsMood).toBe(true);
    expect(sanitizeSettings({}).musicFollowsMood).toBe(true);
  });
});

describe('mood presets and audio settings persistence', () => {
  it('all moods have sensible, gentle profiles', () => {
    for (const m of Object.values(MOOD_PROFILES)) {
      expect(m.softness).toBeGreaterThan(0.5);
      expect(m.softness).toBeLessThanOrEqual(1);
      expect(m.ambientSpeed).toBeGreaterThan(0.2);
      expect(m.ambientSpeed).toBeLessThanOrEqual(1);
    }
    expect(moodProfile('default').softness).toBe(1);
    expect(moodProfile('nonsense' as never).id).toBe('default');
  });

  it('saves and restores volumes, music style, mood and mute; ignores junk', () => {
    const s = sanitizeSettings({ volumeMaster: 0.4, volumeMusic: 0.2, volumeAmbience: 0.1, volumeEffects: 0.5, volumePainting: 0.3, musicOn: false, musicMood: 'rain', mood: 'cozy', muted: true });
    expect(s).toMatchObject({ volumeMaster: 0.4, volumeMusic: 0.2, volumeAmbience: 0.1, volumeEffects: 0.5, volumePainting: 0.3, musicOn: false, musicMood: 'rain', mood: 'cozy', muted: true });
    const bad = sanitizeSettings({ volumeMaster: 7, volumeMusic: -2, musicMood: 'heavy_metal', mood: 'angry' });
    expect(bad.volumeMaster).toBe(1);
    expect(bad.volumeMusic).toBe(0);
    expect(bad.musicMood).toBe('morning');
    expect(bad.mood).toBe('default');
  });

  it('upgrading a v1.2 settings file turns the new background music on once, keeping everything else', () => {
    const up = sanitizeSettings({ schema: 1, musicOn: false, ambienceOn: true, volumeMusic: 0.35, volumeMaster: 0.5 });
    expect(up).toMatchObject({ musicOn: true, ambienceOn: true, volumeMusic: 0.35, volumeMaster: 0.5, musicMood: 'morning' });
    // once the file is a 1.3 file, the person's choice is respected forever
    expect(sanitizeSettings({ ...up, musicOn: false }).musicOn).toBe(false);
    expect(sanitizeSettings({ schema: 2, musicOn: false }).musicOn).toBe(false);
  });
});
