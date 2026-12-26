import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  combineOffs,
  debounce,
  defer,
  onInterval,
  onTimeout,
  parallel,
  resolve,
  retry,
  sleep,
  throttle,
  withCache,
  withRetry,
  withTimeout,
} from '.';
import { TimeoutError } from '../error';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('async', () => {
  it('combineOffs appelle tous les désabonnements', () => {
    const a = vi.fn();
    const b = vi.fn();
    const off = combineOffs(a, b);
    expect(a).not.toHaveBeenCalled();
    off();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('debounce n’exécute que le dernier appel d’une rafale', () => {
    const fn = vi.fn();
    const run = debounce<number>(fn, 100);
    run(1);
    vi.advanceTimersByTime(99);
    run(2);
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn.mock.calls).toEqual([[2]]);
  });

  it('throttle exécute le premier appel tout de suite puis le dernier à la fin du délai', () => {
    const fn = vi.fn();
    const run = throttle<number>(fn, 100);
    run(1);
    expect(fn.mock.calls).toEqual([[1]]);
    run(2);
    run(3);
    vi.advanceTimersByTime(100);
    expect(fn.mock.calls).toEqual([[1], [3]]);
  });

  it('sleep et defer attendent le délai', async () => {
    const fn = vi.fn(() => 'ok');
    const slept = vi.fn();
    sleep(50).then(slept);
    const p = defer(fn, 100);
    await vi.advanceTimersByTimeAsync(50);
    expect(slept).toHaveBeenCalled();
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    expect(await p).toBe('ok');
  });

  it('onInterval répète jusqu’au désabonnement', () => {
    const fn = vi.fn();
    const off = onInterval(fn, 10);
    vi.advanceTimersByTime(30);
    off();
    vi.advanceTimersByTime(30);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('onTimeout s’exécute une fois, ou jamais si annulé', () => {
    const fn = vi.fn();
    const cancelled = vi.fn();
    onTimeout(fn, 10);
    onTimeout(cancelled, 10)();
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
  });

  it('parallel garde l’ordre et limite la concurrence', async () => {
    let running = 0;
    let maxRunning = 0;
    const task = (v: number, ms: number) => async () => {
      maxRunning = Math.max(maxRunning, ++running);
      await sleep(ms);
      running--;
      return v;
    };
    const p = parallel([task(1, 30), task(2, 10), task(3, 20), task(4, 5)], 2);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toEqual([1, 2, 3, 4]);
    expect(maxRunning).toBe(2);
  });

  it('parallel accepte une liste vide et des promesses, et rejette à la première erreur', async () => {
    expect(await parallel([])).toEqual([]);
    expect(await parallel([Promise.resolve('a'), async () => 'b'])).toEqual(['a', 'b']);
    await expect(parallel([async () => 1, () => Promise.reject(new Error('ko'))])).rejects.toThrow('ko');
  });

  it('resolve renvoie une promesse', async () => {
    expect(await resolve(5)).toBe(5);
    expect(await resolve()).toBeUndefined();
  });

  it('retry recommence après une erreur', async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error('1')).mockResolvedValue('ok');
    const p = retry(fn, 3, 100);
    await vi.advanceTimersByTimeAsync(99);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('withRetry transmet les arguments et lève la dernière erreur après épuisement', async () => {
    let i = 0;
    const fn = vi.fn(async (_id: string) => {
      throw new Error(`e${++i}`);
    });
    const p = withRetry(fn, 3, 10, undefined, 50)('a').catch((e: any) => e);
    await vi.advanceTimersByTimeAsync(59);
    expect(fn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect((await p).message).toBe('e3');
    expect(fn.mock.calls).toEqual([['a'], ['a'], ['a']]);
  });

  it('withRetry s’arrête si retryIf refuse', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('fatal'));
    await expect(withRetry(fn, 3, 10, () => false)()).rejects.toThrow('fatal');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('withTimeout rejette une promesse trop lente et laisse passer les autres', async () => {
    const slow = withTimeout(sleep(100), 50).catch((e) => e);
    await vi.advanceTimersByTimeAsync(50);
    expect(await slow).toBeInstanceOf(TimeoutError);
    expect(await withTimeout(Promise.resolve(1), 50)).toBe(1);
    await expect(withTimeout(Promise.reject(new Error('ko')), 50)).rejects.toThrow('ko');
  });

  it('withCache mémorise par arguments jusqu’à expiration', async () => {
    const fn = vi.fn(async (id: string) => id + fn.mock.calls.length);
    const get = withCache(fn, 1000);
    expect(await Promise.all([get('a'), get('a')])).toEqual(['a1', 'a1']);
    expect(await get('b')).toBe('b2');
    vi.advanceTimersByTime(1000);
    expect(await get('a')).toBe('a3');
  });

  it('withCache : reload, set et clear', async () => {
    const fn = vi.fn(async (id: string) => id + fn.mock.calls.length);
    const get = withCache(fn);
    await get('a');
    expect(await get.reload('a')).toBe('a2');
    expect(await get('a')).toBe('a2');
    get.set('a', Promise.resolve('forcé'));
    expect(await get('a')).toBe('forcé');
    get.set('a', undefined);
    expect(await get('a')).toBe('a3');
    get.clear();
    expect(await get('a')).toBe('a4');
  });
});
