import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formData,
  getCache,
  req,
  reqBlob,
  reqCache,
  reqCacheUrl,
  type ReqContext,
  ReqError,
  reqError,
  reqFetch,
  reqXHR,
} from '.';

const URL_ = 'https://a.fr/x';

const json = (data: any, status = 200) => new Response(JSON.stringify(data), { status });
const mockFetch = (...responses: Response[]) => {
  const fn = vi.fn();
  for (const r of responses) fn.mockResolvedValueOnce(r);
  return fn;
};
const newCtx = (ctx: any = {}) =>
  ({ url: URL_, method: 'GET', resType: 'json', headers: {}, options: {}, ...ctx }) as ReqContext;

/** XMLHttpRequest minimal : répond à send() avec la réponse statique. */
class FakeXHR {
  static status = 200;
  static response: any = '{"a":1}';
  status = 0;
  response: any;
  responseType = '';
  timeout = 0;
  withCredentials = false;
  onloadend = () => {};
  open = vi.fn();
  setRequestHeader = vi.fn();
  abort = vi.fn();
  progress?: (e: any) => void;
  addEventListener(_type: string, cb: (e: any) => void) {
    this.progress = cb;
  }
  send = vi.fn(() => {
    this.progress?.({ loaded: 1, total: 2 });
    this.status = FakeXHR.status;
    this.response = FakeXHR.response;
    this.onloadend();
  });
}

afterEach(() => {
  FakeXHR.status = 200;
  FakeXHR.response = '{"a":1}';
  vi.useRealTimers();
});

describe('formData', () => {
  it('convertit un objet', async () => {
    const file = new File(['a'], 'a.txt');
    const r = formData({ s: 'x', list: ['1', '2'], o: { a: 1 }, d: new Date(0), f: file, u: undefined })!;
    expect(r.get('s')).toBe('x');
    expect(r.getAll('list')).toEqual(['1', '2']);
    expect(r.get('o')).toBe('{"a":1}');
    expect(r.get('d')).toBe('1970-01-01T00:00:00.000Z');
    expect((r.get('f') as File).name).toBe('a.txt');
    expect(r.has('u')).toBe(false);
  });

  it('garde un FormData, complète une base et ignore une valeur vide', () => {
    const base = new FormData();
    expect(formData(base)).toBe(base);
    expect(formData({ a: '1' }, base)).toBe(base);
    expect(base.get('a')).toBe('1');
    expect(formData(null)).toBeUndefined();
  });
});

describe('reqError', () => {
  it('enveloppe l’erreur avec son contexte', () => {
    const e = reqError('ko', newCtx({ status: 404, data: { a: 1 } }));
    expect(e).toBeInstanceOf(ReqError);
    expect(e).toMatchObject({ message: 'ko', status: 404, data: { a: 1 } });
    expect(reqError(e, newCtx())).toBe(e);
    expect(new ReqError(new Error('x'), {})).toMatchObject({ status: 0, data: null });
  });
});

describe('reqFetch', () => {
  it('lit la réponse selon resType', async () => {
    const run = async (resType: string, res: Response) => {
      const ctx = newCtx({ resType, options: { fetch: mockFetch(res) } });
      await reqFetch(ctx);
      expect(ctx).toMatchObject({ ok: true, status: res.status });
      return ctx.data;
    };
    expect(await run('json', json({ a: 1 }))).toEqual({ a: 1 });
    expect(await run('json', json('{"a":1}'))).toEqual({ a: 1 });
    expect(await run('json', new Response(null, { status: 204 }))).toBeNull();
    expect(await run('text', new Response('txt'))).toBe('txt');
    expect(await (await run('blob', new Response('txt'))).text()).toBe('txt');
    expect((await run('arraybuffer', new Response('txt'))).byteLength).toBe(3);
  });

  it('place une erreur réseau dans le contexte', async () => {
    const ctx = newCtx({ options: { fetch: vi.fn().mockRejectedValue(new Error('réseau')) } });
    await reqFetch(ctx);
    expect(ctx.ok).toBe(false);
    expect(ctx.error.message).toBe('réseau');
  });

  it('abort et timeout annulent le signal', async () => {
    vi.useFakeTimers();
    const ctx = newCtx({ timeout: 100, options: { fetch: mockFetch(json(1)) } });
    await reqFetch(ctx);
    expect(ctx.fetchInit!.signal!.aborted).toBe(false);
    vi.advanceTimersByTime(100);
    expect(ctx.fetchInit!.signal!.aborted).toBe(true);
  });
});

describe('reqXHR', () => {
  it('envoie la requête et lit la réponse', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    const onProgress = vi.fn();
    const ctx = newCtx({ method: 'POST', body: 'b', headers: { H: '1' }, options: { onProgress, cors: true } });
    await reqXHR(ctx);
    const xhr = ctx.xhr as any as FakeXHR;
    expect(ctx).toMatchObject({ ok: true, status: 200, data: { a: 1 } });
    expect(xhr.open).toHaveBeenCalledWith('POST', URL_, true, undefined, undefined);
    expect(xhr.setRequestHeader).toHaveBeenCalledWith('H', '1');
    expect(xhr.withCredentials).toBe(true);
    expect(xhr.send).toHaveBeenCalledWith('b');
    expect(onProgress).toHaveBeenCalledWith(0.5, ctx);
    ctx.abort();
    expect(xhr.abort).toHaveBeenCalled();
  });

  it('signale un statut d’erreur', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    FakeXHR.status = 404;
    const ctx = newCtx();
    await reqXHR(ctx);
    expect(ctx).toMatchObject({ ok: false, status: 404 });
  });
});

