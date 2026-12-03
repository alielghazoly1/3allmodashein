import { api } from '../../app/api';

export const authApi = api.injectEndpoints({
  endpoints: (build) => ({
    me: build.query({
      query: () => '/auth/me',
      transformResponse: (response) => response.user,
    }),
    login: build.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      transformResponse: (response) => response.user,
    }),
    register: build.mutation({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
      transformResponse: (response) => response.user,
    }),
    logout: build.mutation({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    changePassword: build.mutation({
      query: (body) => ({ url: '/auth/password', method: 'PATCH', body }),
      invalidatesTags: ['Session'], // every other device was signed out
    }),

    /* «الأجهزة المسجّل منها» */
    getSessions: build.query({
      query: () => '/auth/sessions',
      transformResponse: (response) => response.items,
      providesTags: ['Session'],
    }),
    revokeSession: build.mutation({
      query: (id) => ({ url: `/auth/sessions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Session'],
    }),
    revokeOtherSessions: build.mutation({
      query: () => ({ url: '/auth/sessions/others', method: 'DELETE' }),
      invalidatesTags: ['Session'],
    }),
  }),
});

export const {
  useMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useGetSessionsQuery,
  useRevokeSessionMutation,
  useRevokeOtherSessionsMutation,
} = authApi;
