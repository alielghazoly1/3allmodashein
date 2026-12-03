import { Link } from 'react-router';
import { ChevronLeft, MessageSquarePlus, MessagesSquare } from 'lucide-react';
import { SUPPORT_TOPICS, formatRelative } from '@3allmoda/shared';
import { Button, Card, EmptyState, ErrorAlert, Ltr, PageHeader, Skeleton, SupportStatusBadge, useDocumentTitle } from '@3allmoda/ui';
import { useGetMyTicketsQuery } from '../supportApi';
import { ContactOptions } from '../components/ContactSupport';

function TicketRow({ ticket }) {
  return (
    <Link
      to={`/support/${ticket.id}`}
      className="group flex items-start gap-3 rounded-3xl border border-line/80 bg-white p-4 shadow-soft transition hover:border-blush-200 hover:shadow-lift"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold">{SUPPORT_TOPICS[ticket.topic]?.label}</p>
          {ticket.order && (
            <span className="rounded-full bg-cream-200 px-2 py-0.5 text-xs font-semibold text-ink-soft">
              طلب <Ltr>{ticket.order.code}</Ltr>
            </span>
          )}
          <SupportStatusBadge status={ticket.status} />
        </div>
        <p className="mt-1.5 truncate text-sm text-ink-soft">
          <span className="font-semibold text-ink">{ticket.lastAuthor === 'staff' ? 'الدعم: ' : 'إنت: '}</span>
          {ticket.preview}
        </p>
        <p className="mt-1 text-xs text-ink-muted">{formatRelative(ticket.lastMessageAt)}</p>
      </div>
      {ticket.unread > 0 && (
        <span className="mt-1 min-w-6 rounded-full bg-blush-600 px-2 py-0.5 text-center text-xs font-bold text-white" title="رد جديد">
          {ticket.unread}
        </span>
      )}
      <ChevronLeft className="mt-1 size-5 shrink-0 text-ink-muted transition group-hover:-translate-x-0.5 group-hover:text-blush-600" />
    </Link>
  );
}

export default function SupportPage() {
  useDocumentTitle('الدعم');
  const { data: tickets, isLoading, isError, error, refetch } = useGetMyTicketsQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });

  return (
    <>
      <PageHeader
        title="الدعم وخدمة العملاء"
        description="أي سؤال أو مشكلة — ابعتلنا وفريقنا هيرد عليك في أسرع وقت."
        actions={
          <Button as={Link} to="/support/new" icon={MessageSquarePlus}>
            رسالة جديدة
          </Button>
        }
      />

      <ContactOptions />

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-bold text-ink-soft">محادثاتك مع الفريق</h2>
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
          </div>
        ) : isError ? (
          <ErrorAlert error={error} onRetry={refetch} />
        ) : tickets.length === 0 ? (
          <Card>
            <EmptyState
              icon={MessagesSquare}
              title="لسه مبعتّش أي رسالة"
              description="لو عندك سؤال عن طلب، مشكلة في الدفع أو أي حاجة — ابعتلنا والرد هيوصلك هنا."
              action={
                <Button as={Link} to="/support/new" icon={MessageSquarePlus}>
                  ابعت أول رسالة
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {tickets.map((ticket) => (
              <TicketRow key={ticket.id} ticket={ticket} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
