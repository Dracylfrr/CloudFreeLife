// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCatalog } from '../src/core/content/registry';
import { validateAdventure, validateStory } from '../src/core/manifests';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/core/settings';
import {
  NARRATOR_ID, SAMPLE_LINE, SPEED_MAX, SPEED_MIN, VOICES, VOICE_IDS, clampSpeed, namesFor, resolveSpeakers, sanitizeSavedCasts, sentences, splitQuotes, toChunks, type CastMember
} from '../src/features/voices/casts';
import { SAMPLE_RATE, cleanForSpeech, encodePhonemes, styleFor, tidy, vocabFromTokenizer } from '../scripts/voices/synth';
import { DiskTree } from './helpers/diskTree';

const NINE = ['af_nicole', 'af_bella', 'am_onyx', 'am_santa', 'am_michael', 'af_sarah', 'bf_emma', 'bf_isabella', 'bm_lewis'];
const cast: CastMember[] = [
  { id: 'tilly', name: 'Tilly', gender: 'f', trait: 'gentle' },
  { id: 'bear', name: 'the bear', gender: 'm', trait: 'jolly' },
  { id: 'hester', name: 'Hester Quill', gender: 'f', trait: 'wise', aka: ['Hester', 'Miss Quill'] },
  { id: 'owl', name: 'the owl', gender: 'f', trait: 'proper' }
];
const narrator = { voice: 'af_nicole', speed: 1 };
const speakers = () => resolveSpeakers(cast, undefined, narrator);

describe('The nine voices', () => {
  it('are exactly the ones asked for, with sensible details', () => {
    expect([...VOICE_IDS].sort()).toEqual([...NINE].sort());
    for (const v of VOICES) {
      expect(v.name.length).toBeGreaterThan(2);
      expect(v.feel.length).toBeGreaterThan(5);
      expect(v.id[0] === 'a' ? 'American' : 'British').toBe(v.accent);
      expect(v.id[1]).toBe(v.gender);
    }
    expect(VOICES.filter((v) => v.gender === 'f')).toHaveLength(5);
    expect(VOICES.filter((v) => v.gender === 'm')).toHaveLength(4);
  });
});

describe('Choosing a voice for each character', () => {
  it('starts with the narrator, who keeps the chosen voice and speed', () => {
    const s = resolveSpeakers(cast, undefined, { voice: 'bf_emma', speed: 0.9 });
    expect(s[0]).toMatchObject({ id: NARRATOR_ID, isNarrator: true, voice: 'bf_emma', speed: 0.9, custom: false });
  });
  it('gives female characters female voices and male characters male voices, never the same one twice', () => {
    const s = speakers();
    for (const x of s.slice(1)) expect(VOICES.find((v) => v.id === x.voice)?.gender, x.name).toBe(x.gender);
    expect(new Set(s.map((x) => x.voice)).size).toBe(s.length);
  });
  it('suits the voice to the character: a jolly bear gets the jolly voice, a gentle girl the soft one', () => {
    const s = resolveSpeakers([cast[0], cast[1]], undefined, { voice: 'bf_emma', speed: 1 });
    expect(s.find((x) => x.id === 'bear')!.voice).toBe('am_santa');
    expect(s.find((x) => x.id === 'tilly')!.voice).toBe('af_nicole');
    const wise = resolveSpeakers([{ id: 'whale', name: 'the whale', gender: 'm', trait: 'wise' }, { id: 'fox', name: 'Rowan', gender: 'm', trait: 'proper' }], undefined, narrator);
    expect(wise[1].voice).toBe('am_onyx');
    expect(wise[2].voice).toBe('bm_lewis');
  });
  it('is the same every time for the same story', () => {
    expect(speakers().map((s) => s.voice)).toEqual(speakers().map((s) => s.voice));
  });
  it('lets the author suggest a voice, and the reader overrule it, and remembers the reader', () => {
    const authored = resolveSpeakers([{ ...cast[1], voice: 'bm_lewis' }], undefined, narrator);
    expect(authored[1].voice).toBe('bm_lewis');
    const chosen = resolveSpeakers([{ ...cast[1], voice: 'bm_lewis' }], { bear: { voice: 'am_onyx', speed: 0.8 } }, narrator);
    expect(chosen[1]).toMatchObject({ voice: 'am_onyx', speed: 0.8, custom: true });
  });
  it('keeps speeds in a comfortable range', () => {
    expect(clampSpeed(5)).toBe(SPEED_MAX);
    expect(clampSpeed(0.1)).toBe(SPEED_MIN);
    expect(clampSpeed(NaN)).toBe(1);
    expect(clampSpeed('fast')).toBe(1);
    expect(clampSpeed(1.03)).toBe(1.05);
  });
});

