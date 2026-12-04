import { cursorPages, listTags } from '@3allmoda/ui';
import { api } from '../../app/api';

const LIST = { type: 'Ticket', id: 'LIST' };

const ticketAction = (build, request) =>
  build.mutation({
    query: request,
    transformResponse: (response) => response.ticket,
    // …and the customer's page: its «رسائل الدعم» badge and «مين اتعامل مع العميل»
    invalidatesTags: (ticket) => [LIST, 'TicketSummary', 'Activity', ...(ticket?.customer?.id ? [{ type: 'Customer', id: ticket.customer.id }] : [])],
    async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
      const { data: ticket } = await queryFulfilled.catch(() => ({}));
      if (ticket) dispatch(supportApi.util.upsertQueryData('getTicket', ticket.id, ticket));
    },
  });

export const supportApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** First rows only (customer and order pages). params: { limit, customer, order } */
    getTickets: build.query({
      query: (params) => ({ url: '/support', params }),
      providesTags: [LIST],
    }),
    /** Inbox — infinite scroll. arg: { limit, status, q } */
    getTicketsList: build.infiniteQuery({ ...cursorPages('/support'), providesTags: listTags('Ticket') }),
    getTicketsSummary: build.query({
      query: () => '/support/summary',
      providesTags: ['TicketSummary'],
    }),
    getTicket: build.query({
      query: (id) => `/support/${id}`,
      transformResponse: (response) => response.ticket,
      providesTags: (_result, _error, id) => [{ type: 'Ticket', id }],
    }),
    // body: JSON, or FormData with photos / a voice note (see toMessageBody); uploadId → live progress
    replyToTicket: ticketAction(build, ({ id, body, uploadId }) => ({ url: `/support/${id}/messages`, method: 'POST', body, uploadId })),
    updateTicket: ticketAction(build, ({ id, status }) => ({ url: `/support/${id}`, method: 'PATCH', body: { status } })),
  }),
});

export const {
  useGetTicketsQuery,
  useGetTicketsListInfiniteQuery,
  useGetTicketsSummaryQuery,
  useGetTicketQuery,
  useReplyToTicketMutation,
  useUpdateTicketMutation,
} = supportApi;
