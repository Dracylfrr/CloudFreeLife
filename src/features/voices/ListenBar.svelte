<script lang="ts">
  import { onDestroy } from 'svelte';
  import Icon from '../../ui/Icon.svelte';
  import DownloadControls from '../../ui/DownloadControls.svelte';
  import { settings } from '../../core/settings';
  import { DownloadControl } from '../updates/control';
  import { voiceInfo } from './casts';
  import { SKIP_SECONDS, listenFailed, listenRecorded, listenState, nextRecordingSpeed, pauseListening, recordingActive, resumeListening, setRecordingSpeed, skipRecording, stopListening } from './player';
  import { narratorFor, openVoices } from './state';
  import { downloadPacks, getManifest, isLocked, loadPack, readyForLocked } from './packs';
  import type { Pack } from './packfile';

  // The "Listen" strip above a story's text: play the recording of this passage, pause, skip, change the speed and
  // choose the voice. If the recording is not on this computer yet, pressing Listen downloads just this story's
  // recording (it can be paused or stopped) and then plays it; after that it starts at once, even offline.
  let { storyId, title, paragraphs, from = 0, unit = '' }: { storyId: string; title: string; paragraphs: readonly string[]; from?: number; unit?: string } = $props();

  const voice = $derived(voiceInfo((void $settings.voiceCasts, void $settings.voiceNarrator, narratorFor(storyId))));

  // the recording of this story in the narrator's voice, if it is already on this computer
  let recording = $state<Pack | null>(null);
  $effect(() => {
    const v = voice;
    const id = storyId;
    let live = true;
    recording = null;
    if (v) void loadPack(v, id).then((p) => live && (recording = p));
    return () => (live = false);
  });
  const recorded = $derived(recording && unit ? recording.header.units[unit] : undefined);

  const busy = $derived($listenState.status === 'loading');
  const playing = $derived($listenState.status === 'playing');
  const paused = $derived($listenState.status === 'paused');
  const active = $derived(busy || playing || paused);

  // downloading this story's recording
  let getting = $state<{ done: number; total: number; paused: boolean } | null>(null);
  let control: DownloadControl | null = null;
  let token = 0;

  onDestroy(() => {
    token++;
    control?.stop();
    stopListening();
  });

  // a new passage means the old reading is over
  let lastKey = '';
  $effect(() => {
    const key = paragraphs.join('\n');
    if (lastKey && key !== lastKey) stopListening();
    lastKey = key;
  });

  // keep the paragraph being read in view
  $effect(() => {
    const p = $listenState.para;
    if (p < 0 || !active) return;
    const el = document.querySelector<HTMLElement>(`[data-listen-para="${p}"]`);
    el?.scrollIntoView({ block: 'center', behavior: $settings.reducedMotion ? 'auto' : 'smooth' });
  });

  function play(pack: Pack): boolean {
    const part = unit ? pack.header.units[unit] : undefined;
    const bytes = part ? pack.audio(unit) : null;
    if (!part || !bytes) return false;
    void listenRecorded(bytes, part.l, from);
    return true;
  }

  async function start() {
    if (!voice) return;
    if (recording && play(recording)) return;
    const mine = ++token;
    listenState.set({ status: 'loading', para: -1, index: 0, total: 0, message: 'Looking for the recording…' });
    // it may have arrived since this bar looked (downloaded from Customize or Settings), or still be loading: look on
    // this computer first, so a recording that is here always plays, even offline
    const here = await loadPack(voice, storyId);
    if (mine !== token) return;
    if (here) {
      recording = here;
      if (play(here)) return;
    }
    await readyForLocked();
    const m = await getManifest(voice);
    if (mine !== token) return;
    if (!m.ok) {
      listenFailed(m.reason === 'offline' ? 'Connect to the internet once to get this recording. After that it plays offline.' : `There are no recordings in ${voice.name}'s voice yet.`);
      return;
    }
    const entry = m.manifest.stories[storyId];
    if (!entry || isLocked(entry)) {
      listenFailed(isLocked(entry) ? 'This story needs its license before it can be read aloud.' : `This story has no recording in ${voice.name}'s voice yet.`);
      return;
    }
    control = new DownloadControl();
    const c = control;
    const off = c.onChange((s) => (getting = getting ? { ...getting, paused: s === 'paused' } : getting));
    getting = { done: 0, total: entry.size, paused: false };
    const r = await downloadPacks(voice, m.manifest, [storyId], (d, t) => (getting = { done: d, total: t || entry.size, paused: c.state === 'paused' }), undefined, c);
    off();
    getting = null;
    control = null;
    if (mine !== token) return;
    if (!r.ok) {
      if (r.stopped) stopListening();
      else listenFailed(r.message);
      return;
    }
    const pack = await loadPack(voice, storyId);
    if (mine !== token) return;
    recording = pack;
    if (!pack || !play(pack)) listenFailed('This part of the story has no recording yet.');
  }

  function stop() {
    token++;
    control?.stop();
    stopListening();
  }
  const customize = () => openVoices({ storyId, title });

  // Skip and speed work on the recording being played.
  const controls = $derived($recordingActive && (playing || paused));
  const speedText = (v: number) => `${v}×`;
