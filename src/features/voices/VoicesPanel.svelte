<script lang="ts">
  import { tick } from 'svelte';
  import { settings } from '../../core/settings';
  import Button from '../../ui/Button.svelte';
  import Slider from '../../ui/Slider.svelte';
  import Select from '../../ui/Select.svelte';
  import Icon from '../../ui/Icon.svelte';
  import { VOICES, voiceInfo } from './casts';
  import { SPEED_HIGH, SPEED_LOW, setRecordingSpeed, stopListening } from './player';
  import { closeVoices, hasOwnNarrator, narratorFor, resetNarrator, saveNarrator, saveNarratorForAll, voicesPanel } from './state';
  import { playSample, samplePlaying, stopSample } from './samples';
  import StoryRecording from './StoryRecording.svelte';

  // Customize: the voice that reads this story (only this story, or every story and adventure) and how fast.
  let dialog = $state<HTMLDivElement | undefined>();
  let opener: HTMLElement | null = null;
  let scope = $state<'story' | 'all'>('all');
  let failed = $state('');

  const target = $derived($voicesPanel);
  // read again whenever a choice is saved
  const voiceId = $derived(target ? ($settings.voiceCasts, $settings.voiceNarrator, narratorFor(target.storyId)) : '');
  const own = $derived(target ? ($settings.voiceCasts, hasOwnNarrator(target.storyId)) : false);
  const options = VOICES.map((v) => ({ value: v.id, label: `${v.name} · ${v.accent} · ${v.feel}` }));

  $effect(() => {
    if (target) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      scope = hasOwnNarrator(target.storyId) ? 'story' : 'all';
      failed = '';
      void tick().then(() => dialog?.focus());
    }
  });

  function close() {
    stopSample();
    stopListening();
    closeVoices();
    opener?.focus();
    opener = null;
  }
  function key(e: KeyboardEvent) {
    if (target && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
  function choose(v: string) {
    if (!target) return;
    if (scope === 'story') saveNarrator(target.storyId, v);
    else saveNarratorForAll(v);
  }
  async function hear() {
    const v = voiceInfo(voiceId);
    failed = '';
    if (v && !(await playSample(v))) failed = v.name;
  }
</script>

<svelte:window onkeydown={key} />

{#if target}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="scrim" onclick={(e) => e.target === e.currentTarget && close()}>
    <div class="panel" role="dialog" aria-modal="true" aria-labelledby="voices-title" tabindex="-1" bind:this={dialog}>
      <header>
        <div>
          <p class="eyebrow">Read aloud</p>
          <h2 id="voices-title">Customize {target.title}</h2>
        </div>
        <button class="x" aria-label="Close" onclick={close}>×</button>
      </header>

      <section>
        <h3 class="mini">Voice</h3>
        <div class="scope" role="radiogroup" aria-label="Where the voice applies">
          <button class="chip" class:on={scope === 'story'} role="radio" aria-checked={scope === 'story'} onclick={() => (scope = 'story')}>Only this story</button>
          <button class="chip" class:on={scope === 'all'} role="radio" aria-checked={scope === 'all'} onclick={() => (scope = 'all')}>All stories and adventures</button>
        </div>
        <div class="row">
          <Select label="Voice" value={voiceId} {options} onchange={choose} />
          <Button size="sm" variant="soft" icon={$samplePlaying === voiceId ? 'stop' : 'play'} onclick={hear}>{$samplePlaying === voiceId ? 'Stop' : 'Hear'}</Button>
        </div>
        {#if failed}<p class="err" role="alert">The sample of {failed} could not be played.</p>{/if}
        {#if own && scope === 'all'}<p class="fine">This story has its own voice. Choosing a voice for all stories gives every story this one again.</p>{/if}
      </section>

      <section>
        <h3 class="mini">Speed</h3>
        <Slider label="How fast it is read" value={$settings.recordingSpeed} min={SPEED_LOW} max={SPEED_HIGH} step={0.05} format={(v) => `${v.toFixed(2).replace(/0$/, '')}×`} onchange={setRecordingSpeed} />
        <p class="fine">Faster or slower, the voice keeps its sound. You can also change it while a story is playing.</p>
      </section>

      <StoryRecording storyId={target.storyId} voiceId={voiceId} />

      <footer>
        <p class="fine"><Icon name="check" size={14} /> {voiceInfo(voiceId)?.name ?? 'Elodie'} reads this story.</p>
        {#if own}<Button size="sm" variant="ghost" icon="undo" onclick={() => (resetNarrator(target.storyId), (scope = 'all'))}>Use the voice for all stories</Button>{/if}
      </footer>
    </div>
  </div>
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    padding: 18px;
    background: rgba(70, 64, 120, 0.34);
    backdrop-filter: blur(4px);
  }
  .panel {
    width: min(720px, 100%);
    max-height: calc(100vh - 36px);
    overflow-y: auto;
    padding: 20px 24px 20px;
    border-radius: var(--radius-xl);
    background: var(--panel-solid);
    color: var(--ink);
    box-shadow: var(--shadow-l);
    border: 1px solid rgb(var(--w) / 0.85);
    outline: none;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }
  h2 {
    font-size: 1.3rem;
  }
  .x {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    font-size: 1.5rem;
    line-height: 1;
    color: var(--ink-soft);
  }
  .x:hover {
    background: var(--lilac);
  }
  .fine {
    color: var(--ink-soft);
    font-weight: 700;
  }
  .fine {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.84rem;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .mini {
    font-size: 0.95rem;
  }
  .scope {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    padding: 7px 14px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.86rem;
    color: var(--ink-soft);
    background: var(--panel-strong);
    box-shadow: var(--shadow-s);
  }
  .chip.on {
    color: var(--nav-ink);
    background: linear-gradient(135deg, var(--nav-a), var(--nav-b));
  }
  .row {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: end;
    gap: 12px;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .err {
    color: var(--c-rose);
    font-weight: 800;
  }
</style>
