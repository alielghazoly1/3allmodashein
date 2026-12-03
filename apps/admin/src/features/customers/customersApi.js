import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

export const customersApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll. arg: { limit, q } */
    getCustomersList: build.infiniteQuery({ ...cursorPages('/customers'), providesTags: listTags('Customer') }),
    getCustomer: build.query({
      query: (id) => `/customers/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Customer', id }],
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

export const { useGetCustomersListInfiniteQuery, useGetCustomerQuery, useUpdateCustomerMutation, useResetCustomerPasswordMutation } = customersApi;
