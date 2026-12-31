<script lang="ts">
  import type { Item } from '../../domain/item';
  import type { Category } from '../../domain/category';
  import { SharingError, type Share } from '../../domain/sharing';
  import { t, type MessageKey } from '../../i18n';
  import { session, shares, usernames, invite, revoke, categories, showToast } from '../../stores/app';

  // SHR-1/2 invite, SHR-4 revoke, SHR-5 owner + members by username.
  let { targetType, target }: { targetType: Share['targetType']; target: Item | Category } = $props();

  let name = $state('');
  let err = $state<MessageKey | null>(null);
  let busy = $state(false);
  const isOwner = $derived($session?.userId === target.ownerId);
  const direct = $derived($shares.filter((s) => s.targetType === targetType && s.targetId === target.id));
  const viaList = $derived.by(() => {
    if (targetType !== 'item') return [];
    const catId = (target as Item).categoryId;
    const cat = catId ? $categories.find((c) => c.id === catId) : undefined;
    return $shares.filter((s) => s.targetType === 'category' && cat && s.targetId === cat.id);
  });
  const who = (id: string) => $usernames[id] ?? '…';

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    err = null;
    busy = true;
    try {
      await invite(targetType, target.id, name);
      showToast($t('shr.invited', { name: name.trim().toLowerCase() }));
      name = '';
    } catch (x) {
      err = x instanceof SharingError ? (`shr.err.${x.code}` as MessageKey) : 'auth.err.network';
    } finally {
      busy = false;
    }
  }
</script>

<section class="share" data-testid="share-panel">
  <span class="muted">{$t('shr.title')}</span>
  <p>{$t('shr.owner', { name: who(target.ownerId) })}</p>
  <ul class="members" aria-label={$t('shr.members')}>
    {#each direct as s (s.id)}
      <li>
        <span>@{who(s.inviteeId)}</span>
        {#if isOwner}
          <button class="btn btn-ghost" onclick={() => revoke(s.id)} aria-label={$t('shr.revoke', { name: who(s.inviteeId) })}>✕</button>
        {/if}
      </li>
    {/each}
    {#each viaList as s (s.id)}
      <li class="muted">{$t('shr.viaList', { name: who(s.inviteeId) })}</li>
    {/each}
    {#if !direct.length && !viaList.length}<li class="muted">{$t('shr.none')}</li>{/if}
  </ul>
  {#if isOwner}
    <form class="row" onsubmit={submit}>
      <input class="input" bind:value={name} placeholder={$t('shr.username')} aria-label={$t('shr.username')} autocomplete="off" autocapitalize="none" />
      <button class="btn" type="submit" disabled={busy}>{$t('shr.invite')}</button>
    </form>
    {#if err}<p class="muted" role="alert">{$t(err)}</p>{/if}
  {/if}
</section>

<style>
  .share { display: flex; flex-direction: column; gap: var(--space); }
  .share p { margin: 0; }
  .members { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .members li { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
  .row { display: flex; gap: var(--space); }
</style>
