/**
 * Background sounds (rain, waves, breeze and so on). Like the music they are made on the computer, so nothing is
 * downloaded: each one is rendered once into a few seconds of sound that loops without a seam, then simply played.
 * That keeps them nearly free to run, with no timers and no sound being made while they play.
 *
 * Every sound is built from soft noise shaped by gentle filters and slow swells. There is nothing short in them: no
 * beeps, chirps, ticks or pops, only sound that rises and falls slowly. Each one is brought to the same quiet loudness
 * so switching between them never jumps.
 */

export const AMBIENCE_KINDS = ['hush', 'rain', 'waves', 'breeze', 'fire', 'stream', 'waterfall'] as const;
export type AmbienceKind = (typeof AMBIENCE_KINDS)[number];

export interface AmbienceDef {
  id: AmbienceKind;
  label: string;
  blurb: string;
  /** Length of the loop in seconds. */
  seconds: number;
}

export const AMBIENCE: Record<AmbienceKind, AmbienceDef> = {
  hush: { id: 'hush', label: 'Soft hush', blurb: 'A soft, airy hush, like a quiet room.', seconds: 8 },
  rain: { id: 'rain', label: 'Rain', blurb: 'Steady, soft rain falling outside the window.', seconds: 12 },
  waves: { id: 'waves', label: 'Ocean waves', blurb: 'Slow waves rolling in and washing back.', seconds: 18 },
  breeze: { id: 'breeze', label: 'Breeze', blurb: 'A gentle wind that rises and settles.', seconds: 16 },
  fire: { id: 'fire', label: 'Fireplace', blurb: 'The low, warm breathing of a fire.', seconds: 12 },
  stream: { id: 'stream', label: 'Forest stream', blurb: 'Water running over little stones.', seconds: 10 },
  waterfall: { id: 'waterfall', label: 'Waterfall', blurb: 'A far-off waterfall, deep and steady.', seconds: 12 }
};

export const isAmbienceKind = (v: unknown): v is AmbienceKind => typeof v === 'string' && (AMBIENCE_KINDS as readonly string[]).includes(v);

/** The quiet loudness every sound is brought to (root mean square), and the highest any sample may reach. */
export const AMBIENCE_RMS = 0.12;
export const AMBIENCE_PEAK = 0.6;
/** How long the end of a loop is blended into its start, in seconds. */
const SEAM = 1;

/** A small, repeatable random source, so a sound is the same each time it is made (and tests can check it). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One-pole low-pass coefficient for a cut-off in Hz. */
const lpk = (hz: number, sr: number) => 1 - Math.exp((-2 * Math.PI * Math.min(hz, sr * 0.45)) / sr);

/** A state-variable band-pass filter whose centre can move every sample. */
function bandpass(sr: number) {
  let low = 0;
  let band = 0;
  return (x: number, hz: number, q: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, sr * 0.2)) / sr);
    const damp = 1 / Math.max(0.5, q);
    low += f * band;
    const high = x - low - damp * band;
    band += f * high;
    return band;
  };
}

/** Pink noise (Paul Kellet's filter): softer than white noise, like steady rain or wind. */
function pinkNoise(r: () => number) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  return () => {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    const out = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
    return out * 0.11;
  };
}

/** Brown noise: deep and rounded, like distant surf or the low roar of a fire. */
function brownNoise(r: () => number) {
  let last = 0;
  return () => {
    last = (last + 0.02 * (r() * 2 - 1)) / 1.02;
    return last * 3.5;
  };
}

/** A slow swell that repeats a whole number of times in the loop, so it meets itself at the seam. */
const swell = (i: number, n: number, cycles: number, phase = 0) => 0.5 - 0.5 * Math.cos((2 * Math.PI * cycles * i) / n + phase);

type Maker = (n: number, sr: number, r: () => number) => Float32Array;

