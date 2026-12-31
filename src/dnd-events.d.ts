import type { DndEvent, Item } from 'svelte-dnd-action';

// svelte-dnd-action dispatches these custom DOM events on its zones.
declare module 'svelte/elements' {
  interface HTMLAttributes<T> {
    onconsider?: (e: CustomEvent<DndEvent<Item>> & { currentTarget: EventTarget & T }) => void;
    onfinalize?: (e: CustomEvent<DndEvent<Item>> & { currentTarget: EventTarget & T }) => void;
  }
}
export {};
