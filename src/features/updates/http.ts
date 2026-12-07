import { isTauri } from '../../core/storage';
import { DownloadStopped, type DownloadControl } from './control';

export interface HttpResult {
  status: number;
  contentType: string;
  bytes: Uint8Array;
}

export interface HttpOptions {
  timeoutMs?: number;
  maxBytes?: number;
  accept?: string;
  onProgress?: (doneBytes: number, totalBytes: number) => void;
  /** Lets the person pause, resume or stop this download. A stopped one throws DownloadStopped. */
  control?: DownloadControl;
}
export type HttpGet = (url: string, opts?: HttpOptions) => Promise<HttpResult>;

export class NetworkError extends Error {
  constructor(message: string, readonly offline = true) {
    super(message);
    this.name = 'NetworkError';
  }
}

/** HTTPS GET with a timeout and a hard size cap. The only network entry point in the app. */
export const defaultHttpGet: HttpGet = async (url, opts = {}) => {
  if (!url.startsWith('https://')) throw new NetworkError('Only HTTPS requests are allowed', false);
  const { timeoutMs = 12000, maxBytes = 5 * 1024 * 1024, accept, onProgress, control } = opts;
  if (control) return controlledGet(url, { timeoutMs, maxBytes, accept, onProgress, control });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const doFetch = isTauri() ? (await import('@tauri-apps/plugin-http')).fetch : fetch;
    const res = await doFetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: {
        Accept: accept ?? 'application/json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      redirect: 'follow',
      cache: 'no-store'
    } as RequestInit);
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > maxBytes) throw new NetworkError('Response is larger than allowed', false);
    let buf: Uint8Array;
    if (onProgress && res.body) {
      // a big download is read piece by piece so the person can see it moving
      const reader = res.body.getReader();
      const parts: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.byteLength;
        if (got > maxBytes) throw new NetworkError('Response is larger than allowed', false);
        parts.push(value);
        onProgress(got, declared);
      }
      buf = new Uint8Array(got);
      let at = 0;
      for (const p of parts) {
        buf.set(p, at);
        at += p.byteLength;
      }
    } else buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new NetworkError('Response is larger than allowed', false);
    return { status: res.status, contentType: (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase(), bytes: buf };
  } catch (err) {
    if (err instanceof NetworkError) throw err;
    throw new NetworkError(ctrl.signal.aborted ? 'The request timed out' : 'Could not reach the update service');
  } finally {
    clearTimeout(timer);
  }
};

/** The pausable download: the same request, made again from where it stopped (Range) after every pause. */
async function controlledGet(url: string, o: { timeoutMs: number; maxBytes: number; accept?: string; onProgress?: (d: number, t: number) => void; control: DownloadControl }): Promise<HttpResult> {
  const { control, maxBytes, onProgress } = o;
  const doFetch = isTauri() ? (await import('@tauri-apps/plugin-http')).fetch : fetch;
  let parts: Uint8Array[] = [];
  let got = 0;
  let total = 0;
  let contentType = '';
  const stopped = () => control.state === 'stopped'; // read afresh each time: Stop can be pressed at any moment
  for (;;) {
    if (control.state === 'stopped') throw new DownloadStopped();
    if (control.state === 'paused') {
      await control.untilGoing();
      continue;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), o.timeoutMs);
    let cut = false; // true when the person's pause or stop (not a failure) closed the connection
    control.attach(() => {
      cut = true;
      ctrl.abort();
    });
    try {
      const headers: Record<string, string> = { Accept: o.accept ?? 'application/json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (got > 0) headers.Range = `bytes=${got}-`;
      const res = await doFetch(url, { method: 'GET', signal: ctrl.signal, headers, redirect: 'follow', cache: 'no-store' } as RequestInit);
      contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (res.status !== 200 && res.status !== 206) {
        return { status: res.status, contentType, bytes: new Uint8Array(await res.arrayBuffer()) };
      }
      if (res.status === 200 && got > 0) {
        // the server sent the whole file again instead of the rest, so start over
        parts = [];
        got = 0;
      }
      const declared = Number(res.headers.get('content-length') ?? 0);
      total = res.status === 206 ? got + declared : declared;
      if (total > maxBytes) throw new NetworkError('Response is larger than allowed', false);
      if (!res.body) {
        const all = new Uint8Array(await res.arrayBuffer());
        parts = [all];
        got = all.byteLength;
        break;
      }
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.byteLength;
        if (got > maxBytes) throw new NetworkError('Response is larger than allowed', false);
        parts.push(value);
        onProgress?.(got, total);
      }
      break;
    } catch (err) {
      // pausing cuts the connection on purpose: wait, then ask for the rest
      if (stopped()) throw new DownloadStopped();
      if (cut) continue;
      if (err instanceof NetworkError) throw err;
      throw new NetworkError(ctrl.signal.aborted ? 'The request timed out' : 'Could not reach the update service');
    } finally {
      clearTimeout(timer);
      control.attach(null);
    }
  }
  const buf = new Uint8Array(got);
  let at = 0;
  for (const p of parts) {
    buf.set(p, at);
    at += p.byteLength;
  }
  onProgress?.(got, total || got);
  return { status: 200, contentType, bytes: buf };
}

let impl: HttpGet = defaultHttpGet;
export const httpGet: HttpGet = (url, opts) => impl(url, opts);
/** Tests inject a fake network. */
export function setHttpGet(fn: HttpGet | null) {
  impl = fn ?? defaultHttpGet;
}