const MAKERS: Record<AmbienceKind, Maker> = {
  // The hush the app always had: deep noise, rounded off, breathing slowly.
  hush(n, sr, r) {
    const out = new Float32Array(n);
    const brown = brownNoise(r);
    const k = lpk(520, sr);
    let y = 0;
    for (let i = 0; i < n; i++) {
      y += k * (brown() - y);
      out[i] = y * (0.75 + 0.25 * swell(i, n, 1));
    }
    return out;
  },

  // A soft bed of rain with a low murmur under it. The patter is part of the sound, never single drops.
  rain(n, sr, r) {
    const out = new Float32Array(n);
    const pink = pinkNoise(r);
    const brown = brownNoise(r);
    const kLo = lpk(5000, sr);
    const kHi = lpk(500, sr);
    const kRumble = lpk(260, sr);
    const kEven = lpk(6, sr); // the rain gets a little heavier and lighter, smoothly
    let lo = 0, hi = 0, rumble = 0, even = 0, aim = 1, next = 0;
    for (let i = 0; i < n; i++) {
      if (i >= next) {
        aim = 0.8 + r() * 0.4;
        next = i + Math.floor(sr * (0.4 + r() * 0.8));
      }
      even += kEven * (aim - even);
      lo += kLo * (pink() - lo);
      hi += kHi * (lo - hi);
      rumble += kRumble * (brown() - rumble);
      out[i] = (lo - hi) * even * (0.85 + 0.15 * swell(i, n, 2)) + rumble * 0.35;
    }
    return out;
  },

  // Waves: deep noise that grows brighter and louder as a wave rolls in, breaks, then washes back with a hiss.
  waves(n, sr, r) {
    const out = new Float32Array(n);
    const brown = brownNoise(r);
    const pink = pinkNoise(r);
    const seconds = n / sr;
    const waves = Math.max(1, Math.round(seconds / 9)); // about one wave every nine seconds
    let y = 0, h = 0;
    const kHiss = lpk(3000, sr);
    for (let i = 0; i < n; i++) {
      const pos = ((i / n) * waves) % 1; // 0..1 through this wave
      // rise slowly, break at about 45%, then a long wash back
      const env = pos < 0.45 ? Math.pow(pos / 0.45, 2) : Math.exp(-(pos - 0.45) * 4.2);
      const cut = 180 + env * 1400;
      y += lpk(cut, sr) * (brown() - y);
      h += kHiss * (pink() - h);
      const wash = pos > 0.4 ? Math.exp(-(pos - 0.4) * 6) * Math.min(1, (pos - 0.4) * 12) : 0;
      out[i] = y * (0.25 + env * 0.9) + h * wash * 0.5;
    }
    return out;
  },

  // Breeze: soft noise through a gentle filter that slowly wanders up and down, with gusts that come and go.
  breeze(n, sr, r) {
    const out = new Float32Array(n);
    const pink = pinkNoise(r);
    const bp = bandpass(sr);
    const bp2 = bandpass(sr);
    const ph1 = r() * 6.28, ph2 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const gust = 0.35 + 0.45 * swell(i, n, 2, ph1) + 0.2 * swell(i, n, 5, ph2);
      const centre = 300 + 520 * gust;
      const x = pink();
      out[i] = bp(x, centre, 1.4) * gust * 1.6 + bp2(x, centre * 2.1, 2.5) * gust * gust * 0.5;
    }
    return out;
  },

  // Fire: a low, warm roar and a soft hiss that flickers slowly, like flames moving. No crackles or pops.
  fire(n, sr, r) {
    const out = new Float32Array(n);
    const brown = brownNoise(r);
    const pink = pinkNoise(r);
    const kRoar = lpk(380, sr);
    const kHiss = lpk(1600, sr);
    const kHissLow = lpk(700, sr);
    const kFlicker = lpk(2.5, sr);
    let roar = 0, hs = 0, hl = 0, flicker = 0, aim = 0.5, next = 0;
    for (let i = 0; i < n; i++) {
      if (i >= next) {
        aim = 0.2 + r() * 0.8;
        next = i + Math.floor(sr * (0.3 + r() * 0.7));
      }
      flicker += kFlicker * (aim - flicker);
      roar += kRoar * (brown() - roar);
      const p = pink();
      hs += kHiss * (p - hs);
      hl += kHissLow * (hs - hl);
      out[i] = roar * (0.8 + 0.2 * swell(i, n, 3)) + (hs - hl) * (0.06 + 0.14 * flicker);
    }
    return out;
  },

  // Stream: running water, made by noise through soft filters that drift around smoothly.
  stream(n, sr, r) {
    const out = new Float32Array(n);
    const pink = pinkNoise(r);
    const voices = [bandpass(sr), bandpass(sr), bandpass(sr)];
    const target = [700, 1100, 1600];
    const now = [...target];
    const next = [0, 0, 0];
    const k = lpk(8, sr); // how smoothly the water moves to its next pitch
    for (let i = 0; i < n; i++) {
      const x = pink();
      let s = 0;
      for (let v = 0; v < 3; v++) {
        if (i >= next[v]) {
          target[v] = 450 + r() * (1300 + v * 600);
          next[v] = i + Math.floor(sr * (0.12 + r() * 0.25));
        }
        now[v] += k * (target[v] - now[v]);
        s += voices[v](x, now[v], 3);
      }
      out[i] = s * 0.9 + x * 0.08;
    }
    return out;
  },

  // A waterfall far off: a deep, full, steady rush with a slow swell, and nothing that stands out.
  waterfall(n, sr, r) {
    const out = new Float32Array(n);
    const pink = pinkNoise(r);
    const brown = brownNoise(r);
    const kBody = lpk(1800, sr);
    const kLow = lpk(120, sr);
    const kDeep = lpk(220, sr);
    let body = 0, low = 0, deep = 0;
    for (let i = 0; i < n; i++) {
      body += kBody * (pink() - body);
      low += kLow * (body - low);
      deep += kDeep * (brown() - deep);
      out[i] = (body - low) * (0.9 + 0.1 * swell(i, n, 3)) + deep * 0.6;
    }
    return out;
  }
};

