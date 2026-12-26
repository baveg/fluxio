import { jsonStringify } from '../string/json';
import { logger } from '../logger/Logger';
import type { ReqContext, ReqHeaders, ReqOptions, ReqResponseType } from './types';
import { reqError } from './ReqError';
import { formData } from './formData';
import { reqFetch } from './reqFetch';
import { reqXHR } from './reqXHR';
import { toError } from '../cast/toError';
import { isBetween } from '../check/isBetween';
import { retry } from '../async/retry';
import { sleep } from '../async/sleep';
import { createUrl } from '../url/createUrl';
import { isString } from '../check/isString';

const reqLog = logger('req');

const acceptJson = 'application/json';
const acceptMap: Partial<Record<ReqResponseType, string>> = {
  json: acceptJson,
  text: 'text/*; charset=utf-8',
  blob: '*/*',
  document: 'text/html, application/xhtml+xml, application/xml; q=0.9; charset=utf-8',
  arraybuffer: '*/*',
};

interface Req {
  <T>(url: string, options?: ReqOptions<T>): Promise<T>;
  <T>(options: ReqOptions<T>): Promise<T>;
}

export const req = (async <T>(uO: string | ReqOptions<T>, options?: ReqOptions<T>): Promise<T> => {
  // log.d('req', options);
  const o: ReqOptions<T> = isString(uO) ? { url: uO, ...options } : { ...uO };
  const log = o.log || reqLog;

  if (o.base) o.base(o);
  if (!o.url) {
    const error = reqError('no-url', { options } as ReqContext);
    o.onError && o.onError(error);
    throw error;
  }

  const headers: ReqHeaders = {};
  const params = o.params || {};
  const resType = o.resType || 'json';
  const json = o.json;

  const method = (o.method || 'GET').toUpperCase();
  const timeout = o.timeout;
  const fData = formData(o.form);

  if (o.noCache) {
    headers['Cache-Control'] = 'no-cache, no-store, max-age=0';
    headers.Expires = 'Thu, 1 Jan 1970 00:00:00 GMT';
    headers.Pragma = 'no-cache';
    params.noCache = Date.now();
  }

  headers.Accept = acceptMap[resType] || acceptJson;

  const body =
    o.body ||
    (json ?
      fData ? formData(json, fData)
      : jsonStringify(json)
    : fData);

  if (json) headers['Content-Type'] = 'application/json';

  const oHeaders = o.headers;
  if (oHeaders) Object.assign(headers, oHeaders);

  const url = createUrl(o.baseUrl, o.url, params);

  const ctx = {
    options: o,
    url,
    method,
    resType,
    params,
    headers,
    body,
    timeout,
    ok: false,
    toString: () => `${ctx.method} ${ctx.url}`,
    log,
  } as ReqContext<T>;

  const request =
    o.request || typeof o.fetch === 'function' ? reqFetch
    : typeof o.xhr === 'function' ? reqXHR
    : o.xhr && typeof XMLHttpRequest === 'function' ? reqXHR
    : typeof fetch === 'function' ? reqFetch
    : null;

  if (!request) {
    throw toError('no request xhr or fetch');
  }

  await retry(async () => {
    try {
      // Nouvel essai : ne garder ni l'erreur du précédent, ni ses en-têtes (vidés par reqXHR)
      ctx.error = undefined;
      ctx.headers = { ...headers };
      await request(ctx as any);
      if (o.cast && !ctx.error) ctx.data = await o.cast(ctx);
      if (o.after) await o.after(ctx);
      if (!isBetween(ctx.status ?? 0, 200, 299)) throw ctx.status;
      if (ctx.error) throw ctx.error;
    } catch (e) {
      ctx.error = e;
      o.onError && o.onError(reqError(e, ctx));
      if (ctx.error && isBetween(ctx.status ?? 0, 500, 600)) {
        await sleep(5000);
        throw ctx.error;
      }
    }
  }, o.retry || 3).catch((e) => {
    ctx.error = e;
  });

  if (ctx.error || !ctx.ok) {
    throw (ctx.error = reqError(ctx.error || ctx.status, ctx));
  }

  return ctx.data as T;
}) as Req;
