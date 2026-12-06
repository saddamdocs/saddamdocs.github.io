/**
 * Entry point of the page: applies the default appearance, starts listening for the install prompt,
 * mounts the Svelte app and removes the start-up splash (PLAN 5.10, "Start-up"; PLAN 4.16).
 *
 * Talks to: `settings/apply.ts` for the colours and fonts and `App.svelte` for everything else.
 */

import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { watchInstall } from './lib/app/install.svelte.ts';
import { applyAppearance } from './lib/settings/apply.ts';
import { DEFAULT_SETTINGS } from './lib/settings/schema.ts';

// The default appearance paints the first screen at once. The saved settings live in IndexedDB,
// which is asynchronous; start-up applies them before the shell shows (app/boot.ts), and the
// splash in index.html covers the moment in between (PLAN 5.10, "Start-up").
applyAppearance(DEFAULT_SETTINGS, document.documentElement);

// PLAN 4.16: the install prompt can fire before the app mounts; Settings → About offers it later.
watchInstall();

const target = document.getElementById('app');
if (target === null) throw new Error('index.html has no #app element');

mount(App, { target });
document.getElementById('splash')?.remove();
