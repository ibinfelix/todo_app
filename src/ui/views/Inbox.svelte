<script lang="ts">
  import { t } from '../../i18n';
  import { inboxItems } from '../../stores/app';
  import ItemCard from '../components/ItemCard.svelte';

  let { onopen }: { onopen: (id: string) => void } = $props();
</script>

<section class="view">
  <h1>{$t('inbox.title')}</h1>
  {#if $inboxItems.length === 0}
    <p class="muted">{$t('inbox.empty')}</p>
  {:else}
    <ul class="list" data-testid="inbox-list">
      {#each $inboxItems as item (item.id)}
        <li><ItemCard {item} {onopen} /></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space); }
</style>
