import type { Attachment } from 'svelte/attachments';

/**
 * Pointer-based drag for the calendar (SCH-4/5/6, NFR-2).
 * Mouse: starts after 4px of movement. Touch: long-press 250 ms, then drag.
 * Drop targets carry data-drop-date; week-grid columns also carry data-slot-minutes
 * (minutes per pixel) and data-day-start (minutes at the column top) to turn y into a time.
 */
export interface DropTarget {
  date: string;
  /** minutes since midnight when dropped on a time grid; null for all-day/month/agenda targets */
  minutes: number | null;
}

export function dropTargetAt(x: number, y: number): DropTarget | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-date]');
  if (!el) return null;
  const date = el.dataset.dropDate!;
  const perPx = el.dataset.minutesPerPx;
  if (!perPx) return { date, minutes: null };
  const rect = el.getBoundingClientRect();
  const raw = (y - rect.top) * Number(perPx) + Number(el.dataset.dayStart ?? 0);
  return { date, minutes: Math.max(0, Math.min(23 * 60 + 30, Math.floor(raw / 15) * 15)) };
}

export function draggable(opts: { label: string; ondrop: (t: DropTarget) => void; disabled?: boolean }): Attachment<HTMLElement> {
  return (node) => {
    if (opts.disabled) return;
    let startX = 0;
    let startY = 0;
    let pointerId: number | null = null;
    let active = false;
    let pressTimer: ReturnType<typeof setTimeout> | null = null;
    let ghost: HTMLDivElement | null = null;
    let suppressClick = false;

    const cleanup = () => {
      if (pressTimer) clearTimeout(pressTimer);
      pressTimer = null;
      ghost?.remove();
      ghost = null;
      active = false;
      pointerId = null;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', cleanup);
      document.body.classList.remove('cal-dragging');
      node.removeEventListener('touchmove', preventScroll);
    };
    const preventScroll = (e: TouchEvent) => {
      if (active) e.preventDefault();
    };
    const begin = () => {
      active = true;
      suppressClick = true;
      ghost = document.createElement('div');
      ghost.className = 'cal-ghost';
      ghost.textContent = opts.label;
      ghost.setAttribute('data-testid', 'cal-ghost');
      document.body.append(ghost);
      document.body.classList.add('cal-dragging');
      place(startX, startY);
    };
    const place = (x: number, y: number) => {
      if (ghost) ghost.style.transform = `translate(${x + 8}px, ${y + 8}px)`;
    };
    function onMove(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!active) {
        if (e.pointerType === 'touch') {
          if (dist > 8) cleanup(); // moved before long-press: it's a scroll
          return;
        }
        if (dist < 4) return;
        begin();
      }
      e.preventDefault();
      place(e.clientX, e.clientY);
    }
    function onUp(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      const wasActive = active;
      if (ghost) ghost.style.display = 'none';
      const target = wasActive ? dropTargetAt(e.clientX, e.clientY) : null;
      cleanup();
      if (target) opts.ondrop(target);
    }
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || pointerId !== null) return;
      if ((e.target as HTMLElement).closest('[data-no-drag]')) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      suppressClick = false;
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', cleanup);
      node.addEventListener('touchmove', preventScroll, { passive: false });
      if (e.pointerType === 'touch') pressTimer = setTimeout(begin, 250);
    };
    const onClick = (e: MouseEvent) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressClick = false;
      }
    };
    node.addEventListener('pointerdown', onDown);
    node.addEventListener('click', onClick, true);
    node.style.touchAction = 'pan-y';
    return () => {
      cleanup();
      node.removeEventListener('pointerdown', onDown);
      node.removeEventListener('click', onClick, true);
    };
  };
}

/** Vertical resize of a timed event (SCH-4): reports the new end in minutes, snapped to 15. */
export function resizable(opts: { startMinutes: number; minutesPerPx: number; onresize: (endMinutes: number) => void }): Attachment<HTMLElement> {
  return (node) => {
    const onDown = (e: PointerEvent) => {
      e.stopPropagation();
      e.preventDefault();
      const host = node.parentElement!;
      const top = host.getBoundingClientRect().top;
      const move = (ev: PointerEvent) => {
        const h = Math.max(12, ev.clientY - top);
        host.style.height = `${h}px`;
      };
      const up = (ev: PointerEvent) => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        const mins = (ev.clientY - top) * opts.minutesPerPx;
        const end = Math.min(23 * 60 + 59, Math.max(opts.startMinutes + 15, opts.startMinutes + Math.round(mins / 15) * 15));
        host.style.height = '';
        opts.onresize(end);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    };
    node.addEventListener('pointerdown', onDown);
    return () => node.removeEventListener('pointerdown', onDown);
  };
}
