// For the author's voice-recording tool only (scripts/voices/render.html, opened on the dev server): copies the speech
// engine's runtime files into public/tts. The app itself no longer makes speech, so `npm run build` removes them again
// (--remove) and nothing of the engine ends up in the installer.
import { copyFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const from = resolve('node_modules/onnxruntime-web/dist');
const to = resolve('public/tts');
if (process.argv.includes('--remove')) {
  rmSync(to, { recursive: true, force: true });
  console.log('Voice engine files removed from public/tts (the app does not use them)');
  process.exit(0);
}
mkdirSync(to, { recursive: true });
// the first two run the speech model on the processor; the "jsep" pair adds the graphics chip
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) {
  if (!existsSync(resolve(from, f))) throw new Error(`Missing ${f}. Run npm install first.`);
  copyFileSync(resolve(from, f), resolve(to, f));
}
console.log('Voice engine files copied to public/tts');
