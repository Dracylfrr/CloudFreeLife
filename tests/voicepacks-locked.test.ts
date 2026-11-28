// @vitest-environment jsdom
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorage, getStorage, setStorage } from '../src/core/storage';
import { sha256Hex } from '../src/features/updates/checksum';
import type { HttpGet } from '../src/features/updates/http';
import { addLicense, licenseState, setPremiumBackend, type LicenseInfo } from '../src/features/premium/license';
import { voiceByPack } from '../src/features/voices/casts';
import { buildPack, parsePack } from '../src/features/voices/packfile';
import { downloadPacks, hasPack, installedPacks, isLocked, loadPack, parseManifest, removePacks, totalBytes, type PackManifest } from '../src/features/voices/packs';
// the author's tool is plain JavaScript, so it has no type declarations
// @ts-ignore
import { decryptRecording, encryptRecording, makeLicense, newKey, verifyLicense } from '../scripts/dlc/lib.mjs';

const elodie = voiceByPack('elodie')!;
const pair = generateKeyPairSync('ed25519');
const privatePem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
const publicPem = pair.publicKey.export({ type: 'spki', format: 'pem' }) as string;

// a stand-in for the native side that follows the same rules
const fakeNative = {
  async checkLicense(text: string): Promise<LicenseInfo> {
    const l = JSON.parse(text);
    if (!verifyLicense(l, publicPem)) throw 'That file is not a valid license.';
    return { id: l.id, issued: l.issued, expires: l.expires, packs: l.packs.map((p: { id: string }) => p.id) };
  },
  async openPack(): Promise<string> {
    throw 'not used here';
  },
  async openRecording(license: string, packId: string, name: string, recording: string): Promise<string> {
    const l = JSON.parse(license);
    const entry = l.packs.find((p: { id: string }) => p.id === packId);
    if (!entry) throw 'Your license does not include this content.';
    const c = JSON.parse(recording);
    if (c.pack !== packId || c.name !== name) throw 'That recording could not be opened.';
    try {
      return decryptRecording(recording, Buffer.from(entry.key, 'base64')).toString('base64');
    } catch {
      throw 'That recording could not be opened.';
    }
  }
};

const key = newKey();
const licenseFor = (id: string) => JSON.stringify(makeLicense({ id: 'buyer-1', issued: '2026-01-01', packs: [{ id, key: key.toString('base64') }] }, privatePem));
const plainPack = (story: string) => buildPack({ v: 1, story, voice: 'elodie' }, [{ id: 'c1', audio: new Uint8Array(200).fill(7), seconds: 5, lines: [[0, 0, 4]] }]);

let st: MemoryStorage;
const files = new Map<string, Uint8Array>();
const get: HttpGet = async (url) => {
  const bytes = files.get(url.split('/').pop()!);
  return bytes ? { status: 200, contentType: 'application/octet-stream', bytes } : { status: 404, contentType: '', bytes: new Uint8Array(0) };
};
let manifest: PackManifest;

beforeEach(async () => {
  st = new MemoryStorage();
  setStorage(st);
  setPremiumBackend(fakeNative);
  licenseState.set({ status: 'unknown' });
  files.clear();
  const stories: PackManifest['stories'] = {};
  for (const [id, pack] of [['free_one', undefined], ['paid_one', 'hero_adventures']] as const) {
    const plain = plainPack(id);
    const bytes = pack ? new TextEncoder().encode(encryptRecording(plain, pack, `elodie.${id}`, key)) : plain;
    const asset = `elodie.${id}.${pack ? 'dvpx' : 'dvp'}`;
    files.set(asset, bytes);
    stories[id] = { asset, sha256: await sha256Hex(bytes), size: bytes.length, seconds: 5, ...(pack ? { pack } : {}) };
  }
  manifest = { v: 1, stories };
});
afterEach(() => {
  setStorage(null);
  setPremiumBackend(null);
});

