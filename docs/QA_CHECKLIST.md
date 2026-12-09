# Manual QA checklist

Run through this on the **built** app (`npm run tauri build`, then the installed or portable exe) before every release. Tick each box; note the app version and Windows version at the top of your notes.

## Launch & shell
- [ ] App opens quickly (< 2 s) with no console window, no white flash.
- [ ] Home shows Continue Painting, Open Coloring Books, Start Free Draw, Games.
- [ ] Every sidebar item opens its screen: Home, Coloring Books, Free Draw, Gallery, Games, Updates, Settings, About.
- [ ] Window can be resized down to 980 × 660 and up to a 4K screen without clipped or out-of-place controls on any screen (check Gallery cards, the painter top bar, every game bar, Settings).
- [ ] Repeat at *Settings → Display → Interface size* 125 % and 140 %: the sidebar turns into icons and everything still fits.

## Coloring books (repeat for each of the 18 pages)
- [ ] Cloud Dreams (6), Cosmic Colors (6), Peaceful Places (6): each page opens, line art is crisp.
- [ ] Fill Bucket fills a region; filling again with another color replaces it (never locked).
- [ ] Brush / Marker / Crayon / Airbrush strokes are smooth; a fast stroke has no gaps.
- [ ] *Stay inside lines* ON keeps paint in the starting region; OFF paints freely.
- [ ] Eraser removes paint; Clear Region empties one region; Color Picker picks a painted color.
- [ ] Paintball: Small / Medium / Large, animation plays, splat is cute; undo removes it; eraser erases it; recolor over it works.
- [ ] Undo / Redo (buttons and Ctrl+Z / Ctrl+Y) across strokes, fills, paintballs and Reset.
- [ ] Zoom (wheel, +/-), Pan (Space+drag, Pan tool, middle mouse), Fit (0 or click %).
- [ ] Reset page asks for confirmation; Cancel keeps the art; Confirm clears it.
- [ ] Palette switcher: all 10 palettes; color names show; Custom color picker works.

## Free Draw
- [ ] All 8 backgrounds open (white, warm cream, cloud blue, lavender, mint, pastel pink, starry sky, soft clouds).
- [ ] Tools work; Clear canvas asks for confirmation.

## Autosave & Gallery
- [ ] "Saving…" then "Saved" appears after you stop painting (not while the mouse moves).
- [ ] Switch page / go Home / close the window right after painting → art is there on relaunch.
- [ ] Kill the app (Task Manager) 3 s after painting → art persists.
- [ ] Gallery shows thumbnail, title, book, page, last-edited date.
- [ ] Open, Duplicate, Rename, Export PNG (open the PNG: paper + paint + lines), Clear (confirm), Delete (confirm).
- [ ] Artwork is in `%APPDATA%\Project D.R.E.A.M\artworks\…`; reinstalling/updating keeps it.

## Games
- [ ] Pastel Breaker: all 12 levels open; Relax / Classic / Endless; paddle follows the mouse; particles; level-complete screen; Classic game-over.
- [ ] Splash Wall: all 15 levels open; aim, click-throw, hold-to-charge throw; splat stays in the region; goals count correctly; color match hints; Wash and Save PNG.
- [ ] Pause with P; minimize the window and confirm CPU drops to ~0.

## 2.9.0 checks (music and background sounds)
- [ ] Settings > Audio: play each music track for a minute. None has quick rising "boop" notes, beeps or quick plinks: every note starts softly and rings on. Soft Morning has harp ripples, Quiet Garden a wooden kalimba, Rain Pause soft piano with rain, Starry Night high twinkles. Each sounds clearly different.
- [ ] Turn on Background sounds and pick each one: Soft hush, Rain, Ocean waves, Breeze, Fireplace, Forest stream, Waterfall. None has chirps, ticks or crackles. Each starts within a second, fades over from the last one, loops with no click, and the Ambience slider changes how loud it is.
- [ ] Minimize the window: music and background sound stop; bring it back: both return. Mute silences both.
- [ ] A meditation with rain plays rain even with Background sounds off, and hands back afterwards.

