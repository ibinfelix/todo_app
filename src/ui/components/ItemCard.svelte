<script lang="ts">
  import { checklistProgress, type Item } from '../../domain/item';
  import { t } from '../../i18n';
  import { categories, session } from '../../stores/app';
  import PriorityDot from './PriorityDot.svelte';
  import QuadrantDot from './QuadrantDot.svelte';
  import Dot from './Dot.svelte';

  let {
    item, onopen, onkey, selectable = false, selected = false, ontoggle,
  }: {
    item: Item;
    onopen: (id: string) => void;
    onkey?: (e: KeyboardEvent, item: Item) => void;
    selectable?: boolean;
    selected?: boolean;
    ontoggle?: (id: string) => void;
  } = $props();
  const progress = $derived(checklistProgress(item));
  const category = $derived(item.categoryId ? $categories.find((c) => c.id === item.categoryId) : undefined);
  const shared = $derived(item.memberIds.length > 0 || (!!$session && item.ownerId !== $session.userId));
</script>

<div class="wrap">
  {#if selectable}
    <input type="checkbox" checked={selected} onchange={() => ontoggle?.(item.id)} aria-label="{$t('common.select')}: {item.title}" />
  {/if}
  <button
    class="card"
    onclick={() => onopen(item.id)}
    onkeydown={(e) => onkey?.(e, item)}
    data-testid="item-card"
    data-id={item.id}
  >
    <span class="row">
      <QuadrantDot {item} />
      <PriorityDot priority={item.priority} />
      <span class="title">{item.title}</span>
      {#if shared}<span class="muted" title={$t('item.shared')} aria-label={$t('item.shared')}>⇄</span>{/if}
      {#if progress.total}<span class="muted">{$t('item.progress', progress)}</span>{/if}
      {#if category}<Dot color={category.color} label="{$t('item.category')}: {category.name}" size={6} />{/if}
    </span>
    {#if item.body}<span class="body muted">{item.body}</span>{/if}
  </button>
</div>

<style>
  .wrap { display: flex; align-items: center; gap: var(--space); }
  .wrap input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
  .card {
    display: flex; flex-direction: column; gap: 2px; width: 100%; min-width: 0; text-align: left;
    min-height: var(--tap); padding: var(--space) calc(var(--space) * 1.5);
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  }
  .card:hover { background: var(--surface-2); }
  .row { display: flex; align-items: center; gap: var(--space); }
  .title { flex: 1; overflow-wrap: anywhere; }
  .body { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
