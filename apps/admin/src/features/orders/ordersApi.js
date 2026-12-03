import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

const LIST = { type: 'Order', id: 'LIST' };

/** The order + who did what on it (activity log), as one object. */
const withActivity = (response) => ({ ...response.order, activity: response.activity ?? [] });

/**
 * Every action returns the updated order: we write it straight into the cache
 * (no extra request) and refresh the lists, counters, stats and activity log.
 */
const orderAction = (build, request) =>
  build.mutation({
    query: request,
    transformResponse: withActivity,
    invalidatesTags: [LIST, 'Summary', 'Stats', 'Customer', 'Activity'],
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
    /** Infinite scroll. arg: { limit, status, q, handledBy, handledSince } */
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

    verifyPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/verify-payment`, method: 'POST', body })),
    rejectPayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/reject`, method: 'POST', body })),
    updatePayment: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/payment`, method: 'PATCH', body })),
    updateStatus: orderAction(build, ({ id, ...body }) => ({ url: `/orders/${id}/status`, method: 'POST', body })),
    // a bag link → the products inside it (payment reviewer); DELETE = back to the customer's link
    splitLink: orderAction(build, ({ id, index, products }) => ({ url: `/orders/${id}/links/${index}/split`, method: 'PUT', body: { products } })),
    unsplitLink: orderAction(build, ({ id, index }) => ({ url: `/orders/${id}/links/${index}/split`, method: 'DELETE' })),
    // uploadId → live upload progress of the photos (useUploadProgress)
    sortOrder: orderAction(build, ({ id, formData, uploadId }) => ({ url: `/orders/${id}/sort`, method: 'POST', body: formData, uploadId })),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrdersListInfiniteQuery,
  useGetOrdersSummaryQuery,
  useGetOrderQuery,
  useVerifyPaymentMutation,
  useRejectPaymentMutation,
  useUpdatePaymentMutation,
  useUpdateStatusMutation,
  useSortOrderMutation,
  useSplitLinkMutation,
  useUnsplitLinkMutation,
} = ordersApi;
