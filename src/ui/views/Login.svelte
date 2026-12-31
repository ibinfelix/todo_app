<script lang="ts">
  import { AuthError } from '../../auth/AuthProvider';
  import { t, locale, LOCALES, type MessageKey } from '../../i18n';
  import { logIn, signUp } from '../../stores/app';

  let mode: 'login' | 'signup' = $state('login');
  let username = $state('');
  let password = $state('');
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    busy = true;
    try {
      if (mode === 'login') await logIn(username, password);
      else await signUp(username, password);
    } catch (err) {
      const code = err instanceof AuthError ? err.code : 'network';
      error = `auth.err.${code}`;
    } finally {
      busy = false;
    }
  }
</script>

<main class="login">
  <h1>{$t('app.name')}</h1>
  <form onsubmit={submit} data-testid="login-form">
    <label>
      <span class="muted">{$t('auth.username')}</span>
      <input class="input" bind:value={username} autocomplete="username" autocapitalize="none" required name="username" />
    </label>
    <label>
      <span class="muted">{$t('auth.password')}</span>
      <input
        class="input"
        type="password"
        bind:value={password}
        autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
        required
        name="password"
      />
    </label>
    {#if error}<p class="error" role="alert">{$t(error as MessageKey)}</p>{/if}
    <button class="btn btn-primary" disabled={busy} type="submit">
      {mode === 'login' ? $t('auth.login') : $t('auth.signup')}
    </button>
    <button class="btn btn-ghost" type="button" onclick={() => { mode = mode === 'login' ? 'signup' : 'login'; error = null; }}>
      {mode === 'login' ? $t('auth.toSignup') : $t('auth.toLogin')}
    </button>
  </form>
  <p class="muted forgot">{$t('auth.forgot')}</p>
  <select class="input lang" bind:value={$locale} aria-label={$t('settings.language')}>
    {#each LOCALES as l (l)}<option value={l}>{l === 'en' ? 'English' : 'Español'}</option>{/each}
  </select>
</main>

<style>
  .login { max-width: 360px; margin: 12vh auto 0; padding: 0 calc(var(--space) * 2); display: flex; flex-direction: column; gap: calc(var(--space) * 2); }
  form { display: flex; flex-direction: column; gap: calc(var(--space) * 1.5); }
  label { display: flex; flex-direction: column; gap: 4px; }
  .error { margin: 0; color: var(--text); font-size: var(--fs-s); border-left: 2px solid var(--q1); padding-left: var(--space); }
  .forgot { margin: 0; }
  .lang { width: auto; align-self: flex-start; }
</style>
