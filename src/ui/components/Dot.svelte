<script lang="ts">
  // The only place color appears in the UI (SRS UI-2): a dot <= 8px with a text label.
  let { color, label, size = 8, ring = 0, decorative = false }: { color: string; label: string; size?: number; ring?: number; decorative?: boolean } = $props();
  const s = $derived(Math.min(size, 8));
</script>

<span
  class="dot"
  role={decorative ? undefined : 'img'}
  aria-label={decorative ? undefined : label}
  aria-hidden={decorative ? 'true' : undefined}
  title={label}
  style:width="{s}px"
  style:height="{s}px"
  style:background={ring ? 'transparent' : color}
  style:box-shadow={ring ? `inset 0 0 0 ${ring}px ${color}` : 'none'}
></span>

<style>
  .dot { display: inline-block; border-radius: 50%; flex: none; vertical-align: middle; }
</style>
