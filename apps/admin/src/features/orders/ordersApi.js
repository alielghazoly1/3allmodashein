import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

const LIST = { type: 'Order', id: 'LIST' };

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
    /** Infinite scroll. arg: { limit, status, q, handledBy, handledSince, batch, shortage } */
    getOrdersList: build.infiniteQuery({ ...cursorPages('/orders'), providesTags: listTags('Order') }),
    getOrdersSummary: build.query({
      query: () => '/orders/summary',
      providesTags: ['Summary'],
    }),
    getOrder: build.query({
      query: (id) => `/orders/${id}`,
      transformResponse: withActivity,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),

    /** The riyal rates to offer while confirming a payment → { current (the owner's), recent: [rates used last] } */
    getSarRates: build.query({ query: () => '/orders/sar-rates', providesTags: ['SarRates'] }),

    // the payment reviewer: the money arrived, and how much
    verifyPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/verify-payment`, method: 'POST', body })),
    rejectPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/reject`, method: 'POST', body })),
    updatePayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/payment`, method: 'PATCH', body })),
    // «مسؤول التقسيم»: the order's price in riyals and its riyal rate (the balance is worked out by the server)
    setPricing: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/pricing`, method: 'PUT', body }), ['SarRates']),
    updateStatus: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/status`, method: 'POST', body }), ['Batch']),
    // what to buy: links, photos and notes (team only) — the whole list, from the version the editor opened
    updateProducts: orderAction(build, ({ id, rev, products }) => ({ url: `/orders/${id}/products`, method: 'PUT', body: { rev, products } })),
    // «تأكيد التقسيم»: its own step (the list as seen at `rev`), apart from confirming the money — and taken back
    confirmSplit: orderAction(build, ({ id, rev }) => ({ url: `/orders/${id}/split/confirm`, method: 'POST', body: { rev } })),
    unconfirmSplit: orderAction(build, (id) => ({ url: `/orders/${id}/split/confirm`, method: 'DELETE' })),
    // uploadId → live upload progress of the photos (useUploadProgress)
    sortOrder: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/sort`, method: 'POST', body: formData, uploadId })),
    // the waybill photo (بوليصة الشحن): a new one replaces the old one
    setWaybill: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/waybill`, method: 'PUT', body: formData, uploadId })),
    removeWaybill: orderAction(build, (id) => ({ url: `/orders/${id}/waybill`, method: 'DELETE' })),
    // the shipping team's own reference (the courier's number, a note) — team only
    updateShipment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/shipment`, method: 'PATCH', body })),
    // «النواقص» (team only): written by the sorting team, settled with how — or deleted when written by mistake
    addShortage: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/shortages`, method: 'POST', body })),
    updateShortage: orderAction(build, ({ id, shortageId, ...body }) => ({ url: `/orders/${id}/shortages/${shortageId}`, method: 'PATCH', body })),
    removeShortage: orderAction(build, ({ id, shortageId }) => ({ url: `/orders/${id}/shortages/${shortageId}`, method: 'DELETE' })),
    // a photo the customer sent, tied to the SHEIN link of the product it shows (link: null unties it)
    linkRequestImage: orderAction(build, ({ id, imageRef, link }) => ({ url: `/orders/${id}/request-images/${imageRef}`, method: 'PATCH', body: { link } })),

    /** Many orders, one step → { moved, skipped: [{ id, code, status }] } */
    bulkUpdateStatus: build.mutation({
      query: (body) => ({ url: '/orders/bulk/status', method: 'POST', body }),
      invalidatesTags: ['Order', 'Summary', 'Stats', 'Customer', 'Activity', 'Batch'],
    }),

    /** One photo of an order's products, uploaded the moment it is picked (saving the products names it). */
    uploadStaffFile: build.mutation({
      query: ({ formData, uploadId }) => ({ url: '/uploads', method: 'POST', body: formData, uploadId }),
      transformResponse: (response) => response.upload,
    }),
    discardStaffFile: build.mutation({ query: (id) => ({ url: `/uploads/${id}`, method: 'DELETE' }) }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrdersListInfiniteQuery,
  useGetOrdersSummaryQuery,
  useGetOrderQuery,
  useGetSarRatesQuery,
  useVerifyPaymentMutation,
  useRejectPaymentMutation,
  useUpdatePaymentMutation,
  useSetPricingMutation,
  useUpdateStatusMutation,
  useUpdateProductsMutation,
  useConfirmSplitMutation,
  useUnconfirmSplitMutation,
  useSortOrderMutation,
  useSetWaybillMutation,
  useRemoveWaybillMutation,
  useUpdateShipmentMutation,
  useAddShortageMutation,
  useUpdateShortageMutation,
  useRemoveShortageMutation,
  useLinkRequestImageMutation,
  useBulkUpdateStatusMutation,
  useUploadStaffFileMutation,
  useDiscardStaffFileMutation,
} = ordersApi;
