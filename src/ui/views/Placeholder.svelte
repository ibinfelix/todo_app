<script lang="ts">
  import { t, type MessageKey } from '../../i18n';
  let { title }: { title: MessageKey } = $props();
</script>

<section>
  <h1>{$t(title)}</h1>
  <p class="muted">{$t('placeholder.soon')}</p>
</section>
