<script lang="ts">
  import { t, type MessageKey } from './i18n';
  import { ready, session, items } from './stores/app';
  import { route, href, type Route } from './stores/router';
  import Login from './ui/views/Login.svelte';
  import Inbox from './ui/views/Inbox.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Placeholder from './ui/views/Placeholder.svelte';
  import QuickAdd from './ui/components/QuickAdd.svelte';
  import DetailPanel from './ui/components/DetailPanel.svelte';
  import SyncIndicator from './ui/components/SyncIndicator.svelte';
  import Icon, { type IconName } from './ui/components/Icon.svelte';

  const NAV: { r: Route & IconName; key: MessageKey }[] = [
    { r: 'inbox', key: 'nav.inbox' },
    { r: 'matrix', key: 'nav.matrix' },
    { r: 'calendar', key: 'nav.calendar' },
    { r: 'lists', key: 'nav.lists' },
    { r: 'settings', key: 'nav.settings' },
  ];

  let selectedId = $state<string | null>(null);
  const selected = $derived(selectedId ? $items.find((i) => i.id === selectedId) ?? null : null);
  const open = (id: string) => (selectedId = id);
</script>

{#if !$ready}
  <p class="muted boot">{$t('common.loading')}</p>
{:else if !$session}
  <Login />
{:else}
  <div class={["shell", { "has-detail": !!selected }]}>
    <nav class="sidebar" aria-label="Main">
      <div class="brand">{$t('app.name')}</div>
      {#each NAV as n (n.r)}
        <a href={href(n.r)} class={{ active: $route === n.r }} aria-current={$route === n.r ? 'page' : undefined}>
          <span class="icon"><Icon name={n.r} /></span>{$t(n.key)}
        </a>
      {/each}
      <div class="sync-slot"><SyncIndicator /></div>
    </nav>

    <main class="main">
      <div class="mobile-sync"><SyncIndicator /></div>
      {#if $route === 'inbox'}
        <Inbox onopen={open} />
      {:else if $route === 'settings'}
        <Settings />
      {:else}
        <Placeholder title={NAV.find((n) => n.r === $route)!.key} />
      {/if}
    </main>

    {#if selected}
      <div class="detail"><DetailPanel item={selected} onclose={() => (selectedId = null)} /></div>
    {/if}

    <nav class="tabbar" aria-label="Main">
      {#each NAV as n (n.r)}
        <a href={href(n.r)} class={{ active: $route === n.r }} aria-current={$route === n.r ? 'page' : undefined}>
          <span class="icon"><Icon name={n.r} /></span><span class="lbl">{$t(n.key)}</span>
        </a>
      {/each}
    </nav>
    <QuickAdd />
  </div>
{/if}

<style>
  .boot { padding: 24px; }
  .shell { min-height: 100vh; }
  .main { padding: calc(var(--space) * 2); padding-bottom: 160px; max-width: 760px; margin: 0 auto; }
  .sidebar { display: none; }
  .mobile-sync { display: flex; justify-content: flex-end; min-height: 0; }
  .icon { width: 20px; display: inline-flex; justify-content: center; color: var(--text-3); }
  .active .icon { color: var(--text); }

  /* Mobile: bottom tab bar (UI-6), detail as a bottom sheet */
  .tabbar {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
    display: grid; grid-template-columns: repeat(5, 1fr);
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--surface); border-top: 1px solid var(--border);
  }
  .tabbar a {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    min-height: 56px; color: var(--text-3); text-decoration: none; font-size: var(--fs-s);
  }
  .tabbar a.active { color: var(--text); font-weight: 600; }
  .detail {
    position: fixed; left: 0; right: 0; bottom: 0; top: 15vh; z-index: 30;
    border-top: 1px solid var(--border); border-radius: 12px 12px 0 0; overflow: hidden; box-shadow: var(--shadow);
  }

  /* Desktop: sidebar + main + right detail panel (UI-7) */
  @media (min-width: 900px) {
    .shell { display: grid; grid-template-columns: 220px 1fr; }
    .shell.has-detail { grid-template-columns: 220px 1fr 380px; }
    .tabbar, .mobile-sync { display: none; }
    .sidebar {
      display: flex; flex-direction: column; gap: 2px; padding: calc(var(--space) * 2) var(--space);
      border-right: 1px solid var(--border); position: sticky; top: 0; height: 100vh;
    }
    .brand { font-weight: 600; padding: 0 var(--space) calc(var(--space) * 2); }
    .sidebar a {
      display: flex; align-items: center; gap: var(--space); min-height: 36px; padding: 0 var(--space);
      border-radius: var(--radius); color: var(--text-2); text-decoration: none;
    }
    .sidebar a.active { background: var(--surface-2); color: var(--text); font-weight: 600; }
    .sync-slot { margin-top: auto; padding: var(--space); }
    .main { width: 100%; padding-bottom: 96px; }
    .detail { position: sticky; top: 0; height: 100vh; border-top: 0; border-left: 1px solid var(--border); border-radius: 0; box-shadow: none; }
  }
</style>