## 2.8.0 checks (darker themes, theme follows the wallpaper)
- [ ] Settings > Display: Midnight, Forest Night, Ember Hearth and Deep Sea show after Moonlight; each one changes the whole app and the text stays easy to read, also with Higher Contrast on.
- [ ] Pick a light theme (Peach Sunset), then a dark one (Forest Night), then Peach Sunset again. Choose a wallpaper with a night look: the app switches to Forest Night and says so. Choose a day look: back to Peach Sunset. Undo in the message puts the theme back.
- [ ] Turn off "Match the theme to the look": changing looks leaves the theme alone. Changing only Clouds or Softness never changes the theme.

## 2.7.1 checks (Listen offline)
- [ ] Download a story's recording, turn the internet off, press Listen: it plays at once with no message about connecting.

## 2.7.0 checks (downloads you can pause, recordings only)
- [ ] Updates: start the app update or a content install: a bar shows how far it is with Pause and Stop. Pause: it stops moving; Keep going: it carries on from where it was (not from 0). Stop: a calm message, nothing installed, Install can be pressed again.
- [ ] A story whose recording is not downloaded: Listen shows "Getting the recording" with Pause and Stop, then plays. Press Listen again later with the internet off: it plays at once.
- [ ] Customize on a story: Only this story + another voice changes just this story (another story still uses the voice for all); All stories and adventures changes every story and adventure. Hear plays the sample. "Use the voice for all stories" undoes a story's own voice.
- [ ] Speed: the slider in Customize and Settings > Voices goes from 0.5× to 2×; the speed button while playing goes 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2 and round again; the voice keeps its pitch.
- [ ] Settings > Voices: Download all shows Pause and Stop; stopping keeps the stories already downloaded.
- [ ] A story with no recording in the chosen voice says so instead of playing; the app never asks to download speech model files.
- [ ] Settings > Storage on a computer that had the old voices: **Old voices** is listed with Remove, asks first, and frees the space.
- [ ] Settings > Display has no App icon section; the corner logo and the taskbar show the original cloud.
- [ ] The installer is smaller than 2.6.0's (no speech engine files).

## 2.6.0 checks (wallpapers)
- [ ] With no premium pack that carries wallpapers installed, Settings > Display shows no Wallpaper section and the background is as before.
- [ ] After installing the updated Lantern Lane, Cozy Collection and Hero Adventures packs (1.1.0), Settings > Display > Wallpaper lists a Plain card, one open wallpaper and one locked wallpaper per pack; each locked card says what to read and how far along it is.
- [ ] Choose an open wallpaper: the scene shows behind every screen, the looks change its colors without moving the clouds, the clouds slider adds and removes clouds, Softness changes how much of the page color lies over it, Keep it still stops all movement.
- [ ] Dark looks in a light theme are softened more (Softness cannot go below a stated minimum); switch to Moonlight and the minimum drops. The text on the page stays easy to read in every theme.
- [ ] Reduced motion and Low Power Mode keep the wallpaper still; minimize the window and the drifting stops.
- [ ] The painting and game screens keep their plain background; choosing Plain again brings the drifting clouds back.
- [ ] Finish the last story of a series (an ending in the last adventure for Hero Adventures): a message says a new wallpaper is unlocked and its button opens the picker; the card is now choosable.
- [ ] Remove a pack that carries the chosen wallpaper: the app falls back to the plain background without an error.

## 2.5.0 checks (skip and speed for recordings)
- [ ] Play a downloaded recording: the Listen bar shows Pause, Stop, back 15, forward 15, a speed button and Voices. Stories read by the computer's own voices show no back, forward or speed buttons.
- [ ] Back 15 and forward 15 move about 15 seconds each way, work while paused (and stay paused), and the highlighted paragraph follows to where you land; forward near the end finishes the story.
- [ ] The speed button goes 1× > 1.25× > 1.5× > 0.75× > 1× and the voice sounds the same, only quicker or slower. The speed carries over to the next story and after restarting the app.
- [ ] Do the same with a recording of a paid story (locked, with a license).

## 2.4.0 checks (recordings in every voice, locked recordings)
- [ ] Settings > Voices: every voice shows "22 of 22 stories" on offer (no "coming soon"), Download all fetches a voice with a progress bar, and Remove frees the space.
- [ ] A story's Voices window offers its recording in the chosen voice; Listen then starts at once and highlights each paragraph.
- [ ] With no license, no paid-story recording is listed or counted; the sizes and counts only cover the free stories.
- [ ] With a license that covers a paid story pack and its recordings published: the recording appears, downloads, plays, and still plays after restarting the app; without the license it does not play and the story is read by the voices made on the computer.

