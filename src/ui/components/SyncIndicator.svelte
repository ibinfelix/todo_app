<script lang="ts">
  import { sync } from '../../stores/app';
  import { t } from '../../i18n';
  import Dot from './Dot.svelte';
</script>

{#if $sync.status === 'offline' || $sync.pending > 0}
  <span class="sync" data-testid="sync-indicator" aria-live="polite">
    <Dot color="var(--q3)" label={$t('sync.offline')} size={6} />
    {#if $sync.status === 'offline'}{$t('sync.offline')} · {/if}{$t('sync.pending', { n: $sync.pending })}
  </span>
{/if}

<style>
  .sync { display: inline-flex; align-items: center; gap: 6px; color: var(--text-3); font-size: var(--fs-s); }
</style>
