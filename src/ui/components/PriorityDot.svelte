<script lang="ts">
  import type { Priority } from '../../domain/item';
  import Dot from './Dot.svelte';

  // UI-3: priority is shape, not hue. P1 filled, P2 thick ring, P3 thin ring, P4 none.
  let { priority }: { priority: Priority } = $props();
</script>

{#if priority === 1}
  <Dot color="var(--text-2)" label="P1" />
{:else if priority === 2}
  <Dot color="var(--text-2)" label="P2" ring={2.5} />
{:else if priority === 3}
  <Dot color="var(--text-3)" label="P3" ring={1} />
{/if}