## 2.3.0 checks (recorded stories)
- [ ] Settings > Voices: all nine voices have a Hear button that plays a sample at once, with no download; Use this voice changes the reading voice; with no internet the rows say so; before a voice is published they say "coming soon".
- [ ] After a voice's recordings are published: Download all fetches them with a progress bar; a story's Voices window shows its own Download / Remove; the sizes shown are right; removing a voice frees the space.
- [ ] Listen on a downloaded story starts at once (no "Getting ready"), highlights each paragraph in step, Pause / Keep listening / Stop work, and starting from the middle of a chapter starts near that paragraph.
- [ ] In an adventure: the passage, then the choices, are read and highlighted; picking a choice moves on and Listen reads the new passage from its own recording.
- [ ] Changing a character's voice in a story makes Listen use the voices made on this computer for that story; "Back to the suggested voices" returns to the recording.
- [ ] A story with no recording still reads aloud with the downloaded voices as before.

## 2.2.1 checks (calmer voices, Zen settings, gentler games)
- [ ] Listen reads at a clearly calm pace; the narrator is Elodie; Settings > Voices shows the nine new names; changing the speed there changes every story.
- [ ] Adventure: while a passage is read, the choices are read and highlighted afterwards; picking a choice while Listen is still getting ready works, and Back to Story Adventures and More adventures always work.
- [ ] Cloud Catcher (all modes, Star Night): boxes are solid; a wrong box glows red and the item floats on; a click picks up, a second click on a box sends it; drag still works.
- [ ] Bubble Garden bubbles are solid on the sea, night and garden backgrounds.
- [ ] Zen Garden: the Place menu offers six settings; raking stays inside the sand; gardens saved before 2.2.1 still open (Open sand); saved gardens show under Gallery > Zen Gardens and open from there.
- [ ] Splash Wall has 15 levels; Rainbow Target needs the rings mostly covered; Memory Meadow shows no tries.
- [ ] Meditation ends with Repeat and More. Exercise: the timer chimes softly and resets when changing page.
- [ ] Avatar: Crown, Tiara and Flower crown show on the forehead; a change made just before closing the app is still there on the next start.
- [ ] Home and the sidebar no longer show Free Draw; Coloring Books > Free Canvas still opens it.

## 2.2.0 checks (the rename: installer, program file, folder, shortcuts)
Needs a computer that still has an older version installed (ideally in a custom folder, with a desktop shortcut and a taskbar pin).
- [ ] Update from the old app (Updates > Update now). The app closes, reopens and says Project D.R.E.A.M everywhere; the old folder is gone and a new folder named Project D.R.E.A.M sits in the same place as the old one.
- [ ] Settings > Apps shows one entry, "Project D.R.E.A.M" with the publisher "Project D.R.E.A.M", and no "Cloud-Freelife" entry.
- [ ] The Start menu and desktop shortcuts are named Project D.R.E.A.M, open the app, and there is no second shortcut. The taskbar pin still opens the app and is in the same place on the taskbar.
- [ ] The program file in the install folder is "Project D.R.E.A.M.exe" and nothing in that folder says Cloud-Freelife.
- [ ] Paintings, settings, avatar, downloaded content, voices and the Premium/Base label are exactly as before.
- [ ] Updating from 2.1.0, from 2.0.x and from an older version all end the same way.
- [ ] A new install on a clean computer creates only Project D.R.E.A.M names (folder, Start menu, entry in Settings > Apps).
- [ ] Uninstalling from Settings > Apps removes the program and its shortcuts and keeps the saved data folder.
- [ ] The release page has Cloud-Freelife_<version>_x64-setup.exe, Project-DREAM_<version>_x64-setup.exe (the same file), the portable zip, SHA256SUMS.txt and cloud-freelife-release.json.

