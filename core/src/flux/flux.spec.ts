import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findFlux,
  Flux,
  flux,
  fluxCombine,
  FluxDictionary,
  fluxDictionary,
  fluxEvent,
  fluxProp,
  fluxStored,
  fluxTimer,
  fluxUndefined,
  fluxUnion,
  isFlux,
  map,
  Pipe,
  pipe,
} from '.';
import { ramStorage } from '../storage';

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Abonne une liste aux valeurs émises. */
const collect = <T>(f: Flux<T>) => {
  const values: T[] = [];
  const off = f.on((v) => values.push(v));
  return { values, off };
};

describe('Flux', () => {
  it('get, set et émission seulement si la valeur change', () => {
    const f = flux(1);
    const { values, off } = collect(f);
    f.set(1);
    f.set(2);
    f.set((v) => v + 1);
    f.set(3, true);
    f.notify();
    off();
    f.set(4);
    expect(values).toEqual([2, 3, 3, 3]);
    expect(f.get()).toBe(4);
  });

  it('toJSON et toString', () => {
    expect(JSON.stringify(flux({ a: 1 }))).toBe('{"a":1}');
    expect(String(flux(42))).toBe('42');
  });

  it('getter et setter sont liés et stables', () => {
    const f = flux(1);
    const { getter, setter } = { getter: f.getter(), setter: f.setter() };
    setter(5);
    expect(getter()).toBe(5);
    expect(f.getter()).toBe(getter);
    expect(f.setter()).toBe(setter);
  });

  it('erreurs', () => {
    const f = flux(1);
    const onError = vi.fn();
    f.on(undefined, onError);
    f.setError('ko');
    expect(f.getError()?.message).toBe('ko');
    expect(onError).toHaveBeenCalledWith(f.getError());
    f.setError(null);
    expect(f.getError()).toBeUndefined();
  });

  it('onRepeat émet tout de suite la valeur courante', () => {
    const fn = vi.fn();
    flux(5).onRepeat(fn);
    expect(fn).toHaveBeenCalledWith(5);
  });

  it('off, clear et onListeners', () => {
    const f = flux(0);
    f.onListeners = vi.fn();
    const a = vi.fn();
    const b = vi.fn();
    f.on(a);
    f.on(b);
    f.off(a);
    f.set(1);
    f.clear();
    f.set(2);
    expect(a).not.toHaveBeenCalled();
    expect(b.mock.calls).toEqual([[1]]);
    expect(f.onListeners).toHaveBeenCalled();
    expect(f.thens).toEqual([]);
  });

  it('wait attend une valeur acceptée', async () => {
    const f = flux(0);
    const p = f.wait((v) => v > 1);
    f.set(1);
    f.set(2);
    f.set(3);
    expect(await p).toBe(2);
    expect(f.thens).toEqual([]);
    const failed = f.wait();
    f.setError('ko');
    await expect(failed).rejects.toThrow('ko');
  });

  it('wait(filter, true) renvoie la valeur courante', async () => {
    expect(await flux(1).wait(undefined, true)).toBe(1);
  });

  it('isFlux', () => {
    expect([isFlux(flux(1)), isFlux(flux(1).map(String)), isFlux({})]).toEqual([true, true, false]);
  });
});

