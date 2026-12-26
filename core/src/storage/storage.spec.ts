import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type DataStore,
  dbStorage,
  DEFAULT_STORAGE_PROVIDER,
  DEFAULT_STORE,
  getStorage,
  jsonStorage,
  newStorage,
  ramStorage,
  setStorageProvider,
  storageByName,
} from '.';

const fakeLocalStorage = () => {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
};

/** IndexedDB minimal : un seul magasin, écritures refusées en transaction readonly comme dans un navigateur. */
const fakeIndexedDB = () => {
  const map = new Map<string, any>();
  const request = (result?: any) => {
    const r: any = { result };
    queueMicrotask(() => {
      r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  };
  const objectStore = (mode: string) => {
    const write = (fn: () => void) => {
      if (mode === 'readonly') throw new Error('ReadOnlyError');
      fn();
      return request();
    };
    return {
      get: (k: string) => request(map.get(k)),
      getAllKeys: () => request([...map.keys()]),
      put: (v: any, k: string) => write(() => map.set(k, v)),
      delete: (k: string) => write(() => map.delete(k)),
      clear: () => write(() => map.clear()),
    };
  };
  const db = {
    createObjectStore: vi.fn(),
    transaction: (_name: string, mode: string) => ({ objectStore: () => objectStore(mode) }),
  };
  return { open: () => request(db) };
};

/** Contrat commun à tous les stockages (hors clear, testé à part). */
const expectStore = async (s: DataStore) => {
  expect(await s.get('absent')).toBeUndefined();
  await s.set('a', { n: 1 });
  expect(await s.get('a')).toEqual({ n: 1 });
  expect(await s.keys()).toHaveLength(1);
  await s.rm('a');
  expect(await s.get('a')).toBeUndefined();
};

afterEach(() => setStorageProvider(DEFAULT_STORAGE_PROVIDER));

describe('storage', () => {
  it('ramStorage', async () => {
    const data: Record<string, any> = {};
    const s = ramStorage('ram', data);
    await expectStore(s);
    await s.set('a', 1);
    expect(data).toEqual({ a: 1 });
    await s.clear();
    expect(data).toEqual({});
  });

  it('jsonStorage préfixe les clés par le nom du stockage', async () => {
    const ls = fakeLocalStorage();
    vi.stubGlobal('localStorage', ls);
    const s = jsonStorage('auth')!;
    await expectStore(s);
    await s.set('a', 1);
    expect([...ls.map]).toEqual([['auth:a', '1']]);
  });

  it('jsonStorage renvoie undefined sans localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(jsonStorage('auth')).toBeUndefined();
  });

  it.fails('BUG jsonStorage.keys : renvoie les clés avec le préfixe', async () => {
    vi.stubGlobal('localStorage', fakeLocalStorage());
    const s = jsonStorage('auth')!;
    await s.set('a', 1);
    expect(await s.keys()).toEqual(['a']);
  });

  it.fails('BUG jsonStorage.clear : ne supprime rien (préfixe ajouté deux fois)', async () => {
    const ls = fakeLocalStorage();
    vi.stubGlobal('localStorage', ls);
    const s = jsonStorage('auth')!;
    await s.set('a', 1);
    await s.clear();
    expect(ls.map.size).toBe(0);
  });

  it.fails('BUG jsonStorage : un Blob enregistré est illisible (écrit base64, lu blob)', async () => {
    const ls = fakeLocalStorage();
    vi.stubGlobal('localStorage', ls);
    // Ce que set() écrit pour un Blob « hello »
    ls.setItem('auth:f', JSON.stringify({ _type: 'blob', base64: 'aGVsbG8=', type: 'text/plain' }));
    const blob = await jsonStorage('auth')!.get<Blob>('f');
    expect(await blob.text()).toBe('hello');
  });

  it('dbStorage', async () => {
    vi.stubGlobal('indexedDB', fakeIndexedDB());
    await expectStore(await dbStorage('db'));
  });

  it.fails('BUG dbStorage.clear : transaction ouverte en lecture seule', async () => {
    vi.stubGlobal('indexedDB', fakeIndexedDB());
    const s = await dbStorage('db');
    await s.clear();
  });

  it('dbStorage rejette sans indexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined);
    await expect(dbStorage('db')).rejects.toThrow('no db');
  });

  it('DEFAULT_STORAGE_PROVIDER : IndexedDB, sinon localStorage, sinon mémoire', async () => {
    const ls = fakeLocalStorage();
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal('localStorage', ls);
    await (await DEFAULT_STORAGE_PROVIDER('x')).set('a', 1);
    expect(ls.map.size).toBe(1);
    vi.stubGlobal('localStorage', undefined);
    await expectStore(await DEFAULT_STORAGE_PROVIDER('x'));
  });

  it('newStorage passe par le fournisseur choisi avec setStorageProvider', async () => {
    const data: Record<string, any> = {};
    const provider = vi.fn(async (name: string) => ramStorage(name, data));
    setStorageProvider(provider);
    const s = newStorage('custom');
    await expectStore(s);
    await s.set('a', 1);
    await s.clear();
    expect(data).toEqual({});
    expect(provider).toHaveBeenCalledWith('custom');
  });

  it('getStorage renvoie une instance par nom', () => {
    expect(getStorage('x')).toBe(getStorage('x'));
    expect(getStorage('x')).not.toBe(getStorage('y'));
    expect(getStorage()).toBe(storageByName[DEFAULT_STORE]);
  });
});
