import { cursorPages } from '@3allmoda/ui';
import { api } from '../../app/api';

const DESK = { type: 'Sorting', id: 'DESK' };

/** Puts an order as the server just sent it into every list that shows it. */
const replaceOrder = (dispatch, getState, order) => {
  for (const args of sortingApi.util.selectCachedArgsForQuery(getState(), 'getDesk')) {
    dispatch(
      sortingApi.util.updateQueryData('getDesk', args, (draft) => {
        for (const page of draft.pages) {
          const index = page.items.findIndex((item) => item.id === order.id);
          if (index !== -1) page.items[index] = order;
        }
      }),
    );
  }
};

/** The sorting desk: the orders in our warehouse as the customers' photos — never money. */
export const sortingApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll, oldest order first. arg: { q? } — the gallery and the list share it. */
    getDesk: build.infiniteQuery({ ...cursorPages('/sorting'), providesTags: [DESK] }),
    /** → { orders, photos, found, withoutPhotos } */
    getDeskSummary: build.query({ query: () => '/sorting/summary', providesTags: ['SortingSummary'] }),
    /** «لقيتها» / taken back → the order, put into the lists as the server saved it. */
    setFound: build.mutation({
      query: ({ id, photo, found, code }) => ({ url: `/sorting/orders/${id}/found`, method: 'PUT', body: { photo, found, ...(code && { code }) } }),
      transformResponse: (response) => response.order,
      async onQueryStarted(_args, { dispatch, getState, queryFulfilled }) {
        const { data: order } = await queryFulfilled.catch(() => ({}));
        if (order) replaceOrder(dispatch, getState, order);
        else dispatch(api.util.invalidateTags([DESK])); // refused: someone changed it — show what it is now
      },
      invalidatesTags: (_result, _error, { id }) => ['SortingSummary', { type: 'Order', id }],
    }),
    /** A scanned code → { orders, similar: [{ id (photo), score, order }] } */
    scanCode: build.query({ query: (code) => ({ url: '/sorting/scan', params: { code } }), keepUnusedDataFor: 0 }),
    /** The piece in hand → { items: [{ id (photo), score, order }] }, closest first */
    searchByPhoto: build.mutation({ query: (body) => ({ url: '/sorting/search', method: 'POST', body }) }),
    /** `limit`: more than this device already failed to read, so those never hide the rest. */
    getMissingVectors: build.query({ query: (limit) => ({ url: '/sorting/vectors/missing', params: { limit } }), keepUnusedDataFor: 0 }),
    saveVectors: build.mutation({ query: (body) => ({ url: '/sorting/vectors', method: 'POST', body }) }),
  }),
});

export const { useGetDeskInfiniteQuery, useGetDeskSummaryQuery, useSetFoundMutation, useLazyScanCodeQuery, useSearchByPhotoMutation } = sortingApi;
