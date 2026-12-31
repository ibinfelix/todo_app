<script lang="ts">
  import type { Item } from '../../domain/item';
  import {
    schedule, unschedule, setRecurrence, presetRule, presetOf, customRule, setReminders,
    REMINDER_OPTIONS, type Preset, type CustomRule, type Weekday,
  } from '../../domain/schedule';
  import { t } from '../../i18n';
  import { askNotificationPermission } from '../../stores/app';

  // SCH-1 date/time, SCH-2 repeat, SCH-3 reminders.
  let { item, onchange }: { item: Item; onchange: (next: Item) => void } = $props();

  const PRESETS: Preset[] = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
  const DAYS: Weekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const s = $derived(item.schedule);
  const preset = $derived(presetOf(item.rrule));
  let customOpen = $state(false);
  const showCustom = $derived(customOpen || preset === 'custom');

  // Custom rule editor state, parsed from the current rule when possible.
  function parseCustom(rule: string | null): CustomRule {
    const get = (k: string) => (rule ? new RegExp(`${k}=([^;]+)`).exec(rule)?.[1] : undefined);
    const until = get('UNTIL');
    const count = get('COUNT');
    return {
      freq: (get('FREQ') as CustomRule['freq']) ?? 'WEEKLY',
      interval: Number(get('INTERVAL') ?? 1),
      byday: (get('BYDAY')?.split(',') as Weekday[] | undefined) ?? [],
      end: until
        ? { kind: 'until', date: `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6, 8)}` }
        : count ? { kind: 'count', count: Number(count) } : { kind: 'never' },
    };
  }
  const custom = $derived(parseCustom(item.rrule));

  function setDate(date: string) {
    if (!date) onchange(unschedule(item));
    else onchange(schedule(item, { date, start: s?.start ?? null, end: s?.end ?? null }));
  }
  function setStart(start: string) {
    if (!s) return;
    onchange(schedule(item, { date: s.date, start: start || null, end: null }));
  }
  function setEnd(end: string) {
    if (!s?.start || !end || end <= s.start) return;
    onchange({ ...item, schedule: { ...s, end } });
  }
  function setRepeat(v: string) {
    if (v === 'custom') {
      customOpen = true;
      onchange(setRecurrence(item, customRule(custom)));
      return;
    }
    customOpen = false;
    onchange(setRecurrence(item, v ? presetRule(v as Preset) : null));
  }
  function updateCustom(patch: Partial<CustomRule>) {
    onchange(setRecurrence(item, customRule({ ...custom, ...patch })));
  }
  function toggleDay(d: Weekday) {
    const cur = custom.byday ?? [];
    updateCustom({ byday: cur.includes(d) ? cur.filter((x) => x !== d) : DAYS.filter((x) => x === d || cur.includes(x)) });
  }
  function toggleReminder(m: number) {
    const cur = item.reminders;
    const next = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m];
    if (next.length > 3) return;
    if (next.length > cur.length) void askNotificationPermission();
    onchange(setReminders(item, next));
  }
</script>

