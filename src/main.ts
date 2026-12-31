import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { createServices } from './app/services';
import { initApp } from './stores/app';

const target = document.getElementById('app')!;
mount(App, { target });
void createServices().then(initApp);
