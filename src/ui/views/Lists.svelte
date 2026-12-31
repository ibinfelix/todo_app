<script lang="ts">
  import { CATEGORY_COLORS, createCategory, renameCategory, recolorCategory, archiveCategory, type Category } from '../../domain/category';
  import { t } from '../../i18n';
  import { categories, saveCategory, session } from '../../stores/app';
  import { href } from '../../stores/router';
  import ViewsNav from '../components/ViewsNav.svelte';
  import Dot from '../components/Dot.svelte';
  import SharePanel from '../components/SharePanel.svelte';

  // CAT-2: create, rename, recolor (palette), archive. Mobile also gets quick views here (UI-6).
  let newName = $state('');
  let newColor = $state<string>(CATEGORY_COLORS[5]);
  let editing = $state<string | null>(null);
  let editName = $state('');
  let sharing = $state<string | null>(null);

  const mine = $derived($categories.filter((c) => c.ownerId === $session?.userId));
  const active = $derived(mine.filter((c) => !c.archived));
  const archived = $derived(mine.filter((c) => c.archived));

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (!newName.trim() || !$session) return;
    await saveCategory(createCategory($session.userId, newName, newColor, mine.length));
    newName = '';
  }
  async function rename(c: Category, e: SubmitEvent) {
    e.preventDefault();
    if (editName.trim()) await saveCategory(renameCategory(c, editName));
    editing = null;
  }
</script>

<section class="view">
  <div class="mobile-only"><ViewsNav /></div>

  <h1>{$t('cat.manage')}</h1>
  <ul class="cats" data-testid="category-list">
    {#each active as c (c.id)}
      <li>
        <Dot color={c.color} label={c.name} decorative />
        {#if editing === c.id}
          <form onsubmit={(e) => rename(c, e)} class="grow">
            <input class="input" bind:value={editName} aria-label={$t('cat.name')} />
          </form>
        {:else}
          <span class="grow">{c.name}</span>
        {/if}
        <select class="input color" value={c.color} aria-label="{$t('cat.color')}: {c.name}" onchange={(e) => saveCategory(recolorCategory(c, e.currentTarget.value))}>
          {#each CATEGORY_COLORS as col, i (col)}<option value={col}>{i + 1}</option>{/each}
        </select>
        <button class="btn btn-ghost" onclick={() => { editing = c.id; editName = c.name; }}>{$t('cat.rename')}</button>
        <button class="btn btn-ghost" onclick={() => saveCategory(archiveCategory(c))} aria-label="{$t('cat.archive')}: {c.name}">{$t('item.archive')}</button>
        <button class="btn btn-ghost" aria-expanded={sharing === c.id} aria-label="{$t('shr.shareList')}: {c.name}" onclick={() => (sharing = sharing === c.id ? null : c.id)}>
          {$t('shr.shareList')}{c.memberIds.length ? ` · ${c.memberIds.length}` : ''}
        </button>
        {#if sharing === c.id}<div class="panel"><SharePanel targetType="category" target={c} /></div>{/if}
      </li>
    {/each}
  </ul>

  <form class="new" onsubmit={create}>
    <input class="input" bind:value={newName} placeholder={$t('cat.new')} aria-label={$t('cat.name')} maxlength="60" />
    <div class="palette" role="radiogroup" aria-label={$t('cat.color')}>
      {#each CATEGORY_COLORS as col, i (col)}
        <button type="button" role="radio" aria-checked={newColor === col} aria-label="{$t('cat.color')} {i + 1}"
          class={{ swatch: true, on: newColor === col }} onclick={() => (newColor = col)}>
          <Dot color={col} label={String(i + 1)} />
        </button>
      {/each}
    </div>
    <button class="btn" type="submit">{$t('common.save')}</button>
  </form>

  {#if archived.length}
    <h2>{$t('cat.archived')}</h2>
    <ul class="cats">
      {#each archived as c (c.id)}
        <li>
          <Dot color={c.color} label={c.name} decorative /><span class="grow muted">{c.name}</span>
          <button class="btn btn-ghost" onclick={() => saveCategory(archiveCategory(c, false))}>{$t('cat.restore')}</button>
        </li>
      {/each}
    </ul>
  {/if}

  <a class="btn mobile-only settings" href={href('settings')}>{$t('nav.settings')}</a>
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  .cats { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .cats li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space); min-height: var(--tap); }
  .panel { flex: 1 0 100%; padding: var(--space); border: 1px solid var(--border); border-radius: var(--radius); }
  .grow { flex: 1; min-width: 0; }
  .color { width: 64px; flex: none; }
  .new { display: flex; flex-wrap: wrap; gap: var(--space); align-items: center; }
  .new .input { flex: 1 1 200px; }
  .palette { display: flex; flex-wrap: wrap; gap: 2px; }
  .swatch { width: var(--tap); height: var(--tap); border: 1px solid transparent; border-radius: 50%; background: transparent; display: inline-flex; align-items: center; justify-content: center; }
  .swatch.on { border-color: var(--text-2); }
  .settings { display: inline-flex; align-items: center; text-decoration: none; align-self: flex-start; }
  @media (min-width: 900px) { .mobile-only { display: none !important; } }
</style>
