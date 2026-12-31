<script lang="ts">
  import type { Item } from '../../domain/item';
  import { addDays, addMonths, monthGrid, weekDays, minutesOf, hhmmOf } from '../../domain/calendar';
  import { occurrencesBetween, schedule } from '../../domain/schedule';
  import { todayIso } from '../../domain/filter';
  import { t, locale, formatDate } from '../../i18n';
  import { filteredItems, saveItem } from '../../stores/app';
  import { draggable, resizable, type DropTarget } from '../calendarDrag';
  import CalEvent from '../components/CalEvent.svelte';
  import FilterBar from '../components/FilterBar.svelte';
  import LayoutSwitch from '../components/LayoutSwitch.svelte';

  // SCH-4 week, SCH-5 month, SCH-6 mobile agenda; FLT-3 the active filter applies here too.
  let { onopen }: { onopen: (id: string) => void } = $props();

  let mode = $state<'week' | 'month'>('week');
  let anchor = $state(todayIso());
  let narrow = $state(false);
  const today = todayIso();
  const weekStart = 1;

  const PX_PER_30 = 24;
  const MIN_PER_PX = 30 / PX_PER_30;

  const days = $derived(weekDays(anchor, weekStart));
  const grid = $derived(monthGrid(anchor, weekStart));
  const agendaDays = $derived(Array.from({ length: 14 }, (_, i) => addDays(anchor, i)));
  const range = $derived<[string, string]>(
    narrow && mode === 'week' ? [agendaDays[0]!, agendaDays[13]!] : mode === 'week' ? [days[0]!, days[6]!] : [grid[0]!, grid[41]!],
  );

  interface Occ { item: Item; date: string; virtual: boolean }
  const occs = $derived.by(() => {
    const out: Occ[] = [];
    for (const item of $filteredItems) {
      if (!item.schedule || item.stage === 'archived') continue;
      for (const date of occurrencesBetween(item, range[0], range[1])) out.push({ item, date, virtual: date !== item.schedule.date });
    }
    return out.sort((a, b) => (a.item.schedule!.start ?? '').localeCompare(b.item.schedule!.start ?? ''));
  });
  const onDay = (d: string) => occs.filter((o) => o.date === d);
  const timedOn = (d: string) => layout(onDay(d).filter((o) => o.item.schedule!.start));
  const allDayOn = (d: string) => onDay(d).filter((o) => !o.item.schedule!.start);
  const tray = $derived($filteredItems.filter((i) => !i.schedule && (i.stage === 'task' || i.stage === 'curated' || i.stage === 'idea')));

  /** Side-by-side lanes for overlapping timed events. */
  function layout(list: Occ[]) {
    const placed: { o: Occ; lane: number; lanes: number; top: number; height: number }[] = [];
    let group: typeof placed = [];
    let groupEnd = -1;
    const flush = () => {
      const n = Math.max(1, ...group.map((g) => g.lane + 1));
      group.forEach((g) => (g.lanes = n));
      group = [];
    };
    for (const o of list) {
      const s = minutesOf(o.item.schedule!.start!);
      const e = Math.max(s + 15, minutesOf(o.item.schedule!.end ?? o.item.schedule!.start!));
      if (s >= groupEnd) { flush(); groupEnd = -1; }
      const used = new Set(group.filter((g) => g.top + g.height > s / MIN_PER_PX).map((g) => g.lane));
      let lane = 0;
      while (used.has(lane)) lane++;
      const p = { o, lane, lanes: 1, top: s / MIN_PER_PX, height: Math.max(18, (e - s) / MIN_PER_PX) };
      group.push(p);
      placed.push(p);
      groupEnd = Math.max(groupEnd, e);
    }
    flush();
    return placed;
  }

  function onDrop(item: Item, target: DropTarget) {
    const s = item.schedule;
    if (target.minutes !== null) {
      const dur = s?.start && s.end ? minutesOf(s.end) - minutesOf(s.start) : 30;
      const start = hhmmOf(target.minutes);
      void saveItem(schedule(item, { date: target.date, start, end: hhmmOf(Math.min(target.minutes + dur, 23 * 60 + 59)) }));
    } else {
      // SCH-5: dropping on a day keeps any existing time
      void saveItem(schedule(item, { date: target.date, start: s?.start ?? null, end: s?.end ?? null }));
    }
  }
  function onResize(item: Item, end: number) {
    if (!item.schedule) return;
    void saveItem({ ...item, schedule: { ...item.schedule, end: hhmmOf(end) } });
  }
  // PRI-5 on the calendar: ←/→ ±1 day, ↑/↓ ±30 min.
  function onKey(e: KeyboardEvent, item: Item) {
    const s = item.schedule;
    if (!s) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      void saveItem({ ...item, schedule: { ...s, date: addDays(s.date, step) } });
      return;
    }
    const mins = { ArrowUp: -30, ArrowDown: 30 }[e.key];
    if (mins && s.start) {
      e.preventDefault();
      const start = Math.max(0, Math.min(23 * 60, minutesOf(s.start) + mins));
      const dur = s.end ? minutesOf(s.end) - minutesOf(s.start) : 30;
      void saveItem({ ...item, schedule: { ...s, start: hhmmOf(start), end: hhmmOf(Math.min(start + dur, 23 * 60 + 59)) } });
    }
  }

  function move(dir: -1 | 1) {
    anchor = mode === 'month' ? addMonths(anchor, dir) : addDays(anchor, dir * (narrow ? 14 : 7));
  }
  const d = (iso: string) => new Date(`${iso}T12:00:00`);
  const title = $derived(
    mode === 'month'
      ? formatDate(d(anchor), $locale, { month: 'long', year: 'numeric' })
      : `${formatDate(d(range[0]), $locale, { day: 'numeric', month: 'short' })} – ${formatDate(d(range[1]), $locale, { day: 'numeric', month: 'short', year: 'numeric' })}`,
  );
  const dayLabel = (iso: string) => formatDate(d(iso), $locale, { weekday: 'short', day: 'numeric' });
  const HOURS = Array.from({ length: 24 }, (_, h) => h);

  let scroller: HTMLDivElement | undefined = $state();
  $effect(() => {
    if (scroller && mode === 'week' && !narrow) scroller.scrollTop = 6 * 2 * PX_PER_30; // 06:00 visible first
  });
  let pickingDay = $state<string | null>(null);</script>

