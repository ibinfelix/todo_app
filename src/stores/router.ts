import { readable } from 'svelte/store';

export const ROUTES = ['inbox', 'list', 'board', 'matrix', 'calendar', 'lists', 'settings'] as const;
export type Route = (typeof ROUTES)[number];

function parse(): Route {
  const h = (globalThis.location?.hash ?? '').replace(/^#\/?/, '').split('/')[0];
  return (ROUTES as readonly string[]).includes(h ?? '') ? (h as Route) : 'inbox';
}

/** Hash routing works under any GitHub Pages sub-path (NFR-9). */
export const route = readable<Route>(parse(), (set) => {
  const h = () => set(parse());
  globalThis.addEventListener?.('hashchange', h);
  return () => globalThis.removeEventListener?.('hashchange', h);
});

export const href = (r: Route) => `#/${r}`;

export function navigate(r: Route) {
  if (globalThis.location) location.hash = href(r);
}
