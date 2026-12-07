<script lang="ts">
  import { DEFAULT_APP_ICON, iconSvg, nextIconUid } from '../core/appIcon';

  // The Cloud-Freelife mark: a soft cloud with a paintbrush and a pastel paint mark.
  // The icon is always the original cloud; the App icon choice was taken out of Settings because the taskbar could not follow it.
  let { size = 48, variant }: { size?: number; variant?: string } = $props();
  const uid = nextIconUid();
  const svg = $derived(iconSvg(variant ?? DEFAULT_APP_ICON, size, uid));
</script>

<span class="logo" style="width:{size}px;height:{size}px">{@html svg}</span>

<style>
  .logo {
    display: inline-flex;
    flex: none;
    line-height: 0;
  }
</style>