<svelte:window bind:innerWidth={() => 0, (w) => (narrow = w < 600)} />

<section class="view">
  <h1>{$t('calendar.title')}</h1>
  <LayoutSwitch />
  <FilterBar />

  <div class="toolbar">
    <div class="nav">
      <button class="btn" onclick={() => move(-1)} aria-label={$t('cal.prev')}>‹</button>
      <button class="btn" onclick={() => (anchor = todayIso())}>{$t('cal.today')}</button>
      <button class="btn" onclick={() => move(1)} aria-label={$t('cal.next')}>›</button>
      <h2 data-testid="cal-title">{title}</h2>
    </div>
    <div class="nav">
      <input class="input pick" type="date" value={anchor} aria-label={$t('cal.pickDate')} onchange={(e) => e.currentTarget.value && (anchor = e.currentTarget.value)} />
      <div class="seg" role="group">
        <button class={{ on: mode === 'week' }} aria-pressed={mode === 'week'} onclick={() => (mode = 'week')}>{$t('cal.week')}</button>
        <button class={{ on: mode === 'month' }} aria-pressed={mode === 'month'} onclick={() => (mode = 'month')}>{$t('cal.month')}</button>
      </div>
    </div>
  </div>
  <p class="muted">{$t('cal.dragHint')}</p>

  <div class="layout">
    <div class="main">
      {#if mode === 'week' && narrow}
        <!-- SCH-6: agenda list on phones -->
        <ol class="agenda" data-testid="agenda">
          {#each agendaDays as day (day)}
            <li class={['aday', { today: day === today }]} data-drop-date={day}>
              <h3><button class="dhead" onclick={() => (pickingDay = pickingDay === day ? null : day)} aria-expanded={pickingDay === day}>{dayLabel(day)}</button></h3>
              {#if pickingDay === day}
                <input class="input" type="date" value={day} aria-label={$t('cal.pickDate')}
                  onchange={(e) => { if (e.currentTarget.value) { anchor = e.currentTarget.value; pickingDay = null; } }} />
              {/if}
              {#each onDay(day) as o (o.item.id + o.date)}
                <div class="aev"><CalEvent item={o.item} virtual={o.virtual} {onopen} ondrop={onDrop} onkey={onKey} /></div>
              {:else}
                <p class="muted empty">{$t('cal.empty')}</p>
              {/each}
            </li>
          {/each}
        </ol>
      {:else if mode === 'week'}
        <div class="week" data-testid="week">
          <div class="whead">
            <div class="gutter"></div>
            {#each days as day (day)}<div class={['dh', { today: day === today }]}>{dayLabel(day)}</div>{/each}
          </div>
          <div class="wallday">
            <div class="gutter muted">{$t('cal.allDay')}</div>
            {#each days as day (day)}
              <div class="adcell" data-drop-date={day} data-testid="allday-{day}">
                {#each allDayOn(day) as o (o.item.id + o.date)}<div class="adev"><CalEvent item={o.item} virtual={o.virtual} {onopen} ondrop={onDrop} onkey={onKey} compact /></div>{/each}
              </div>
            {/each}
          </div>
          <!-- WCAG 2.1.1: a scrollable region must be reachable by keyboard (axe scrollable-region-focusable) -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="wbody" bind:this={scroller} tabindex="0" role="region" aria-label={$t('cal.week')}>
            <div class="hours">
              {#each HOURS as h (h)}<div class="hour muted" style:height="{PX_PER_30 * 2}px">{String(h).padStart(2, '0')}:00</div>{/each}
            </div>
            {#each days as day (day)}
              <div
                class={['col', { today: day === today }]}
                data-drop-date={day}
                data-minutes-per-px={MIN_PER_PX}
                data-day-start="0"
                data-testid="col-{day}"
                style:height="{PX_PER_30 * 48}px"
              >
                {#each timedOn(day) as p (p.o.item.id + p.o.date)}
                  <div
                    class="tev"
                    style:top="{p.top}px"
                    style:height="{p.height}px"
                    style:left="calc({(p.lane / p.lanes) * 100}% + 2px)"
                    style:width="calc({100 / p.lanes}% - 4px)"
                  >
                    <CalEvent item={p.o.item} virtual={p.o.virtual} {onopen} ondrop={onDrop} onkey={onKey} />
                    {#if !p.o.virtual}
                      <div
                        class="grip"
                        data-no-drag
                        role="separator"
                        aria-label={$t('cal.resize', { title: p.o.item.title })}
                        data-testid="resize"
                        {@attach resizable({ startMinutes: minutesOf(p.o.item.schedule!.start!), minutesPerPx: MIN_PER_PX, onresize: (end) => onResize(p.o.item, end) })}
                      ></div>
                    {/if}
                  </div>
                {/each}
              </div>
            {/each}
          </div>
        </div>
      {:else}
        <div class="month" data-testid="month">
          {#each grid.slice(0, 7) as day (day)}<div class="mh muted">{formatDate(d(day), $locale, { weekday: 'short' })}</div>{/each}
          {#each grid as day (day)}
            <div class={['mcell', { other: day.slice(0, 7) !== anchor.slice(0, 7), today: day === today }]} data-drop-date={day} data-testid="day-{day}">
              <span class="num">{Number(day.slice(8))}</span>
              {#each onDay(day).slice(0, 3) as o (o.item.id + o.date)}<div class="mev"><CalEvent item={o.item} virtual={o.virtual} {onopen} ondrop={onDrop} onkey={onKey} compact /></div>{/each}
              {#if onDay(day).length > 3}
                <button class="more muted" onclick={() => { anchor = day; mode = 'week'; }}>{$t('cal.more', { n: onDay(day).length - 3 })}</button>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <aside class="tray" aria-label={$t('cal.unscheduled')}>
      <h2>{$t('cal.unscheduled')} <span class="muted">{tray.length}</span></h2>
      <ul data-testid="cal-tray">
        {#each tray as item (item.id)}
          <li>
            <button class="tcard" data-testid="tray-item" onclick={() => onopen(item.id)} {@attach draggable({ label: item.title, ondrop: (tg) => onDrop(item, tg) })}>{item.title}</button>
          </li>
        {/each}
      </ul>
    </aside>
  </div>
</section>

<style>
  .view { display: flex; flex-direction: column; gap: calc(var(--space) * 1.5); }
  .toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space); }
  .nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space); }
  .nav h2 { margin-left: var(--space); text-transform: capitalize; }
  .pick { width: auto; }
  .seg { display: inline-flex; border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
  .seg button { min-height: var(--tap); padding: 0 12px; border: 0; background: var(--surface); color: var(--text-2); }
  .seg button.on { background: var(--surface-2); color: var(--text); font-weight: 600; }
  .layout { display: grid; grid-template-columns: 1fr; gap: calc(var(--space) * 2); }
  @media (min-width: 1100px) { .layout { grid-template-columns: 1fr 220px; } }
  .main { min-width: 0; }

  .week { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); overflow: hidden; }
  .whead, .wallday { display: grid; grid-template-columns: 52px repeat(7, 1fr); border-bottom: 1px solid var(--border); }
  .dh { padding: 6px; font-size: var(--fs-s); color: var(--text-2); text-align: center; text-transform: capitalize; }
  .dh.today { color: var(--text); font-weight: 600; }
  .gutter { font-size: var(--fs-s); padding: 4px; }
  .adcell { min-height: 32px; padding: 2px; border-left: 1px solid var(--border); display: flex; flex-direction: column; gap: 2px; }
  .adev { height: 24px; }
  .wbody { display: grid; grid-template-columns: 52px repeat(7, 1fr); max-height: 62vh; overflow-y: auto; position: relative; }
  .hour { font-size: var(--fs-s); padding: 0 4px; border-top: 1px solid var(--border); box-sizing: border-box; }
  .col {
    position: relative; border-left: 1px solid var(--border);
    background-image: repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px 48px);
  }
  .col.today { background-color: var(--surface-2); }
  .tev { position: absolute; }
  .grip { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; cursor: ns-resize; }

  .month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); overflow: hidden; }
  .mh { padding: 6px; text-align: center; font-size: var(--fs-s); text-transform: capitalize; border-bottom: 1px solid var(--border); }
  .mcell { min-height: 96px; padding: 4px; display: flex; flex-direction: column; gap: 2px; border-top: 1px solid var(--border); border-left: 1px solid var(--border); min-width: 0; }
  .mcell:nth-child(7n + 8) { border-left: 0; }
  .mcell.other .num { color: var(--text-3); }
  .mcell.today .num { font-weight: 600; text-decoration: underline; }
  .num { font-size: var(--fs-s); }
  .mev { height: 22px; }
  .more { border: 0; background: transparent; text-align: left; padding: 0 4px; min-height: 20px; }

  .agenda { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .aday { padding: var(--space) 0; border-bottom: 1px solid var(--border); display: flex; flex-direction: column; gap: 4px; min-height: 48px; }
  .dhead { border: 0; background: transparent; padding: 0 var(--space) 0 0; min-height: var(--tap); min-width: var(--tap); text-align: left; font: inherit; color: inherit; text-transform: capitalize; }
  .aday h3 { font-size: var(--fs-s); color: var(--text-2); text-transform: capitalize; }
  .aday.today h3 { color: var(--text); }
  .aev { height: var(--tap); }
  .empty { margin: 0; }

  .tray h2 { margin-bottom: var(--space); }
  .tray ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .tcard { width: 100%; min-height: var(--tap); padding: 4px 8px; text-align: left; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); cursor: grab; font-size: var(--fs-s); }
</style>
