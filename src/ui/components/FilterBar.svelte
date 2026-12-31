<script lang="ts">
  import type { Filter } from '../../domain/filter';
  import { STAGES, type Priority, type Quadrant, type Stage } from '../../domain/item';
  import { t } from '../../i18n';
  import { filter, categories, saveView, filteredItems, exportIcs } from '../../stores/app';

  // FLT-2: combined filters (AND) shown as removable chips; FLT-4: save as view.
  const f = $derived($filter.f);
  let saving = $state(false);
  let expanded = $state(false); // phones: filters fold away (UI-6)
  let viewName = $state('');

  function set(patch: Partial<Filter>) {
    const next: Filter = { ...$filter.f, ...patch };
    for (const k of Object.keys(next) as (keyof Filter)[]) {
      const v = next[k];
      if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete next[k];
    }
    filter.set({ f: next, label: null });
  }
  function addTo<K extends 'stages' | 'priorities' | 'quadrants' | 'categoryIds'>(key: K, value: string) {
    if (!value) return;
    const cur = (f[key] ?? []) as string[];
    const parsed = key === 'priorities' ? Number(value) : value;
    if (!cur.includes(value) && !(cur as unknown[]).includes(parsed)) set({ [key]: [...cur, parsed] } as Partial<Filter>);
  }
  function removeFrom(key: 'stages' | 'priorities' | 'quadrants' | 'categoryIds', value: string | number) {
    set({ [key]: ((f[key] ?? []) as (string | number)[]).filter((v) => v !== value) } as Partial<Filter>);
  }
  const catName = (id: string) => $categories.find((c) => c.id === id)?.name ?? '?';

  type Chip = { key: string; name: string; remove: () => void };
  const chips = $derived.by((): Chip[] => {
    const out: Chip[] = [];
    for (const s of f.stages ?? []) out.push({ key: `s${s}`, name: $t(`stage.${s}`), remove: () => removeFrom('stages', s) });
    for (const p of f.priorities ?? []) out.push({ key: `p${p}`, name: `P${p}`, remove: () => removeFrom('priorities', p) });
    for (const q of f.quadrants ?? []) out.push({ key: `q${q}`, name: $t(`q.${q}`), remove: () => removeFrom('quadrants', q) });
    for (const c of f.categoryIds ?? []) out.push({ key: `c${c}`, name: catName(c), remove: () => removeFrom('categoryIds', c) });
    if (f.ownership) out.push({ key: 'own', name: f.ownership === 'owned' ? $t('filter.owned') : $t('filter.sharedOnly'), remove: () => set({ ownership: undefined }) });
    if (f.due) out.push({ key: 'due', name: $t(`view.${f.due}`), remove: () => set({ due: undefined }) });
    return out;
  });

  function submitSave(e: SubmitEvent) {
    e.preventDefault();
    if (!viewName.trim()) return;
    saveView(viewName, $state.snapshot($filter.f) as Filter);
    viewName = '';
    saving = false;
  }
</script>

<div class={['bar', { expanded }]} data-testid="filter-bar">
  <button class="btn btn-ghost toggle" onclick={() => (expanded = !expanded)} aria-expanded={expanded}>
    {$t('filter.title')}{chips.length ? ` · ${chips.length}` : ''}
  </button>
  <input class="input search" type="search" placeholder={$t('filter.search')} aria-label={$t('filter.search')}
    value={f.text ?? ''} oninput={(e) => set({ text: e.currentTarget.value })} />
  <div class="adders">
    <select class="input" aria-label={$t('item.stage')} value="" onchange={(e) => { addTo('stages', e.currentTarget.value); e.currentTarget.value = ''; }}>
      <option value="">{$t('item.stage')}</option>
      {#each STAGES as s (s)}<option value={s}>{$t(`stage.${s as Stage}`)}</option>{/each}
    </select>
    <select class="input" aria-label={$t('item.priority')} value="" onchange={(e) => { addTo('priorities', e.currentTarget.value); e.currentTarget.value = ''; }}>
      <option value="">{$t('item.priority')}</option>
      {#each [1, 2, 3, 4] as Priority[] as p (p)}<option value={String(p)}>P{p}</option>{/each}
    </select>
    <select class="input" aria-label={$t('q.label')} value="" onchange={(e) => { addTo('quadrants', e.currentTarget.value); e.currentTarget.value = ''; }}>
      <option value="">{$t('q.label')}</option>
      {#each ['Q1', 'Q2', 'Q3', 'Q4'] as Quadrant[] as q (q)}<option value={q}>{$t(`q.${q}`)}</option>{/each}
    </select>
    <select class="input" aria-label={$t('item.category')} value="" onchange={(e) => { addTo('categoryIds', e.currentTarget.value); e.currentTarget.value = ''; }}>
      <option value="">{$t('item.category')}</option>
      {#each $categories.filter((c) => !c.archived) as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
    </select>
    <select class="input" aria-label={$t('filter.ownership')} value={f.ownership ?? ''} onchange={(e) => set({ ownership: (e.currentTarget.value || undefined) as Filter['ownership'] })}>
      <option value="">{$t('filter.ownership')}: {$t('filter.any')}</option>
      <option value="owned">{$t('filter.owned')}</option>
      <option value="shared">{$t('filter.sharedOnly')}</option>
    </select>
  </div>
  {#if chips.length || f.text}
    <div class="chips">
      {#each chips as c (c.key)}
        <button class="chip" onclick={c.remove} aria-label={$t('filter.remove', { name: c.name })}>{c.name} ✕</button>
      {/each}
      <button class="btn btn-ghost" onclick={() => filter.set({ f: {}, label: null })}>{$t('filter.clear')}</button>
      <button class="btn btn-ghost" onclick={() => exportIcs($filteredItems, `${$filter.label ?? 'view'}.ics`)}>{$t('ics.exportView')}</button>
      {#if saving}
        <form onsubmit={submitSave} class="save">
          <input class="input" bind:value={viewName} placeholder={$t('filter.saveName')} aria-label={$t('filter.saveName')} />
          <button class="btn" type="submit">{$t('common.save')}</button>
        </form>
      {:else}
        <button class="btn btn-ghost" onclick={() => (saving = true)}>{$t('filter.save')}</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .bar { display: flex; flex-direction: column; gap: var(--space); }
  .toggle { display: none; align-self: flex-start; padding: 0 var(--space); }
  @media (max-width: 599px) {
    .toggle { display: inline-flex; align-items: center; }
    .bar:not(.expanded) .adders { display: none; }
  }
  .adders { display: flex; gap: var(--space); overflow-x: auto; }
  .adders select { width: auto; flex: none; color: var(--text-2); }
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .chip { min-height: 32px; padding: 0 10px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); font-size: var(--fs-s); }
  .save { display: flex; gap: 6px; }
  .save .input { width: 160px; min-height: 32px; }
</style>
