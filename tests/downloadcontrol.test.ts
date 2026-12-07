// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DownloadControl, DownloadStopped } from '../src/features/updates/control';
import { defaultHttpGet } from '../src/features/updates/http';

const data = Uint8Array.from({ length: 100 }, (_, i) => i);

/** A fake server holding `data`, ten bytes per piece. It can honour Range requests, and can stall the first request after `stallAfter` bytes. */
function serve(opts: { range: boolean; stallAfter?: number }) {
  const ranges: (string | null)[] = [];
  const fake = vi.fn(async (_url: string, init: RequestInit) => {
    const range = (init.headers as Record<string, string>).Range ?? null;
    ranges.push(range);
    const first = ranges.length === 1;
    let start = 0;
    let status = 200;
    if (range && opts.range) {
      start = Number(/bytes=(\d+)-/.exec(range)![1]);
      status = 206;
    }
    const body = data.slice(start);
    let sent = 0;
    const signal = init.signal as AbortSignal;
    const stream = new ReadableStream<Uint8Array>({
      async pull(c) {
        if (signal.aborted) return c.error(new DOMException('aborted', 'AbortError'));
        if (first && opts.stallAfter !== undefined && sent >= opts.stallAfter) {
          await new Promise<void>((res) => signal.addEventListener('abort', () => res()));
          return c.error(new DOMException('aborted', 'AbortError'));
        }
        if (sent >= body.length) return c.close();
        c.enqueue(body.slice(sent, sent + 10));
        sent += 10;
      }
    });
    return new Response(stream, { status, headers: { 'content-length': String(body.length), 'content-type': 'application/octet-stream' } });
  });
  vi.stubGlobal('fetch', fake);
  return { ranges };
}

afterEach(() => vi.unstubAllGlobals());
const get = (control: DownloadControl, onProgress?: (d: number, t: number) => void) => defaultHttpGet('https://example.test/file', { maxBytes: 1000, timeoutMs: 5000, accept: 'application/octet-stream', control, onProgress });

describe('The download control', () => {
  it('goes running, paused, running and then stops for good', () => {
    const c = new DownloadControl();
    const seen: string[] = [];
    c.onChange((s) => seen.push(s));
    expect(c.state).toBe('running');
    c.pause();
    c.pause(); // again does nothing
    c.resume();
    c.stop();
    c.resume(); // a stopped download cannot be resumed
    expect(c.state).toBe('stopped');
    expect(seen).toEqual(['paused', 'running', 'stopped']);
  });

  it('holds a waiting download until it is resumed or stopped', async () => {
    const c = new DownloadControl();
    c.pause();
    let went = false;
    const p = c.untilGoing().then(() => (went = true));
    await Promise.resolve();
    expect(went).toBe(false);
    c.resume();
    await p;
    expect(went).toBe(true);
  });
});

describe('Pausing a download', () => {
  it('without pausing, the whole file arrives in one request', async () => {
    const { ranges } = serve({ range: true });
    const r = await get(new DownloadControl());
    expect(r.status).toBe(200);
    expect(Array.from(r.bytes)).toEqual(Array.from(data));
    expect(ranges).toEqual([null]);
  });

  it('pausing keeps what has arrived and resuming asks only for the rest', async () => {
    const { ranges } = serve({ range: true, stallAfter: 40 });
    const c = new DownloadControl();
    const progress: number[] = [];
    const p = get(c, (d) => progress.push(d));
    // wait until 40 bytes have come, then pause
    while (progress[progress.length - 1] !== 40) await new Promise((r) => setTimeout(r, 1));
    c.pause();
    await new Promise((r) => setTimeout(r, 20));
    expect(ranges).toHaveLength(1); // nothing asked for while paused
    c.resume();
    const r = await p;
    expect(ranges).toEqual([null, 'bytes=40-']);
    expect(r.status).toBe(200);
    expect(Array.from(r.bytes)).toEqual(Array.from(data)); // every byte, in order, none twice
  });

  it('starts again from the beginning when the server cannot send just the rest', async () => {
    const { ranges } = serve({ range: false, stallAfter: 30 });
    const c = new DownloadControl();
    const progress: number[] = [];
    const p = get(c, (d) => progress.push(d));
    while (progress[progress.length - 1] !== 30) await new Promise((r) => setTimeout(r, 1));
    c.pause();
    c.resume();
    const r = await p;
    expect(ranges).toHaveLength(2);
    expect(Array.from(r.bytes)).toEqual(Array.from(data));
  });

  it('stopping throws a stop, not a failure, and keeps nothing', async () => {
    serve({ range: true, stallAfter: 20 });
    const c = new DownloadControl();
    const progress: number[] = [];
    const p = get(c, (d) => progress.push(d));
    while (progress[progress.length - 1] !== 20) await new Promise((r) => setTimeout(r, 1));
    c.stop();
    await expect(p).rejects.toBeInstanceOf(DownloadStopped);
  });

  it('stopping while paused also ends it', async () => {
    serve({ range: true, stallAfter: 20 });
    const c = new DownloadControl();
    const progress: number[] = [];
    const p = get(c, (d) => progress.push(d));
    while (progress[progress.length - 1] !== 20) await new Promise((r) => setTimeout(r, 1));
    c.pause();
    await new Promise((r) => setTimeout(r, 5));
    c.stop();
    await expect(p).rejects.toBeInstanceOf(DownloadStopped);
  });

  it('a stopped control never starts a request', async () => {
    const { ranges } = serve({ range: true });
    const c = new DownloadControl();
    c.stop();
    await expect(get(c)).rejects.toBeInstanceOf(DownloadStopped);
    expect(ranges).toHaveLength(0);
  });
});

describe('Where the buttons are', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  it('every download with a button has Pause (or Keep going) and Stop', () => {
    expect(read('src/ui/DownloadControls.svelte')).toMatch(/Keep going[\s\S]*Pause/);
    expect(read('src/ui/DownloadControls.svelte')).toContain('Stop');
    for (const f of ['src/features/updates/Updates.svelte', 'src/features/voices/ListenBar.svelte', 'src/features/voices/StoryRecording.svelte', 'src/features/voices/RecordedVoices.svelte']) {
      expect(read(f), f).toContain('<DownloadControls');
    }
  });
  it('the app update and content downloads pass a control to the network call', () => {
    const u = read('src/features/updates/updater.ts');
    expect(u.match(/control: d\.control/g)?.length).toBe(3);
    expect(u).toContain('export const pauseDownload');
    expect(u).toContain('export const stopDownload');
  });
});
