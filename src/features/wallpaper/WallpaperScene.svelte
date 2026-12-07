<script lang="ts">
  import { onMount } from 'svelte';
  import { CLOUD_START, CLOUD_TRAVEL, VIEW_H, VIEW_W, mixHex, type Scene } from '../../core/wallpaper';

  // Draws one wallpaper scene on a 1600 x 900 canvas that fills whatever space it is given. Clouds and lights
  // move with plain CSS transforms (cheap, and nothing runs in JavaScript), and everything stands still when
  // `still` is set, when the window is hidden, or when the person has turned motion off.
  let { scene, still = false }: { scene: Scene; still?: boolean } = $props();

  const uid = `wp${Math.random().toString(36).slice(2, 8)}`;
  let hidden = $state(false);
  onMount(() => {
    const sync = () => (hidden = document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  });

  const v = $derived(scene.variant);
  const moonSpot = $derived(mixHex(v.glow, v.sky[0], 0.2));
</script>

<svg class="scene" class:moving={!still} class:paused={hidden} viewBox="0 0 {VIEW_W} {VIEW_H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="{uid}-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color={v.sky[0]} />
      <stop offset="0.55" stop-color={v.sky[1]} />
      <stop offset="1" stop-color={v.sky[2]} />
    </linearGradient>
    <radialGradient id="{uid}-halo">
      <stop offset="0" stop-color={v.glow} stop-opacity="0.55" />
      <stop offset="1" stop-color={v.glow} stop-opacity="0" />
    </radialGradient>
    <radialGradient id="{uid}-spark">
      <stop offset="0" stop-color={v.light} stop-opacity="1" />
      <stop offset="0.45" stop-color={v.light} stop-opacity="0.45" />
      <stop offset="1" stop-color={v.light} stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width={VIEW_W} height={VIEW_H} fill="url(#{uid}-sky)" />

  {#each scene.stars as s}
    <circle class="star" cx={s.x} cy={s.y} r={s.r} fill={v.light} style="--dur:{s.duration.toFixed(1)}s; --delay:{s.delay.toFixed(1)}s" />
  {/each}

  {#if scene.orb !== 'none'}
    <circle cx={scene.orbAt.x} cy={scene.orbAt.y} r={scene.orbAt.r * 3.6} fill="url(#{uid}-halo)" />
    <circle cx={scene.orbAt.x} cy={scene.orbAt.y} r={scene.orbAt.r} fill={v.glow} />
    {#if scene.orb === 'moon'}
      <circle cx={scene.orbAt.x - scene.orbAt.r * 0.32} cy={scene.orbAt.y - scene.orbAt.r * 0.2} r={scene.orbAt.r * 0.2} fill={moonSpot} opacity="0.5" />
      <circle cx={scene.orbAt.x + scene.orbAt.r * 0.28} cy={scene.orbAt.y + scene.orbAt.r * 0.3} r={scene.orbAt.r * 0.28} fill={moonSpot} opacity="0.4" />
      <circle cx={scene.orbAt.x + scene.orbAt.r * 0.12} cy={scene.orbAt.y - scene.orbAt.r * 0.45} r={scene.orbAt.r * 0.12} fill={moonSpot} opacity="0.45" />
    {/if}
  {/if}

  {#each scene.clouds as c}
    {@const dur = c.duration}
    {@const delay = -((c.x - CLOUD_START) / CLOUD_TRAVEL) * dur}
    <g class="drift" style="--dur:{dur.toFixed(1)}s; --delay:{delay.toFixed(1)}s; transform: translateX({c.x}px)" opacity={c.opacity}>
      <g transform="translate(0 {c.y}) scale({c.scale})" fill={v.cloud}>
        {#if scene.style === 'puffy'}
          <circle cx="62" cy="64" r="32" />
          <circle cx="104" cy="48" r="40" />
          <circle cx="150" cy="62" r="34" />
          <rect x="30" y="58" width="150" height="40" rx="20" />
        {:else if scene.style === 'wisps'}
          <ellipse cx="120" cy="40" rx="130" ry="9" />
          <ellipse cx="170" cy="62" rx="96" ry="7" opacity="0.8" />
          <ellipse cx="86" cy="82" rx="104" ry="6" opacity="0.65" />
        {:else}
          <rect x="0" y="42" width="430" height="54" rx="27" />
          <circle cx="112" cy="44" r="42" />
          <circle cx="214" cy="30" r="54" />
          <circle cx="326" cy="46" r="40" />
        {/if}
      </g>
    </g>
  {/each}

  {#each scene.hills as h}
    <path d={h.d} fill={h.fill} />
  {/each}

  {#each scene.motes as m}
    <!-- falling and rising lights start from the edge when they move, and rest where they were placed when they do not -->
    <g transform="translate({m.x} {still || scene.mote === 'fireflies' ? m.y : 0})">
      <g class="mote {scene.mote}" style="--dur:{m.duration.toFixed(1)}s; --delay:{m.delay.toFixed(1)}s; --sway:{m.sway.toFixed(0)}px">
        {#if scene.mote === 'fireflies'}
          <circle r={m.size * 4} fill="url(#{uid}-spark)" />
        {:else if scene.mote === 'snow'}
          <circle r={m.size} fill={v.light} opacity="0.85" />
        {:else if scene.mote === 'petals'}
          <ellipse rx={m.size} ry={m.size * 0.55} fill={v.light} opacity="0.85" transform="rotate(35)" />
        {:else if scene.mote === 'lanterns'}
          <circle r={m.size * 2.6} fill="url(#{uid}-spark)" />
          <rect x={-m.size * 0.5} y={-m.size * 0.7} width={m.size} height={m.size * 1.4} rx={m.size * 0.28} fill={v.light} />
        {:else if scene.mote === 'bubbles'}
          <circle r={m.size} fill="none" stroke={v.light} stroke-width="1.6" opacity="0.7" />
        {/if}
      </g>
    </g>
  {/each}
</svg>

<style>
  .scene {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* A stand-in for "no motion": nothing below applies unless the scene is moving. */
  .moving .star {
    animation: twinkle var(--dur) ease-in-out infinite;
    animation-delay: var(--delay);
  }
  .moving .drift {
    animation: drift var(--dur) linear infinite;
    animation-delay: var(--delay);
    will-change: transform;
  }
  .moving .mote {
    animation-duration: var(--dur);
    animation-delay: var(--delay);
    animation-iteration-count: infinite;
    animation-timing-function: linear;
  }
  .moving .mote.snow,
  .moving .mote.petals {
    animation-name: fall;
  }
  .moving .mote.lanterns,
  .moving .mote.bubbles {
    animation-name: rise;
  }
  .moving .mote.fireflies {
    animation-name: glow;
    animation-timing-function: ease-in-out;
  }
  .paused * {
    animation-play-state: paused !important;
  }
  @keyframes drift {
    from {
      transform: translateX(-400px);
    }
    to {
      transform: translateX(2000px);
    }
  }
  @keyframes twinkle {
    0%,
    100% {
      opacity: 0.35;
    }
    50% {
      opacity: 1;
    }
  }
  @keyframes fall {
    from {
      transform: translate(0, -40px);
    }
    50% {
      transform: translate(var(--sway), 440px);
    }
    to {
      transform: translate(0, 940px);
    }
  }
  @keyframes rise {
    from {
      transform: translate(0, 940px);
    }
    50% {
      transform: translate(var(--sway), 440px);
    }
    to {
      transform: translate(0, -60px);
    }
  }
  @keyframes glow {
    0%,
    100% {
      opacity: 0.2;
      transform: translate(0, 0);
    }
    50% {
      opacity: 1;
      transform: translate(var(--sway), -18px);
    }
  }
</style>