describe('req', () => {
  it('construit la requête et renvoie les données', async () => {
    const fetch = mockFetch(json({ ok: 1 }));
    const data = await req('/x', {
      baseUrl: 'https://a.fr',
      method: 'POST',
      params: { p: 1 },
      json: { a: 1 },
      headers: { X: 'y' },
      fetch,
    });
    expect(data).toEqual({ ok: 1 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://a.fr/x?p=1');
    expect(init).toMatchObject({
      method: 'POST',
      body: '{"a":1}',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', X: 'y' },
    });
  });

  it('base, before, after, noCache et form', async () => {
    const fetch = mockFetch(json({ n: 1 }));
    const before = vi.fn();
    const data = await req<any>({
      base: (o) => {
        o.url = URL_;
      },
      before,
      after: (ctx) => {
        ctx.data.n++;
      },
      form: { a: '1' },
      noCache: true,
      fetch,
    });
    expect(data).toEqual({ n: 2 });
    expect(before).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toMatch(/\?noCache=\d+$/);
    expect(init.headers.Pragma).toBe('no-cache');
    expect(init.body.get('a')).toBe('1');
  });

  it('utilise le fetch global, ou XMLHttpRequest avec xhr', async () => {
    vi.stubGlobal('fetch', mockFetch(json('global')));
    expect(await req(URL_)).toBe('global');
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    expect(await req(URL_, { xhr: true })).toEqual({ a: 1 });
  });

  it('sans url : erreur', async () => {
    const onError = vi.fn();
    await expect(req({ onError })).rejects.toThrow('no-url');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('4xx : ReqError sans nouvel essai', async () => {
    const fetch = vi.fn(async () => json({ code: 'X' }, 404));
    const onError = vi.fn();
    const e = await req(URL_, { fetch, onError }).catch((e) => e);
    expect(e).toBeInstanceOf(ReqError);
    expect(e).toMatchObject({ status: 404, data: { code: 'X' } });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('5xx : nouveaux essais puis ReqError', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => json({}, 503));
    const p = req(URL_, { fetch, retry: 2 }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(20000);
    expect(await p).toMatchObject({ status: 503 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.fails(
    'BUG req : échoue même si le nouvel essai après un 5xx réussit (ctx.error jamais remis à zéro)',
    async () => {
      vi.useFakeTimers();
      const fetch = mockFetch(json({}, 503), json({ ok: 1 }));
      const p = req(URL_, { fetch }).catch((e) => e);
      await vi.advanceTimersByTimeAsync(20000);
      expect(await p).toEqual({ ok: 1 });
    },
  );

  it('cast remplace la lecture de la réponse', async () => {
    expect(await req(URL_, { fetch: mockFetch(json(1)), cast: (ctx) => `s${ctx.status}` })).toBe('s200');
  });

  it.fails('BUG req : cast est appelé deux fois avec fetch', async () => {
    const cast = vi.fn(() => 1);
    await req(URL_, { fetch: mockFetch(json(1)), cast });
    expect(cast).toHaveBeenCalledTimes(1);
  });
});

describe('blobs', () => {
  it('getCache et reqBlob passent par l’API Cache', async () => {
    const map = new Map<string, Response>();
    const cache = {
      match: async (url: string) => map.get(url)?.clone(),
      put: async (url: string, res: Response) => void map.set(url, res),
    };
    const open = vi.fn(async () => cache);
    vi.stubGlobal('caches', { open });
    expect(await getCache()).toBe(cache);
    expect(open).toHaveBeenCalledWith('fluxio-blobs');

    const fetch = mockFetch(new Response('1'), new Response('2'));
    expect(await (await reqBlob(URL_, true, { fetch })).text()).toBe('1');
    expect(await (await reqBlob(URL_, true, { fetch })).text()).toBe('1');
    expect(await (await reqBlob(URL_, false, { fetch })).text()).toBe('2');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('getCache renvoie undefined sans API Cache', async () => {
    vi.stubGlobal('caches', undefined);
    expect(await getCache()).toBeUndefined();
  });

  it('reqCache et reqCacheUrl partagent un seul appel par URL', async () => {
    const fetch = mockFetch(new Response('img'));
    const url = 'https://a.fr/img';
    const [a, b] = await Promise.all([reqCache(url, { fetch }), reqCache(url, { fetch })]);
    expect(a).toBe(b);
    const blobUrl = await reqCacheUrl(url, { fetch });
    expect(blobUrl).toMatch(/^blob:/);
    expect(await reqCacheUrl(url)).toBe(blobUrl);
    expect(fetch).toHaveBeenCalledTimes(1);
    URL.revokeObjectURL(blobUrl);
  });

  it('reqCache oublie un échec', async () => {
    const url = 'https://a.fr/ko';
    await expect(reqCache(url, { fetch: mockFetch(new Response('', { status: 404 })) })).rejects.toBeInstanceOf(
      ReqError,
    );
    expect(await (await reqCache(url, { fetch: mockFetch(new Response('ok')) })).text()).toBe('ok');
  });
});