</script>

<div class="bar" role="group" aria-label="Read aloud">
  {#if getting}
    <DownloadControls done={getting.done} total={getting.total} paused={getting.paused} label="Getting the recording" onpause={() => control?.pause()} onresume={() => control?.resume()} onstop={stop} />
  {:else if !active}
    <button class="main" onclick={start}><Icon name="volume" size={17} /> Listen</button>
  {:else if busy}
    <button class="main" disabled><Icon name="volume" size={17} /> {$listenState.message || 'Getting ready…'}</button>
    <button class="side" onclick={stop} aria-label="Stop"><Icon name="stop" size={16} /></button>
  {:else}
    <button class="main" onclick={paused ? resumeListening : pauseListening}>
      <Icon name={paused ? 'play' : 'pause'} size={17} /> {paused ? 'Keep listening' : 'Pause'}
    </button>
    <button class="side" onclick={stop} aria-label="Stop"><Icon name="stop" size={16} /></button>
  {/if}
  {#if controls}
    <button class="side skip" onclick={() => skipRecording(-SKIP_SECONDS)} aria-label="Back {SKIP_SECONDS} seconds"><Icon name="undo" size={16} /> {SKIP_SECONDS}</button>
    <button class="side skip" onclick={() => skipRecording(SKIP_SECONDS)} aria-label="Forward {SKIP_SECONDS} seconds">{SKIP_SECONDS} <Icon name="redo" size={16} /></button>
    <button class="side speed" onclick={() => setRecordingSpeed(nextRecordingSpeed($settings.recordingSpeed))} aria-label="Speed {speedText($settings.recordingSpeed)}. Press to change." title="Change the speed">{speedText($settings.recordingSpeed)}</button>
  {/if}
  {#if !getting}<button class="side voices" onclick={customize}><Icon name="sliders" size={16} /> Customize</button>{/if}
  {#if $listenState.status === 'error'}<span class="err" role="alert">{$listenState.message}</span>{/if}
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 6px 0 14px;
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 8px 15px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.88rem;
    box-shadow: var(--shadow-s);
    transition: transform 0.2s var(--ease);
  }
  .main {
    color: var(--nav-ink);
    background: linear-gradient(135deg, var(--nav-a), var(--nav-b));
  }
  .side {
    color: var(--ink-soft);
    background: var(--panel-strong);
  }
  .speed {
    min-width: 3.4em;
    justify-content: center;
    font-variant-numeric: tabular-nums;
  }
  button:hover:not(:disabled) {
    transform: translateY(-1px);
  }
  button:disabled {
    opacity: 0.7;
  }
  .err {
    color: var(--c-rose);
    font-weight: 800;
    font-size: 0.84rem;
  }
</style>
