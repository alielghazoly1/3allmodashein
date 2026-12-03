import { api } from '../../app/api';

export const teamApi = api.injectEndpoints({
  endpoints: (build) => ({
    getTeam: build.query({
      query: () => '/team',
      transformResponse: (response) => response.items,
      // 'Activity': today's numbers on each card change with every action of the team
      providesTags: ['Team', 'Activity'],
    }),
    /** One member's work over a period. arg: { id, days: 1 | 7 | 30 } */
    getMemberStats: build.query({
      query: ({ id, days }) => ({ url: `/team/${id}/stats`, params: { days } }),
      providesTags: (_result, _error, { id }) => [{ type: 'Team', id }, 'Activity'],
    }),
    createMember: build.mutation({
      query: (body) => ({ url: '/team', method: 'POST', body }),
      invalidatesTags: ['Team', 'Activity'],
    }),
    updateMember: build.mutation({
      query: ({ id, ...body }) => ({ url: `/team/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Team', 'Activity'],
    }),
  }),
});

export const { useGetTeamQuery, useGetMemberStatsQuery, useCreateMemberMutation, useUpdateMemberMutation } = teamApi;
