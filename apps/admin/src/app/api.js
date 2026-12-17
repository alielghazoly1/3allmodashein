import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@3allmoda/ui';
import { sessionExpired } from './actions';

/** Dashboard API — every feature injects its own endpoints. */
export const api = createApi({
  reducerPath: 'api',
  baseQuery: createBaseQuery({
    baseUrl: `${import.meta.env.VITE_API_URL || '/api'}/admin`,
    onUnauthorized: ({ dispatch }) => dispatch(sessionExpired()),
  }),
  tagTypes: [
    'Order',
    'SarRates',
    'Summary',
    'Customer',
    'CustomerInsights',
    'CustomerVisits',
    'Team',
    'Stats',
    'Ticket',
    'TicketSummary',
    'System',
    'Activity',
    'Settings',
    'Session',
    'Batch',
    'BatchSummary',
    'SheinStatus',
    'ShortageSummary',
    'Sorting',
    'SortingSummary',
  ],
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: () => ({}),
});
