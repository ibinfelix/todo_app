import { get } from 'svelte/store';
import { quickView, categoryView, type Filter, type QuickViewId } from '../domain/filter';
import { filter } from '../stores/app';
import { route, navigate } from '../stores/router';

/** Opens a filter in the current layout if it is a filterable one, else in List (FLT-1, FLT-3). */
export function openFilter(f: Filter, label: string) {
  filter.set({ f, label });
  const r = get(route);
  if (r !== 'list' && r !== 'board' && r !== 'matrix') navigate('list');
}
export const openQuickView = (id: QuickViewId, label: string) => openFilter(quickView(id), label);
export const openCategory = (id: string, label: string) => openFilter(categoryView(id), label);
