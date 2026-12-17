import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

const LIST = { type: 'Order', id: 'LIST' };
/** The sorting desk shows the orders waiting in the warehouse. */
const SORTING = ['Sorting', 'SortingSummary'];

/** The order + who did what on it (activity log), as one object. */
const withActivity = (response) => ({ ...response.order, activity: response.activity ?? [] });

/**
 * Every action returns the updated order: we write it straight into the cache
 * (no extra request) and refresh the lists, counters, stats and activity log.
 */
const orderAction = (build, request, extraTags = []) =>
  build.mutation({
    query: request,
    transformResponse: withActivity,
    invalidatesTags: [LIST, 'Summary', 'Stats', 'Customer', 'Activity', ...extraTags],
    async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
      const { data: order } = await queryFulfilled.catch(() => ({}));
      if (order) dispatch(ordersApi.util.upsertQueryData('getOrder', order.id, order));
    },
  });

export const ordersApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** First rows only (dashboard widget). params: { limit, status } */
    getOrders: build.query({
      query: (params) => ({ url: '/orders', params }),
      providesTags: (result) => [...(result?.items ?? []).map(({ id }) => ({ type: 'Order', id })), LIST],
    }),
    /** Infinite scroll. arg: { limit, status, q, handledBy, handledSince, batch } */
    getOrdersList: build.infiniteQuery({ ...cursorPages('/orders'), providesTags: listTags('Order') }),
    getOrdersSummary: build.query({
      query: () => '/orders/summary',
      providesTags: ['Summary'],
    }),
    /** The shipping desk: { orders, remaining, unpriced, governorates: [{ name, count }] } */
    getShippingSummary: build.query({ query: (status) => ({ url: '/orders/shipping-summary', params: { status } }), providesTags: ['Summary'] }),
    getOrder: build.query({
      query: (id) => `/orders/${id}`,
      transformResponse: withActivity,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),

    /**
     * The riyal rates to offer while pricing → { current (the owner's), recent: [rates used last],
     * depositPlans: { plans: [{ percent, rate }], updatedBy, updatedAt } }
     */
    getSarRates: build.query({ query: () => '/orders/sar-rates', providesTags: ['SarRates'] }),
    /** «خطط الديبوزيت» — the whole list; shown at once, put back if the server refuses it. */
    setDepositPlans: build.mutation({
      query: (body) => ({ url: '/orders/deposit-plans', method: 'PUT', body }),
      async onQueryStarted({ plans }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          ordersApi.util.updateQueryData('getSarRates', undefined, (draft) => {
            draft.depositPlans = { ...draft.depositPlans, plans: [...plans].sort((a, b) => a.percent - b.percent) };
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            ordersApi.util.updateQueryData('getSarRates', undefined, (draft) => {
              draft.depositPlans = data;
            }),
          );
        } catch {
          patch.undo();
        }
      },
      invalidatesTags: ['Activity', 'SheinStatus'],
    }),

    // the payment reviewer: the money arrived, and how much
    verifyPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/verify-payment`, method: 'POST', body })),
    rejectPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/reject`, method: 'POST', body })),
    updatePayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/payment`, method: 'PATCH', body })),
    // «مسؤول التسعير»: the order's price in riyals, its riyal rate and how many products (the balance is the server's)
    setPricing: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/pricing`, method: 'PUT', body }), ['SarRates']),
    updateStatus: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/status`, method: 'POST', body }), ['Batch', ...SORTING]),
    // uploadId → live upload progress of the photos (useUploadProgress)
    sortOrder: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/sort`, method: 'POST', body: formData, uploadId }), SORTING),
    // the waybill photo (بوليصة الشحن): a new one replaces the old one
    setWaybill: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/waybill`, method: 'PUT', body: formData, uploadId })),
    removeWaybill: orderAction(build, (id) => ({ url: `/orders/${id}/waybill`, method: 'DELETE' })),
    // the shipping team's own reference (the courier's number, a note) — team only
    updateShipment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/shipment`, method: 'PATCH', body })),
    // «النواقص» (team only): written by the sorting team, settled with how — or deleted when written by mistake
    // what the customer asked for, changed by the team (orders:edit) — FormData: details, keep, reason, rev, images
    editOrderRequest: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/request`, method: 'PUT', body: formData, uploadId }), SORTING),
    revertOrderEdit: orderAction(build, ({ id, editId }) => ({ url: `/orders/${id}/request/edits/${editId}/revert`, method: 'POST', body: {} }), SORTING),
    // «النواقص» (anyone in the company): the order's page and the shortages page (its rows are orders: refreshed by LIST)
    addShortage: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/shortages`, method: 'POST', body }), ['ShortageSummary']),
    updateShortage: orderAction(
      build,
      ({ id, shortageId, ...body }) => ({ url: `/orders/${id}/shortages/${shortageId}`, method: 'PATCH', body }),
      ['ShortageSummary'],
    ),
    removeShortage: orderAction(build, ({ id, shortageId }) => ({ url: `/orders/${id}/shortages/${shortageId}`, method: 'DELETE' }), ['ShortageSummary']),

    /** Many orders, one step → { moved, skipped: [{ id, code, status }] } */
    bulkUpdateStatus: build.mutation({
      query: (body) => ({ url: '/orders/bulk/status', method: 'POST', body }),
      invalidatesTags: ['Order', 'Summary', 'Stats', 'Customer', 'Activity', 'Batch'],
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrdersListInfiniteQuery,
  useGetOrdersSummaryQuery,
  useGetShippingSummaryQuery,
  useGetOrderQuery,
  useGetSarRatesQuery,
  useSetDepositPlansMutation,
  useVerifyPaymentMutation,
  useRejectPaymentMutation,
  useUpdatePaymentMutation,
  useSetPricingMutation,
  useUpdateStatusMutation,
  useSortOrderMutation,
  useSetWaybillMutation,
  useRemoveWaybillMutation,
  useUpdateShipmentMutation,
  useEditOrderRequestMutation,
  useRevertOrderEditMutation,
  useAddShortageMutation,
  useUpdateShortageMutation,
  useRemoveShortageMutation,
  useBulkUpdateStatusMutation,
} = ordersApi;