## 2.1.0 checks (fast voices, storage, edition label)
- [ ] Settings > Voices on a computer with a graphics chip offers Fast voices as recommended; downloading it shows progress and ends with "Fast voices are ready". Listen then says "Speaking with the graphics chip" and speech keeps ahead of what you hear.
- [ ] With only Standard voices downloaded, Listen still works (slower, with "catching up" pauses). Removing Fast voices leaves Standard working, and removing the last one frees everything.
- [ ] If the graphics chip is not usable (older computer or driver), Fast voices show "this computer cannot use them" and Standard voices work.
- [ ] Settings > Storage shows one big total, the program size, and a row for each piece (artwork, avatar, downloaded content, voices, update leftovers, license, everything small) that add up. Remove a voice row, then Download again: the size returns.
- [ ] The version in the sidebar footer, About, Settings and Updates ends with Base, or Premium once a license has been applied.
- [ ] Hear the narrator in Settings > Voices says Getting ready…, then Speaking…, within a few seconds; pressing it again plays at once.

## 2.0.2 checks (reading aloud feels responsive)
- [ ] Press Listen on a story: the bar says the first words are being prepared, and speech starts within a few seconds (not ten or more). Later it may say it is catching up, then carries on.
- [ ] Updates > Premium content is not shown at all while no premium pack is on offer.
- [ ] Copy a .dreamlicense file into AppData\Roaming\Project D.R.E.A.M and start the app: the file disappears from that folder by itself and a premium folder appears there holding the applied license. A file that is not a real license stays where it was.

## 2.0.1 checks (folder name and license detection)
- [ ] Copy a .dreamlicense file (any name) into AppData\Roaming\Project D.R.E.A.M, open Updates and press Look again: "Your license is active" appears with the number of packs. Restart the app: it is still active with no other step.
- [ ] A file ending in .dreamlicense that is not a real license shows "That file is not a valid license" and unlocks nothing; other files in the folder are ignored.
- [ ] Two license files together unlock the packs of both. Removing licenses deletes every .dreamlicense file in the folder.

- [ ] After updating from an earlier version (2.0.0, 1.9.x or older), Settings > Storage shows the folder as ...\AppData\Roaming\Project D.R.E.A.M, your paintings are all in the Gallery and your settings and avatar are unchanged, and the old Cloud-Freelife folder is gone from AppData\Roaming.
- [ ] A new install creates only Project D.R.E.A.M, never Cloud-Freelife.
- [ ] No message in the app (Updates, Settings, errors) says Cloud-Freelife.

## 2.0.0 checks (spoken stories)
- [ ] Settings > Voices offers "Download voices (93 MB)"; the download shows progress and ends with "The voices are on this computer". Nothing downloads without pressing it.
- [ ] A Cozy Story has a Listen button above its text. Before the voices are downloaded it says "Listen · set up voices" and opens the Voices window.
- [ ] Listen reads the chapter, highlights the paragraph being read and keeps it in view; Pause, Keep listening and Stop work; leaving the chapter or the story stops it.
- [ ] Voices > each character has a different voice that suits them (Tilly soft, the bear low and jolly, the owl proper). Hear plays a short sample for that voice and speed.
- [ ] Changing a character's voice or speed is saved with nothing to press: leave the story, come back, and it is still chosen. "Back to the suggested voices" undoes it.
- [ ] A Story Adventure reads the passage, then "Choice 1. ...", "Choice 2. ...".
- [ ] A story without a cast is read by the narrator only. Removing the voices (Settings > Voices) frees the space and Listen asks to set them up again.
- [ ] Reading aloud never freezes the app; the speed slider (0.6x to 1.4x) clearly changes the pace.

## 1.9.1 checks (green update dot, no Settings > Updates)
- [ ] With an update available, the dot beside Updates in the sidebar (and on the folded "App controls" group) is green, in every theme.
- [ ] Settings has General, Display, Audio, Accessibility, Storage and About, and no Updates tab.
- [ ] The Updates page has the "Check for updates when the app starts" switch and it still works.

## 1.9.0 checks (premium packs and licenses)
- [ ] Updates > Premium content shows "Add a license" and a Choose license file button; nothing else changes for someone without a license.
- [ ] Choosing a file that is not a license (a text file, a picture, a renamed .json) shows "That file is not a valid license" and saves nothing.
- [ ] Choosing a good license (made with `node scripts/dlc.mjs license`) shows "Your license is active", how many packs it covers, and then the pack appears under New content.
- [ ] Installing that pack works, the stories/adventures appear on their shelves, and removing the license keeps what was installed.
- [ ] A premium pack the license does not cover is listed as Locked and has no Install button.
- [ ] An expired license is refused with "This license has expired".

