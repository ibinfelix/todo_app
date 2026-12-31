<script lang="ts">
  import { dndzone, type DndEvent, type Item as DndItem } from 'svelte-dnd-action';
  import { fromAction } from 'svelte/attachments';
  import { QUICK_VIEWS } from '../../domain/filter';
  import { t } from '../../i18n';
  import { categories, savedViews, updateItem, session, deleteView, items } from '../../stores/app';
  import { openQuickView, openCategory, openFilter } from '../navigation';
  import Dot from './Dot.svelte';

  // FLT-1 quick views, CAT categories (drop a card on one to assign it, CAT-3), FLT-4 saved views.
  const active = $derived($categories.filter((c) => !c.archived));
  function dropOnCategory(categoryId: string) {
    return (e: CustomEvent<DndEvent<DndItem>>) => {
      if (e.detail.info.trigger !== 'droppedIntoZone') return;
      const id = String(e.detail.info.id);
      const item = $items.find((i) => i.id === id);
      if (item && item.ownerId === $session?.userId) void updateItem(item.id, (i) => ({ ...i, categoryId }));
    };
  }
</script>

<div class="views">
  <h2 class="muted">{$t('views.quick')}</h2>
  <ul>
    {#each QUICK_VIEWS as v (v)}
      <li><button class="link" onclick={() => openQuickView(v, $t(`view.${v}`))}>{$t(`view.${v}`)}</button></li>
    {/each}
  </ul>

  <h2 class="muted">{$t('views.categories')}</h2>
  <ul>
    {#each active as c (c.id)}
      <li class="drop">
        <button class="link" onclick={() => openCategory(c.id, c.name)}><Dot color={c.color} label={c.name} size={6} decorative /> {c.name}</button>
        <!-- Drop overlay: keeps the button's role intact (the dnd library rewrites zone children). -->
        <div
          class="overlay"
          aria-label={$t('cat.dropHint', { name: c.name })}
          data-testid="cat-drop-{c.name}"
          {@attach fromAction(dndzone, () => ({ items: [] as DndItem[], type: 'cards', dropTargetStyle: { outline: '1px dashed var(--text-3)' }, morphDisabled: true }))}
          onconsider={() => {}}
          onfinalize={dropOnCategory(c.id)}
        ></div>
      </li>
    {/each}
  </ul>

  {#if $savedViews.length}
    <h2 class="muted">{$t('views.saved')}</h2>
    <ul>
      {#each $savedViews as v (v.id)}
        <li class="saved">
          <button class="link" onclick={() => openFilter(v.f, v.name)}>{v.name}</button>
          <button class="btn btn-ghost x" onclick={() => deleteView(v.id)} aria-label="{$t('common.delete')}: {v.name}">✕</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .views { display: flex; flex-direction: column; gap: 4px; }
  h2 { font-size: var(--fs-s); font-weight: 600; padding: var(--space) var(--space) 2px; }
  ul { list-style: none; margin: 0; padding: 0; }
  .link {
    display: flex; align-items: center; gap: var(--space); width: 100%; min-height: 32px; padding: 0 var(--space);
    border: 0; background: transparent; border-radius: var(--radius); color: var(--text-2); text-align: left;
  }
  .link:hover { background: var(--surface-2); color: var(--text); }
  .saved { display: flex; align-items: center; }
  .x { min-height: 28px; padding: 0 6px; color: var(--text-3); }
  .drop { position: relative; }
  .overlay { position: absolute; inset: 0; pointer-events: none; border-radius: var(--radius); }
  @media (pointer: coarse), (max-width: 899px) {
    .link, .x { min-height: var(--tap); }
    .x { min-width: var(--tap); }
  }
</style>
