import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  baseUrl$,
  createUrl,
  extractBaseUrl,
  extractUrlSegments,
  getExt,
  getUrlParams,
  isOnLine$,
  navBack,
  navTo,
  pathJoin,
  setUrlParams,
  url$,
  urlParams$,
  urlSegments$,
} from '.';

/** Stubs des écouteurs globaux (absents sous Node) ; renvoie de quoi déclencher un événement. */
const stubGlobalEvents = () => {
  const target = new EventTarget();
  vi.stubGlobal('addEventListener', target.addEventListener.bind(target));
  vi.stubGlobal('removeEventListener', target.removeEventListener.bind(target));
  return (type: string) => target.dispatchEvent(new Event(type));
};

describe('url', () => {
  it('pathJoin', () => {
    expect(pathJoin('https://a.fr/', '/b/', '/c')).toBe('https://a.fr/b/c');
    expect(pathJoin('/a', 'b/')).toBe('/a/b/');
  });

  it('getExt', () => {
    expect([getExt('a/b.tar.gz'), getExt('abc')]).toEqual(['gz', '']);
  });

  it('getUrlParams décode les paramètres et ajoute path', () => {
    expect(getUrlParams('https://a.fr/x/y?a=1&b=c+d%26')).toEqual({ a: '1', b: 'c d&', path: '/x/y' });
    expect(getUrlParams('https://a.fr')).toEqual({});
    vi.stubGlobal('location', { href: 'https://a.fr/p?z=1' });
    expect(getUrlParams()).toEqual({ z: '1', path: '/p' });
  });

  it.fails('BUG getUrlParams : le fragment est ajouté au dernier paramètre', () => {
    expect(getUrlParams('https://a.fr/x?a=1#ancre').a).toBe('1');
  });

  it('setUrlParams ajoute, remplace et supprime', () => {
    expect(setUrlParams('https://a.fr/x?a=1&b=2', { a: null, b: 'é', c: true, d: [1], e: undefined })).toBe(
      'https://a.fr/x?b=%C3%A9&c=1&d=%5B1%5D',
    );
    expect(setUrlParams('https://a.fr/x#ancre', { a: false })).toBe('https://a.fr/x?a=0#ancre');
    expect(setUrlParams('https://a.fr/x?a=1', {})).toBe('https://a.fr/x?a=1');
  });

  it.fails('BUG setUrlParams : le fragment pollue un paramètre existant (via getUrlParams)', () => {
    expect(setUrlParams('https://a.fr/x?a=1#ancre', { b: '2' })).toBe('https://a.fr/x?a=1&b=2#ancre');
  });

  it('createUrl', () => {
    expect(createUrl('https://a.fr/api', '/users', { id: 5 })).toBe('https://a.fr/api/users?id=5');
    expect(createUrl('https://a.fr', 'https://b.fr/x')).toBe('https://b.fr/x');
    expect(createUrl('https://a.fr', new URL('https://b.fr/x'))).toBe('https://b.fr/x');
    vi.stubGlobal('location', { protocol: 'https:', host: 'c.fr' });
    expect(createUrl(null, 'x')).toBe('https://c.fr/x');
  });

  it('extractBaseUrl et extractUrlSegments', () => {
    expect(extractBaseUrl('https://a.fr:80/x/y?z=1')).toBe('https://a.fr:80');
    expect(extractUrlSegments('https://a.fr/x/y?z=1#h')).toEqual(['x', 'y']);
    expect(extractUrlSegments('https://a.fr/x#pricing')).toEqual(['x']);
  });
});

describe('router', () => {
  beforeEach(() => url$.set('https://a.fr/x/y?z=1'));

  it('url$ alimente baseUrl$, urlSegments$ et urlParams$', () => {
    expect(baseUrl$.get()).toBe('https://a.fr');
    expect(urlSegments$.get()).toEqual(['x', 'y']);
    expect(urlParams$.get()).toEqual({ z: '1', path: '/x/y' });
  });

  it('navTo change l’URL et l’historique', () => {
    const pushState = vi.fn();
    vi.stubGlobal('history', { pushState });
    navTo(['p', 'q'], { a: '1' });
    expect(url$.get()).toBe('https://a.fr/p/q?a=1');
    expect(pushState).toHaveBeenLastCalledWith(null, '', 'https://a.fr/p/q?a=1');
    navTo('/r');
    expect(url$.get()).toBe('https://a.fr/r');
    navTo('https://a.fr/s');
    expect(url$.get()).toBe('https://a.fr/s');
  });

  it('navTo refuse un autre domaine', () => {
    expect(() => navTo('https://b.fr/x')).toThrow('not implemented');
    expect(url$.get()).toBe('https://a.fr/x/y?z=1');
  });

  it('navBack', () => {
    const back = vi.fn();
    vi.stubGlobal('history', { back });
    navBack();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('dans un navigateur, url$ suit location dès l’import', async () => {
    const emit = stubGlobalEvents();
    const location = { href: 'https://a.fr/1' };
    vi.stubGlobal('location', location);
    vi.stubGlobal('history', {});
    vi.resetModules();
    const router = await import('./router');
    expect(router.url$.get()).toBe('https://a.fr/1');
    location.href = 'https://a.fr/2';
    emit('popstate');
    expect(router.url$.get()).toBe('https://a.fr/2');
    location.href = 'https://a.fr/2#h';
    emit('hashchange');
    expect(router.url$.get()).toBe('https://a.fr/2#h');
  });
});

describe('isOnLine$', () => {
  it('vaut true sans navigator.onLine', () => {
    expect(isOnLine$.get()).toBe(true);
  });

  it('suit les événements online et offline', async () => {
    const emit = stubGlobalEvents();
    const navigator = { onLine: false };
    vi.stubGlobal('navigator', navigator);
    vi.resetModules();
    const { isOnLine$: onLine$ } = await import('./isOnLine$');
    const values: boolean[] = [];
    const off = onLine$.on((v) => values.push(v));
    navigator.onLine = true;
    emit('online');
    navigator.onLine = false;
    emit('offline');
    off();
    navigator.onLine = true;
    emit('online');
    expect(values).toEqual([false, true, false]);
  });
});
