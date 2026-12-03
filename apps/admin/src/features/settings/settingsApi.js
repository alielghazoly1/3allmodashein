import { api } from '../../app/api';

export const settingsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getSettings: build.query({
      query: () => '/settings',
      transformResponse: (response) => response.settings,
      providesTags: ['Settings'],
    }),
    updateSettings: build.mutation({
      query: (body) => ({ url: '/settings', method: 'PATCH', body }),
      transformResponse: (response) => response.settings,
      invalidatesTags: ['Activity'],
      async onQueryStarted(_body, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({}));
        if (data) dispatch(settingsApi.util.upsertQueryData('getSettings', undefined, data));
      },
    }),
  }),
});

export const { useGetSettingsQuery, useUpdateSettingsMutation } = settingsApi;
