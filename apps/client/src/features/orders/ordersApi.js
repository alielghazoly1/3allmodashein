import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

const LIST = { type: 'Order', id: 'LIST' };

export const ordersApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** First rows only (e.g. picking an order in a support message). */
    getMyOrders: build.query({
      query: ({ limit = 10, scope = 'all' } = {}) => ({ url: '/orders', params: { limit, scope } }),
      providesTags: (result) => [...(result?.items ?? []).map(({ id }) => ({ type: 'Order', id })), LIST],
    }),
    /** "My orders" — more rows load while scrolling. arg: { limit, scope } */
    getMyOrdersList: build.infiniteQuery({ ...cursorPages('/orders'), providesTags: listTags('Order') }),

    getMyOrder: build.query({
      query: (id) => `/orders/${id}`,
      transformResponse: (response) => response.order,
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),

    /**
     * One file of the order being prepared (receipt, photo or voice note), sent the moment it is picked.
     * arg: { formData: { purpose, file, waveform? }, uploadId } — uploadId → live progress (useUploadProgressOf)
     */
    uploadOrderFile: build.mutation({
      query: ({ formData, uploadId }) => ({ url: '/orders/uploads', method: 'POST', body: formData, uploadId }),
      transformResponse: (response) => response.upload,
    }),
    /** A file taken off the page before sending. */
    discardOrderFile: build.mutation({
      query: (id) => ({ url: `/orders/uploads/${id}`, method: 'DELETE' }),
    }),

    /** arg: { draftId, receipt, details, images, voice } — the files by the ids their upload returned. */
    createOrder: build.mutation({
      query: (body) => ({ url: '/orders', method: 'POST', body }),
      transformResponse: (response) => response.order,
      invalidatesTags: [LIST],
      // put the new order straight into the cache → the details page opens instantly
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data: order } = await queryFulfilled.catch(() => ({}));
        if (order) dispatch(ordersApi.util.upsertQueryData('getMyOrder', order.id, order));
      },
    }),

    /** After sending: what they asked for (until the payment is confirmed) — arg: { id, details } */
    editOrderRequest: build.mutation({
      query: ({ id, details, rev }) => ({ url: `/orders/${id}/request`, method: 'PATCH', body: { details, rev } }),
      transformResponse: (response) => response.order,
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const { data: order } = await queryFulfilled.catch(() => ({}));
        if (order) dispatch(ordersApi.util.upsertQueryData('getMyOrder', id, order));
      },
    }),
    /** After sending: where to ship it (until the order reaches the warehouse) — arg: { id, address } */
    editOrderAddress: build.mutation({
      query: ({ id, address }) => ({ url: `/orders/${id}/address`, method: 'PATCH', body: { address } }),
      transformResponse: (response) => response.order,
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const { data: order } = await queryFulfilled.catch(() => ({}));
        if (order) dispatch(ordersApi.util.upsertQueryData('getMyOrder', id, order));
      },
    }),

    resubmitReceipt: build.mutation({
      query: ({ id, formData, uploadId }) => ({ url: `/orders/${id}/receipt`, method: 'POST', body: formData, uploadId }),
      transformResponse: (response) => response.order,
      invalidatesTags: [LIST],
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        const { data: order } = await queryFulfilled.catch(() => ({}));
        if (order) dispatch(ordersApi.util.upsertQueryData('getMyOrder', id, order));
      },
    }),
  }),
});

export const {
  useEditOrderRequestMutation,
  useEditOrderAddressMutation,
  useGetMyOrdersQuery,
  useGetMyOrdersListInfiniteQuery,
  useGetMyOrderQuery,
  useCreateOrderMutation,
  useResubmitReceiptMutation,
} = ordersApi;
