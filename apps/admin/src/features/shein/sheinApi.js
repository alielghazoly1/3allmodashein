import { api } from '../../app/api';

/**
 * «تسعير شي إن» — the API (server/src/modules/admin/shein). Every price comes in riyals; the page shows pounds at the
 * rate of getSheinStatus.
 *
 * Every reading is a job on the server (SHEIN takes seconds to answer): startSheinReading gives the job of a link or
 * a product at once — already read, being read, or just started — and getSheinJob follows it until it is over
 * (hooks/useSheinReading). Starting may cost one call of the plan; following costs nothing.
 */

/** The rate follows the owner's change. */
const patchStatus = (dispatch, changes) =>
  dispatch(
    sheinApi.util.updateQueryData('getSheinStatus', undefined, (status) => {
      Object.assign(status, changes);
    }),
  );

/** A key saved or removed: the answer is the whole new status (connected, the key's hint). */
async function replaceStatus(_arg, { dispatch, queryFulfilled }) {
  const { data } = await queryFulfilled.catch(() => ({}));
  if (data) dispatch(sheinApi.util.upsertQueryData('getSheinStatus', undefined, data));
}

/** { link } (what was pasted — a bag link is refused) or { goodsId } (another colour). */
const readingRequest = ({ link, goodsId }, fresh = false) => ({
  url: goodsId ? `/shein/products/${encodeURIComponent(goodsId)}` : '/shein/lookup',
  method: 'POST',
  body: { ...(!goodsId && { link }), ...(fresh && { fresh: true }) },
});

/** A reading started or joined: its job is put where the page follows it. */
async function followJob(_target, { dispatch, queryFulfilled }) {
  const { data } = await queryFulfilled.catch(() => ({}));
  if (!data) return;
  dispatch(sheinApi.util.upsertQueryData('getSheinJob', data.job.id, data));
}

export const sheinApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** { connected, rate, store, key?: { hint, updatedAt, unreadable } (owner) } */
    getSheinStatus: build.query({
      query: () => '/shein',
      providesTags: ['SheinStatus'],
    }),

    /**
     * { link } | { goodsId } → { job }. A query, so each link or product is started once however often the
     * page renders. Never started again by itself (useSheinReading turns off focus / reconnect): a reading that
     * failed is only read again when the team asks.
     */
    startSheinReading: build.query({
      query: (target) => readingRequest(target),
      keepUnusedDataFor: 60,
      onQueryStarted: followJob,
    }),

    /** The same, read from SHEIN again even if it was read a few minutes ago («تحديث من شي إن»). */
    refreshSheinReading: build.mutation({
      query: (target) => readingRequest(target, true),
      onQueryStarted: followJob,
    }),

    /** { job: { id, kind, state: 'pending' | 'ready' | 'failed', startedAt, preview?, result?, error? } } */
    getSheinJob: build.query({
      query: (id) => `/shein/jobs/${encodeURIComponent(id)}`,
      keepUnusedDataFor: 600,
    }),

    /** Owner: one riyal in pounds. */
    setSarRate: build.mutation({
      query: (body) => ({ url: '/shein/rate', method: 'PATCH', body }),
      invalidatesTags: ['Activity', 'Settings'],
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({}));
        if (data) patchStatus(dispatch, { rate: data.rate });
      },
    }),

    /** Owner: crawlora's key ({ apiKey }) → the new status (the key never comes back, only its hint). */
    setSheinKey: build.mutation({
      query: (body) => ({ url: '/shein/key', method: 'PATCH', body }),
      invalidatesTags: ['Activity'],
      onQueryStarted: replaceStatus,
    }),

    /** Owner: forget crawlora's key (SHEIN can't be read until a new one is set). */
    removeSheinKey: build.mutation({
      query: () => ({ url: '/shein/key', method: 'DELETE' }),
      invalidatesTags: ['Activity'],
      onQueryStarted: replaceStatus,
    }),
  }),
});

export const {
  useGetSheinStatusQuery,
  useStartSheinReadingQuery,
  useRefreshSheinReadingMutation,
  useSetSarRateMutation,
  useSetSheinKeyMutation,
  useRemoveSheinKeyMutation,
} = sheinApi;