describe('Locked recordings of paid stories', () => {
  it('are read from the list only when the file type matches, and only for a well-formed pack id', () => {
    const sha = 'a'.repeat(64);
    const m = parseManifest({
      v: 1,
      stories: {
        paid: { asset: 'elodie.paid.dvpx', sha256: sha, size: 100, seconds: 1, pack: 'hero_adventures' },
        free: { asset: 'elodie.free.dvp', sha256: sha, size: 100, seconds: 1 },
        paid_but_open_file: { asset: 'elodie.x.dvp', sha256: sha, size: 100, seconds: 1, pack: 'hero_adventures' },
        free_but_locked_file: { asset: 'elodie.y.dvpx', sha256: sha, size: 100, seconds: 1 },
        bad_pack: { asset: 'elodie.z.dvpx', sha256: sha, size: 100, seconds: 1, pack: '../evil' }
      }
    })!;
    expect(Object.keys(m.stories).sort()).toEqual(['free', 'paid']);
    expect(m.stories.paid.pack).toBe('hero_adventures');
  });

  it('are not offered, counted or downloaded until a license covers their story pack', async () => {
    expect(isLocked(manifest.stories.paid_one)).toBe(true);
    expect(isLocked(manifest.stories.free_one)).toBe(false);
    expect(totalBytes(manifest)).toBe(manifest.stories.free_one.size);
    const r = await downloadPacks(elodie, manifest, undefined, () => {}, get);
    expect(r).toEqual({ ok: true, count: 1 });
    expect(await hasPack(elodie, 'paid_one')).toBe(false);
    expect(await hasPack(elodie, 'free_one')).toBe(true);
  });

  it('download and stay locked on disk once a license covers them, and open only through the license', async () => {
    expect((await addLicense(licenseFor('hero_adventures'))).ok).toBe(true);
    expect(isLocked(manifest.stories.paid_one)).toBe(false);
    expect(totalBytes(manifest)).toBe(manifest.stories.free_one.size + manifest.stories.paid_one.size);
    expect(await downloadPacks(elodie, manifest, undefined, () => {}, get)).toEqual({ ok: true, count: 2 });
    expect(Object.keys(await installedPacks(elodie)).sort()).toEqual(['free_one', 'paid_one']);
    // what is kept is the locked file, never the plain recording
    const kept = await (await getStorage()).readText('voicepacks/elodie/paid_one.dvpx');
    expect(JSON.parse(kept!).format).toBe(3);
    expect(await (await getStorage()).exists('voicepacks/elodie/paid_one.dvp')).toBe(false);
    const pack = (await loadPack(elodie, 'paid_one'))!;
    expect(pack.header.story).toBe('paid_one');
    expect(pack.audio('c1')!.length).toBe(200);
  });

  it('cannot be played without the license, and a license for a different pack does not open them', async () => {
    await addLicense(licenseFor('hero_adventures'));
    await downloadPacks(elodie, manifest, ['paid_one'], () => {}, get);
    // the license goes away: the locked file is still there, but it will not open
    await (await getStorage()).remove('premium');
    licenseState.set({ status: 'unknown' });
    expect(await hasPack(elodie, 'paid_one')).toBe(true);
    expect(await loadPack(elodie, 'paid_one')).toBeNull();
    // a license for another pack does not help
    await addLicense(licenseFor('cozy_collection'));
    expect(await loadPack(elodie, 'paid_one')).toBeNull();
    // the right license opens it again
    await addLicense(licenseFor('hero_adventures'));
    expect(await loadPack(elodie, 'paid_one')).not.toBeNull();
  });

  it('are refused when the downloaded file is for another story or another pack', async () => {
    await addLicense(licenseFor('hero_adventures'));
    const wrongName = new TextEncoder().encode(encryptRecording(plainPack('paid_one'), 'hero_adventures', 'elodie.other_story', key));
    files.set('elodie.paid_one.dvpx', wrongName);
    manifest.stories.paid_one = { ...manifest.stories.paid_one, sha256: await sha256Hex(wrongName), size: wrongName.length };
    const r = await downloadPacks(elodie, manifest, ['paid_one'], () => {}, get);
    expect(r.ok).toBe(false);
    expect(await hasPack(elodie, 'paid_one')).toBe(false);
  });

  it('are taken off again like any other recording', async () => {
    await addLicense(licenseFor('hero_adventures'));
    await downloadPacks(elodie, manifest, undefined, () => {}, get);
    await removePacks(elodie, 'paid_one');
    expect(await hasPack(elodie, 'paid_one')).toBe(false);
    expect(await hasPack(elodie, 'free_one')).toBe(true);
  });
});

describe('The author tool that locks recordings', () => {
  it('makes locked files and a list the app accepts, which the pack key opens', () => {
    const home = mkdtempSync(join(tmpdir(), 'dlc-home-'));
    const out = mkdtempSync(join(tmpdir(), 'dlc-out-'));
    const src = join(mkdtempSync(join(tmpdir(), 'dlc-src-')), 'elodie.the_story.dvp');
    writeFileSync(src, plainPack('the_story'));
    const run = (...args: string[]) => spawnSync(process.execPath, ['scripts/dlc.mjs', ...args], { env: { ...process.env, DREAM_DLC_HOME: home }, encoding: 'utf8' });
    expect(run('addkey', 'hero_adventures').status).toBe(0);
    const r = run('lockvoice', src, '--pack', 'hero_adventures', '--out', out);
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const list = parseManifest(JSON.parse(readFileSync(join(out, 'voicepacks.json'), 'utf8')))!;
    expect(list.stories.the_story.pack).toBe('hero_adventures');
    expect(list.stories.the_story.asset).toBe('elodie.the_story.dvpx');
    const locked = readFileSync(join(out, 'elodie.the_story.dvpx'), 'utf8');
    const keys = JSON.parse(readFileSync(join(home, 'pack-keys.json'), 'utf8'));
    const opened = decryptRecording(locked, Buffer.from(keys.hero_adventures, 'base64'));
    expect(parsePack(new Uint8Array(opened))!.header.story).toBe('the_story');
    // nothing readable is left in the locked file, and it is refused for the wrong pack name
    expect(locked.includes('DVP1')).toBe(false);
    expect(run('lockvoice', src, '--pack', 'no_such_pack', '--out', out).status).not.toBe(0);
  });
});
