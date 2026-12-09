// Background music is composed from data: each track is a gentle chord progression under a soft pad that glides
// between the chords, and one instrument of its own that plays over it, chosen to sound like the track's name:
//   Soft Morning  - harp ripples rising like first light
//   Quiet Garden  - a wooden kalimba playing slow little tunes
//   Rain Pause    - soft piano notes, with rain falling outside
//   Starry Night  - stars glowing and twinkling high above a deep, slow sky
// Every note starts gently and rings for seconds: nothing in the music is short, like a beep or a chirp.
// It never repeats exactly, uses no audio files (zero download size), and is deliberately quiet.
import type { MusicMood } from './settings';

/** The instrument that gives a track its own character. */
export type MusicVoice = 'harp' | 'kalimba' | 'piano' | 'stars';

export interface MusicDef {
  id: MusicMood;
  label: string;
  blurb: string;
  voice: MusicVoice;
  /** Root note of the key, in Hz. */
  root: number;
  /** Chords as semitone offsets from the root; the pad plays them one octave up. */
  chords: number[][];
  /** Seconds each chord lasts. */
  chordSeconds: number;
  /** Notes (semitones from root) the instrument may play. */
  scale: number[];
  /** Average instrument notes per chord. */
  notes: number;
  /** Instrument level (0..1, before the music volume). */
  note: number;
  /** Pad low-pass cut-off in Hz: lower is softer. */
  padCutoff: number;
  /** How much the pad slowly brightens and settles over each chord (0 = not at all). */
  padSwell: number;
  /** Pad level. */
  pad: number;
  /** 0..1: how much room echo the instrument gets. */
  wet: number;
  /** Rain falls under the music. */
  rain?: boolean;
}

export const MUSIC: Record<MusicMood, MusicDef> = {
  morning: {
    id: 'morning',
    label: 'Soft Morning',
    blurb: 'Bright harp ripples, like the first light through a window.',
    voice: 'harp',
    root: 130.81, // C3
    chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [7, 11, 14, 16]],
    chordSeconds: 10,
    scale: [12, 14, 16, 19, 21, 24, 26, 28],
    notes: 6,
    note: 0.042,
    padCutoff: 950,
    padSwell: 0.25,
    pad: 0.044,
    wet: 0.45
  },
  garden: {
    id: 'garden',
    label: 'Quiet Garden',
    blurb: 'A warm wooden kalimba playing slow little tunes in the sun.',
    voice: 'kalimba',
    root: 146.83, // D3
    chords: [[0, 4, 7, 11], [-5, -1, 2, 6], [-3, 0, 4, 7], [2, 5, 9, 12]],
    chordSeconds: 11,
    scale: [12, 14, 16, 19, 21, 24],
    notes: 5,
    note: 0.05,
    padCutoff: 700,
    padSwell: 0.1,
    pad: 0.046,
    wet: 0.3
  },
  rain: {
    id: 'rain',
    label: 'Rain Pause',
    blurb: 'Soft, slow piano notes while rain falls outside.',
    voice: 'piano',
    root: 110, // A2
    chords: [[0, 3, 7, 10, 14], [-4, 0, 3, 7], [3, 7, 10, 14], [-5, -2, 2, 5]],
    chordSeconds: 13,
    scale: [12, 15, 17, 19, 22, 24, 27],
    notes: 3,
    note: 0.046,
    padCutoff: 600,
    padSwell: 0.15,
    pad: 0.042,
    wet: 0.6,
    rain: true
  },
  night: {
    id: 'night',
    label: 'Starry Night',
    blurb: 'A deep, slow sky with stars twinkling high above.',
    voice: 'stars',
    root: 146.83, // D3
    chords: [[0, 3, 7, 10, 14], [-4, 0, 3, 7], [-7, -4, 0, 3, 7], [-5, -2, 2, 5]],
    chordSeconds: 16,
    scale: [27, 29, 31, 34, 36, 38],
    notes: 5,
    note: 0.03,
    padCutoff: 520,
    padSwell: 0.35,
    pad: 0.05,
    wet: 0.85
  }
};

export const musicDef = (m: MusicMood): MusicDef => MUSIC[m] ?? MUSIC.morning;

/** Frequency of a note `semis` semitones above `root`. */
export const noteHz = (root: number, semis: number) => root * Math.pow(2, semis / 12);

/** A star is two nearly equal tones; their slow beating is the twinkle. */
export const TWINKLE_SPREAD = 1.004;

/** The harp ripple: the chord's notes, one and two octaves above the pad, lowest first. */
export function harpRipple(chord: number[], count: number): number[] {
  const up = [...chord.map((s) => s + 12), ...chord.map((s) => s + 24)].sort((a, b) => a - b);
  return up.slice(0, Math.max(1, Math.min(up.length, count)));
}

/** Every pitch a track can ever play, for tests and safety checks. */
export function allPitches(def: MusicDef): number[] {
  const out: number[] = [];
  for (const chord of def.chords) {
    for (const s of chord) out.push(noteHz(def.root, s + 12), noteHz(def.root, s));
    if (def.voice === 'harp') for (const s of harpRipple(chord, 99)) out.push(noteHz(def.root, s));
    if (def.voice === 'piano') for (const s of chord) out.push(noteHz(def.root, s + 12));
  }
  for (const s of def.scale) out.push(noteHz(def.root, s) * (def.voice === 'stars' ? TWINKLE_SPREAD : 1));
  return out;
}
