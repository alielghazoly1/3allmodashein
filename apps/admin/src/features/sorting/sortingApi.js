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
    /** A photo of the piece (a File) → { items: [{ id (photo), score, order }], waiting }, closest first */
    searchByPhoto: build.mutation({
      query: (file) => {
        const body = new FormData();
        body.append('piece', file);
        return { url: '/sorting/visual/search', method: 'POST', body };
      },
    }),
    /** Wakes up search by photo on the server, so the first search doesn't wait for it. */
    visualReady: build.query({ query: () => '/sorting/visual/ready', keepUnusedDataFor: 0 }),
    /** A few seconds of reading the photos not read yet → { left, total } */
    preparePhotos: build.mutation({ query: () => ({ url: '/sorting/visual/prepare', method: 'POST' }) }),
  }),
});

export const { useGetDeskInfiniteQuery, useGetDeskSummaryQuery, useSetFoundMutation, useLazyScanCodeQuery, useSearchByPhotoMutation, useVisualReadyQuery } = sortingApi;