describe('Remembering the choices', () => {
  it('saves them in settings, and cleans up anything strange when settings load', () => {
    const raw = {
      voiceNarrator: 'af_bella',
      voiceNarratorSpeed: 9,
      voiceCasts: { the_story: { tilly: { voice: 'af_sarah', speed: 1.2 }, bad: { voice: 'robot', speed: 1 }, 'BAD ID': { voice: 'af_sarah', speed: 1 } }, 'Not Valid': {} }
    };
    const s = sanitizeSettings(raw);
    expect(s.voiceNarrator).toBe('af_bella');
    expect(s.voiceNarratorSpeed).toBe(SPEED_MAX);
    expect(s.voiceCasts).toEqual({ the_story: { tilly: { voice: 'af_sarah', speed: 1.2 } } });
    expect(sanitizeSettings({ voiceNarrator: 'nobody' }).voiceNarrator).toBe(DEFAULT_SETTINGS.voiceNarrator);
    expect(sanitizeSavedCasts('junk')).toEqual({});
    expect(sanitizeSavedCasts({ a: { b: null } })).toEqual({});
  });
  it('the narrator defaults to the bedtime reader at a calm pace', () => {
    expect(DEFAULT_SETTINGS.voiceNarrator).toBe('bf_emma');
    expect(DEFAULT_SETTINGS.voiceNarratorSpeed).toBe(0.8);
    expect(DEFAULT_SETTINGS.voiceCasts).toEqual({});
  });
  it('moves settings saved by an older version to the calm pace once, and then leaves choices alone', () => {
    const old = sanitizeSettings({ schema: 2, voiceNarrator: 'af_nicole', voiceNarratorSpeed: 1, voiceCasts: { the_story: { narrator: { voice: 'af_nicole', speed: 1 }, tilly: { voice: 'af_sarah', speed: 1 } } } });
    expect(old.voiceNarrator).toBe('bf_emma');
    expect(old.voiceNarratorSpeed).toBe(0.8);
    expect(old.voiceCasts).toEqual({ the_story: { tilly: { voice: 'af_sarah', speed: 1 } } });
    // a voice that was chosen, and a pace already slower than the new one, are kept
    const chosen = sanitizeSettings({ schema: 2, voiceNarrator: 'af_bella', voiceNarratorSpeed: 0.7 });
    expect(chosen.voiceNarrator).toBe('af_bella');
    expect(chosen.voiceNarratorSpeed).toBe(0.7);
    // once saved by this version, nothing is changed behind the person's back
    const now = sanitizeSettings({ schema: 3, voiceNarrator: 'af_nicole', voiceNarratorSpeed: 1, voiceCasts: { s: { narrator: { voice: 'af_bella', speed: 1.1 } } } });
    expect(now.voiceNarrator).toBe('af_nicole');
    expect(now.voiceNarratorSpeed).toBe(1);
    expect(now.voiceCasts.s.narrator).toEqual({ voice: 'af_bella', speed: 1.1 });
  });
  it('shows each voice under its own name, never the one it came with', () => {
    const shown = VOICES.map((v) => v.name);
    expect(new Set(shown).size).toBe(9);
    for (const n of ['Nicole', 'Bella', 'Sarah', 'Emma', 'Isabella', 'Michael', 'Onyx', 'Santa', 'Lewis']) expect(shown).not.toContain(n);
  });
});

