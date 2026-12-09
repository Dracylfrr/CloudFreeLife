import { describe, expect, it } from 'vitest';
import { AMBIENCE, AMBIENCE_KINDS, AMBIENCE_PEAK, AMBIENCE_RMS, isAmbienceKind, renderAmbience } from '../src/core/ambience';

const SR = 8000; // enough to check the shape of each sound, and quick

describe('background sounds are made well', () => {
  it('offers seven smooth sounds with their own names and words', () => {
    expect(AMBIENCE_KINDS).toEqual(['hush', 'rain', 'waves', 'breeze', 'fire', 'stream', 'waterfall']);
    expect(new Set(AMBIENCE_KINDS.map((k) => AMBIENCE[k].label)).size).toBe(7);
    for (const k of AMBIENCE_KINDS) expect(AMBIENCE[k].blurb.length, k).toBeGreaterThan(15);
    expect(isAmbienceKind('rain')).toBe(true);
    expect(isAmbienceKind('thunder')).toBe(false);
  });

  for (const kind of AMBIENCE_KINDS) {
    it(`${kind}: the right length, all quiet and even, nothing sharp, and the loop has no click`, () => {
      const d = renderAmbience(kind, SR);
      expect(d.length).toBe(Math.floor(AMBIENCE[kind].seconds * SR));
      let sq = 0, peak = 0, sum = 0, step = 0;
      for (let i = 0; i < d.length; i++) {
        expect(Number.isFinite(d[i])).toBe(true);
        sq += d[i] * d[i];
        sum += d[i];
        peak = Math.max(peak, Math.abs(d[i]));
        if (i) step += Math.abs(d[i] - d[i - 1]);
      }
      expect(Math.sqrt(sq / d.length)).toBeCloseTo(AMBIENCE_RMS, 1);
      expect(peak).toBeLessThanOrEqual(AMBIENCE_PEAK);
      expect(Math.abs(sum / d.length)).toBeLessThan(0.01); // no offset that would thump when it starts
      // where the loop meets itself, it moves no more than it usually does from one moment to the next
      const avg = step / (d.length - 1);
      expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThanOrEqual(Math.max(0.06, avg * 4));
    });
  }

  it('is the same each time it is made, and different sounds really are different', () => {
    expect(renderAmbience('rain', SR)).toEqual(renderAmbience('rain', SR));
    const a = renderAmbience('waves', SR);
    const b = renderAmbience('fire', SR);
    let diff = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff += Math.abs(a[i] - b[i]);
    expect(diff / Math.min(a.length, b.length)).toBeGreaterThan(0.02);
  });

  it('waves rise and fall slowly: the loudness changes a lot over each wave', () => {
    const d = renderAmbience('waves', SR);
    const win = SR / 2;
    const levels: number[] = [];
    for (let s = 0; s + win <= d.length; s += win) {
      let q = 0;
      for (let i = s; i < s + win; i++) q += d[i] * d[i];
      levels.push(Math.sqrt(q / win));
    }
    expect(Math.max(...levels) / Math.min(...levels)).toBeGreaterThan(2.5);
  });
});

/**
 * How far the sharpest hundredth of a second stands out from the sound around it. It looks at how fast the sound
 * changes, which is where a click, tick, chirp or beep shows: smooth sounds stay near 1.5, short ones score far higher.
 */
function burstRatio(x: Float32Array, sr: number): number {
  const d = new Float32Array(x.length);
  for (let i = 1; i < x.length; i++) d[i] = x[i] - x[i - 1];
  const short = Math.floor(sr * 0.01);
  const long = Math.floor(sr * 0.4);
  const sq = new Float64Array(d.length + 1);
  for (let i = 0; i < d.length; i++) sq[i + 1] = sq[i] + d[i] * d[i];
  const rms = (a: number, b: number) => Math.sqrt((sq[b] - sq[a]) / (b - a));
  let worst = 0;
  for (let i = long; i + long < d.length; i += short) worst = Math.max(worst, rms(i, i + short) / Math.max(1e-9, rms(i - long, i + long)));
  return worst;
}

describe('background sounds have nothing short in them', () => {
  const HZ = 48000; // the rate the app really plays at
  const LIMIT = 1.8;

  for (const kind of AMBIENCE_KINDS) {
    it(`${kind}: no chirp, tick, beep or pop stands out`, () => {
      expect(burstRatio(renderAmbience(kind, HZ), HZ)).toBeLessThan(LIMIT);
    });
  }

  it('the check really catches short sounds: a small tick by the fire, and a cricket chirp over the waves', () => {
    const fire = renderAmbience('fire', HZ);
    const at = Math.floor(fire.length / 2);
    for (let j = 0; j < HZ * 0.008; j++) fire[at + j] += Math.sin(j * 1.3) * 0.15 * Math.exp(-j / (HZ * 0.002));
    expect(burstRatio(fire, HZ)).toBeGreaterThan(LIMIT);
    const waves = renderAmbience('waves', HZ);
    for (let p = 0; p < 3; p++) {
      const s0 = Math.floor(waves.length / 2) + Math.floor(p * 0.045 * HZ); // between two waves, where it is quiet
      const len = Math.floor(0.028 * HZ);
      for (let j = 0; j < len; j++) {
        const e = Math.sin((Math.PI * j) / len);
        waves[s0 + j] += Math.sin((2 * Math.PI * 2600 * j) / HZ) * e * e * 0.04;
      }
    }
    expect(burstRatio(waves, HZ)).toBeGreaterThan(LIMIT);
  });

  it('there are no crickets any more', () => {
    expect((AMBIENCE_KINDS as readonly string[]).includes('crickets')).toBe(false);
  });
});
