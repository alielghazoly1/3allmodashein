import { fetchBaseQuery } from '@reduxjs/toolkit/query';
import { uploadProgress } from './uploadProgress.js';
import { learnServerTime } from './serverClock.js';

const TIMEOUT_MS = 90_000;

const joinUrl = (base, url) => `${String(base).replace(/\/+$/, '')}/${String(url).replace(/^\/+/, '')}`;

const parseJson = (text) => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * File uploads with live progress (fetch can't report upload progress, XMLHttpRequest can).
 * Resolves with exactly the same shapes as fetchBaseQuery, so errors are explained the same way.
 */
function uploadWithProgress({ url, method = 'POST', body, uploadId }, baseUrl, signal) {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const report = (percent, phase) => uploadProgress.set(uploadId, { percent, phase });
    const finish = (result) => {
      uploadProgress.clear(uploadId);
      resolve(result);
    };

    xhr.open(method, joinUrl(baseUrl, url));
    xhr.withCredentials = true;
    xhr.timeout = TIMEOUT_MS;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !event.total) return;
      const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
      report(percent, percent >= 100 ? 'processing' : 'uploading');
    };
    // everything is sent — the server is now storing the files
    xhr.upload.onload = () => report(100, 'processing');

    xhr.onload = () => {
      const data = parseJson(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) return finish({ data: data ?? null });
      if (data === undefined) {
        return finish({ error: { status: 'PARSING_ERROR', originalStatus: xhr.status, data: xhr.responseText, error: 'SyntaxError' } });
      }
      return finish({ error: { status: xhr.status, data } });
    };
    xhr.onerror = () => finish({ error: { status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' } });
    xhr.ontimeout = () => finish({ error: { status: 'TIMEOUT_ERROR', error: 'AbortError: timeout' } });
    xhr.onabort = () => finish({ error: { status: 'FETCH_ERROR', error: 'AbortError: aborted' } });
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    report(0, 'uploading');
    xhr.send(body);
  });
}

/**
 * Base query shared by both apps' RTK Query APIs:
 * - sends the session cookie (credentials: 'include')
 * - adds the CSRF header the API requires
 * - reports 401 (session expired) through `onUnauthorized`
 * - keeps serverNow() in step with the server's clock (Date header)
 * - `{ body: formData, uploadId }` → upload with live progress (see useUploadProgress)
 */
export function createBaseQuery({ baseUrl, onUnauthorized }) {
  const rawBaseQuery = fetchBaseQuery({
    baseUrl,
    credentials: 'include',
    timeout: TIMEOUT_MS,
    prepareHeaders: (headers) => {
      headers.set('X-Requested-With', 'XMLHttpRequest');
      return headers;
    },
  });

  return async (args, api, extraOptions) => {
    const { uploadId, ...request } = typeof args === 'string' ? { url: args } : args;
    const sentAt = Date.now();
    const result =
      uploadId && typeof FormData !== 'undefined' && request.body instanceof FormData
        ? await uploadWithProgress({ ...request, uploadId }, baseUrl, api.signal)
        : await rawBaseQuery(request, api, extraOptions);
    learnServerTime(result.meta?.response?.headers.get('date'), sentAt, Date.now()); // (uploads have no headers here)

    if (result.error?.status === 401) onUnauthorized?.(api);
    return result;
  };
}

/**
 * An RTK Query infinite list over the server's cursor pages ({ items, nextCursor, total }):
 *   getOrdersList: build.infiniteQuery({ ...cursorPages('/orders'), providesTags: listTags('Order') })
 * The hook (useGetOrdersListInfiniteQuery) loads one page, then the next one with `fetchNextPage()`.
 */
export const cursorPages = (url) => ({
  infiniteQueryOptions: {
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  },
  query: ({ queryArg, pageParam }) => ({ url, params: { ...queryArg, ...(pageParam && { cursor: pageParam }) } }),
});

/** Cache tags of an infinite list: one per row + the list itself (refreshed by any change). */
export const listTags =
  (type, extra = []) =>
  (result) => [...(result?.pages ?? []).flatMap((page) => page.items.map(({ id }) => ({ type, id }))), { type, id: 'LIST' }, ...extra];
