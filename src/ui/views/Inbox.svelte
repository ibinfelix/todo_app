<script lang="ts">
  import { t } from '../../i18n';
  import { inboxItems, mergeSelected } from '../../stores/app';
  import ItemCard from '../components/ItemCard.svelte';

  let { onopen }: { onopen: (id: string) => void } = $props();
  // CUR-4: select 2+ ideas and merge.
  let selecting = $state(false);
  let selected = $state<string[]>([]);
  const toggle = (id: string) => (selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  async function merge() {
    const order = $inboxItems.map((i) => i.id).filter((id) => selected.includes(id));
    await mergeSelected(order, $t('item.merged'));
    selected = [];
    selecting = false;
  }
</script>

<section class="view">
  <header>
    <h1>{$t('inbox.title')}</h1>
    {#if $inboxItems.length > 1}
      <button class="btn btn-ghost" onclick={() => { selecting = !selecting; selected = []; }}>
        {selecting ? $t('common.done') : $t('common.select')}
      </button>
    {/if}
  </header>
  {#if selecting}
    <div class="selbar">
      <span class="muted">{$t('inbox.selected', { n: selected.length })}</span>
      <button class="btn" disabled={selected.length < 2} onclick={merge}>{$t('inbox.merge')}</button>
    </div>
  {/if}
  {#if $inboxItems.length === 0}
    <p class="muted">{$t('inbox.empty')}</p>
  {:else}
    <ul class="list" data-testid="inbox-list">
      {#each $inboxItems as item (item.id)}
        <li><ItemCard {item} {onopen} selectable={selecting} selected={selected.includes(item.id)} ontoggle={toggle} /></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  header, .selbar { display: flex; align-items: center; justify-content: space-between; gap: var(--space); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space); }
</style>