## 1.8.0 checks (title-only cards, hero adventures, The Night Train)
- [ ] Cozy Stories and Story Adventures cards show a picture and a title only, five across, with no summary text.
- [ ] Clicking a card opens a window with the picture, the summary, the length and one button; Escape, the X and a click outside all close it; focus returns to the card.
- [ ] A story you have started shows a Resume button on its card that goes straight back in, and the progress bar stays.
- [ ] The Night Train appears as one group of three parts in order, each saying "part N of 3"; the new parts read through to the end.
- [ ] "Playing as you" and the "Play as you" filter are not shown on Story Adventures (there are no hero adventures yet), and the player shows no avatar for the named adventures.
- [ ] The Story Adventures card on Home still looks right.

## 1.7.3 checks (Storybook only, and backgrounds)
- [ ] The avatar editor has no Style tab and opens on Face; the first screen shows a Storybook girl and boy.
- [ ] An avatar saved earlier in Chibi, Anime, Semi-realistic or Illustrated opens as Storybook with the same colors, hair and clothes.
- [ ] There is no "pointed" choice under Ears.
- [ ] Clothes > Background scene: Storm, Crimson, Moonlit castle, Embers and Violet void each show behind the avatar; Plain color brings back the swatches.
- [ ] Hats, glasses, earrings, hair accessories, the Jacket outfit and Fierce eyes all look right.
- [ ] Changing the eye color visibly changes the eyes. Uploading a picture from the computer still works.
- [ ] The project on GitHub has no "games" folder.

## 1.7.2 checks (Illustrated style and earned frames)
- [ ] A new avatar starts in the Illustrated style; the Style tab lists five styles and every hair style, outfit and accessory looks right in each.
- [ ] Frame tab: Plain rings and Soft themes (Clouds, Blossoms, Daisies) are open; the Earned themes show a lock, the task ("Finish 3 stories"), a progress bar and a counter ("1 of 3 stories"). There are no ornate frames.
- [ ] Finish a cozy story, find an adventure ending and complete a level in each game (Breaker, Splash Wall, Memory, Puzzle, Bubble Garden, Cloud Catcher, Paint Flow): the matching counter goes up by one, and playing the same level again does not.
- [ ] Reaching a number unlocks the frame at that moment, a message says so, and its button opens the Frame tab.
- [ ] A frame picked in 1.7.1 that was ornate shows as the gold ring.

## 1.7.2 checks (Windows names; try on an installed copy, as an update from the version before)
- [ ] After updating, the Start menu entry and the desktop shortcut (if there was one) are called "Project D.R.E.A.M" and still open the app. There is no second "Cloud-Freelife" shortcut.
- [ ] Settings > Apps > Installed apps lists "Project D.R.E.A.M" with the new version number.
- [ ] Update once more: nothing is duplicated and the names stay.
- [ ] Uninstall: both shortcuts and the Installed apps entry are gone.

## 1.7.1 checks (avatar)
- [ ] The sidebar top shows only the avatar, "Project D.R.E.A.M" and "Cloud Sonata". The five words are on the About page.
- [ ] An avatar saved by 1.7.0 opens unchanged. Style tab: Chibi, Anime, Semi-realistic and Storybook each look different; the sliders still work after changing style.
- [ ] Face tab: head width and height, chin, eye shape, eye size, eye spacing, mouth and ears all change the picture at once. Reset puts the style's shape back.
- [ ] Body tab: body type and neck length/width change the portrait without gaps between head, neck and body.
- [ ] Extras tab: each hat, glasses, earrings and hair accessory shows, takes a color, and none removes it. A cap or beanie hides a bun and spikes.
- [ ] Frame tab: every frame looks right with a drawn avatar and with a picture; the sidebar avatar is not cut off by a frame.
- [ ] Picture tab: Choose a picture opens the Windows file window. After choosing, drag, zoom (slider and wheel) and turn it; Use this picture makes it the avatar. A non-picture file or a file over 12 MB gives a plain message. Use my drawn avatar goes back; Delete picture removes it.
- [ ] My looks: Save this look asks for a name; Use brings it back (with its frame); Delete asks first; the 13th look is refused with a message.
- [ ] Close and reopen the app: the avatar, frame, picture and looks are all still there.

