<script lang="ts">
  import { checklistProgress, type Item } from '../../domain/item';
  import { t } from '../../i18n';
  import PriorityDot from './PriorityDot.svelte';

  let { item, onopen }: { item: Item; onopen: (id: string) => void } = $props();
  const progress = $derived(checklistProgress(item));
</script>

<button class="card" onclick={() => onopen(item.id)} data-testid="item-card">
  <span class="row">
    <PriorityDot priority={item.priority} />
    <span class="title">{item.title}</span>
    {#if progress.total}
      <span class="muted">{$t('item.progress', progress)}</span>
    {/if}
  </span>
  {#if item.body}
    <span class="body muted">{item.body}</span>
  {/if}
</button>

<style>
  .card {
    display: flex; flex-direction: column; gap: 2px; width: 100%; text-align: left;
    min-height: var(--tap); padding: var(--space) calc(var(--space) * 1.5);
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  }
  .card:hover { background: var(--surface-2); }
  .row { display: flex; align-items: center; gap: var(--space); }
  .title { flex: 1; overflow-wrap: anywhere; }
  .body { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
