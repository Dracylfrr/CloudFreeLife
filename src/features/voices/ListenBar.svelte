<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import Icon from '../../ui/Icon.svelte';
  import { settings } from '../../core/settings';
  import type { CastMember } from './casts';
  import { SKIP_SECONDS, listen, listenRecorded, listenState, nextRecordingSpeed, pauseListening, recordingActive, resumeListening, setRecordingSpeed, skipRecording, stopListening } from './player';
  import { modelReady, openVoices, refreshModel, speakersFor } from './state';
  import { voiceInfo } from './casts';
  import { loadPack } from './packs';
  import type { Pack } from './packfile';

  // The small "Listen" strip above a story's text: read aloud, pause, and choose the voices.
  let { storyId, title, cast, paragraphs, extras = [], from = 0, unit = '' }: { storyId: string; title: string; cast: CastMember[] | undefined; paragraphs: readonly string[]; extras?: readonly string[]; from?: number; unit?: string } = $props();

  // A ready-made recording of this story in the narrator's voice, if one has been downloaded. It is used when
  // nobody has changed the voice of a character, because the recording was made with the suggested voices.
  let recording = $state<Pack | null>(null);
  $effect(() => {
    void $settings.voiceCasts; // choices change which recording fits
    void $settings.voiceNarrator;
    const sp = speakersFor(storyId, cast);
    const voice = voiceInfo(sp[0].voice);
    const plain = sp.slice(1).every((x) => !x.custom);
    let live = true;
    recording = null;
    if (voice && plain) void loadPack(voice, storyId).then((p) => live && (recording = p));
    return () => (live = false);
  });
  const recorded = $derived(recording && unit ? recording.header.units[unit] : undefined);

  const busy = $derived($listenState.status === 'loading');
  const playing = $derived($listenState.status === 'playing');
  const paused = $derived($listenState.status === 'paused');
  const active = $derived(busy || playing || paused);

  onMount(() => void refreshModel());
  onDestroy(() => stopListening());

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

  function start() {
    if (recorded && recording) {
      const bytes = recording.audio(unit);
      if (bytes) {
        void listenRecorded(bytes, recorded.l, from);
        return;
      }
    }
    if (!$modelReady) {
      openVoices({ storyId, title, cast });
      return;
    }
    void listen(paragraphs, speakersFor(storyId, cast), { from, extras });
  }
  const voices = () => openVoices({ storyId, title, cast });

  // Skip and speed are only for a ready-made recording: live voices are made line by line and cannot jump.
  const controls = $derived($recordingActive && (playing || paused));
  const speedText = (v: number) => `${v}×`;
</script>

<div class="bar" role="group" aria-label="Read aloud">
  {#if !active}
    <button class="main" onclick={start}><Icon name="volume" size={17} /> {$modelReady || recorded ? 'Listen' : 'Listen · get voices'}</button>
  {:else if busy}
    <button class="main" disabled><Icon name="volume" size={17} /> {$listenState.index > 0 ? 'Catching up…' : 'Getting ready…'}</button>
    <button class="side" onclick={stopListening} aria-label="Stop"><Icon name="stop" size={16} /></button>
  {:else}
    <button class="main" onclick={paused ? resumeListening : pauseListening}>
      <Icon name={paused ? 'play' : 'pause'} size={17} /> {paused ? 'Keep listening' : 'Pause'}
    </button>
    <button class="side" onclick={stopListening} aria-label="Stop"><Icon name="stop" size={16} /></button>
  {/if}
  {#if controls}
    <button class="side skip" onclick={() => skipRecording(-SKIP_SECONDS)} aria-label="Back {SKIP_SECONDS} seconds"><Icon name="undo" size={16} /> {SKIP_SECONDS}</button>
    <button class="side skip" onclick={() => skipRecording(SKIP_SECONDS)} aria-label="Forward {SKIP_SECONDS} seconds">{SKIP_SECONDS} <Icon name="redo" size={16} /></button>
    <button class="side speed" onclick={() => setRecordingSpeed(nextRecordingSpeed($settings.recordingSpeed))} aria-label="Speed {speedText($settings.recordingSpeed)}. Press to change." title="Change the speed">{speedText($settings.recordingSpeed)}</button>
  {/if}
  <button class="side voices" onclick={voices}><Icon name="sliders" size={16} /> Voices</button>
  {#if busy}<span class="hint">{$listenState.index > 0 ? 'The speech is made on this computer, so it pauses to catch up.' : 'Getting the first words ready. This takes a few seconds on this computer.'}</span>{/if}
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
  .hint {
    color: var(--ink-soft);
    font-weight: 700;
    font-size: 0.8rem;
  }
  .err {
    color: var(--c-rose);
    font-weight: 800;
    font-size: 0.84rem;
  }
</style>
