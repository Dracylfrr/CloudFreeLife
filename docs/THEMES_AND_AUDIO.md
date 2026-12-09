# Themes, moods, music and background sounds

Everything here lives in three small data files, so adding to it never means touching a screen.

| File | What it holds |
|---|---|
| `src/core/themes.ts` | the color themes |
| `src/core/moods.ts` | the mood presets (Relaxed, Chill, Cozy, Dreamy) |
| `src/core/music.ts` | the background music tracks |

Your paintings are never affected by any of this. Artwork is drawn on its own paper, not with the app's colors.

## Themes

A theme is a set of CSS custom properties (colors, soft shadows, the drifting clouds and bubbles). Components only ever use these tokens, so a new theme needs no component changes. Cloud Morning is the default and looks exactly as it did before 1.3. There are five dark themes: Moonlight, and since 2.8 the darker Midnight, Forest Night, Ember Hearth and Deep Sea. The app remembers the light theme and the dark theme used last, so a wallpaper look can bring the right one back (see WALLPAPERS.md).

To add a theme, copy this template into the `THEMES` list in `src/core/themes.ts` (and add its id to the `ThemeId` type at the top):

```ts
make({
  id: 'rose_garden',                 // lowercase letters and underscores
  name: 'Rose Garden',
  blurb: 'Soft roses and cream.',
  // dark: true,                     // set for evening themes: switches native controls to dark
  bg: ['#fde8ee', '#f8e6f4', '#fff0e4'],          // page background gradient (3 stops)
  amb: ['#fcd9e4', '#f3dcf3', '#ffe4d2', '#f6e1ee'], // soft glows behind the scenery
  panelSolid: '#fffafc',             // card surface
  panel: 'rgba(255, 255, 255, 0.74)',
  ink: '#523a48',                    // main text
  inkSoft: '#765c6a',                // secondary text
  inkFaint: '#baa3b0',
  accent: '#e58aa8',                 // main accent (selected states, links)
  accentSoft: '#f7d3df',
  sky: '#f5cfe0',
  skyDeep: '#e9a2bd',
  g: ['#f8bfd2', '#d9b8f0'],         // the two colors of the main button gradient
  gInk: '#4a2d3c',                   // text on those buttons
  nav: ['#fbdce6', '#eadcf8', '#8a3f66'], // active menu item: gradient a, b and text
  brand: ['#e57ba0', '#a98be0'],     // the logo wordmark gradient
  hero: ['#dc6f98', '#b87fd8', '#f1a06f'],
  focus: '#c0527d',                  // keyboard focus ring
  w: '255 255 255',                  // "glass" color as r g b (a dark theme uses a lighter tone of its surface)
  shadow: '190, 110, 140',           // shadow color as r, g, b
  cloud: '#fffafc',
  bubbles: ['#f7cfe0', '#e8d6f5', '#ffe0cf', '#fbd5e6', '#fff0c8'],
  track: '#f2dde6'                   // slider and toggle tracks
})
```

### Readability is checked automatically
`npm test` checks every theme: body text at least 7:1 against the card color, secondary text at least 4.5:1, text on buttons and on the active menu item at least 4.5:1, Moonlight dark but not black, and that Higher Contrast pushes text further from the surface in every theme. A theme that fails these will fail the build.

### Higher Contrast and Reduced Motion
Higher Contrast is applied on top of whichever theme is chosen (see `highContrastVars`). Reduced Motion removes drifting clouds and bubbles in every theme.

## Moods

A mood is one tap that changes how the app *feels* without changing how it looks. In `src/core/moods.ts`:

```ts
cozy: { id: 'cozy', label: 'Cozy', hint: 'Warm, rounded sounds and a quiet garden melody.',
        music: 'garden',   // which track plays (or null to use the one chosen in Audio settings)
        softness: 0.85,    // sound effects volume multiplier
        warmth: 0.75,      // lower = rounder sounds
        reverb: 1,         // how much room echo
        ambientSpeed: 0.8  // drifting clouds and bubbles
}
```

## Music

Music is composed on the computer from data, so it needs no audio files and adds nothing to the download. A track is a gentle chord progression, a soft pad that slowly brightens and settles over each chord, and one instrument of its own chosen to sound like the track's name (since 2.9 there are no more bubble notes):

| Track | Instrument | How it moves |
|---|---|---|
| Soft Morning | harp | a ripple up through each new chord, sometimes a softer one drifting back down |
| Quiet Garden | kalimba | one or two slow little tunes walking up and down the scale |
| Rain Pause | soft piano | a few single notes far apart, with rain falling underneath |
| Starry Night | stars | high stars that glow in slowly and shimmer (two tones a hair apart), one at a time, with the slowest chords and the largest room |

In `src/core/music.ts`:

