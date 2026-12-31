<script lang="ts">
  import type { Item } from '../../domain/item';
  import { draggable, type DropTarget } from '../calendarDrag';
  import QuadrantDot from './QuadrantDot.svelte';

  let {
    item, virtual = false, onopen, ondrop, onkey, compact = false,
  }: {
    item: Item;
    virtual?: boolean;
    onopen: (id: string) => void;
    ondrop: (item: Item, t: DropTarget) => void;
    onkey?: (e: KeyboardEvent, item: Item) => void;
    compact?: boolean;
  } = $props();
</script>

<button
  class={['ev', { virtual, done: item.stage === 'done', compact }]}
  data-testid="cal-event"
  data-id={item.id}
  onclick={() => onopen(item.id)}
  onkeydown={(e) => onkey?.(e, item)}
  {@attach draggable({ label: item.title, ondrop: (t) => ondrop(item, t), disabled: virtual })}
>
  <QuadrantDot {item} />
  {#if item.schedule?.start && !compact}<span class="time">{item.schedule.start}</span>{/if}
  <span class="title">{item.title}</span>
  {#if item.rrule}<span class="muted" aria-hidden="true">↻</span>{/if}
</button>

<style>
  .ev {
    display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; height: 100%;
    padding: 2px 6px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface);
    font-size: var(--fs-s); text-align: left; overflow: hidden; cursor: grab;
  }
  .ev:hover { background: var(--surface-2); }
  .ev.virtual { border-style: dashed; color: var(--text-3); cursor: pointer; }
  .ev.done .title { text-decoration: line-through; color: var(--text-3); }
  .time { color: var(--text-3); flex: none; }
  .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
