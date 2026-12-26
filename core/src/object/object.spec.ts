import { describe, expect, it, vi } from 'vitest';
import * as o from '.';

describe('object', () => {
  const a = { id: 'a', key: 'ka', x: 5 };
  const b = { id: 'b', key: 'kb', x: 6 };
  const c = { id: 'c', key: 'kc', x: 6 };

  it('byGetId, byGetKey, byGetValue, byGetIndex, byForEach', () => {
    expect([o.byGetId(a), o.byGetKey(a), o.byGetValue(a), o.byGetIndex(a, 3)]).toEqual(['a', 'ka', a, 3]);
    const cb = vi.fn();
    o.byForEach([a, b], 'id', 'x', cb);
    o.byForEach({ k: c }, (_: any, k: string) => k, null, cb);
    expect(cb.mock.calls).toEqual([
      ['a', 5],
      ['b', 6],
      ['k', c],
    ]);
  });

  it('groupBy', () => {
    expect(o.groupBy([5, 6, 6])).toEqual({ 5: [5], 6: [6, 6] });
    expect(o.groupBy([a, b, c], 'x')).toEqual({ 5: [a], 6: [b, c] });
    expect(o.groupBy([a, b, c], 'x', (v) => v.id)).toEqual({ 5: ['a'], 6: ['b', 'c'] });
  });

  it('by, byId, byKey, indexBy, keyByValue', () => {
    expect(o.by([a, b, c], 'x')).toEqual({ 5: a, 6: c });
    expect(o.by([a, b], 'id', 'x')).toEqual({ a: 5, b: 6 });
    expect(o.byId([a, b])).toEqual({ a, b });
    expect(o.byKey([a, b], 'x')).toEqual({ ka: 5, kb: 6 });
    expect(o.indexBy(['x', 'y'])).toEqual({ x: 0, y: 1 });
    expect(o.keyByValue({ a: 'x', b: 'y' })).toEqual({ x: 'a', y: 'b' });
  });

  it.fails('BUG by : un dictionnaire sans clé doit garder ses clés (cf. sa JSDoc)', () => {
    expect(o.by({ a, b, c }, null, (v) => v.x)).toEqual({ a: 5, b: 6, c: 6 });
  });

  it('clear vide sur place', () => {
    const list = [1];
    const dico = { a: 1 };
    expect(o.clear(list)).toBe(list);
    expect(o.clear(dico)).toBe(dico);
    expect([list, dico]).toEqual([[], {}]);
  });

  it('count', () => {
    expect([[1, 2], { a: 1 }, 'abc', null, 5].map(o.count)).toEqual([2, 1, 3, 0, 0]);
  });

  it('conversions de casse des clés', () => {
    const make = () => ({ 'foo-bar': [{ baz_qux: 1 }] });
    expect(o.deepCamelCase(make())).toEqual({ fooBar: [{ bazQux: 1 }] });
    expect(o.deepPascalCase(make())).toEqual({ FooBar: [{ BazQux: 1 }] });
    expect(o.deepKebabCase(make())).toEqual({ 'foo-bar': [{ 'baz-qux': 1 }] });
    expect(o.deepSnakeCase(make())).toEqual({ foo_bar: [{ baz_qux: 1 }] });
    expect(o.deepCaseConverter({ a: { b: 1 } }, (k) => k + k)).toEqual({ aa: { bb: 1 } });

    const sub = [{ baz_qux: 1 }];
    expect(o.topCamelCase(make())).toEqual({ fooBar: sub });
    expect(o.topPascalCase(make())).toEqual({ FooBar: sub });
    expect(o.topKebabCase(make())).toEqual({ 'foo-bar': sub });
    expect(o.topSnakeCase(make())).toEqual({ foo_bar: sub });
    expect(o.topCaseConverter({ a: 1 }, (k) => k + k)).toEqual({ aa: 1 });
    expect(o.topCaseConverter(sub, (k) => k)).toBe(sub);
  });

  it('deepClone', () => {
    const src = { a: [{ b: 1 }], n: null };
    const copy = o.deepClone(src);
    expect(copy).toEqual(src);
    expect(copy.a[0]).not.toBe(src.a[0]);
  });

  it.fails('BUG deepClone : une Date devient un objet vide', () => {
    expect(o.deepClone({ d: new Date(5) })).toEqual({ d: new Date(5) });
  });

  it('deepForEach visite les enfants avant les parents', () => {
    const keys: any[] = [];
    o.deepForEach({ a: [1, 2], b: 3 }, (_v, k) => keys.push(k));
    expect(keys).toEqual([0, 1, 'a', 'b', null]);
  });

  it('deepReplace et deepReplaceKeys', () => {
    expect(o.deepReplace({ a: [1, 2], b: 3 }, (v) => (typeof v === 'number' ? v * 2 : v))).toEqual({ a: [2, 4], b: 6 });
    expect(o.deepReplaceKeys({ a: [{ b: 1 }] }, (k) => `_${k}`)).toEqual({ _a: [{ _b: 1 }] });
  });

  it('deleteKey et setKey', () => {
    expect(o.deleteKey({ a: 1, b: 2, c: 3 }, 'a', 'b')).toEqual({ c: 3 });
    expect(o.setKey({ a: 1, b: 2 }, 'a', 5)).toEqual({ a: 5, b: 2 });
    expect(Object.keys(o.setKey({ a: 1, b: 2 }, 'a', undefined))).toEqual(['b']);
  });

  it('deleteBy retire les undefined', () => {
    expect(Object.keys(o.deleteBy({ a: 1, b: undefined, c: null }))).toEqual(['a', 'c']);
    expect(o.deleteBy([1, undefined, null])).toEqual([1, null]);
    expect(o.deleteBy('x')).toBe('x');
  });

  it.fails('BUG deleteUndefined : vaut isUndefined au lieu de nettoyer', () => {
    expect((o.deleteUndefined as any)([1, undefined])).toEqual([1]);
  });

  it('first, firstKey et last', () => {
    expect([o.first([1, 2]), o.first('ab'), o.first({ k: 5 }), o.first(null)]).toEqual([1, 'a', 5, undefined]);
    expect([o.firstKey([1]), o.firstKey([]), o.firstKey({ k: 5 }), o.firstKey('')]).toEqual([
      0,
      undefined,
      'k',
      undefined,
    ]);
    expect([o.last([1, 2]), o.last('ab'), o.last([]), o.last(null)]).toEqual([2, 'b', undefined, undefined]);
  });

  it.fails('BUG last : un dictionnaire renvoie undefined (return manquant)', () => {
    expect(o.last({ a: 1, b: 2 })).toBe(2);
  });

  it('getKeys, getValues, getEntries, fromEntries', () => {
    const dico = { a: 1, b: 2 };
    expect(o.getKeys(dico)).toEqual(['a', 'b']);
    expect(o.getValues(dico)).toEqual([1, 2]);
    expect(o.fromEntries(o.getEntries(dico))).toEqual(dico);
  });

  it('getChanges', () => {
    expect(o.getChanges<any>({ a: 1, b: [1], c: 3 }, { a: 1, b: [1, 2], d: 4 })).toEqual({ b: [1, 2], d: 4 });
    expect(o.getChanges(a, a)).toEqual({});
  });

  it('getPath lit une valeur', () => {
    const obj = { items: [{ id: 5 }] };
    expect(o.getPath(obj, 'items/0/id')).toBe(5);
    expect(o.getPath(obj, ['items', 0, 'id'])).toBe(5);
    expect(o.getPath(obj, 'x/y/z')).toBeUndefined();
    expect(o.getPath(obj, [] as any)).toBe(obj);
  });

  it('getPath crée la valeur manquante avec factory', () => {
    const obj: any = {};
    expect(o.getPath(obj, 'a/b', () => 5)).toBe(5);
    expect(o.getPath(obj, 'a/b', 6)).toBe(5);
    expect(o.getPath(obj, 'a/b', 6, (v) => v > 5)).toBe(6);
    expect(obj).toEqual({ a: { b: 6 } });
  });

  it.fails('BUG getPath : lève une erreur si un nœud intermédiaire est null', () => {
    expect(o.getPath({ a: null }, 'a/b')).toBeUndefined();
  });

  it('ioc, register, getSingleton', () => {
    class Service {
      n = 1;
    }
    expect(o.ioc.has(Service)).toBe(false);
    const s = o.getSingleton(Service);
    expect(s).toBeInstanceOf(Service);
    expect(o.getSingleton(Service)).toBe(s);
    o.ioc.clear(Service);
    expect(o.getSingleton(Service)).not.toBe(s);
    o.register('config', () => ({ url: 'x' }));
    expect(o.ioc.has('config')).toBe(true);
    expect(o.getSingleton<any>('config')).toEqual({ url: 'x' });
    expect(() => o.getSingleton('absent')).toThrow('absent is not implemented');
  });

  it.fails('BUG ioc.clear() sans argument lève une erreur au lieu de tout vider', () => {
    expect(() => o.ioc.clear()).not.toThrow();
  });

  it('singleton', () => {
    class Store {}
    const getStore = o.singleton(Store);
    const first = getStore();
    expect(getStore()).toBe(first);
    expect(o.singletons.Store).toBe(first);
    const other = new Store();
    getStore.set(other);
    expect(getStore()).toBe(other);
    getStore.reset();
    expect(getStore()).not.toBe(other);
  });

  it('isDeepEqual', () => {
    expect(o.isDeepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(o.isDeepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(o.isDeepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(o.isDeepEqual([1], [1, 2])).toBe(false);
    expect(o.isDeepEqual(1, '1')).toBe(false);
    expect(o.isDeepEqual(new Error('a'), new Error('a'))).toBe(true);
    expect(o.isDeepEqual(new Error('a'), new Error('b'))).toBe(false);
  });

  it.fails('BUG isDeepEqual : deux dates différentes sont jugées égales', () => {
    expect(o.isDeepEqual(new Date(1), new Date(2))).toBe(false);
  });

  it.fails('BUG isDeepEqual : comparer un tableau à null lève une erreur', () => {
    expect(o.isDeepEqual([1], null)).toBe(false);
  });

  it('keepIf filtre sur place', () => {
    const dico = { a: 1, b: 2 };
    expect(o.keepIf(dico)).toEqual({ a: 1, b: 2 });
    expect(o.keepIf(dico, (v) => v > 1)).toBe(dico);
    expect(dico).toEqual({ b: 2 });
  });

  it('merge et mergeAll', () => {
    expect(o.merge({ a: { x: 1, y: 1 }, b: 1 }, { a: { y: 2 }, b: undefined })).toEqual({ a: { x: 1, y: 2 } });
    expect(o.merge([1, 2, 3], [9, undefined])).toEqual([9, 2, 3]);
    expect(o.merge({ a: 1 }, null)).toBeNull();
    expect(o.merge(1, 'a')).toBe('a');
    expect(o.mergeAll({ a: 1 }, { b: 2 }, { a: 3 })).toEqual({ a: 3, b: 2 });
  });

  it('sortKey trie les clés', () => {
    expect(Object.keys(o.sortKey({ b: 1, c: 0, a: 2 }))).toEqual(['a', 'b', 'c']);
  });
});
