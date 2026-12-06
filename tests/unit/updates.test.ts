/**
 * Unit tests of "Reload" on a new version (PLAN 4.16, `updates.ts`, M10e gate): it saves first,
 * then lets the new version take over, and reloads the page itself when the takeover has not done
 * so in time; when saving is slow it leaves the page alone and says so.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UPDATE_RELOAD_FALLBACK_MS, UPDATE_SAVE_WAIT_MS } from '../../src/lib/config.ts';

vi.mock('virtual:pwa-register', () => ({ registerSW: () => () => Promise.resolve() }));

const { reloadForUpdate } = await import('../../src/lib/updates.ts');

describe('reloadForUpdate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves, then activates, then reloads if the takeover did not', async () => {
    const order: string[] = [];
    const reload = vi.fn(() => order.push('reload'));
    await reloadForUpdate({
      save: () => {
        order.push('save');
        return Promise.resolve();
      },
      activate: () => {
        order.push('activate');
        return Promise.resolve();
      },
      db: null,
      onSaveSlow: () => order.push('slow'),
      reload,
    });
    expect(order).toEqual(['save', 'activate']);
    vi.advanceTimersByTime(UPDATE_RELOAD_FALLBACK_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(order).toEqual(['save', 'activate', 'reload']);
  });

  it('reloads even when activating fails', async () => {
    const reload = vi.fn();
    await reloadForUpdate({
      save: () => Promise.resolve(),
      activate: () => Promise.reject(new Error('no worker')),
      db: null,
      onSaveSlow: () => undefined,
      reload,
    });
    vi.advanceTimersByTime(UPDATE_RELOAD_FALLBACK_MS);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('when saving is slow: no activation, no reload, the notice', async () => {
    const activate = vi.fn(() => Promise.resolve());
    const reload = vi.fn();
    const onSaveSlow = vi.fn();
    const done = reloadForUpdate({
      save: () => new Promise<void>(() => undefined),
      activate,
      db: null,
      onSaveSlow,
      reload,
    });
    await vi.advanceTimersByTimeAsync(UPDATE_SAVE_WAIT_MS);
    await done;
    vi.advanceTimersByTime(UPDATE_RELOAD_FALLBACK_MS * 2);
    expect(onSaveSlow).toHaveBeenCalledOnce();
    expect(activate).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});
