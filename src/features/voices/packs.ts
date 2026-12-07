/**
 * Recorded stories: ready-made audio of every story in each voice, made once and downloaded per story or all at
 * once. Nothing is made on this computer, so it starts at once, uses almost no power and works offline.
 *
 * Each voice has its own release on the project's GitHub page (tag `voices_<word>`) holding one file per story
 * (`<word>.<story>.dvp`) and a list, `voicepacks.json`, with every file's size and checksum. A file is only kept
 * when it matches that checksum.
 *
 * Recordings of paid stories are locked files (`.dvpx`, list entry has `pack`: the story pack they belong to). They
 * download like the others but stay locked on disk; they are opened with the license each time one is played, and
 * they are not offered at all until a license covers their story pack.
 */
import { GITHUB_REPO } from '../../core/config';
import { getStorage } from '../../core/storage';
import { digestsEqual, sha256Hex } from '../updates/checksum';
import { DownloadStopped, type DownloadControl } from '../updates/control';
import { defaultHttpGet, type HttpGet } from '../updates/http';
import { isTrustedDownloadUrl } from '../updates/release';
import { licensedIds, loadLicense, openEncryptedRecording } from '../premium/license';
import type { Voice } from './casts';
import { parsePack, type Pack } from './packfile';

export const PACK_DIR = 'voicepacks';
export const MANIFEST_ASSET = 'voicepacks.json';
export const MAX_PACK_BYTES = 40 * 1024 * 1024;

export interface PackEntry {
  asset: string;
  sha256: string;
  size: number;
  seconds: number;
  /** The paid story pack this recording belongs to; absent for free stories. */
  pack?: string;
}
export interface PackManifest {
  v: 1;
  stories: Record<string, PackEntry>;
}

export const packTag = (v: Pick<Voice, 'pack'>) => `voices_${v.pack}`;
export const packUrl = (v: Pick<Voice, 'pack'>, asset: string) => `https://github.com/${GITHUB_REPO}/releases/download/${packTag(v)}/${asset}`;
const packPath = (v: Pick<Voice, 'pack'>, story: string, locked = false) => `${PACK_DIR}/${v.pack}/${story}.${locked ? 'dvpx' : 'dvp'}`;
const indexPath = (v: Pick<Voice, 'pack'>) => `${PACK_DIR}/${v.pack}/index.json`;
const STORY_ID = /^[a-z0-9][a-z0-9_]{0,63}$/;
const PACK_ID = /^[a-z0-9][a-z0-9_]{0,63}$/;

/** Reads the list of recordings, trusting nothing in it. */
export function parseManifest(raw: unknown): PackManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || !r.stories || typeof r.stories !== 'object') return null;
  const stories: Record<string, PackEntry> = {};
  let n = 0;
  for (const [id, e] of Object.entries(r.stories as Record<string, unknown>)) {
    if (!STORY_ID.test(id) || ++n > 400 || !e || typeof e !== 'object') continue;
    const { asset, sha256, size, seconds, pack } = e as Record<string, unknown>;
    if (pack !== undefined && (typeof pack !== 'string' || !PACK_ID.test(pack))) continue;
    if (typeof asset !== 'string' || !(pack === undefined ? /^[a-z0-9_.-]{1,120}\.dvp$/ : /^[a-z0-9_.-]{1,120}\.dvpx$/).test(asset)) continue;
    if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) continue;
    if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0 || size > MAX_PACK_BYTES) continue;
    stories[id] = { asset, sha256, size, seconds: typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : 0, ...(typeof pack === 'string' ? { pack } : {}) };
  }
  return { v: 1, stories };
}

/** A recording of a paid story that no license on this computer opens (so it is not offered). */
export const isLocked = (e: PackEntry | undefined): boolean => !!e?.pack && !licensedIds().has(e.pack);

/** Makes sure the licenses have been looked at, so locked recordings are told apart from open ones. */
export async function readyForLocked(): Promise<void> {
  await loadLicense();
}

export type ManifestResult = { ok: true; manifest: PackManifest } | { ok: false; reason: 'missing' | 'offline' | 'bad' };

