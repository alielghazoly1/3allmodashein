import { api } from '../../app/api';

export const statsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getOverview: build.query({
      query: (days) => ({ url: '/stats/overview', params: { days } }),
      providesTags: ['Stats'],
    }),
  }),
});

export const { useGetOverviewQuery } = statsApi;
