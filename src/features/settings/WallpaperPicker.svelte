<script lang="ts">
  import { settings, updateSettings } from '../../core/settings';
  import { sfx } from '../../core/audio';
  import { WASH_MAX, WASH_MIN, buildScene, effectiveWash, resolveLook, type WallpaperManifest } from '../../core/wallpaper';
  import Icon from '../../ui/Icon.svelte';
  import Slider from '../../ui/Slider.svelte';
  import Toggle from '../../ui/Toggle.svelte';
  import WallpaperScene from '../wallpaper/WallpaperScene.svelte';
  import { changeLook, chooseWallpaper, matchThemeToLook, wallpaperFloor, wallpapers } from '../wallpaper/state';

  // Wallpapers come inside the premium packs. Open ones can be chosen at once; earned ones show how far the
  // reading has got. Nothing shows at all until at least one wallpaper is installed.
  const chosen = $derived($wallpapers.find((e) => e.w.id === $settings.wallpaper && e.status.unlocked)?.w);
  const look = $derived(chosen ? resolveLook(chosen, $settings.wallpaperLooks[chosen.id]) : null);

  // The softest the wash may be on this look, so the small text stays readable in the theme that is showing.
  const floor = $derived.by(() => {
    if (!chosen || !look) return WASH_MIN;
    return wallpaperFloor(chosen.variants.find((x) => x.id === look.variant) ?? chosen.variants[0], $settings.theme);
  });

  const thumb = (w: WallpaperManifest) => buildScene(w, resolveLook(w, $settings.wallpaperLooks[w.id]));
  const pick = (id: string) => {
    if (chooseWallpaper(id)) sfx.click();
  };
</script>

{#if $wallpapers.length}
  <h3 class="sub">Wallpaper</h3>
  <div class="grid" role="radiogroup" aria-label="Wallpaper">
    <button class="card none" class:on={$settings.wallpaper === 'none' || !chosen} role="radio" aria-checked={$settings.wallpaper === 'none' || !chosen} onclick={() => pick('none')}>
      <span class="plain"></span>
      <strong>Plain</strong>
      <span class="hint">Just the colors of your theme</span>
    </button>
    {#each $wallpapers as e (e.w.id)}
      {#if e.status.unlocked}
        <button class="card" class:on={chosen?.id === e.w.id} role="radio" aria-checked={chosen?.id === e.w.id} onclick={() => pick(e.w.id)}>
          <span class="thumb"><WallpaperScene scene={thumb(e.w)} still /></span>
          <strong>{e.w.name}</strong>
          <span class="hint">{e.w.description || `${e.w.variants.length} ${e.w.variants.length === 1 ? 'look' : 'looks'}`}</span>
        </button>
      {:else}
        <div class="card locked" role="radio" aria-checked="false" aria-disabled="true" aria-label="{e.w.name}, not unlocked yet. {e.status.task}. {e.status.counter}.">
          <span class="thumb dim"><WallpaperScene scene={thumb(e.w)} still /><span class="lock"><Icon name="lock" size={22} /></span></span>
          <strong>{e.w.name}</strong>
          <span class="hint">{e.status.task}</span>
          <span class="bar" aria-hidden="true"><i style="width:{Math.round((e.status.have / Math.max(1, e.status.need)) * 100)}%"></i></span>
          <span class="count">{e.status.counter}</span>
        </div>
      {/if}
    {/each}
  </div>

  {#if chosen && look}
    <div class="opts">
      <p class="label">Looks</p>
      <div class="chips" role="radiogroup" aria-label="Looks of {chosen.name}">
        {#each chosen.variants as v (v.id)}
          <button class="chip" class:on={look.variant === v.id} role="radio" aria-checked={look.variant === v.id} onclick={() => { changeLook(chosen, { variant: v.id }); sfx.click(); }}>
            <span class="sw" style="background: linear-gradient(135deg, {v.sky[0]}, {v.sky[2]})"></span>{v.name}
          </button>
        {/each}
      </div>
      {#if chosen.clouds.max > chosen.clouds.min}
        <Slider label="Clouds" value={look.clouds} min={chosen.clouds.min} max={chosen.clouds.max} step={1} format={(n) => (n === 0 ? 'None' : String(n))} onchange={(n) => changeLook(chosen, { clouds: n })} />
      {/if}
      <Slider label="Softness" value={effectiveWash(look.wash, floor)} min={Math.min(floor, WASH_MAX - 0.05)} max={WASH_MAX} step={0.05} format={(n) => `${Math.round(n * 100)}%`} onchange={(n) => changeLook(chosen, { wash: n })} />
      {#if floor > WASH_MIN + 0.001}<p class="small">Softened at least this much to keep the text easy to read in your theme. Dark looks show best in a dark theme, and light looks in a light one.</p>{/if}
      <Toggle label="Match the theme to the look" description="A night look brings back your last dark theme, and a day look your last light theme." checked={$settings.themeFollowsWallpaper} onchange={(v) => { updateSettings({ themeFollowsWallpaper: v }); if (v) matchThemeToLook(chosen); }} />
      <Toggle label="Keep it still" description={$settings.reducedMotion || $settings.lowPowerMode ? 'Already still, because Reduced motion or Low Power Mode is on.' : 'Nothing drifts or twinkles.'} checked={look.still || $settings.reducedMotion || $settings.lowPowerMode} onchange={(v) => changeLook(chosen, { still: v })} />
    </div>
  {/if}
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
    gap: 12px;
    margin: 8px 0 14px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: stretch;
    text-align: left;
    padding: 9px 9px 11px;
    border-radius: 18px;
    background: var(--panel-strong);
    box-shadow: var(--shadow-s);
    border: 2px solid transparent;
    color: var(--ink);
    transition: transform 0.2s var(--ease);
  }
  button.card:hover {
    transform: translateY(-2px);
  }
  .card.on {
    border-color: var(--lavender-deep);
  }
  .card.locked {
    cursor: default;
  }
  .thumb,
  .plain {
    position: relative;
    display: block;
    aspect-ratio: 16 / 9;
    border-radius: 12px;
    overflow: hidden;
  }
  .plain {
    background: linear-gradient(160deg, var(--bg-a), var(--bg-b) 55%, var(--bg-c));
    border: 1px solid var(--line);
  }
  .dim :global(svg) {
    filter: saturate(0.55) brightness(0.92);
  }
  .lock {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--ink);
    background: rgb(var(--w) / 0.35);
  }
  strong {
    font-size: 0.92rem;
  }
  .hint,
  .count {
    font-size: 0.78rem;
    color: var(--ink-soft);
    font-weight: 700;
  }
  .bar {
    display: block;
    height: 6px;
    border-radius: 6px;
    background: var(--track);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--lavender-deep);
    border-radius: 6px;
  }
  .opts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .small {
    margin: -2px 0 2px;
    font-size: 0.8rem;
    color: var(--ink-soft);
    font-weight: 700;
  }
  .label {
    font-weight: 800;
    font-size: 0.86rem;
    color: var(--ink-soft);
    margin: 4px 0 0;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px 7px 8px;
    border-radius: 999px;
    font-weight: 800;
    font-size: 0.86rem;
    background: var(--panel-strong);
    box-shadow: var(--shadow-s);
    color: var(--ink);
    border: 2px solid transparent;
  }
  .chip.on {
    border-color: var(--lavender-deep);
  }
  .sw {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1px solid var(--line);
  }
</style>
