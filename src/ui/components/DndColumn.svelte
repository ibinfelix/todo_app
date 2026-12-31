<script lang="ts">
  import { dndzone, SHADOW_ITEM_MARKER_PROPERTY_NAME, type DndEvent, type Item as DndItem } from 'svelte-dnd-action';
  import { fromAction } from 'svelte/attachments';
  import { flip } from 'svelte/animate';
  import type { Item } from '../../domain/item';
  import ItemCard from './ItemCard.svelte';

  // A drop zone of cards (NFR-2: works with touch via long-press; keyboard via onkey).
  let {
    zoneId, items, label, onopen, ondrop, onkey, testid,
  }: {
    zoneId: string;
    items: Item[];
    label: string;
    onopen: (id: string) => void;
    ondrop: (itemId: string, index: number, zoneId: string) => void;
    onkey?: (e: KeyboardEvent, item: Item) => void;
    testid?: string;
  } = $props();

  let local = $state<Item[]>([]);
  let dragging = $state(false);
  $effect(() => {
    const next = items;
    if (!dragging) local = next;
  });

  function consider(e: CustomEvent<DndEvent<DndItem>>) {
    dragging = true;
    local = e.detail.items as unknown as Item[];
  }
  function finalize(e: CustomEvent<DndEvent<DndItem>>) {
    local = e.detail.items as unknown as Item[];
    dragging = false;
    const id = String(e.detail.info.id);
    const index = local.findIndex((i) => i.id === id);
    if (index >= 0) ondrop(id, index, zoneId);
    // The card left this zone: show the store's truth again (the target saves the move;
    // if the drop changed nothing, e.g. onto a category, the card must not vanish).
    else local = items;
  }
</script>

<ul
  class="zone"
  aria-label={label}
  data-testid={testid}
  data-zone={zoneId}
  {@attach fromAction(dndzone, () => ({ items: local, flipDurationMs: 120, type: 'cards', dropTargetStyle: {}, delayTouchStart: 250, centreDraggedOnCursor: false }))}
  onconsider={consider}
  onfinalize={finalize}
>
  {#each local as item (item.id)}
    <li animate:flip={{ duration: 120 }} class={{ shadow: (item as unknown as Record<string, unknown>)[SHADOW_ITEM_MARKER_PROPERTY_NAME] }}>
      <ItemCard {item} {onopen} {onkey} />
    </li>
  {/each}
</ul>

<style>
  .zone { list-style: none; margin: 0; padding: 4px; display: flex; flex-direction: column; gap: var(--space); min-height: 64px; border-radius: var(--radius); }
  .shadow { opacity: 0.35; }
</style>
