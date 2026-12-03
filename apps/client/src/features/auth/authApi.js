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
    }),
  }),
});

export const { useMeQuery, useLoginMutation, useRegisterMutation, useLogoutMutation, useChangePasswordMutation } = authApi;
