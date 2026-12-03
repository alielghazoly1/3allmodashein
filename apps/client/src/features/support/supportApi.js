import { api } from '../../app/api';

const LIST = { type: 'Ticket', id: 'LIST' };
const UNREAD = { type: 'Ticket', id: 'UNREAD' };

/** Writes the fresh conversation into the cache → no extra request after sending. */
const cacheTicket = async (_arg, { dispatch, queryFulfilled }) => {
  const { data: ticket } = await queryFulfilled.catch(() => ({}));
  if (ticket) dispatch(supportApi.util.upsertQueryData('getTicket', ticket.id, ticket));
};

export const supportApi = api.injectEndpoints({
  endpoints: (build) => ({
    getMyTickets: build.query({
      query: () => '/support/tickets',
      transformResponse: (response) => response.items,
      providesTags: [LIST],
    }),
    getUnreadSupport: build.query({
      query: () => '/support/unread',
      transformResponse: (response) => response.unread,
      providesTags: [UNREAD],
    }),
    getTicket: build.query({
      query: (id) => `/support/tickets/${id}`,
      transformResponse: (response) => response.ticket,
      providesTags: (_result, _error, id) => [{ type: 'Ticket', id }],
      // opening a conversation marks the team's replies as read → refresh the badge
      async onQueryStarted(_id, { dispatch, queryFulfilled }) {
        await queryFulfilled.catch(() => null);
        dispatch(supportApi.util.invalidateTags([UNREAD, LIST]));
      },
    }),
    // body: JSON, or FormData with photos / a voice note (see toMessageBody); uploadId → live progress
    createTicket: build.mutation({
      query: ({ body, uploadId }) => ({ url: '/support/tickets', method: 'POST', body, uploadId }),
      transformResponse: (response) => response.ticket,
      invalidatesTags: [LIST],
      onQueryStarted: cacheTicket,
    }),
    replyToTicket: build.mutation({
      query: ({ id, body, uploadId }) => ({ url: `/support/tickets/${id}/messages`, method: 'POST', body, uploadId }),
      transformResponse: (response) => response.ticket,
      invalidatesTags: [LIST],
      onQueryStarted: cacheTicket,
    }),
  }),
});

export const { useGetMyTicketsQuery, useGetUnreadSupportQuery, useGetTicketQuery, useCreateTicketMutation, useReplyToTicketMutation } =
  supportApi;