describe('Pipe', () => {
  it('map suit la source, avec ou sans abonnement, dans les deux sens', () => {
    const count$ = flux(5);
    const double$ = count$.map(
      (n) => n * 2,
      (n) => n / 2,
    );
    expect(double$).toBeInstanceOf(Pipe);
    expect(double$.get()).toBe(10);
    count$.set(6);
    expect(double$.get()).toBe(12);
    double$.set(20);
    expect(count$.get()).toBe(10);
    const { values, off } = collect(double$);
    count$.set(1);
    off();
    expect(values).toEqual([2]);
    expect(count$.thens).toEqual([]);
  });

  it('map transmet l’erreur de conversion', () => {
    const m$ = flux(1).map(() => {
      throw new Error('ko');
    });
    m$.get();
    expect(m$.getError()?.message).toBe('ko');
  });

  it('mapAsync', async () => {
    const id$ = flux(1);
    const user$ = id$.mapAsync(
      async (id) => `u${id}`,
      async (u) => Number(u.substring(1)),
    );
    const { values } = collect(user$);
    await vi.advanceTimersByTimeAsync(0);
    id$.set(2);
    await vi.advanceTimersByTimeAsync(0);
    expect(values).toEqual(['u1', 'u2']);
    user$.set('u7');
    await vi.advanceTimersByTimeAsync(0);
    expect(id$.get()).toBe(7);
  });

  it('debounce', () => {
    const f = flux(0);
    const debounced$ = f.debounce(100);
    expect(debounced$.get()).toBe(0);
    const { values } = collect(debounced$);
    f.set(1);
    f.set(2);
    vi.advanceTimersByTime(99);
    expect(values).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(values).toEqual([2]);
  });

  it('throttle', () => {
    const f = flux(0);
    const throttled$ = f.throttle(100);
    expect(throttled$.get()).toBe(0);
    const { values } = collect(throttled$);
    f.set(1);
    f.set(2);
    expect(values).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(values).toEqual([2]);
  });

  it('debounce : le premier changement aussi est différé', () => {
    const f = flux(0);
    const { values } = collect(f.debounce(100));
    f.set(1);
    expect(values).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(values).toEqual([1]);
  });

  it('debounce et throttle émettent la valeur initiale après abonnement', () => {
    const debounced = collect(flux(5).debounce(100));
    const throttled = collect(flux(5).throttle(100));
    vi.advanceTimersByTime(100);
    expect([debounced.values, throttled.values]).toEqual([[5], [5]]);
  });

  it('throttle : le premier changement est différé', () => {
    const f = flux(0);
    const { values } = collect(f.throttle(100));
    f.set(1);
    expect(values).toEqual([0]);
    vi.advanceTimersByTime(100);
    expect(values).toEqual([0, 1]);
  });

  it('scan : get() après on() n’accumule pas deux fois', () => {
    const sum$ = flux(1).scan((acc, v) => acc + v, 0);
    collect(sum$);
    expect(sum$.get()).toBe(1);
  });

  it('delay', () => {
    const f = flux(0);
    const { values } = collect(f.delay(50));
    f.set(1);
    expect(values).toEqual([]);
    vi.advanceTimersByTime(50);
    expect(values).toEqual([0, 1]);
  });

  it('filter et scan', () => {
    const f = flux(1);
    const even = collect(f.filter((v) => v % 2 === 0));
    const sum = collect(f.scan((acc, v) => acc + v, 0));
    f.set(2);
    f.set(3);
    f.set(4);
    expect(even.values).toEqual([2, 4]);
    expect(sum.values).toEqual([1, 3, 6, 10]);
  });

  it('pipe() branche une source personnalisée', () => {
    let emit = () => {};
    const sourceOff = vi.fn();
    const onInit = vi.fn();
    let n = 0;
    const p$ = pipe<number>(
      (listener) => {
        emit = listener;
        return sourceOff;
      },
      (p) => p.set(++n),
      undefined,
      onInit,
    );
    const { values, off } = collect(p$);
    emit();
    off();
    expect(values).toEqual([1, 2]);
    expect(p$.get()).toBe(2);
    expect(onInit).not.toHaveBeenCalled(); // déjà une valeur
    const other$ = pipe<number>(flux(0), (p) => p.set(1), undefined, onInit);
    expect([other$.get(), other$.get()]).toEqual([1, 1]);
    expect(onInit).toHaveBeenCalledTimes(1);
    expect(sourceOff).toHaveBeenCalledTimes(1);
  });
});

