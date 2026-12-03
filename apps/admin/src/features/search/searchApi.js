import { api } from '../../app/api';

export const searchApi = api.injectEndpoints({
  endpoints: (build) => ({
    globalSearch: build.query({
      query: (q) => ({ url: '/search', params: { q } }),
      keepUnusedDataFor: 30,
    }),
  }),
});

export const { useGlobalSearchQuery } = searchApi;
