<script lang="ts">
  import { t } from '../../i18n';
  import { readIcs, type ImportCandidate } from '../../ics/readIcs';
  import { items, categories, session, exportIcs, importIcs, exportBackup, importBackup, showToast } from '../../stores/app';

  // ICS-1 export all, ICS-2 import with preview, DAT-1/DAT-2 JSON backup.
  let pending = $state<ImportCandidate[] | null>(null);
  let into = $state<string>('');
  let err = $state('');
  const ownCats = $derived($categories.filter((c) => !c.archived && c.ownerId === $session?.userId));

  async function pickIcs(e: Event & { currentTarget: HTMLInputElement }) {
    err = '';
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      pending = readIcs(await file.text());
    } catch {
      pending = null;
      err = $t('ics.error');
    }
  }
  async function confirmIcs() {
    if (!pending) return;
    const res = await importIcs($state.snapshot(pending) as ImportCandidate[], into || null);
    pending = null;
    showToast($t('ics.done', { created: res.created, updated: res.updated }));
  }
  async function pickJson(e: Event & { currentTarget: HTMLInputElement }) {
    err = '';
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const n = await importBackup(await file.text());
      showToast($t('data.imported', { n }));
    } catch {
      err = $t('data.error');
    }
  }
</script>

<section class="field" data-testid="data-tools">
  <h2>{$t('data.title')}</h2>
  <button class="btn" onclick={() => exportIcs($items.filter((i) => i.stage !== 'archived'), 'todo-matrix.ics')}>{$t('ics.exportAll')}</button>
  <label class="btn file">{$t('ics.import')}<input type="file" accept=".ics,text/calendar" onchange={pickIcs} data-testid="ics-file" /></label>
  {#if pending}
    <div class="preview" data-testid="ics-preview">
      <p>{$t('ics.preview', { n: pending.length })}</p>
      <ul>
        {#each pending.slice(0, 8) as c (c.uid)}<li>{c.title}{c.schedule ? ` · ${c.schedule.date}${c.schedule.start ? ' ' + c.schedule.start : ''}` : ''}</li>{/each}
      </ul>
      <label class="field">
        <span class="muted">{$t('ics.into')}</span>
        <select class="input" bind:value={into} aria-label={$t('ics.into')}>
          <option value="">—</option>
          {#each ownCats as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
        </select>
      </label>
      <div class="row">
        <button class="btn btn-primary" onclick={confirmIcs}>{$t('ics.confirm')}</button>
        <button class="btn btn-ghost" onclick={() => (pending = null)}>{$t('common.cancel')}</button>
      </div>
    </div>
  {/if}
  <button class="btn" onclick={exportBackup}>{$t('data.export')}</button>
  <label class="btn file">{$t('data.import')}<input type="file" accept=".json,application/json" onchange={pickJson} data-testid="json-file" /></label>
  {#if err}<p class="muted" role="alert">{err}</p>{/if}
</section>

<style>
  .field { display: flex; flex-direction: column; gap: var(--space); }
  .row { display: flex; gap: var(--space); }
  .file { position: relative; overflow: hidden; cursor: pointer; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .preview { display: flex; flex-direction: column; gap: var(--space); padding: var(--space); border: 1px solid var(--border); border-radius: var(--radius); }
  .preview ul { margin: 0; padding-left: 16px; font-size: var(--fs-s); }
</style>
