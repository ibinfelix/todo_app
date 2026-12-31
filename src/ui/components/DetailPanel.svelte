<script lang="ts">
  import { dndzone, type DndEvent, type Item as DndItem } from 'svelte-dnd-action';
  import { fromAction } from 'svelte/attachments';
  import { flip } from 'svelte/animate';
  import {
    addChecklistEntry, editChecklistEntry, removeChecklistEntry, toggleChecklistEntry,
    type ChecklistEntry, type Item,
  } from '../../domain/item';
  import { t } from '../../i18n';
  import { saveItem } from '../../stores/app';

  let { item, onclose }: { item: Item; onclose: () => void } = $props();

  // Local draft, autosaved after a short pause (CUR-1: debounced <= 1 s).
  // svelte-ignore state_referenced_locally
  let draft: Item = $state(structuredClone(item));
  // svelte-ignore state_referenced_locally
  let loadedId = $state(item.id);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let newEntry = $state('');

  $effect(() => {
    if (item.id !== loadedId) {
      flushSave();
      draft = structuredClone(item);
      loadedId = item.id;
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
    void saveItem({ ...$state.snapshot(draft), title });
  }
  function update(next: Item) {
    draft = next;
    scheduleSave();
  }
  function close() {
    flushSave();
    onclose();
  }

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
</style>