describe('Working out who is speaking', () => {
  const who = (text: string, c: CastMember[] = cast) => toChunks([text], resolveSpeakers(c, undefined, narrator)).map((x) => `${x.who}:${x.text}`);
  it('gives words in quotes to the character named after them', () => {
    expect(who('"Mind the step," said Tilly softly.')).toEqual(['tilly:Mind the step,', 'narrator:said Tilly softly.']);
  });
  it('knows the character when the name comes first, and with a title or a nickname', () => {
    expect(who('Tilly said, "Good night."')[1]).toBe('tilly:Good night.');
    expect(who('"Welcome in," said Miss Quill.')[0]).toBe('hester:Welcome in,');
    expect(who('"Come in, come in," Hester said.')[0]).toBe('hester:Come in, come in,');
  });
  it('finds "the bear" and "The bear" and does not mistake other words for it', () => {
    expect(who('"I would like to sing," said the bear.')[0]).toBe('bear:I would like to sing,');
    expect(who('The bear nodded. "Lovely," he said.')[1]).toBe('bear:Lovely,');
    expect(who('"Hmm," said the beard of the old man.')[0]).toBe('narrator:Hmm,');
  });
  it('uses he and she to tell a man from a woman', () => {
    const c: CastMember[] = [{ id: 'sam', name: 'Sam', gender: 'm' }, { id: 'clara', name: 'Clara', gender: 'f' }];
    expect(who('"Hello," she says.', c)[0]).toBe('clara:Hello,');
    expect(who('"Hello," he says.', c)[0]).toBe('sam:Hello,');
  });
  it('lets the narrator read anything it cannot place, which is always safe', () => {
    expect(who('"Who goes there?" asked a stranger.')[0]).toBe('narrator:Who goes there?');
    expect(toChunks(['No one speaks here.'], speakers()).every((c) => c.who === NARRATOR_ID)).toBe(true);
  });
  it('splits at quotes, curly ones too', () => {
    expect(splitQuotes('He said, “hello” and left.').map((p) => [p.speech, p.text])).toEqual([[false, 'He said, '], [true, 'hello'], [false, ' and left.']]);
    expect(splitQuotes('')).toEqual([]);
  });
  it('cuts long text into sentences of a size that is quick to make', () => {
    const long = Array.from({ length: 30 }, (_, i) => `This is sentence number ${i + 1}.`).join(' ');
    const parts = sentences(long, 120);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.every((p) => p.length <= 160)).toBe(true);
    expect(parts.join(' ')).toBe(long);
    expect(sentences('Just one.')).toEqual(['Just one.']);
    expect(sentences('')).toEqual([]);
  });
  it('knows each paragraph a line belongs to', () => {
    const chunks = toChunks(['First one. Second one.', '"Hi," said Tilly.'], speakers());
    expect([...new Set(chunks.map((c) => c.para))]).toEqual([0, 1]);
  });
  it('lists the words that point at a character', () => {
    expect(namesFor({ name: 'Hester Quill', aka: ['Miss Quill'] })).toEqual(expect.arrayContaining(['Hester Quill', 'Hester', 'Quill', 'Miss Quill']));
    expect(namesFor({ name: 'the bear', aka: [] })).toEqual(['bear']);
  });
});

