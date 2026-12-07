/**
 * Pause, resume and stop for a download. One of these is handed to the download; the buttons call it.
 *
 * Pausing lets go of the connection and keeps what has arrived. Resuming asks the server for only the rest of the
 * file (a Range request); if the server cannot do that, the file simply starts again. Stopping throws the part
 * away. Every finished file is still checked against its SHA-256 before it is used.
 */
export type DownloadState = 'running' | 'paused' | 'stopped';

/** Thrown out of a download that was stopped on purpose, so it can be told apart from a failure. */
export class DownloadStopped extends Error {
  constructor() {
    super('The download was stopped.');
    this.name = 'DownloadStopped';
  }
}

export class DownloadControl {
  private current: DownloadState = 'running';
  private listeners = new Set<(s: DownloadState) => void>();
  private cut: (() => void) | null = null;
  private waiting: (() => void)[] = [];

  get state(): DownloadState {
    return this.current;
  }

  pause() {
    if (this.current !== 'running') return;
    this.current = 'paused';
    this.cut?.();
    this.tell();
  }

  resume() {
    if (this.current !== 'paused') return;
    this.current = 'running';
    this.wake();
    this.tell();
  }

  stop() {
    if (this.current === 'stopped') return;
    this.current = 'stopped';
    this.cut?.();
    this.wake();
    this.tell();
  }

  /** Called when the state changes; returns a way to stop listening. */
  onChange(fn: (s: DownloadState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** For the download itself: how to let go of the connection right now. */
  attach(cut: (() => void) | null) {
    this.cut = cut;
  }

  /** For the download itself: resolves when it may carry on (at once unless paused). */
  untilGoing(): Promise<void> {
    if (this.current !== 'paused') return Promise.resolve();
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private wake() {
    const w = this.waiting;
    this.waiting = [];
    for (const f of w) f();
  }

  private tell() {
    for (const f of [...this.listeners]) f(this.current);
  }
}