<section class="sched" data-testid="schedule-editor">
  <span class="muted">{$t('sch.title')}</span>
  <div class="row">
    <label><span class="sr-only">{$t('sch.date')}</span>
      <input class="input" type="date" value={s?.date ?? ''} onchange={(e) => setDate(e.currentTarget.value)} aria-label={$t('sch.date')} />
    </label>
    {#if s}
      <label><span class="sr-only">{$t('sch.start')}</span>
        <input class="input" type="time" step="300" value={s.start ?? ''} onchange={(e) => setStart(e.currentTarget.value)} aria-label={$t('sch.start')} />
      </label>
      {#if s.start}
        <label><span class="sr-only">{$t('sch.end')}</span>
          <input class="input" type="time" step="300" value={s.end ?? ''} onchange={(e) => setEnd(e.currentTarget.value)} aria-label={$t('sch.end')} />
        </label>
      {/if}
      <button class="btn btn-ghost" onclick={() => onchange(unschedule(item))}>{$t('sch.clear')}</button>
    {/if}
  </div>

  {#if s}
    <label class="field">
      <span class="muted">{$t('sch.repeat')}</span>
      <select class="input" value={showCustom ? 'custom' : (preset ?? '')} onchange={(e) => setRepeat(e.currentTarget.value)} aria-label={$t('sch.repeat')}>
        <option value="">{$t('sch.repeat.none')}</option>
        {#each PRESETS as p (p)}<option value={p}>{$t(`sch.repeat.${p}`)}</option>{/each}
        <option value="custom">{$t('sch.repeat.custom')}</option>
      </select>
    </label>

    {#if showCustom && item.rrule}
      <div class="custom" data-testid="custom-rule">
        <div class="row">
          <span>{$t('sch.every')}</span>
          <input class="input num" type="number" min="1" max="99" value={custom.interval} aria-label={$t('sch.every')}
            onchange={(e) => updateCustom({ interval: Math.max(1, Number(e.currentTarget.value) || 1) })} />
          <select class="input" value={custom.freq} aria-label={$t('sch.repeat')} onchange={(e) => updateCustom({ freq: e.currentTarget.value as CustomRule['freq'], byday: [] })}>
            {#each ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const as f (f)}<option value={f}>{$t(`sch.freq.${f}`)}</option>{/each}
          </select>
        </div>
        {#if custom.freq === 'WEEKLY'}
          <div class="row days" role="group" aria-label={$t('sch.on')}>
            {#each DAYS as d (d)}
              <button type="button" class={['day', { on: custom.byday?.includes(d) }]} aria-pressed={custom.byday?.includes(d) ?? false} onclick={() => toggleDay(d)}>{$t(`day.${d}`)}</button>
            {/each}
          </div>
        {/if}
        <div class="row">
          <span>{$t('sch.ends')}</span>
          <select class="input" value={custom.end.kind} aria-label={$t('sch.ends')}
            onchange={(e) => {
              const k = e.currentTarget.value;
              updateCustom({ end: k === 'until' ? { kind: 'until', date: s.date } : k === 'count' ? { kind: 'count', count: 10 } : { kind: 'never' } });
            }}>
            <option value="never">{$t('sch.ends.never')}</option>
            <option value="until">{$t('sch.ends.until')}</option>
            <option value="count">{$t('sch.ends.count')}</option>
          </select>
          {#if custom.end.kind === 'until'}
            <input class="input" type="date" value={custom.end.date} aria-label={$t('sch.ends.until')} onchange={(e) => e.currentTarget.value && updateCustom({ end: { kind: 'until', date: e.currentTarget.value } })} />
          {:else if custom.end.kind === 'count'}
            <input class="input num" type="number" min="1" max="999" value={custom.end.count} aria-label={$t('sch.times')} onchange={(e) => updateCustom({ end: { kind: 'count', count: Math.max(1, Number(e.currentTarget.value) || 1) } })} />
            <span>{$t('sch.times')}</span>
          {/if}
        </div>
      </div>
    {/if}

    <div class="field">
      <span class="muted">{$t('sch.reminders')} · {$t('sch.reminderMax')}</span>
      <div class="row chips" role="group" aria-label={$t('sch.reminders')}>
        {#each REMINDER_OPTIONS as m (m)}
          <button type="button" class={['chip', { on: item.reminders.includes(m) }]} aria-pressed={item.reminders.includes(m)}
            disabled={!item.reminders.includes(m) && item.reminders.length >= 3} onclick={() => toggleReminder(m)}>{$t(`sch.reminder.${m}`)}</button>
        {/each}
      </div>
    </div>
  {/if}
</section>

<style>
  .sched, .custom, .field { display: flex; flex-direction: column; gap: var(--space); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space); }
  .row .input { width: auto; }
  .num { width: 72px !important; }
  .custom { padding-left: var(--space); border-left: 1px solid var(--border); }
  .day, .chip { min-height: 32px; padding: 0 10px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); font-size: var(--fs-s); }
  .day.on, .chip.on { border-color: var(--text-2); color: var(--text); font-weight: 600; }
  .chip:disabled { opacity: 0.4; }
</style>
