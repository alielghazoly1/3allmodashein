import { useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { sheinApi, useRefreshSheinReadingMutation, useStartSheinReadingQuery } from '../sheinApi';

/** How often the page asks about a reading while SHEIN is being read. */
const POLL_MS = 3_000;
/** A reading is never started again by itself (window focus, back online) — only by the team. */
const START_OPTIONS = { refetchOnFocus: false, refetchOnReconnect: false };

const keyOf = (target) => {
  if (target?.goodsId) return `product:${target.goodsId}`;
  return target?.link ? `${target.productOnly ? 'product-link' : 'link'}:${target.link}` : null;
};

/** A failed reading's reason, shaped like a failed request (what ErrorAlert / getErrorDetails read). */
const asRequestError = (error) => ({
  status: error?.status ?? 502,
  data: { message: error?.message ?? 'القراية من شي إن وقفت — جرب تاني', code: error?.code },
});

/**
 * A reading of SHEIN, followed to its end — a pasted link, or one product by its id:
 *   const reading = useSheinReading({ link });          // { link, productOnly: true } · { goodsId } · null: nothing
 *   reading.state       'idle' | 'starting' | 'pending' | 'ready' | 'failed'
 *   reading.kind        'product' | 'bag' | 'unknown'
 *   reading.startedAt   when SHEIN started being read (the server's clock)
 *   reading.preview     { name, image } of a product shared from the app, while it is read (or null)
 *   reading.result      { kind, product | bag, fetchedAt, cached } — the last answer, kept while SHEIN is read again
 *   reading.error       why it failed (a request error: <ErrorAlert error> / getErrorDetails)
 *   reading.retry()     after a failure · reading.refresh() reads SHEIN again (one call of the monthly plan)
 * While SHEIN is being read the server is asked every 3 seconds (not while the tab is hidden).
 */
export function useSheinReading(target) {
  const key = keyOf(target);
  const request = target?.goodsId ? { goodsId: target.goodsId } : { link: target?.link, ...(target?.productOnly && { productOnly: true }) };

  const start = useStartSheinReadingQuery(key ? request : skipToken, START_OPTIONS);
  const jobId = start.currentData?.job.id ?? skipToken;
  const followed = sheinApi.endpoints.getSheinJob.useQueryState(jobId);
  const job = followed.currentData?.job ?? start.currentData?.job ?? null;
  const pending = job?.state === 'pending';
  sheinApi.endpoints.getSheinJob.useQuerySubscription(jobId, {
    pollingInterval: pending ? POLL_MS : 0,
    skipPollingIfUnfocused: true,
    refetchOnFocus: pending,
    refetchOnReconnect: pending,
  });

  const [refresh, refreshing] = useRefreshSheinReadingMutation();
  const ownRefresh = key !== null && keyOf(refreshing.originalArgs) === key;

  // the last answer for this link / product stays on screen while SHEIN is read again, or if that fails
  const ready = job?.state === 'ready' ? job.result : null;
  const [kept, setKept] = useState({ key, result: ready });
  if (kept.key !== key || (ready && ready !== kept.result)) setKept({ key, result: ready });
  const result = ready ?? (kept.key === key ? kept.result : null);

  // the answer is kept only a few minutes: gone if the tab stayed hidden all that time
  const gone = followed.isError && followed.error?.data?.code === 'SHEIN_JOB_GONE';

  let state;
  let error = null;
  if (!key) state = 'idle';
  else if (start.isError) [state, error] = ['failed', start.error];
  else if (!job || start.isFetching) state = 'starting';
  else if (ownRefresh && refreshing.isError && !pending) [state, error] = ['failed', refreshing.error];
  else if (gone) [state, error] = ['failed', followed.error];
  else if (job.state === 'failed') [state, error] = ['failed', asRequestError(job.error)];
  else state = job.state;

  return {
    state,
    kind: result?.kind ?? job?.kind ?? (target?.goodsId ? 'product' : 'unknown'),
    startedAt: state === 'pending' ? job.startedAt : null,
    preview: result ? null : (job?.preview ?? start.currentData?.job.preview ?? null),
    result,
    error,
    refreshing: ownRefresh && refreshing.isLoading,
    retry: () => {
      refreshing.reset();
      start.refetch();
    },
    refresh: () => refresh(request),
  };
}