```ts
garden: {
  id: 'garden', label: 'Quiet Garden', blurb: 'A warm wooden kalimba playing slow little tunes in the sun.',
  voice: 'kalimba',                   // harp, kalimba, piano or stars
  root: 146.83,                       // key (Hz): D3
  chords: [[0, 4, 7, 11], [-5, -1, 2, 6], [-3, 0, 4, 7], [2, 5, 9, 12]], // semitones from the root
  chordSeconds: 11,                   // how long each chord lasts (at least 10)
  scale: [12, 14, 16, 19, 21, 24],    // notes the instrument may play
  notes: 7, note: 0.05,               // instrument notes per chord on average, and their level (at or below 0.06)
  padCutoff: 700, padSwell: 0.1,      // softness of the pad (at or below 1000 Hz) and how much it breathes (at or below 0.5)
  pad: 0.046, wet: 0.3,               // pad level (at or below 0.06) and how much room echo the instrument gets
  // rain: true                       // rain falls under the music
}
```

Add the track id to `MUSIC_MOODS` in `src/core/settings.ts`. The tests check that every track stays gentle (unhurried chords, no pitch above about 1.7 kHz, low levels), that no note slides up in pitch, that every note starts gently and rings for at least two seconds (nothing beeps), and that each track has its own instrument, pace and description.

## Background sounds

Settings > Audio > Background sounds offers Soft hush, Rain, Ocean waves, Breeze, Fireplace, Forest stream and Waterfall. They are smooth on purpose: nothing short like chirps, ticks, beeps, drops or crackles, only sound that rises and falls slowly. They are in `src/core/ambience.ts`, also made on the computer: each one is rendered once (the first time it is chosen, in well under a second) into 8 to 18 seconds of sound that loops without a seam, and is then simply played, so it costs almost nothing while it runs. Every sound is brought to the same quiet loudness, so switching never jumps, and the Ambience slider sets how loud it is. A meditation with rain plays the same rain, and the Rain Pause track uses it too, more quietly. The tests render every sound and check its loudness, that the loop has no click, and that no short sound stands out (they look at how fast the sound changes in each hundredth of a second, and prove the check catches a planted tick and a cricket chirp).

## Sound effects

Sound effects are in `src/core/audio.ts`. Each one is a few soft tones with a gentle attack and a long decay through a shared room reverb. Repeated sounds (bubbles, bricks) walk up and down a pentatonic scale, so a long run sounds like a little melody. The tests play every effect against a fake audio engine and check that none is loud, shrill (nothing above 2.6 kHz) or starts with a click.

## Installable themes (1.5)

A theme can be shipped as a content pack (kind `themes`, file `themes/<id>.json`). You only give the main colors; the rest is worked out. Start from [templates/theme.json](templates/theme.json):

```json
{
  "id": "rose_tea", "name": "Rose Tea", "description": "Warm rose, cream and a little honey.",
  "version": "1.0.0", "minAppVersion": "1.5.0", "dark": false,
  "bg": ["#fdeee9", "#fbe8ee", "#fff3e0"],
  "panelSolid": "#fffafa",
  "ink": "#4a2f3a", "inkSoft": "#74505f", "inkFaint": "#c4a4ae",
  "accent": "#d9738f", "accentSoft": "#f9d8e1",
  "g": ["#f7c6d3", "#f9d9b0"], "gInk": "#4a2434",
  "nav": ["#f9d8e1", "#fbe3c6", "#7a3149"]
}
```

The app checks a theme before using it, and skips it (without any harm) if it fails:
- every color is a real `#rrggbb` color;
- text is easy to read: `ink` on `panelSolid` (contrast 7 or more) and on `bg[0]` (4.5), `inkSoft` on `panelSolid` (4.5), `gInk` on both `g` colors (4.5) and `nav[2]` on both `nav` colors (4.5);
- `dark` is true only when the panels really are dark;
- the id is not a built-in theme and not "system".

Installed themes appear after the built-in ones in Settings, Display. If a chosen theme is removed, the default theme shows and the choice is remembered in case the pack comes back.

## App icon (1.4, taken out of Settings in 2.7.0)

Since 2.7.0 the choice is no longer offered: Windows kept the original icon on the taskbar, so the picker was removed and the app always shows the original cloud. The drawing code below is kept for the corner logo.

Settings, Display, *App icon* offers five little cloud icons. They are defined in `src/core/appIcon.ts` as a short list of colors (three background stops, the cloud, the paint mark and the sparkles), and one function draws the same cloud with those colors, so adding a sixth icon is one more line in `APP_ICONS`.

The choice is saved as `appIcon` in `settings.json`. It changes the corner logo straight away and, in the desktop app, the icon of the window and the taskbar (the app draws the icon to a small PNG and hands it to Windows). The installed shortcut and the `.exe` file keep the original icon because Windows reads those from the file. An unknown value falls back to *Morning Cloud*.
