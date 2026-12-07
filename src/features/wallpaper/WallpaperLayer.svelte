<script lang="ts">
  import { settings } from '../../core/settings';
  import { buildScene, effectiveWash } from '../../core/wallpaper';
  import { activeWallpaper, wallpaperFloor } from './state';
  import WallpaperScene from './WallpaperScene.svelte';

  // The wallpaper behind every screen. A wash of the page color lies over it so the text stays easy to read
  // in any theme, and the painting and game screens (`calm`) keep their plain background.
  let { calm = false }: { calm?: boolean } = $props();

  const scene = $derived($activeWallpaper ? buildScene($activeWallpaper.w, $activeWallpaper.look) : null);
  // The wash never gets lighter than what keeps the small text readable on this look in the current theme.
  const wash = $derived.by(() => {
    const a = $activeWallpaper;
    if (!a) return 0;
    const v = a.w.variants.find((x) => x.id === a.look.variant) ?? a.w.variants[0];
    return effectiveWash(a.look.wash, wallpaperFloor(v, $settings.theme));
  });
  // Reduced motion and Low Power always win over the wallpaper's own setting.
  const still = $derived(!!$activeWallpaper?.look.still || $settings.reducedMotion || $settings.lowPowerMode);
</script>

{#if scene && $activeWallpaper && !calm}
  <div class="layer" aria-hidden="true">
    <WallpaperScene {scene} {still} />
    <div class="wash" style="opacity:{wash}"></div>
  </div>
{/if}

<style>
  .layer {
    position: fixed;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .wash {
    position: absolute;
    inset: 0;
    background: var(--bg-a);
  }
</style>