/**
 * Renders one background sound as `seconds` of mono sound that loops without a seam: a little extra is made,
 * and that extra is blended into the start. It is then brought to the shared quiet loudness, with no offset.
 */
export function renderAmbience(kind: AmbienceKind, sampleRate: number, seed = 7): Float32Array {
  const def = AMBIENCE[kind] ?? AMBIENCE.hush;
  const n = Math.max(1, Math.floor(def.seconds * sampleRate));
  const seam = Math.min(Math.floor(SEAM * sampleRate), Math.floor(n / 4));
  const raw = MAKERS[def.id](n + seam, sampleRate, rng(seed + def.id.length * 101));
  const out = raw.slice(0, n);
  // the tail (just past the end) is faded into the start, so the last sample flows into the first
  for (let i = 0; i < seam; i++) {
    const t = i / seam;
    const a = Math.sin((t * Math.PI) / 2);
    const b = Math.cos((t * Math.PI) / 2);
    out[i] = raw[i] * a + raw[n + i] * b;
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += out[i];
  mean /= n;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    out[i] -= mean;
    sq += out[i] * out[i];
  }
  const rms = Math.sqrt(sq / n) || 1;
  const gain = AMBIENCE_RMS / rms;
  // anything that would stick out is rounded off smoothly above the knee, never clipped hard
  const knee = AMBIENCE_PEAK * 0.7;
  const room = AMBIENCE_PEAK - knee;
  for (let i = 0; i < n; i++) {
    const v = out[i] * gain;
    const a = Math.abs(v);
    out[i] = a > knee ? Math.sign(v) * (knee + room * Math.tanh((a - knee) / room)) : v;
  }
  return out;
}
