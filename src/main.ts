import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { createServices } from './app/services';
import { initApp } from './stores/app';

const target = document.getElementById('app')!;
mount(App, { target });
void createServices().then(initApp);

// CAP-5: offline app shell (production builds only; dev server stays uncached).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
