<script lang="ts">
  import type { Item, Stage } from '../../domain/item';
  import { promote, reorderedValue, setStage } from '../../domain/workflow';
  import { t } from '../../i18n';
  import { filteredItems, saveItem } from '../../stores/app';
  import DndColumn from '../components/DndColumn.svelte';
  import FilterBar from '../components/FilterBar.svelte';
  import LayoutSwitch from '../components/LayoutSwitch.svelte';

  // CUR-6: pipeline board; dragging between columns changes stage; order persists.
  let { onopen }: { onopen: (id: string) => void } = $props();
  const COLUMNS: Stage[] = ['idea', 'curated', 'task', 'scheduled', 'done'];
  const byStage = $derived(Object.fromEntries(COLUMNS.map((s) => [s, $filteredItems.filter((i) => i.stage === s)])) as Record<Stage, Item[]>);

  function moveTo(item: Item, stage: Stage, index: number) {
    const target = byStage[stage];
    const order = reorderedValue(target, item.id, index);
    const staged = item.stage === stage ? item : stage === 'task' ? promote(item) : setStage(item, stage);
    void saveItem({ ...staged, stage, order });
  }
  function ondrop(id: string, index: number, zone: string) {
    const item = $filteredItems.find((i) => i.id === id);
    if (item) moveTo(item, zone as Stage, index);
  }
  // PRI-5: keys 1–5 move the focused card to a column.
  function onkey(e: KeyboardEvent, item: Item) {
    const n = Number(e.key);
    if (n >= 1 && n <= 5) {
      e.preventDefault();
      const stage = COLUMNS[n - 1]!;
      moveTo(item, stage, byStage[stage].length);
    }
  }
</script>

<section class="view">
  <h1>{$t('nav.board')}</h1>
  <LayoutSwitch />
  <FilterBar />
  <p class="muted">{$t('board.hint')}</p>
  <div class="columns" data-testid="board">
    {#each COLUMNS as s, i (s)}
      <div class="col">
        <h2><span class="muted">{i + 1}</span> {$t(`stage.${s}`)} <span class="muted">{byStage[s].length}</span></h2>
        <DndColumn zoneId={s} items={byStage[s]} label={$t(`stage.${s}`)} {onopen} {ondrop} {onkey} testid="col-{s}" />
      </div>
    {/each}
  </div>
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  .columns { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(240px, 1fr); gap: calc(var(--space) * 1.5); overflow-x: auto; padding-bottom: var(--space); }
  .col { display: flex; flex-direction: column; gap: var(--space); }
  h2 { display: flex; gap: 6px; align-items: baseline; }
</style>
