import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@3allmoda/ui';
import { sessionExpired } from './actions';
import { API_URL } from '../config';

/**
 * One RTK Query API for the whole app. Each feature adds its endpoints with
 * `api.injectEndpoints(...)` — caching, loading states and refetching come for free.
 */
export const api = createApi({
  reducerPath: 'api',
  baseQuery: createBaseQuery({
    baseUrl: API_URL,
    onUnauthorized: ({ dispatch }) => dispatch(sessionExpired()),
  }),
  tagTypes: ['Order', 'Ticket', 'Session'],
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: () => ({}),
});
