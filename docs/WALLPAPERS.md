# Wallpapers

A wallpaper is a soft scene drawn behind the whole app: a sky, a glowing sun or moon, drifting clouds, hills and floating lights (fireflies, snow, petals, lanterns or bubbles). It is chosen in **Settings > Display > Wallpaper**, and it only appears there once at least one wallpaper is installed.

Wallpapers travel inside the **premium story packs**, one small file each, so they are encrypted like the stories and only open with the license that opens the pack. Each pack carries two:

| Pack | Open when the pack is installed | Earned by reading |
| --- | --- | --- |
| Lantern Lane | Lantern Evening | Lights of Lantern Lane: both stories to the end |
| Cozy Collection | Cozy Meadow | Floating Isle: all six stories to the end |
| Hero Adventures | The Open Road | Starlit Voyage: an ending in all ten adventures |

"Read to the end" is what the app already remembers: a cozy story counts when it has been finished, an adventure counts once any ending has been found. Nothing is a score or a timer, and once a wallpaper is earned it stays earned. The app says so once, with a button to the picker.

## What the reader can change

- **Looks**: a few named colorings of the same scene (for example Dusk, Lamplight, Moonlit, Spring fair). Changing the look never moves the clouds.
- **Clouds**: how many, within what the wallpaper allows.
- **Softness**: how much of the page color lies over the scene. It can never be less than what keeps the small text readable on that look in the theme being used, so a dark look in a light theme is softened more. The slider's lowest point moves with the theme, and the picker says so.
- **Match the theme to the look** (on by default): choosing a wallpaper, or one of its looks, switches to the dark theme used last when the look is a night sky, and to the light theme used last when it is a day sky. A look counts as night when the average brightness of its three sky colors is below 0.45. Nothing changes when the theme already suits the look. A short message says which theme it switched to, with Undo.
- **Keep it still**: nothing drifts or twinkles. Reduced motion and Low Power Mode always keep it still, and it stands still while the window is hidden.

Wallpapers are not drawn on the painting and game screens, which keep their plain background.

## The file

`wallpapers/<id>.json` inside a pack (path rule: `wallpapers/[a-z0-9_]+.json`). The file only chooses from a fixed list of things the app already knows how to draw. It cannot hold pictures, links or code, and anything outside the list is rejected.

```json
{
  "id": "lantern_evening",
  "name": "Lantern Evening",
  "description": "A quiet evening sky over the lane, with lanterns drifting up.",
  "version": "1.0.0",
  "minAppVersion": "2.6.0",
  "unlock": null,
  "variants": [
    { "id": "dusk", "name": "Dusk", "sky": ["#6f6aa8", "#c78fb0", "#f6c9a0"], "cloud": "#f4d6dc", "glow": "#fff1c9", "ground": "#4b4a78", "light": "#ffe9a8" }
  ],
  "clouds": { "style": "puffy", "min": 0, "max": 8, "start": 4 },
  "orb": "moon",
  "stars": 40,
  "hills": 2,
  "motes": { "kind": "lanterns", "count": 14 }
}
```

| Field | Rules |
| --- | --- |
| `unlock` | `null` (open once installed) or `{ "label": "Lantern Lane", "stories": [ids], "adventures": [ids] }`. At least one id; every story must be finished and every adventure must have an ending found. |
| `variants` | 1 to 6. Each has an `id`, a `name`, three `sky` colors (top, middle, bottom) and `cloud`, `glow` (the sun or moon), `ground` (the nearest hill) and `light` (stars and floating lights). All colors are `#rrggbb`. |
| `clouds` | `style` is `puffy`, `wisps` or `banks`. `min <= start <= max`, each a whole number from 0 to 12. |
| `orb` | `sun`, `moon` or `none`. |
| `stars` | whole number, 0 to 150. |
| `hills` | whole number, 0 to 3. |
| `motes` | `kind` is `none`, `fireflies`, `snow`, `petals`, `lanterns` or `bubbles`; `count` 0 to 60. |

Numbers outside the range are an error, not quietly corrected, so a slip is caught when the pack is built. The scene is worked out from the wallpaper's `id`, so it always looks the same, and the first few clouds stay where they are when more are asked for.

## Adding wallpapers to a pack

1. Put the file in the private repository at `packs/<pack_id>/content/wallpapers/<id>.json`.
2. Set the pack's `minAppVersion` to at least the app version that can show wallpapers (2.6.0) and raise its version, so apps that cannot show them keep the older pack.
3. Build and publish the pack as in [PREMIUM_CONTENT.md](PREMIUM_CONTENT.md). The pack key is kept, so existing licenses open the new version.

Once a pack is installed its files are ordinary files in the app's own folder, so the "earned" lock is a game, not protection: it keeps the picker honest, but anyone who looks in their own data folder can read what they have installed. What stays protected is the pack in the public download, which cannot be read without a license.