## 1.7.0 checks
- [ ] Sidebar: the avatar circle (empty with a +) is top left with the full name "Project D.R.E.A.M", "Cloud Sonata" and the five words under it. Gallery is last under Explore.
- [ ] Click the avatar: choose Girl or Boy; change hair style, hair, eyes, skin, clothes, clothes color and background; each change shows at once and is still there after restarting. Remove avatar returns to the empty circle. Esc closes the editor.
- [ ] Story Adventures: the avatar shows on the page header ("Playing as you") and on every adventure; clicking it opens the editor.
- [ ] Every game: finishing a level shows "Congratulations! Level N complete" with Play again on the left and Next level on the right; finishing the last level shows "You finished every level!" and Back to level 1.
- [ ] Memory Meadow > Endless: round 1 has 8 cards, each round adds 4 cards, a big board (10 x 10) is still readable, and Next round works.
- [ ] Meditation: Sort by time reorders the cards; the choice is still set after restarting.
- [ ] Export PNG and Timelapse: a notice appears for several seconds with the file name and Show in folder; the button opens the folder with the file selected.
- [ ] Free Draw: Add layer works up to 10; Delete or Backspace on a selected layer asks to delete it; undo brings it back; a 10-layer painting saves and reopens.
- [ ] Opening a coloring page and opening Free Draw play different soft sounds; Watercolor, Marker, Ink, Glitter and Crayon sound different while painting.
- [ ] Cozy Stories and Story Adventures open on the All tab; Continue is the second tab.

## 1.6.3 checks
- [ ] Coloring Books (the books, and the pages inside a book), Meditation, Exercise, Cozy Stories (All stories) and Story Adventures show five cards across at a full-size window; narrower windows show fewer columns, never a sideways scrollbar.
- [ ] Settings > Display > App icon: pick another icon and the taskbar button changes within a couple of seconds (and the title bar icon too). Picking the original icon again puts it back.

## 1.6.2 checks
- [ ] The sidebar and Home say **Games** and **Exercise**; the Exercise pages say "exercise" rather than "movement".
- [ ] Open Exercise on a light theme (Cloud Morning) and a dark one (Moonlight): the little friend is clear on both, and there is no pastel sky box behind it.
- [ ] Free Draw: throw a paintball, then Clear canvas right away and a few seconds later: nothing is left on the canvas.
- [ ] Turn off the Internet and press Check for Updates: the message is a plain sentence with no web address.

## 1.6.1 checks: paint mode
- [ ] On a coloring page the switch reads **Inside the lines / Splash anywhere / Fill areas**; on Free Draw it reads **Inside areas / Anywhere / Fill areas**.
- [ ] Inside the lines: a stroke that starts in one area never crosses its outline (try Brush, Watercolor, Glitter, Stamp and Paintball).
- [ ] Splash anywhere: strokes cross the lines freely.
- [ ] Fill areas: tapping with any painting brush fills that area; the Eraser still erases normally; Undo undoes the fill.
- [ ] Free Draw: draw a closed shape, switch to Inside areas and scribble from inside it: color stays in the shape. Fill areas fills only the shape or only the outside.
- [ ] A coloring page remembers its mode after restarting; a new Free Draw always starts on Anywhere.
- [ ] Timelapse of a painting made with Fill areas replays the fills.

## 1.6.1 checks (quiet updates; test on an installed copy, from one version to the next)
- [ ] Updates shows **Update now** (not "Install") and the line "updates quietly and reopens Project D.R.E.A.M".
- [ ] Pressing it shows no installer window, no UAC prompt, no question and nothing in File Explorer; the app closes, then reopens on the new version within about half a minute.
- [ ] Paintings, Gallery, albums, settings, story places and Meditation favorites are all still there afterwards.
- [ ] After the restart there is no Cloud-Freelife installer left in `Downloads\Cloud-Freelife` and no `update` folder in the app's data folder (the second may take until the next start).
- [ ] A copy unpacked from the portable zip still gets the old behaviour (Install, then the installer is shown).
- [ ] Turn off the Internet in the middle of the download: a clear message, and the app stays open and untouched.

