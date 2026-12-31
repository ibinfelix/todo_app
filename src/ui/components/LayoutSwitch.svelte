<script lang="ts">
  import { t, type MessageKey } from '../../i18n';
  import { route, href, type Route } from '../../stores/router';
  // UI-7: one filter, several layouts (FLT-3).
  const LAYOUTS: { r: Route; key: MessageKey }[] = [
    { r: 'list', key: 'nav.list' }, { r: 'board', key: 'nav.board' }, { r: 'matrix', key: 'nav.matrix' }, { r: 'calendar', key: 'nav.calendar' },
  ];
</script>

<nav class="switch" aria-label="Layout">
  {#each LAYOUTS as l (l.r)}
    <a href={href(l.r)} class={{ active: $route === l.r }} aria-current={$route === l.r ? 'page' : undefined}>{$t(l.key)}</a>
  {/each}
</nav>

<style>
  .switch { display: inline-flex; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; align-self: flex-start; }
  a { display: inline-flex; align-items: center; padding: 0 12px; min-height: var(--tap); color: var(--text-2); text-decoration: none; font-size: var(--fs-s); border-right: 1px solid var(--border); }
  a:last-child { border-right: 0; }
  a.active { background: var(--surface-2); color: var(--text); font-weight: 600; }
</style>
