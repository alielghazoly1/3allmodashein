import { cursorPages } from '@3allmoda/ui';
import { api } from '../../app/api';

export const activityApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** Infinite scroll. arg: { limit, actor, group, action, order, customer, from, to } */
    getActivityList: build.infiniteQuery({ ...cursorPages('/activity'), providesTags: ['Activity'] }),
  }),
});

export const { useGetActivityListInfiniteQuery } = activityApi;
