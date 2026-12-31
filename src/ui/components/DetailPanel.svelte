<script lang="ts">
  import { dndzone, type DndEvent, type Item as DndItem } from 'svelte-dnd-action';
  import { fromAction } from 'svelte/attachments';
  import { flip } from 'svelte/animate';
  import {
    addChecklistEntry, editChecklistEntry, removeChecklistEntry, toggleChecklistEntry,
    type ChecklistEntry, type Item,
  } from '../../domain/item';
  import { quadrantOf, type Quadrant } from '../../domain/item';
  import { promote, setStage, archive, moveToQuadrant } from '../../domain/workflow';
  import { t } from '../../i18n';
  import { saveItem, discardItem, categories, session, completeItem, uncompleteItem, exportIcs, usernames, showToast } from '../../stores/app';
  import { mergeChecklist, SharingError } from '../../domain/sharing';
  import type { MessageKey } from '../../i18n';
  import ScheduleEditor from './ScheduleEditor.svelte';
  import SharePanel from './SharePanel.svelte';

  let { item, onclose }: { item: Item; onclose: () => void } = $props();

  // Local draft, autosaved after a short pause (CUR-1: debounced <= 1 s).
  // svelte-ignore state_referenced_locally
  let draft: Item = $state(structuredClone(item));
  // svelte-ignore state_referenced_locally
  let loadedId = $state(item.id);
  // The version the local edits started from: base of the checklist merge (SHR-6).
  // svelte-ignore state_referenced_locally
  let base: Item = structuredClone(item);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let newEntry = $state('');
  let updatedBy = $state<string | null>(null);

  $effect(() => {
    if (item.id !== loadedId) {
      flushSave();
      draft = structuredClone(item);
      base = structuredClone(item);
      loadedId = item.id;
      updatedBy = null;
    } else if (item.updatedAt !== base.updatedAt) {
      // SHR-6: someone else changed it while it is open: say so.
      if (item.updatedBy && item.updatedBy !== $session?.userId) updatedBy = item.updatedBy;
      if (!timer) {
        // No local edit pending: adopt it.
        draft = structuredClone(item);
        base = structuredClone(item);
      }
    }
  });

  function scheduleSave() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flushSave, 500);
  }
  function flushSave() {
    if (timer) clearTimeout(timer);
    timer = null;
    const title = draft.title.trim();
    if (!title) return; // never save an untitled item
    const local = $state.snapshot(draft) as Item;
    // Last write wins per item, but checklist entries merge by id (SHR-6).
    const checklist = mergeChecklist(base.checklist, local.checklist, item.checklist);
    const next = { ...local, title, checklist };
    base = structuredClone(next);
    saveItem(next).catch((e: unknown) => {
      showToast($t(e instanceof SharingError ? (`shr.err.${e.code}` as MessageKey) : 'auth.err.network'));
    });
  }
  function update(next: Item) {
    draft = next;
    scheduleSave();
  }
  function close() {
    flushSave();
    onclose();
  }
  async function discard() {
    if (timer) clearTimeout(timer);
    timer = null;
    await discardItem(draft.id, $t('item.discarded'));
    onclose();
  }
  async function markComplete() {
    flushSave();
    await completeItem(draft.id, $t('item.completed'));
  }
  function setQuadrant(v: string) {
    update(moveToQuadrant(draft, v ? (v as Quadrant) : null));
  }
  const isOwner = $derived(!!$session && draft.ownerId === $session.userId);
  const pickable = $derived($categories.filter((c) => !c.archived || c.id === draft.categoryId));

  function addEntry(e: SubmitEvent) {
    e.preventDefault();
    const text = newEntry.trim();
    if (!text) return;
    update(addChecklistEntry(draft, text));
    newEntry = '';
  }
  function reorder(e: CustomEvent<DndEvent<DndItem>>, final: boolean) {
    draft.checklist = e.detail.items as unknown as ChecklistEntry[];
    if (final) scheduleSave();
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<aside class="panel" aria-label={draft.title} data-testid="detail-panel">
  <header>
    <button class="btn btn-ghost" onclick={close} aria-label={$t('item.close')}>✕</button>
  </header>

  <label class="field">
    <span class="sr-only">{$t('item.title')}</span>
    <input class="input title" bind:value={draft.title} oninput={scheduleSave} maxlength="500" aria-label={$t('item.title')} />
  </label>


  <div class="meta" data-testid="item-meta">
    <label>
      <span class="muted">{$t('item.priority')}</span>
      <select class="input" value={String(draft.priority)} onchange={(e) => update({ ...draft, priority: Number(e.currentTarget.value) as 1 | 2 | 3 | 4 })} aria-label={$t('item.priority')}>
        {#each [1, 2, 3, 4] as p (p)}<option value={String(p)}>P{p}</option>{/each}
      </select>
    </label>
    <label>
      <span class="muted">{$t('item.category')}</span>
      <select class="input" value={draft.categoryId ?? ''} disabled={!isOwner} onchange={(e) => update({ ...draft, categoryId: e.currentTarget.value || null })} aria-label={$t('item.category')}>
        <option value="">{$t('item.noCategory')}</option>
        {#each pickable as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
      </select>
    </label>
    <label>
      <span class="muted">{$t('q.label')}</span>
      <select class="input" value={quadrantOf(draft) ?? ''} onchange={(e) => setQuadrant(e.currentTarget.value)} aria-label={$t('q.label')}>
        <option value="">{$t('q.unsorted')}</option>
        {#each ['Q1', 'Q2', 'Q3', 'Q4'] as const as q (q)}<option value={q}>{$t(`q.${q}`)}</option>{/each}
      </select>
    </label>
  </div>

  <ScheduleEditor item={draft} onchange={update} />

  {#if updatedBy}<p class="muted note" role="status" data-testid="updated-by">{$t('shr.updatedBy', { name: $usernames[updatedBy] ?? '…' })}</p>{/if}

  <SharePanel targetType="item" target={item} />

  <div class="actions">
    <span class="muted">{$t('item.stage')}: {$t(`stage.${draft.stage}`)}</span>
    {#if draft.stage === 'done'}
      <button class="btn" onclick={() => { flushSave(); void uncompleteItem(draft.id); }}>{$t('item.reopen')}</button>
    {:else if draft.stage !== 'archived'}
      <button class="btn" onclick={markComplete}>{$t('item.complete')}</button>
    {/if}
    <button class="btn btn-ghost" onclick={() => exportIcs([$state.snapshot(draft) as Item], `${draft.title.slice(0, 40)}.ics`)}>{$t('ics.export')}</button>
    {#if draft.stage === 'idea'}
      <button class="btn" onclick={() => update(setStage(draft, 'curated'))}>{$t('item.markCurated')}</button>
    {/if}
    {#if draft.stage === 'idea' || draft.stage === 'curated'}
      <button class="btn" onclick={() => update(promote(draft))}>{$t('item.makeTask')}</button>
    {/if}
    {#if draft.stage === 'archived'}
      <button class="btn" onclick={() => update(setStage(draft, 'idea'))}>{$t('item.unarchive')}</button>
    {:else}
      <button class="btn" onclick={() => update(archive(draft))}>{$t('item.archive')}</button>
    {/if}
    {#if isOwner}
      <button class="btn" onclick={discard}>{$t('item.discard')}</button>
    {/if}
  </div>

  <label class="field">
    <span class="muted">{$t('item.body')}</span>
    <textarea class="input" bind:value={draft.body} oninput={scheduleSave} aria-label={$t('item.body')}></textarea>
  </label>

  <section class="field">
    <span class="muted">{$t('item.checklist')}</span>
    <ul
      class="checklist"
      {@attach fromAction(dndzone, () => ({ items: draft.checklist, flipDurationMs: 120, dropTargetStyle: {}, delayTouchStart: 250 }))}
      onconsider={(e) => reorder(e, false)}
      onfinalize={(e) => reorder(e, true)}
    >
      {#each draft.checklist as entry (entry.id)}
        <li animate:flip={{ duration: 120 }} data-testid="checklist-entry">
          <input
            type="checkbox"
            checked={entry.done}
            onchange={() => update(toggleChecklistEntry(draft, entry.id))}
            aria-label={entry.text}
          />
          <input
            class={['entry', { done: entry.done }]}
            value={entry.text}
            oninput={(e) => update(editChecklistEntry(draft, entry.id, e.currentTarget.value))}
            aria-label={$t('item.checklist')}
          />
          <button class="btn btn-ghost x" onclick={() => update(removeChecklistEntry(draft, entry.id))} aria-label={$t('item.removeEntry')}>✕</button>
        </li>
      {/each}
    </ul>
    <form onsubmit={addEntry} class="add">
      <input class="input" bind:value={newEntry} placeholder={$t('item.addEntry')} aria-label={$t('item.addEntry')} />
    </form>
  </section>
</aside>

<style>
  .panel {
    display: flex; flex-direction: column; gap: calc(var(--space) * 2);
    padding: calc(var(--space) * 2); background: var(--surface); height: 100%; overflow: auto;
  }
  header { display: flex; justify-content: flex-end; }
  .field { display: flex; flex-direction: column; gap: 4px; }
  .title { font-size: var(--fs-l); font-weight: 600; border-color: transparent; padding-left: 0; }
  .title:focus { border-color: var(--border); padding-left: var(--space); }
  .checklist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .checklist li { display: flex; align-items: center; gap: var(--space); min-height: var(--tap); }
  .checklist input[type='checkbox'] { width: 18px; height: 18px; accent-color: var(--accent); }
  .entry { flex: 1; border: 0; background: transparent; min-height: 32px; }
  .entry.done { text-decoration: line-through; color: var(--text-3); }
  .x { min-height: 32px; padding: 0 8px; color: var(--text-3); }
  .add { margin-top: 4px; }
  .meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space); }
  .meta label { display: flex; flex-direction: column; gap: 4px; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space); }
  .actions .muted { flex-basis: 100%; }
</style>
