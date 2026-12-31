<script lang="ts">
  import { quadrantOf, type Item } from '../../domain/item';
  import { t } from '../../i18n';
  import Dot from './Dot.svelte';

  // PRI-4: quadrant dot on every task card.
  let { item }: { item: Pick<Item, 'urgent' | 'important'> } = $props();
  const q = $derived(quadrantOf(item));
  const COLORS = { Q1: 'var(--q1)', Q2: 'var(--q2)', Q3: 'var(--q3)', Q4: 'var(--q4)' } as const;
</script>

{#if q}<Dot color={COLORS[q]} label="{$t('q.label')}: {$t(`q.${q}`)}" />{/if}
