# Recorded stories (voice packs)

Spoken stories can be made two ways. **Recorded stories** are made once, on the author's computer, and downloaded by
listeners: they start at once, use almost no power and work offline. The older way, voices made on the listener's own
computer, stays as a fallback for stories that have no recording yet.

## What a listener sees

- **Settings > Voices** lists the nine voices. Each has a **Hear** button that plays a short sample which comes with the app
  (no download), **Use this voice** and **Download all**.
- A story's **Voices** window shows the recording of that story in the narrator's voice, with **Download** (one story, 1 to 3 MB).
- **Listen** plays a downloaded recording when there is one and the character voices have not been changed; otherwise it
  makes the voices on the computer as before.

## Making recordings

Needs the voice files that the app keeps in its data folder (open the app once and download the fast voices). The speech is
made on the graphics chip, about 3 to 4 times faster than it lasts (an Intel Xe laptop chip; an NVIDIA chip is faster).

```powershell
npm run dev                                          # in one window
node scripts/voices/pack-server.mjs voicepacks-out   # in another: hands out the voice files, receives the finished files
```

Open these in a browser tab (the tab must stay open while it works):

| Page | Does |
|---|---|
| `http://localhost:1420/scripts/voices/render.html?all=1&voice=bf_emma&resume=1` | every free story and adventure, one voice; `resume=1` skips finished ones |
| `http://localhost:1420/scripts/voices/render.html?path=stories/relaxing/<story>&voice=bf_emma` | one story |
| `http://localhost:1420/scripts/voices/render.html?samples=1` | the nine samples (copy them to `public/voices/samples`) |

Files appear in `voicepacks-out` as `<voice word>.<story>.dvp`. The voice word is the `pack` field in
`src/features/voices/casts.ts` (elodie, wren, ...). It never changes even if the display name does. Then:

```powershell
# one folder per voice, so each release gets its own voicepacks.json
mkdir voicepacks-release/elodie; copy voicepacks-out/elodie.*.dvp voicepacks-release/elodie
node scripts/voices/make-manifest.mjs voicepacks-release/elodie elodie
```

## Publishing a voice

On the project's GitHub page a release with the tag **`voices_<voice word>`**, for example `voices_elodie`, holds every
`elodie.*.dvp` file plus `voicepacks.json`. The app only downloads from that exact tag, checks each file's size and
checksum against `voicepacks.json`, and throws away anything that does not match.

Nothing needs a GitHub login besides `git push`. The workflow `.github/workflows/voices-packs-release.yml` publishes a voice
from a tagged commit that holds `voice-releases/<word>/` (the files and `voicepacks.json`):

1. In a temporary worktree (`git worktree add --detach ..\voices-tmp main`), copy the voice's folder from
   `voicepacks-release/<word>` to `voice-releases/<word>`, commit it (`git -c core.autocrlf=false`) and tag that commit
   `voices_<word>`. Never commit it to `main`: the recordings would stay in the repository for good.
2. Push only the tag (`git push origin voices_<word>`). The workflow attaches the files to the release (not marked as the latest
   release, so it is never mistaken for an app update).
3. When the release shows every file, move the tag to an ordinary commit and push it again
   (`git tag -f voices_<word> main; git push -f origin voices_<word>`). The release and its download links keep working; the
   heavy commit is no longer referenced and GitHub drops it later. The workflow runs again and finds nothing to publish. To add a new story later, render it, attach
its file and replace `voicepacks.json`. Releases are not counted against the repository's size, and each file is well under the
2 GB limit.

## Format (`.dvp`)

`DVP1`, a 4-byte header length, a JSON header (`story`, `voice`, and per part `o`/`n` offset and length, `s` seconds and `l`
lines `[paragraph, start, end]`), then the audio of every part: Ogg Opus, 24 kHz mono, 24 kbps. Parts are `c1`, `c2`... for a
story's chapters and the node ids for an adventure's passages. In an adventure the choices are read after the passage and have
paragraph numbers after the last paragraph of the passage, so they are highlighted too.

## Every new story needs recordings

When a story or adventure is added, render it in every voice that has a release and publish the files, as above.

## Paid stories (locked recordings, 2.4.0)

Recordings of paid stories are locked with the key of the story pack they belong to (`hero_adventures`, `lantern_lane`,
`cozy_collection`), so a license that opens the story also opens its recordings in every voice, and nobody needs a new license.
The stories are read from the private repository's built packs (`projectDreamResources/packs/<pack>/content`), never from the
public repository. Give the server that folder as its fifth argument and render with `paid=1`:

```powershell
node scripts/voices/pack-server.mjs voicepacks-out-paid <voices folder> content ..\projectDreamResources\packs
# then open: http://localhost:1420/scripts/voices/render.html?all=1&paid=1&voice=bf_emma&resume=1
```

(`<voices folder>` is the one with `model-fast.onnx`, `tokenizer.json` and the `.bin` voices.) Then lock everything that was
rendered; the tool knows which pack each story belongs to:

```powershell
node scripts/voices/lock-paid.mjs voicepacks-out-paid ..\projectDreamResources\packs
```

That writes `voicepacks-paid/<word>/<word>.<story>.dvpx` (a locked file; nothing readable inside) and a `voicepacks.json` that
lists the voice's free recordings plus the locked ones (`"pack": "hero_adventures"` and so on). Publish that folder as above;
the release then gains only the locked files and the complete list. (To lock one pack by hand:
`node scripts/dlc.mjs lockvoice <files> --pack hero_adventures --out <folder>`.) In the app a locked recording is not offered
and not counted until a license covers its story pack; after that it downloads like any other, stays locked on disk and is
opened with the license each time it is played. The format is described in `scripts/dlc/lib.mjs` and opened in
`src-tauri/src/premium.rs` (`premium_open_recording`); a throwaway-key test proves the two agree. Run the real packing only on
your computer: never commit the staged stories, the `.dvpx` files' keys or anything from `~/.dream-dlc`.
