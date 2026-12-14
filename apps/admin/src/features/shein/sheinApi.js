import { api } from '../../app/api';

/**
 * «تسعير شي إن» — the API (server/src/modules/admin/shein). Every price comes in riyals; the page shows pounds at the
 * rate of getSheinStatus.
 *
 * SHEIN is slow to read the first time (about a minute for a product, up to three for a bag), so every reading is a
 * job on the server: startSheinReading gives the job of a link or a product at once — already read, being read, or
 * just started — and getSheinJob follows it until it is over (hooks/useSheinReading). Starting may cost one call of
 * the monthly plan; following costs nothing.
 */

/** The page's counter of the plan's calls follows every answer; the rate follows the owner's change. */
const patchStatus = (dispatch, changes) =>
  dispatch(
    sheinApi.util.updateQueryData('getSheinStatus', undefined, (status) => {
      Object.assign(status, changes);
    }),
  );

/** A key saved or removed: the answer is the whole new status (connected, quota forgotten, the key's hint). */
async function replaceStatus(_arg, { dispatch, queryFulfilled }) {
  const { data } = await queryFulfilled.catch(() => ({}));
  if (data) dispatch(sheinApi.util.upsertQueryData('getSheinStatus', undefined, data));
}

/**
 * { link } (what was pasted — productOnly: the customers' tool, a bag link is refused) or { goodsId } (another colour,
 * a bag item's sizes).
 */
const readingRequest = ({ link, goodsId, productOnly }, fresh = false) => ({
  url: goodsId ? `/shein/products/${encodeURIComponent(goodsId)}` : '/shein/lookup',
  method: 'POST',
  body: { ...(!goodsId && { link, ...(productOnly && { productOnly: true }) }), ...(fresh && { fresh: true }) },
});

/** A reading started or joined: its job is put where the page follows it. */
async function followJob(_target, { dispatch, queryFulfilled }) {
  const { data } = await queryFulfilled.catch(() => ({}));
  if (!data) return;
  dispatch(sheinApi.util.upsertQueryData('getSheinJob', data.job.id, data));
  if (data.quota) patchStatus(dispatch, { quota: data.quota });
}

export const sheinApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** { connected, rate, quota: { limit, remaining, resetsAt } | null, store } */
    getSheinStatus: build.query({
      query: () => '/shein',
      providesTags: ['SheinStatus'],
    }),

    /**
     * { link, productOnly? } | { goodsId } → { job, quota? }. A query, so each link or product is started once however often the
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

    /** { job: { id, kind, state: 'pending' | 'ready' | 'failed', startedAt, preview?, result?, error? }, quota? } */
    getSheinJob: build.query({
      query: (id) => `/shein/jobs/${encodeURIComponent(id)}`,
      keepUnusedDataFor: 600,
      async onQueryStarted(_id, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({}));
        if (data?.quota) patchStatus(dispatch, { quota: data.quota });
      },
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

    /** Owner: a provider's key ({ provider: 'omkar' | 'crawlora', apiKey }) → the new status (the key never comes back, only its hint). */
    setSheinKey: build.mutation({
      query: ({ provider, apiKey }) => ({ url: `/shein/keys/${provider}`, method: 'PATCH', body: { apiKey } }),
      invalidatesTags: ['Activity'],
      onQueryStarted: replaceStatus,
    }),

    /** Owner: forget a provider's dashboard key (omkar: the server's own key, if any, is used again). */
    removeSheinKey: build.mutation({
      query: (provider) => ({ url: `/shein/keys/${provider}`, method: 'DELETE' }),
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
