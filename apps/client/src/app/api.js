import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@3allmoda/ui';
import { sessionExpired } from './actions';

/**
 * One RTK Query API for the whole app. Each feature adds its endpoints with
 * `api.injectEndpoints(...)` — caching, loading states and refetching come for free.
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery: createBaseQuery({
    baseUrl: import.meta.env.VITE_API_URL || '/api',
    onUnauthorized: ({ dispatch }) => dispatch(sessionExpired()),
  }),
  tagTypes: ['Order', 'Ticket', 'Session'],
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: () => ({}),
});