## 1.6 checks
- [ ] Layers (Free Draw): Add up to four; paint on each; show/hide, lock (a gentle message appears when you try to paint on a locked or hidden layer), rename, move up and down, copy, merge down, delete (asks first), opacity and each blend mode; Undo and Redo work across every one of these, including delete and merge.
- [ ] Layers survive closing and reopening, Duplicate in the Gallery, Export PNG (looks the same as in the painter) and Timelapse.
- [ ] Old paintings: open a Free Draw from 1.5 (it shows one layer and looks the same), add a layer, save, reopen. A coloring page shows no Layers panel and paints as before.
- [ ] Damage test: delete one of a painting's layer-*.png files in the data folder; the painting still opens (flattened) instead of failing.
- [ ] Brushes: Watercolor, Pastel, Ink Pen and Glitter each paint on coloring pages and Free Draw, honor Stay inside lines, and Undo works. Stamps: all eight shapes, size follows the size slider, one Undo removes one stamp.
- [ ] Reference picture: choose a PNG/JPG/WebP, see it beside and faintly over the canvas, change strength, hide, remove; it is not in Export PNG or the Gallery thumbnail; it is still there after reopening.
- [ ] Gallery: search by name (also without accents), the filter chips, New album, add a painting to two albums, open an album, rename and delete an album (paintings stay), delete a painting and see it leave its albums.
- [ ] Quiet Moments: the pack installs from Updates and its four sessions run (the two "stillness" ones show their cues and no breathing cloud pattern).

## 1.5 checks
- [ ] Reader: bookmark a spot with a note, leave, come back and jump to it; remove it; the list is limited to 20; "time left" falls as you read and grows with bigger text.
- [ ] Reader: Sleep mode dims the page, enlarges the text, stops the page-turn motion and fades the music out after 15, 30 or 60 minutes; turning it off (or leaving the story) brings the music back.
- [ ] Chapters with a `part` show headings in the chapter list; a chapter with `rest` shows the rest note.
- [ ] Stories with the same `series` sit together under one heading, in order, with "part N of M" on each card.
- [ ] Themes: a theme pack installs and appears after the built-in themes; picking it works; Higher Contrast still works; a pack with unreadable colors is refused with a clear reason.
- [ ] Coloring Books, Import line art: a clean outline drawing becomes a page in My Pages, fills stay inside the lines, a photo or a blank picture is refused with a plain message, Remove deletes only that page.
- [ ] Timelapse: after painting a new picture, the Timelapse button appears; the video plays your painting back and saves as a .webm in the packaged app; Cancel stops it cleanly; an older picture that had paint before 1.5 has no Timelapse button.