export async function fetchManifest(voice: Pick<Voice, 'pack'>, get: HttpGet = defaultHttpGet): Promise<ManifestResult> {
  const url = packUrl(voice, MANIFEST_ASSET);
  if (!isTrustedDownloadUrl(url, packTag(voice), MANIFEST_ASSET)) return { ok: false, reason: 'bad' };
  try {
    const res = await get(url, { accept: 'application/json', maxBytes: 512 * 1024, timeoutMs: 15000 });
    if (res.status === 404) return { ok: false, reason: 'missing' };
    if (res.status !== 200) return { ok: false, reason: 'offline' };
    const manifest = parseManifest(JSON.parse(new TextDecoder().decode(res.bytes)));
    return manifest ? { ok: true, manifest } : { ok: false, reason: 'bad' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

const manifests = new Map<string, { at: number; manifest: PackManifest }>();

/** The list of a voice's recordings, asked for once and remembered for ten minutes (so Listen does not ask every time). */
export async function getManifest(voice: Pick<Voice, 'pack'>, get: HttpGet = defaultHttpGet): Promise<ManifestResult> {
  const hit = manifests.get(voice.pack);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return { ok: true, manifest: hit.manifest };
  const r = await fetchManifest(voice, get);
  if (r.ok) manifests.set(voice.pack, { at: Date.now(), manifest: r.manifest });
  return r;
}

// ------------------------------------------------------------------ what is on this computer

type Index = Record<string, string>; // story -> checksum of the file kept

async function readIndex(voice: Pick<Voice, 'pack'>): Promise<Index> {
  try {
    const text = await (await getStorage()).readText(indexPath(voice));
    const raw = text ? JSON.parse(text) : {};
    const out: Index = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (STORY_ID.test(k) && typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)) out[k] = v;
    return out;
  } catch {
    return {};
  }
}
async function writeIndex(voice: Pick<Voice, 'pack'>, index: Index) {
  await (await getStorage()).writeText(indexPath(voice), JSON.stringify(index));
}

/** The stories recorded in this voice that are on this computer, with the checksum of each. */
export async function installedPacks(voice: Pick<Voice, 'pack'>): Promise<Index> {
  const st = await getStorage();
  const index = await readIndex(voice);
  const out: Index = {};
  for (const story of Object.keys(index)) if ((await st.exists(packPath(voice, story))) || (await st.exists(packPath(voice, story, true)))) out[story] = index[story];
  return out;
}

export async function hasPack(voice: Pick<Voice, 'pack'>, story: string): Promise<boolean> {
  if (!STORY_ID.test(story)) return false;
  try {
    const st = await getStorage();
    return (await st.exists(packPath(voice, story))) || (await st.exists(packPath(voice, story, true)));
  } catch {
    return false;
  }
}

const cache = new Map<string, Pack>();

/** Opens a locked recording kept on this computer with the license (null when there is none that covers it). */
async function openLocked(voice: Pick<Voice, 'pack'>, story: string): Promise<Uint8Array | null> {
  const text = await (await getStorage()).readText(packPath(voice, story, true));
  if (!text) return null;
  let pack: unknown;
  try {
    pack = (JSON.parse(text) as { pack?: unknown }).pack;
  } catch {
    return null;
  }
  if (typeof pack !== 'string' || !PACK_ID.test(pack)) return null;
  const r = await openEncryptedRecording(pack, `${voice.pack}.${story}`, text);
  return r.ok ? r.bytes : null;
}

/** A story's recording, ready to play (null when it is not here or the file is damaged). */
export async function loadPack(voice: Pick<Voice, 'pack'>, story: string): Promise<Pack | null> {
  if (!STORY_ID.test(story)) return null;
  const key = `${voice.pack}/${story}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const st = await getStorage();
    let bytes = await st.readBytes(packPath(voice, story));
    if (!bytes && (await st.exists(packPath(voice, story, true)))) bytes = await openLocked(voice, story);
    const pack = bytes ? parsePack(bytes) : null;
    if (!pack || pack.header.story !== story) return null;
    if (cache.size >= 4) cache.delete(cache.keys().next().value as string);
    cache.set(key, pack);
    return pack;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ downloading and removing

export type PackResult = { ok: true; count: number } | { ok: false; message: string; stopped?: boolean };

const STOPPED = 'The download was stopped. What was already downloaded is kept.';

async function fetchOne(voice: Voice, story: string, e: PackEntry, get: HttpGet, onBytes: (n: number) => void, control?: DownloadControl): Promise<string | null> {
  const url = packUrl(voice, e.asset);
  if (!isTrustedDownloadUrl(url, packTag(voice), e.asset)) return 'The download address was not trusted.';
  let res;
  try {
    res = await get(url, { accept: 'application/octet-stream', maxBytes: e.size + 1024, timeoutMs: 10 * 60 * 1000, onProgress: (d) => onBytes(d), control });
  } catch (err) {
    if (err instanceof DownloadStopped) return STOPPED;
    return 'The recordings could not be downloaded. Check your connection and try again; what was already downloaded is kept.';
  }
  if (res.status === 404) return 'This recording is not available to download yet.';
  if (res.status !== 200) return `The download failed (status ${res.status}).`;
  if (res.bytes.byteLength !== e.size) return 'A downloaded file was the wrong size and was thrown away.';
  if (!digestsEqual(await sha256Hex(res.bytes), e.sha256)) return 'A downloaded file did not match its checksum and was thrown away.';
  if (e.pack) {
    // kept locked on disk; only checked here for being the right kind of file for this story
    let c: { format?: unknown; pack?: unknown; name?: unknown } = {};
    const text = new TextDecoder().decode(res.bytes);
    try {
      c = JSON.parse(text);
    } catch {
      /* handled below */
    }
    if (c.format !== 3 || c.pack !== e.pack || c.name !== `${voice.pack}.${story}`) return 'A downloaded file could not be read and was thrown away.';
    try {
      await (await getStorage()).writeText(packPath(voice, story, true), text);
    } catch {
      return 'The recording could not be saved.';
    }
    cache.delete(`${voice.pack}/${story}`);
    return null;
  }
  const pack = parsePack(res.bytes);
  if (!pack || pack.header.story !== story) return 'A downloaded file could not be read and was thrown away.';
  try {
    await (await getStorage()).writeBytes(packPath(voice, story), res.bytes);
  } catch {
    return 'The recording could not be saved.';
  }
  cache.delete(`${voice.pack}/${story}`);
  return null;
}

/**
 * Downloads some stories (the ones named, or all in the list) that are not here yet or have a newer recording,
 * one at a time. Safe to run again after a failure: what is already in place is not fetched twice.
 */
export async function downloadPacks(voice: Voice, manifest: PackManifest, only?: string[], onProgress: (doneBytes: number, totalBytes: number) => void = () => {}, get: HttpGet = defaultHttpGet, control?: DownloadControl): Promise<PackResult> {
  await readyForLocked();
  const have = await readIndex(voice);
  const wanted = (only ?? Object.keys(manifest.stories)).filter((s) => manifest.stories[s] && !isLocked(manifest.stories[s]));
  const todo: string[] = [];
  for (const s of wanted) if (have[s] !== manifest.stories[s].sha256 || !(await hasPack(voice, s))) todo.push(s);
  const total = todo.reduce((n, s) => n + manifest.stories[s].size, 0);
  let done = 0;
  onProgress(0, total);
  for (const s of todo) {
    const e = manifest.stories[s];
    const base = done;
    const err = await fetchOne(voice, s, e, get, (d) => onProgress(Math.min(total, base + d), total), control);
    if (err) return { ok: false, message: err, ...(err === STOPPED ? { stopped: true } : {}) };
    have[s] = e.sha256;
    await writeIndex(voice, have);
    done = base + e.size;
    onProgress(done, total);
  }
  return { ok: true, count: todo.length };
}

/** Removes one story's recording, or (with no story) every recording of the voice. */
export async function removePacks(voice: Pick<Voice, 'pack'>, story?: string): Promise<void> {
  const st = await getStorage();
  if (!story) {
    await st.remove(`${PACK_DIR}/${voice.pack}`);
    for (const k of [...cache.keys()]) if (k.startsWith(`${voice.pack}/`)) cache.delete(k);
    return;
  }
  if (!STORY_ID.test(story)) return;
  await st.remove(packPath(voice, story));
  await st.remove(packPath(voice, story, true));
  cache.delete(`${voice.pack}/${story}`);
  const index = await readIndex(voice);
  delete index[story];
  await writeIndex(voice, index);
}

/** Size of the recordings that can be downloaded now (locked ones that no license opens are not counted). */
export const totalBytes = (m: PackManifest, stories?: string[]) => (stories ?? Object.keys(m.stories)).reduce((n, s) => n + (m.stories[s] && !isLocked(m.stories[s]) ? m.stories[s].size : 0), 0);
