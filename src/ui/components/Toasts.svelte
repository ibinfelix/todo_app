<script lang="ts">
  import { t } from '../../i18n';
  import { toasts, dismissToast } from '../../stores/app';
</script>

<div class="toasts" aria-live="polite">
  {#each $toasts as toast (toast.id)}
    <div class="toast" role="status">
      <span>{toast.message}</span>
      {#if toast.undo}
        <button class="btn btn-ghost" onclick={async () => { dismissToast(toast.id); await toast.undo?.(); }}>{$t('common.undo')}</button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .toasts { position: fixed; left: 50%; transform: translateX(-50%); top: 12px; z-index: 50; display: flex; flex-direction: column; gap: 8px; }
  .toast {
    display: flex; align-items: center; gap: 12px; padding: 4px 4px 4px 16px;
    background: var(--text); color: var(--bg); border-radius: var(--radius); box-shadow: var(--shadow); font-size: var(--fs-m);
  }
  .toast .btn { color: var(--bg); min-height: 36px; }
</style>