## 1.4 checks
- [ ] Settings, Audio: each of the four tracks can be picked at any time (also with a mood on) and starts playing; *Match my mood* appears with a mood on and returns control to it; the choice survives a restart.
- [ ] Sidebar: Home, then Explore (eight entries) and App controls (Updates, Settings, About); each heading folds and unfolds, the choice survives a restart, the group you are in stays open, and the Updates dot shows on the App controls heading while it is folded.
- [ ] Sidebar and Home show Cozy Stories and Story Adventures as two separate places; each has its own tabs; the Home Continue card resumes the last painting, story, adventure, meditation or Zen garden.
- [ ] Meditation: each of the six sessions starts, shows the cloud and cues, pauses and resumes (the clock stops while paused), finishes early without any "failed" wording, and rings the soft bowl; Silent Timer offers 1, 3, 5, 10, 15 and 20 minutes; leaving the screen mid-session stops all sound; favorites and "last time" survive a restart.
- [ ] Exercise: all ten cards open with a picture, steps, Previous / Next (and arrow keys), an optional timer, a favorite heart and the "not medical advice" note.
- [ ] Bubble Garden: pop by click, merge by dragging matching colors, Color Match requests complete, Relax / Color Match / Endless, all six levels; Space pops the lowest bubble.
- [ ] Cloud Catcher: dragging into the right zone works in each mode (Relax, Color Match, Pattern, Endless); all six levels.
- [ ] Zen Garden: rake, stones, plants, flowers, bushes, Move, Erase, Undo, Clear (asks first); each of the five backgrounds; leave and come back and the garden is still there; New, Duplicate and the Gardens list work; a corrupt file in `gardens\` is skipped, not fatal.
- [ ] Paint Flow: all twelve boards are solvable (Hint solves them); Undo, Reset, Free Flow and Relax; keyboard cursor works.
- [ ] Old games: the new levels (Pastel Breaker 7-12, Splash Wall 11-16, Memory Meadow 7-12, Pastel Puzzle 9-14) all open and none is locked.
- [ ] Splash Wall: **Save to Gallery** adds an item that opens in the painter and exports as a PNG; **Export PNG** still opens the save dialog.
- [ ] Settings, Display, App icon: each of the five icons changes the corner logo at once and the window / taskbar icon; the choice survives a restart.
- [ ] Reduced Motion and Disable Particles calm every new screen; Higher Contrast stays readable; every new screen works with the keyboard alone.
- [ ] Minimize the window during a meditation, a game and a Zen garden: CPU drops to near zero.

## 1.3 checks
- [ ] Themes: pick each of the eight and Follow System in Settings, Display. Everything stays readable, Higher Contrast still works, paintings never change color, the choice survives a restart.
- [ ] Mood presets change the sound and the drift speed but not the colors.
- [ ] Background music plays after the first click, fades when turned off, stops when the window is minimized,.
- [ ] Volume sliders play a short preview when released; Mute silences previews too.
- [ ] There is no Read Aloud button in the story reader, and an old settings file that still has Read Aloud settings opens without any problem.
- [ ] Stories: Continue, Cozy Stories, Story Adventures, Not started, Finished and Favorites tabs; favorites persist; "Chapter N of M" and the progress bar update.
- [ ] Every story picture loads; deleting one on disk does not stop the story from reading.
- [ ] The Updates screen shows installed and available versions, a headline, notes, size and Install, and no website, repository name or link anywhere.
- [ ] Offline: everything except update checks works with no Internet.

## Cozy Stories & Story Adventures
- [ ] Home and the sidebar show **Cozy Stories** and **Story Adventures** above Games.
- [ ] Open each of the six stories; the text size buttons (A-/A+) change the text, Next/Previous and the arrow keys move chapters, and "The End" appears after the last chapter.
- [ ] Leave a story halfway, restart the app, reopen it: it is on the same chapter.
- [ ] Story Adventures: the "Play as a guy / girl" and genre filters work; each card shows its endings found.
- [ ] Play an adventure: keys 1-4 choose, Step back undoes a choice, Start over restarts, an ending shows its title and the endings tracker.
- [ ] Leave an adventure mid-way and restart the app: "Welcome back" and the same passage. A finished run starts over next time, but found endings stay.
- [ ] Nothing overflows the window at the smallest size or at a large interface scale.

## Settings
- [ ] Reduced Motion removes drifting clouds/bubbles immediately; particles off removes game particles.
- [ ] UI scale, Low Power, 30 FPS take effect; sliders for Master/Music/Ambience/Effects/Painting; Mute.
- [ ] Settings persist after restart.
- [ ] Storage tab shows the data folder; *Open folder* works.

## Updates & offline
- [ ] With Internet and no newer release: *Check for Updates* says up to date (or "No releases published yet").
- [ ] Offline (disable network): app starts instantly, every feature above still works; *Check for Updates* shows a friendly message, not an error dialog.
- [ ] Test release with a newer version: top-right notice *Update available — vX* with **View** / **Later**; **Later** hides it for good; Updates page lists it.
- [ ] Test content release (e.g. `castle_dreams_v1.0.0`): *New coloring book available — Castle Dreams*; Install; the book appears in Coloring Books; artwork made with it survives *Remove*.
- [ ] Tampered pack (wrong checksum) is rejected with a clear message.

## Accessibility & performance
- [ ] Everything reachable and visible with keyboard focus rings; text readable at 140 % UI scale; High contrast mode.
- [ ] Idle on Home: well under 350 MB private memory across all WebView2 processes and only a percent or two of one CPU core with the ambient scenery on; ~0 % with Reduced Motion, when minimized, or on the painting screen.

## Packaging
- [ ] Installer installs per-user, creates a Start Menu entry, icon shows the cloud + brush.
- [ ] Portable zip runs from a USB stick / any folder.
- [ ] Uninstall removes the app but not `%APPDATA%\Project D.R.E.A.M`.
