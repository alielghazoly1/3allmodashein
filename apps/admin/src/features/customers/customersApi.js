import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

/**
 * What changes when the customer does something on the site: a new visit, online ↔ offline, a device joining or
 * leaving. An open customer page polls only the tiny presence read and reloads its insights and visits when this
 * changes — never on a timer of their own, so the page costs the server almost nothing.
 */
const presenceVersion = (presence) => `${presence.visits}|${presence.online}|${presence.activeDevices}`;
/** A conversation started or stopped waiting for the team → the conversations shown on the page reload. */
const supportVersion = (presence) => `${presence.support?.total}|${presence.support?.waitingSince?.join()}`;

/** For what the presence above reloads: not again on window focus (the presence read already does). */
export const QUIET = { refetchOnFocus: false };

export const customersApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll. arg: { limit, q, online: '1', source } */
    getCustomersList: build.infiniteQuery({ ...cursorPages('/customers'), providesTags: listTags('Customer') }),
    /** Online now + customers per source — the filters above the list. */
    getCustomersSummary: build.query({
      query: () => '/customers/summary',
      providesTags: [{ type: 'Customer', id: 'LIST' }],
    }),
    getCustomer: build.query({
      query: (id) => `/customers/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Customer', id }],
    }),
    /**
     * { online, onlineUntil, lastSeenAt, visits, activeDevices, support: { total, waitingSince[] } } — polled while the
     * customer's page is open (support: null without the support permission).
     */
    getCustomerPresence: build.query({
      query: (id) => `/customers/${id}/presence`,
      providesTags: (_result, _error, id) => [{ type: 'Customer', id }],
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        const before = customersApi.endpoints.getCustomerPresence.select(id)(getState()).data;
        try {
          const { data } = await queryFulfilled;
          if (before && presenceVersion(before) !== presenceVersion(data)) {
            dispatch(api.util.invalidateTags([{ type: 'CustomerInsights', id }, { type: 'CustomerVisits', id }]));
          }
          if (before && supportVersion(before) !== supportVersion(data)) dispatch(api.util.invalidateTags([{ type: 'Ticket', id: 'LIST' }]));
        } catch {
          // the page shows the failed request itself
        }
      },
    }),
    /** Source, devices, visits per day / hour / channel. */
    getCustomerInsights: build.query({
      query: (id) => `/customers/${id}/insights`,
      providesTags: (_result, _error, id) => [{ type: 'CustomerInsights', id }],
    }),
    /** The customer's visits, newest first. arg: { id, limit } */
    getCustomerVisits: build.infiniteQuery({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      },
      query: ({ queryArg: { id, limit }, pageParam }) => ({
        url: `/customers/${id}/visits`,
        params: { limit, ...(pageParam && { cursor: pageParam }) },
      }),
      providesTags: (_result, _error, { id }) => [{ type: 'CustomerVisits', id }],
    }),
    updateCustomer: build.mutation({
      query: ({ id, ...body }) => ({ url: `/customers/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'Customer', id }, { type: 'Customer', id: 'LIST' }, 'Activity'],
    }),
    resetCustomerPassword: build.mutation({
      query: (id) => ({ url: `/customers/${id}/reset-password`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [{ type: 'Customer', id }, 'Activity'],
    }),
  }),
});

export const {
  useGetCustomersListInfiniteQuery,
  useGetCustomersSummaryQuery,
  useGetCustomerQuery,
  useGetCustomerPresenceQuery,
  useGetCustomerInsightsQuery,
  useGetCustomerVisitsInfiniteQuery,
  useUpdateCustomerMutation,
  useResetCustomerPasswordMutation,
} = customersApi;
