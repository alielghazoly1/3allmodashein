import { Link, useParams } from 'react-router';
import { Info, Package, SearchX } from 'lucide-react';
import { SUPPORT_TOPICS, formatDateTime } from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorAlert,
  Ltr,
  MessageComposer,
  MessageThread,
  PageHeader,
  Skeleton,
  StatusBadge,
  SupportStatusBadge,
  notifyError,
  toMessageBody,
  useDocumentTitle,
  useUploadProgress,
} from '@3allmoda/ui';
import { useGetTicketQuery, useReplyToTicketMutation } from '../supportApi';
import { WhatsAppSupportButton } from '../components/ContactSupport';

function TicketSkeleton() {
  return (
    <div className="space-y-4" aria-label="جاري تحميل المحادثة">
      <Skeleton className="h-16 w-2/3 rounded-2xl" />
      <div className="space-y-3 rounded-3xl bg-cream-50/80 p-5 ring-1 ring-line">
        <Skeleton className="ms-auto h-16 w-3/5 rounded-3xl" />
        <Skeleton className="h-20 w-2/3 rounded-3xl" />
        <Skeleton className="ms-auto h-12 w-2/5 rounded-3xl" />
      </div>
      <Skeleton className="h-14 rounded-3xl" />
    </div>
  );
}

export default function TicketPage() {
  const { id } = useParams();
  const { data: ticket, isLoading, isError, error, refetch } = useGetTicketQuery(id, {
    pollingInterval: 20_000, // the team's reply shows up without refreshing
    skipPollingIfUnfocused: true,
  });
  const [reply] = useReplyToTicketMutation();
  const { uploadId, progress } = useUploadProgress();
  useDocumentTitle(ticket ? SUPPORT_TOPICS[ticket.topic]?.label : 'محادثة الدعم');

  if (isLoading) return <TicketSkeleton />;
  if (isError) {
    if (error?.status === 404 || error?.status === 422) {
      return (
        <Card>
          <EmptyState
            icon={SearchX}
            title="المحادثة دي مش موجودة"
            action={
              <Button as={Link} to="/support" variant="secondary">
                الدعم
              </Button>
            }
          />
        </Card>
      );
    }
    return <ErrorAlert error={error} onRetry={refetch} />;
  }

  const send = (payload) =>
    reply({ id: ticket.id, body: toMessageBody(payload), uploadId })
      .unwrap()
      .catch((err) => {
        notifyError(err);
        throw err;
      });

  return (
    <>
      <PageHeader
        backTo="/support"
        backLabel="الدعم"
        title={SUPPORT_TOPICS[ticket.topic]?.label}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SupportStatusBadge status={ticket.status} />
            <span className="text-sm text-ink-muted">
              <Ltr>{ticket.code}</Ltr> · بدأت {formatDateTime(ticket.createdAt)}
            </span>
          </span>
        }
        actions={
          <WhatsAppSupportButton variant="secondary" size="sm" message={`أهلاً، بخصوص محادثة الدعم رقم ${ticket.code}`}>
            واتساب
          </WhatsAppSupportButton>
        }
      />

      {ticket.order && (
        <Link
          to={`/orders/${ticket.order.id}`}
          className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-sm transition hover:border-blush-200"
        >
          <Package className="size-5 text-blush-600" />
          <span className="flex-1">
            عن طلب <Ltr className="font-bold">{ticket.order.code}</Ltr>
          </span>
          {ticket.order.status && <StatusBadge status={ticket.order.status} size="sm" />}
        </Link>
      )}

      <Card className="bg-cream-50/80">
        <CardBody>
          <MessageThread
            messages={ticket.messages}
            viewer="customer"
            renderSystemActions={() => (
              <WhatsAppSupportButton size="sm" message={`أهلاً، بخصوص محادثة الدعم رقم ${ticket.code}`}>
                كلّمنا على واتساب
              </WhatsAppSupportButton>
            )}
          />
        </CardBody>
      </Card>

      <div className="mt-4 space-y-2">
        {ticket.status === 'closed' && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <Info className="size-4" /> المحادثة دي اتقفلت — لو بعت رسالة جديدة هتتفتح تاني.
          </p>
        )}
        <MessageComposer onSend={send} progress={progress} placeholder="اكتب ردك… أو ابعت صورة أو فويس 🎤" />
      </div>
    </>
  );
}
