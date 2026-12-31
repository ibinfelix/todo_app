<script lang="ts">
  import { t } from '../../i18n';
  import { filteredItems, filter } from '../../stores/app';
  import ItemCard from '../components/ItemCard.svelte';
  import FilterBar from '../components/FilterBar.svelte';
  import LayoutSwitch from '../components/LayoutSwitch.svelte';

  import { STAGES } from '../../domain/item';
  let { onopen }: { onopen: (id: string) => void } = $props();
  // CAT-4: a single category opens grouped by stage.
  const grouped = $derived(($filter.f.categoryIds?.length ?? 0) === 1);
  const groups = $derived(STAGES.map((s) => ({ s, items: $filteredItems.filter((i) => i.stage === s) })).filter((g) => g.items.length));
</script>

<section class="view">
  <h1>{$filter.label ?? $t('nav.list')}</h1>
  <LayoutSwitch />
  <FilterBar />
  {#if $filteredItems.length === 0}
    <p class="muted">{$t('filter.empty')}</p>
  {:else if grouped}
    {#each groups as g (g.s)}
      <h2>{$t(`stage.${g.s}`)} <span class="muted">{g.items.length}</span></h2>
      <ul class="list" data-testid="group-{g.s}">
        {#each g.items as item (item.id)}<li><ItemCard {item} {onopen} /></li>{/each}
      </ul>
    {/each}
  {:else}
    <ul class="list" data-testid="list-view">
      {#each $filteredItems as item (item.id)}<li><ItemCard {item} {onopen} /></li>{/each}
    </ul>
  {/if}
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space); }
</style>