describe('fabriques', () => {
  it('findFlux renvoie une instance unique par clé', () => {
    const a = findFlux('test:a', 1);
    expect(findFlux('test:a', 2)).toBe(a);
    expect(a.get()).toBe(1);
    expect(a.key).toBe('test:a');
    expect(map['test:a']).toBe(a);
    const f = flux('x');
    expect(findFlux('test:b', () => f)).toBe(f);
  });

  it('fluxCombine', () => {
    const name$ = flux('a');
    const age$ = flux(1);
    const both$ = fluxCombine(name$, age$);
    const { values } = collect(both$);
    age$.set(2);
    expect(values).toEqual([
      ['a', 1],
      ['a', 2],
    ]);
    both$.set(['b', 3]);
    expect([name$.get(), age$.get()]).toEqual(['b', 3]);
  });

  it('fluxUnion émet la valeur de la dernière source modifiée', () => {
    const a$ = flux(1);
    const b$ = flux(2);
    const { values, off } = collect(fluxUnion(a$, b$));
    a$.set(3);
    b$.set(4);
    off();
    a$.set(5);
    expect(values).toEqual([3, 4]);
  });

  it('fluxDictionary', () => {
    type V = { n: number; s?: string };
    const source$ = flux<Record<string, V>>({ a: { n: 1, s: 'x' } });
    const d$ = fluxDictionary(source$);
    expect(d$).toBeInstanceOf(FluxDictionary);
    expect(d$.getItem('a')).toEqual({ n: 1, s: 'x' });
    d$.merge({ a: { n: 2 } });
    expect(source$.get()).toEqual({ a: { n: 2, s: 'x' } });
    d$.update({ a: { n: 3 } });
    expect(d$.getItem('a')).toEqual({ n: 3 });
    d$.setItem('b', { n: 4 });
    expect(d$.getItems()).toEqual([{ n: 3 }, { n: 4 }]);
    expect(d$.getItem$('b').get()).toEqual({ n: 4 });
    expect(d$.getItem$().get()).toBeUndefined();
    d$.delete('a');
    const prev = d$.get();
    d$.apply((next) => {
      next.b!.n = 9;
    });
    expect(prev).toEqual({ b: { n: 4 } });
    expect(source$.get()).toEqual({ b: { n: 9 } });
    expect(fluxDictionary().get()).toEqual({});
  });

  it('fluxEvent', () => {
    const el = new EventTarget();
    const { values, off } = collect(fluxEvent(el as any, 'ping'));
    const e = new Event('ping');
    el.dispatchEvent(e);
    off();
    el.dispatchEvent(new Event('ping'));
    expect(values).toEqual([e]);
  });

  it('fluxProp lit et écrit une propriété', () => {
    const user$ = flux({ name: 'a', age: 1 });
    const name$ = fluxProp(user$, 'name', (v) => v.trim());
    expect(name$.get()).toBe('a');
    name$.set(' b ');
    expect(user$.get()).toEqual({ name: 'b', age: 1 });
    user$.set({ name: 'c', age: 1 });
    expect(name$.get()).toBe('c');
  });

  it('fluxStored charge puis enregistre la valeur', async () => {
    const data = { 'test:stored': '5' };
    const storage = ramStorage('test', data);
    const f = fluxStored<any>('test:stored', 0, Number, undefined, storage);
    expect(f.get()).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(f.get()).toBe(5);
    f.set(6);
    await vi.advanceTimersByTimeAsync(200);
    expect(data['test:stored']).toBe(6);
  });

  it('fluxStored utilise factory si rien n’est enregistré', async () => {
    const f = fluxStored('test:factory', 0, undefined, () => 8, ramStorage('test'));
    await vi.advanceTimersByTimeAsync(0);
    expect(f.get()).toBe(8);
  });

  it('fluxTimer émet l’heure à intervalle régulier', () => {
    const { values, off } = collect(fluxTimer(1000));
    vi.advanceTimersByTime(2000);
    off();
    vi.advanceTimersByTime(2000);
    expect(values).toEqual([1_000_000, 1_001_000, 1_002_000]);
  });

  it('fluxUndefined vaut toujours undefined', () => {
    expect(fluxUndefined.get()).toBeUndefined();
  });
});
