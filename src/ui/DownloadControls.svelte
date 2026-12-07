<script lang="ts">
  import Icon from './Icon.svelte';
  import { formatBytes } from '../core/util';

  // How far a download is, with Pause / Keep going and Stop. Used wherever something is downloaded.
  let {
    done,
    total,
    paused = false,
    label = 'Downloading',
    onpause,
    onresume,
    onstop
  }: { done: number; total: number; paused?: boolean; label?: string; onpause: () => void; onresume: () => void; onstop: () => void } = $props();

  const pct = $derived(total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0);
</script>

<div class="dl" role="group" aria-label="{label}">
  <div class="top">
    <span class="what">{paused ? 'Paused' : label}{total > 0 ? ` · ${formatBytes(done)} of ${formatBytes(total)}` : ''}</span>
    <span class="btns">
      <button class="b" onclick={paused ? onresume : onpause} aria-label={paused ? 'Keep downloading' : 'Pause the download'}>
        <Icon name={paused ? 'play' : 'pause'} size={15} /> {paused ? 'Keep going' : 'Pause'}
      </button>
      <button class="b" onclick={onstop} aria-label="Stop the download"><Icon name="stop" size={15} /> Stop</button>
    </span>
  </div>
  <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} aria-label="{label} progress"><span style="width:{pct}%" class:paused></span></div>
</div>

<style>
  .dl {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 220px;
    flex: 1;
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .what {
    color: var(--ink-soft);
    font-weight: 800;
    font-size: 0.82rem;
    font-variant-numeric: tabular-nums;
  }
  .btns {
    display: inline-flex;
    gap: 6px;
  }
  .b {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.82rem;
    color: var(--ink-soft);
    background: var(--panel-strong);
    box-shadow: var(--shadow-s);
  }
  .b:hover {
    background: var(--lilac);
  }
  .bar {
    height: 8px;
    border-radius: 999px;
    background: rgb(var(--w) / 0.6);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, var(--nav-a), var(--nav-b));
    transition: width 0.25s var(--ease);
  }
  .bar span.paused {
    opacity: 0.55;
  }
</style>
