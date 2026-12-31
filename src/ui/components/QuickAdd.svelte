<script lang="ts">
  import { t } from '../../i18n';
  import { capture } from '../../stores/app';

  // CAP-1: floating "+" (mobile) / "N" key (desktop); Enter saves and keeps the input open.
  let open = $state(false);
  let text = $state('');
  let input: HTMLInputElement | undefined = $state();

  export function show() {
    open = true;
    queueMicrotask(() => input?.focus());
  }
  function hide() {
    open = false;
    text = '';
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    text = '';
    await capture(title);
    input?.focus();
  }
  function onWindowKey(e: KeyboardEvent) {
    const tgt = e.target as HTMLElement;
    const typing = tgt.closest('input, textarea, select, [contenteditable="true"]');
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'n' || e.key === 'N')) {
      e.preventDefault();
      show();
    }
  }
</script>

<svelte:window onkeydown={onWindowKey} />

{#if open}
  <form class="quick" onsubmit={submit} data-testid="quick-add">
    <input
      bind:this={input}
      bind:value={text}
      class="input"
      placeholder={$t('capture.placeholder')}
      aria-label={$t('capture.placeholder')}
      maxlength="500"
      onkeydown={(e) => e.key === 'Escape' && hide()}
    />
    <button type="button" class="btn btn-ghost" onclick={hide} aria-label={$t('capture.close')}>✕</button>
  </form>
{:else}
  <button class="fab" onclick={show} aria-label={$t('capture.open')} data-testid="fab">+</button>
{/if}

<style>
  .quick {
    position: fixed; left: 50%; transform: translateX(-50%);
    bottom: calc(72px + env(safe-area-inset-bottom)); width: min(560px, calc(100% - 24px));
    display: flex; gap: var(--space); padding: var(--space);
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow);
    z-index: 20;
  }
  .fab {
    position: fixed; right: 16px; bottom: calc(72px + env(safe-area-inset-bottom));
    width: 52px; height: 52px; border-radius: 50%;
    border: 1px solid var(--border); background: var(--surface); box-shadow: var(--shadow);
    font-size: var(--fs-l); line-height: 1; color: var(--text); z-index: 20;
  }
  @media (min-width: 900px) {
    .quick, .fab { bottom: 24px; }
  }
</style>
