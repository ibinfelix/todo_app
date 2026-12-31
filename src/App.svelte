<script lang="ts">
  import { t, type MessageKey } from './i18n';
  import { ready, session, items, startReminderLoop } from './stores/app';
  import { route, href, type Route } from './stores/router';
  import Login from './ui/views/Login.svelte';
  import Inbox from './ui/views/Inbox.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Calendar from './ui/views/Calendar.svelte';
  import ListView from './ui/views/ListView.svelte';
  import Board from './ui/views/Board.svelte';
  import Matrix from './ui/views/Matrix.svelte';
  import Lists from './ui/views/Lists.svelte';
  import ViewsNav from './ui/components/ViewsNav.svelte';
  import Toasts from './ui/components/Toasts.svelte';
  import QuickAdd from './ui/components/QuickAdd.svelte';
  import DetailPanel from './ui/components/DetailPanel.svelte';
  import SyncIndicator from './ui/components/SyncIndicator.svelte';
  import Icon, { type IconName } from './ui/components/Icon.svelte';

  type NavEntry = { r: Route; icon: IconName; key: MessageKey };
  // UI-6: mobile tabs. UI-7: desktop sidebar adds layouts, views and settings.
  const TABS: NavEntry[] = [
    { r: 'inbox', icon: 'inbox', key: 'nav.inbox' },
    { r: 'matrix', icon: 'matrix', key: 'nav.matrix' },
    { r: 'calendar', icon: 'calendar', key: 'nav.calendar' },
    { r: 'lists', icon: 'lists', key: 'nav.lists' },
  ];
  const SIDEBAR: NavEntry[] = [
    { r: 'inbox', icon: 'inbox', key: 'nav.inbox' },
    { r: 'list', icon: 'lists', key: 'nav.list' },
    { r: 'board', icon: 'board', key: 'nav.board' },
    { r: 'matrix', icon: 'matrix', key: 'nav.matrix' },
    { r: 'calendar', icon: 'calendar', key: 'nav.calendar' },
  ];
  const FOOT: NavEntry[] = [
    { r: 'lists', icon: 'lists', key: 'cat.manage' },
    { r: 'settings', icon: 'settings', key: 'nav.settings' },
  ];

  let selectedId = $state<string | null>(null);
  const selected = $derived(selectedId ? $items.find((i) => i.id === selectedId) ?? null : null);
  const open = (id: string) => (selectedId = id);
  $effect(() => {
    if ($session) startReminderLoop((title) => $t('sch.reminderFired', { title }));
  });
</script>

{#if !$ready}
  <p class="muted boot">{$t('common.loading')}</p>
{:else if !$session}
  <Login />
{:else}
  <div class={["shell", { "has-detail": !!selected }]}>
    <nav class="sidebar" aria-label="Main">
      <div class="brand">{$t('app.name')}</div>
      {#each SIDEBAR as n (n.r)}
        <a href={href(n.r)} class={{ active: $route === n.r }} aria-current={$route === n.r ? 'page' : undefined}>
          <span class="icon"><Icon name={n.icon} /></span>{$t(n.key)}
        </a>
      {/each}
      <ViewsNav />
      <div class="foot">
        {#each FOOT as n (n.r)}
          <a href={href(n.r)} class={{ active: $route === n.r }} aria-current={$route === n.r ? 'page' : undefined}>
            <span class="icon"><Icon name={n.icon} /></span>{$t(n.key)}
          </a>
        {/each}
        <div class="sync-slot"><SyncIndicator /></div>
      </div>
    </nav>

    <main class={['main', { wide: $route === 'board' || $route === 'matrix' || $route === 'calendar' }]}>
      <div class="mobile-sync"><SyncIndicator /></div>
      {#if $route === 'inbox'}
        <Inbox onopen={open} />
      {:else if $route === 'list'}
        <ListView onopen={open} />
      {:else if $route === 'board'}
        <Board onopen={open} />
      {:else if $route === 'matrix'}
        <Matrix onopen={open} />
      {:else if $route === 'lists'}
        <Lists />
      {:else if $route === 'settings'}
        <Settings />
      {:else}
        <Calendar onopen={open} />
      {/if}
    </main>

    {#if selected}
      <div class="detail"><DetailPanel item={selected} onclose={() => (selectedId = null)} /></div>
    {/if}

    <nav class="tabbar" aria-label="Main">
      {#each TABS as n (n.r)}
        <a href={href(n.r)} class={{ active: $route === n.r }} aria-current={$route === n.r ? 'page' : undefined}>
          <span class="icon"><Icon name={n.icon} /></span><span class="lbl">{$t(n.key)}</span>
        </a>
      {/each}
    </nav>
    <QuickAdd />
  </div>
  <Toasts />
{/if}

<style>
  .boot { padding: 24px; }
  .shell { min-height: 100vh; }
  .main { padding: calc(var(--space) * 2); padding-bottom: 160px; max-width: 760px; margin: 0 auto; min-width: 0; }
  .main.wide { max-width: none; }
  .sidebar { display: none; }
  .mobile-sync { display: flex; justify-content: flex-end; min-height: 0; }
  .icon { width: 20px; display: inline-flex; justify-content: center; color: var(--text-3); }
  .active .icon { color: var(--text); }

  /* Mobile: bottom tab bar (UI-6), detail as a bottom sheet */
  .tabbar {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
    display: grid; grid-template-columns: repeat(4, 1fr);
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
    .sidebar { overflow-y: auto; }
    .foot { margin-top: auto; display: flex; flex-direction: column; gap: 2px; padding-top: var(--space); }
    .sync-slot { padding: var(--space); }
    .main { width: 100%; padding-bottom: 96px; }
    .detail { position: sticky; top: 0; height: 100vh; border-top: 0; border-left: 1px solid var(--border); border-radius: 0; box-shadow: none; }
  }
</style>
