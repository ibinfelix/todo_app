<script lang="ts">
  import { checklistProgress, type Item } from '../../domain/item';
  import { t } from '../../i18n';
  import { categories, session, completeItem, uncompleteItem } from '../../stores/app';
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
  const completable = $derived(item.stage === 'task' || item.stage === 'scheduled' || item.stage === 'done');
  const when = $derived(item.schedule ? `${item.schedule.date.slice(5)}${item.schedule.start ? ' ' + item.schedule.start : ''}` : '');
  const shared = $derived(item.memberIds.length > 0 || (!!$session && item.ownerId !== $session.userId));
</script>

<div class="wrap">
  {#if completable && !selectable}
    <label class="hit">
      <input
        type="checkbox"
        checked={item.stage === 'done'}
        onchange={() => (item.stage === 'done' ? uncompleteItem(item.id) : completeItem(item.id, $t('item.completed')))}
        aria-label="{$t('item.complete')}: {item.title}"
      />
    </label>
  {/if}
  {#if selectable}
    <label class="hit"><input type="checkbox" checked={selected} onchange={() => ontoggle?.(item.id)} aria-label="{$t('common.select')}: {item.title}" /></label>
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
      <span class={['title', { done: item.stage === 'done' }]}>{item.title}</span>
      {#if when}<span class="muted">{when}{item.rrule ? ' ↻' : ''}</span>{/if}
      {#if shared}<span class="muted" title={$t('item.shared')} aria-label={$t('item.shared')}>⇄</span>{/if}
      {#if progress.total}<span class="muted">{$t('item.progress', progress)}</span>{/if}
      {#if category}<Dot color={category.color} label="{$t('item.category')}: {category.name}" size={6} />{/if}
    </span>
    {#if item.body}<span class="body muted">{item.body}</span>{/if}
  </button>
</div>

<style>
  .wrap { display: flex; align-items: center; gap: 0; }
  .hit { display: flex; align-items: center; justify-content: center; min-width: var(--tap); min-height: var(--tap); flex: none; cursor: pointer; }
  .wrap input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
  .card {
    display: flex; flex-direction: column; gap: 2px; width: 100%; min-width: 0; text-align: left;
    min-height: var(--tap); padding: var(--space) calc(var(--space) * 1.5);
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  }
  .card:hover { background: var(--surface-2); }
  .row { display: flex; align-items: center; gap: var(--space); }
  .title { flex: 1; overflow-wrap: anywhere; }
  .title.done { text-decoration: line-through; color: var(--text-3); }
  .body { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
