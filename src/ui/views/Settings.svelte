<script lang="ts">
  import { AuthError } from '../../auth/AuthProvider';
  import { t, locale, LOCALES, type MessageKey } from '../../i18n';
  import { session, logOut, changePassword } from '../../stores/app';
  import DataTools from '../components/DataTools.svelte';

  let current = $state('');
  let next = $state('');
  let msg = $state<MessageKey | null>(null);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    msg = null;
    try {
      await changePassword(current, next);
      current = next = '';
      msg = 'auth.passwordChanged';
    } catch (err) {
      msg = `auth.err.${err instanceof AuthError ? err.code : 'network'}` as MessageKey;
    }
  }
</script>

<section class="view">
  <h1>{$t('settings.title')}</h1>
  <p class="muted">{$t('settings.signedInAs', { username: $session?.username ?? '' })}</p>

  <label class="field">
    <span class="muted">{$t('settings.language')}</span>
    <select class="input" bind:value={$locale} data-testid="language">
      {#each LOCALES as l (l)}<option value={l}>{l === 'en' ? 'English' : 'Español'}</option>{/each}
    </select>
  </label>

  <form class="field" onsubmit={submit}>
    <h2>{$t('auth.changePassword')}</h2>
    <input class="input" type="password" bind:value={current} placeholder={$t('auth.currentPassword')} aria-label={$t('auth.currentPassword')} autocomplete="current-password" required />
    <input class="input" type="password" bind:value={next} placeholder={$t('auth.newPassword')} aria-label={$t('auth.newPassword')} autocomplete="new-password" required />
    <button class="btn" type="submit">{$t('common.save')}</button>
    {#if msg}<p class="muted" role="status">{$t(msg)}</p>{/if}
  </form>

  <DataTools />

  <button class="btn" onclick={logOut}>{$t('auth.logout')}</button>
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 2); max-width: 420px; }
  .field { display: flex; flex-direction: column; gap: var(--space); }
</style>