describe('The bundled stories have casts that work', () => {
  it('every cast is valid, uses real voices and fits its story', async () => {
    const cat = await buildCatalog([new DiskTree()]);
    const withCast = [...cat.stories, ...cat.adventures].filter((s) => s.manifest.cast);
    expect(withCast.length).toBeGreaterThanOrEqual(15);
    for (const s of withCast) {
      const members = s.manifest.cast!;
      const ids = members.map((m) => m.id);
      expect(new Set(ids).size, s.manifest.id).toBe(ids.length);
      const resolved = resolveSpeakers(members, undefined, narrator);
      expect(new Set(resolved.map((x) => x.voice)).size, s.manifest.id).toBe(Math.min(resolved.length, 9));
      for (const x of resolved.slice(1)) expect(VOICES.find((v) => v.id === x.voice)?.gender, `${s.manifest.id} ${x.name}`).toBe(x.gender);
      const text = 'chapters' in s.manifest ? s.manifest.chapters.flatMap((c) => c.text).join(' ') : Object.values(s.manifest.nodes).flatMap((n) => n.text).join(' ');
      for (const m of members) expect(namesFor({ name: m.name, aka: m.aka ?? [] }).some((n) => new RegExp(n, /^[a-z]/.test(n) ? 'i' : '').test(text)), `${s.manifest.id}: ${m.name} appears in the story`).toBe(true);
    }
  });
  it('real lines are given to the right characters in a real story', async () => {
    const cat = await buildCatalog([new DiskTree()]);
    const story = cat.stories.find((s) => s.manifest.id === 'night_train_to_moonwater')!.manifest;
    const sp = resolveSpeakers(story.cast, undefined, narrator);
    const chunks = toChunks(story.chapters.flatMap((c) => c.text), sp);
    const speakersUsed = new Set(chunks.map((c) => c.who));
    expect(speakersUsed.has('tilly')).toBe(true);
    expect(speakersUsed.has('bear')).toBe(true);
    expect(speakersUsed.has(NARRATOR_ID)).toBe(true);
    expect(chunks.filter((c) => c.who !== NARRATOR_ID).length).toBeGreaterThan(5);
  });
  it('the cast field is read, cleaned and limited', () => {
    const story = { id: 's', name: 'S', description: 'd', version: '1.0.0', minAppVersion: '1.0.0', cover: 'c.svg', chapters: [{ title: 'One', text: ['x'] }] };
    const ok = validateStory({ ...story, cast: [{ id: 'a', name: 'Ann', gender: 'f', trait: 'wise', aka: ['A'], voice: 'bf_emma' }, { id: 'narrator', name: 'No', gender: 'f' }, { id: 'b', name: 'Bob', gender: 'x' }, { id: 'a', name: 'Dup', gender: 'm' }, { id: 'c', name: 'Cy', gender: 'm', voice: 'robot', trait: 'grumpy' }] });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.cast).toEqual([{ id: 'a', name: 'Ann', gender: 'f', trait: 'wise', aka: ['A'], voice: 'bf_emma' }, { id: 'c', name: 'Cy', gender: 'm' }]);
    const none = validateStory({ ...story, cast: 'nope' });
    expect(none.ok && none.value.cast).toBeUndefined();
    const adv = validateAdventure({ id: 'a1', name: 'A', description: 'd', cover: 'c.svg', version: '1.0.0', minAppVersion: '1.0.0', genre: 'x', protagonist: 'hero', start: 'a', cast: [{ id: 'z', name: 'Zed', gender: 'm' }], nodes: { a: { text: ['x'], choices: [{ text: 'one', to: 'e1' }, { text: 'two', to: 'e2' }, { text: 'three', to: 'e3' }] }, e1: { text: ['x'], ending: { title: 'One', mood: 'happy' } }, e2: { text: ['x'], ending: { title: 'Two', mood: 'sweet' } }, e3: { text: ['x'], ending: { title: 'Three', mood: 'cozy' } } } });
    expect(adv.ok && adv.value.cast?.[0].id).toBe('z');
  });
});

describe('Preparing text for the model', () => {
  it('tidies quotes and abbreviations', () => {
    expect(cleanForSpeech('“Mr. Alder’s shop,” said Mrs. Quill.')).toBe('"Mister Alder\'s shop," said Missus Quill.');
    expect(cleanForSpeech('  a    b  ')).toBe('a b');
  });
  it('turns sounds into numbers, with a 0 at each end, and drops what the model cannot say', () => {
    const vocab = { $: 0, a: 5, b: 6, ' ': 16 };
    expect(encodePhonemes('ab a', vocab)).toEqual([0, 5, 6, 16, 5, 0]);
    expect(encodePhonemes('a#b', vocab)).toEqual([0, 5, 6, 0]);
    expect(encodePhonemes('a'.repeat(900), { a: 5 }).length).toBe(512);
    expect(encodePhonemes('', vocab)).toEqual([0, 0]);
  });
  it('picks the part of a voice that matches the length of the line', () => {
    const v = Float32Array.from({ length: 510 * 256 }, (_, i) => Math.floor(i / 256));
    expect(styleFor(v, 12)[0]).toBe(10);
    expect(styleFor(v, 2)[0]).toBe(0);
    expect(styleFor(v, 5000)[0]).toBe(509);
    expect(styleFor(v, 12)).toHaveLength(256);
  });
  it('reads the model\'s table of sounds from tokenizer.json, and refuses nonsense', () => {
    expect(vocabFromTokenizer({ model: { vocab: { a: 1 } } })).toEqual({ a: 1 });
    expect(() => vocabFromTokenizer({})).toThrow();
    expect(SAMPLE_RATE).toBe(24000);
  });
});
