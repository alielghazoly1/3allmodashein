import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

/** The GSH + who did what on it (activity log), as one object. */
const withActivity = (response) => (response.batch ? { ...response.batch, activity: response.activity ?? [] } : null);

/**
 * Every GSH action changes orders too (their status, their GSH): the order lists, counters and pages refresh with it.
 * The updated GSH comes back with the answer and goes straight into its cache.
 */
const batchAction = (build, request) =>
  build.mutation({
    query: request,
    transformResponse: (response) => ({ batch: withActivity(response), moved: response.moved ?? null, skipped: response.skipped ?? null }),
    invalidatesTags: [{ type: 'Batch', id: 'LIST' }, 'BatchSummary', 'Order', 'Summary', 'Stats', 'Customer', 'Activity'],
    async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
      const { data } = await queryFulfilled.catch(() => ({}));
      if (data?.batch) dispatch(batchesApi.util.upsertQueryData('getBatch', data.batch.id, data.batch));
    },
  });

export const batchesApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll. arg: { limit, stage, q } — stage 'open': the bags not arrived yet. */
    getBatchesList: build.infiniteQuery({ ...cursorPages('/batches'), providesTags: listTags('Batch') }),
    getBatchesSummary: build.query({ query: () => '/batches/summary', providesTags: ['BatchSummary'] }),
    getBatch: build.query({
      query: (id) => `/batches/${id}`,
      transformResponse: withActivity,
      providesTags: (_result, _error, id) => [{ type: 'Batch', id }],
    }),

    /** { orderIds, purchases: [{ number, amountSar, card }], shippingMethod, note } */
    createBatch: batchAction(build, (body) => ({ url: '/batches', method: 'POST', body })),
    /** { id, purchases: [{ id, number, amountSar, card }], shippingMethod, note, rev } — rev: the version the form opened */
    updateBatch: batchAction(build, ({ id, ...body }) => ({ url: `/batches/${id}`, method: 'PUT', body })),
    addBatchOrders: batchAction(build, ({ id, orderIds }) => ({ url: `/batches/${id}/orders`, method: 'POST', body: { orderIds } })),
    removeBatchOrder: batchAction(build, ({ id, orderId }) => ({ url: `/batches/${id}/orders/${orderId}`, method: 'DELETE' })),
    /** { id, numbers: [..], note } — one tracking number or several at once */
    addBatchTrackings: batchAction(build, ({ id, ...body }) => ({ url: `/batches/${id}/trackings`, method: 'POST', body })),
    updateBatchTracking: batchAction(build, ({ id, trackingId, ...body }) => ({ url: `/batches/${id}/trackings/${trackingId}`, method: 'PUT', body })),
    removeBatchTracking: batchAction(build, ({ id, trackingId }) => ({ url: `/batches/${id}/trackings/${trackingId}`, method: 'DELETE' })),
    /**
     * The gift cards a GSH was paid with, readable → [{ id, number, card }]. Never cached (each reveal is logged on the
     * GSH, whose log refreshes).
     */
    revealBatchCards: build.mutation({
      query: (id) => ({ url: `/batches/${id}/cards`, method: 'POST' }),
      transformResponse: (response) => response.cards ?? [],
      invalidatesTags: (_result, _error, id) => [{ type: 'Batch', id }, 'Activity'],
    }),
    markBatchInSaudi: batchAction(build, (id) => ({ url: `/batches/${id}/saudi`, method: 'POST' })),
    markBatchArrived: batchAction(build, ({ id, ...body }) => ({ url: `/batches/${id}/arrive`, method: 'POST', body })),
    deleteBatch: build.mutation({
      query: (id) => ({ url: `/batches/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Batch', id: 'LIST' }, 'BatchSummary', 'Order', 'Summary', 'Stats', 'Customer', 'Activity'],
    }),
  }),
});

export const {
  useGetBatchesListInfiniteQuery,
  useGetBatchesSummaryQuery,
  useGetBatchQuery,
  useCreateBatchMutation,
  useUpdateBatchMutation,
  useAddBatchOrdersMutation,
  useRemoveBatchOrderMutation,
  useAddBatchTrackingsMutation,
  useUpdateBatchTrackingMutation,
  useRemoveBatchTrackingMutation,
  useRevealBatchCardsMutation,
  useMarkBatchInSaudiMutation,
  useMarkBatchArrivedMutation,
  useDeleteBatchMutation,
} = batchesApi;
