import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

/**
 * «النواقص» — the orders with something missing, for anyone working in the company. Its rows are orders: every order
 * action (ordersApi) refreshes them; adding, settling or deleting a shortage refreshes the counts too.
 */
export const shortagesApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll. arg: { limit, state: 'open' | 'resolved', q } */
    getShortagesList: build.infiniteQuery({ ...cursorPages('/shortages'), providesTags: listTags('Order') }),
    /** → { open, resolved } (orders) — the menu's badge is the open ones. */
    getShortagesSummary: build.query({ query: () => '/shortages/summary', providesTags: ['ShortageSummary'] }),
  }),
});

export const { useGetShortagesListInfiniteQuery, useGetShortagesSummaryQuery } = shortagesApi;
