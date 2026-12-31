<script lang="ts">
  import { quadrantOf, type Item, type Quadrant } from '../../domain/item';
  import { moveToQuadrant, reorderedValue } from '../../domain/workflow';
  import { t } from '../../i18n';
  import { filteredItems, saveItem } from '../../stores/app';
  import DndColumn from '../components/DndColumn.svelte';
  import Dot from '../components/Dot.svelte';
  import FilterBar from '../components/FilterBar.svelte';
  import LayoutSwitch from '../components/LayoutSwitch.svelte';

  // PRI-1..5: Eisenhower matrix over tasks (task + scheduled), with an Unsorted tray.
  let { onopen }: { onopen: (id: string) => void } = $props();
  type Zone = Quadrant | 'unsorted';
  const QS: Quadrant[] = ['Q1', 'Q2', 'Q3', 'Q4'];
  const COLORS = { Q1: 'var(--q1)', Q2: 'var(--q2)', Q3: 'var(--q3)', Q4: 'var(--q4)' } as const;

  const tasks = $derived($filteredItems.filter((i) => i.stage === 'task' || i.stage === 'scheduled'));
  const zones = $derived.by(() => {
    const z: Record<Zone, Item[]> = { Q1: [], Q2: [], Q3: [], Q4: [], unsorted: [] };
    for (const i of tasks) z[quadrantOf(i) ?? 'unsorted'].push(i);
    return z;
  });

  function moveTo(item: Item, zone: Zone, index: number) {
    const order = reorderedValue(zones[zone], item.id, index);
    void saveItem({ ...moveToQuadrant(item, zone === 'unsorted' ? null : zone), order });
  }
  function ondrop(id: string, index: number, zone: string) {
    const item = tasks.find((i) => i.id === id);
    if (item) moveTo(item, zone as Zone, index);
  }
  function onkey(e: KeyboardEvent, item: Item) {
    const map: Record<string, Zone> = { '1': 'Q1', '2': 'Q2', '3': 'Q3', '4': 'Q4', '0': 'unsorted' };
    const zone = map[e.key];
    if (zone) {
      e.preventDefault();
      moveTo(item, zone, zones[zone].length);
    }
  }
</script>

<section class="view">
  <h1>{$t('nav.matrix')}</h1>
  <LayoutSwitch />
  <FilterBar />
  <p class="muted">{$t('q.hint')}</p>

  <details class="tray" open={zones.unsorted.length > 0}>
    <summary><h2>{$t('q.unsorted')} <span class="muted">{zones.unsorted.length}</span></h2></summary>
    <DndColumn zoneId="unsorted" items={zones.unsorted} label={$t('q.unsorted')} {onopen} {ondrop} {onkey} testid="zone-unsorted" />
  </details>

  <div class="grid" data-testid="matrix">
    {#each QS as q (q)}
      <details class="cell" open>
        <summary>
          <h2><Dot color={COLORS[q]} label={q} decorative /> {$t(`q.${q}`)} <span class="muted">{zones[q].length}</span></h2>
        </summary>
        <DndColumn zoneId={q} items={zones[q]} label={$t(`q.${q}`)} {onopen} {ondrop} {onkey} testid="zone-{q}" />
      </details>
    {/each}
  </div>
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  .grid { display: grid; grid-template-columns: 1fr; gap: calc(var(--space) * 1.5); }
  @media (min-width: 600px) { .grid { grid-template-columns: 1fr 1fr; } }
  .cell, .tray { border: 1px solid var(--border); border-radius: var(--radius); padding: var(--space); background: var(--surface); }
  summary { list-style: none; cursor: pointer; padding: 4px; }
  summary::-webkit-details-marker { display: none; }
  h2 { display: inline-flex; gap: 8px; align-items: center; }
</style>
