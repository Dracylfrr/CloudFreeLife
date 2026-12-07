import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The speech model is only used by the author's recording tool now. Its files are still mirrored as a release of the
// project (so a new computer can fetch them), and these checks keep that list and its workflows in order.
describe('The speech model files the workflow publishes', () => {
  const manifest = JSON.parse(readFileSync('scripts/voices-manifest.json', 'utf8')) as { tag: string; files: { asset: string; source: string; size: number; sha256: string }[] };
  it('every file has a name, a size, a checksum and comes from the open Kokoro-82M copy', () => {
    expect(manifest.tag.startsWith('kokoro_voices_v')).toBe(true);
    expect(manifest.files.length).toBeGreaterThan(10);
    for (const f of manifest.files) {
      expect(f.sha256, f.asset).toMatch(/^[0-9a-f]{64}$/);
      expect(f.size, f.asset).toBeGreaterThan(0);
      expect(f.source.startsWith('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/')).toBe(true);
    }
  });
  it('the voices workflow runs on its own tags only, and the other two workflows leave those tags alone', () => {
    const voices = readFileSync('.github/workflows/voices-release.yml', 'utf8');
    expect(voices).toContain("tags: ['kokoro_voices_v*']");
    expect(voices).toContain('name: "Spoken stories - voice files"'); // a colon in an unquoted name breaks the file
    expect(readFileSync('.github/workflows/content-release.yml', 'utf8')).toContain("'!kokoro_voices_v*'");
    // the app release is for version tags like v2.0.1; a tag that merely starts with "v" must not build an app
    expect(readFileSync('.github/workflows/release.yml', 'utf8')).toContain("tags: ['v[0-9]*']");
    expect(manifest.tag.startsWith('v')).toBe(false);
  });
  it('the speech engine files are never bundled with the app', () => {
    expect(readFileSync('.gitignore', 'utf8')).toContain('public/tts/');
    expect(readFileSync('package.json', 'utf8')).toContain('copy-tts.mjs --remove');
  });
});
