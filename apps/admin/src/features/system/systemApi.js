import { api } from '../../app/api';

/** Health of the platform's dependencies (database, image uploads). */
export const systemApi = api.injectEndpoints({
  endpoints: (build) => ({
    getSystemStatus: build.query({
      query: () => '/system',
      providesTags: ['System'],
    }),
  }),
});

export const { useGetSystemStatusQuery } = systemApi;
