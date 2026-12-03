import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, CheckCheck, Package, RotateCcw, SearchX } from 'lucide-react';
import { SUPPORT_TOPICS, formatDateTime } from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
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
import { useGetTicketQuery, useReplyToTicketMutation, useUpdateTicketMutation } from '../supportApi';
import { CustomerCard } from '../../orders/components/CustomerCard';

const QUICK_REPLIES = [
  'أهلاً بيك 👋 بنراجع طلبك ونرد عليك حالاً.',
  'تم تأكيد الدفع ✅ وطلبك في انتظار الوصول لمخازننا.',
  'طلبك وصل المخزن وجاري فرزه 📦',
  'ممكن تبعتلنا صورة أوضح للوصل؟',
  'طلبك خرج مع شركة الشحن 🚚 وهيوصلك قريب.',
];

export default function SupportTicketPage() {
  const { id } = useParams();
  const { data: ticket, isLoading, isError, error, refetch } = useGetTicketQuery(id, { pollingInterval: 15_000, skipPollingIfUnfocused: true });
  const [reply] = useReplyToTicketMutation();
  const [updateTicket, { isLoading: updating }] = useUpdateTicketMutation();
  const { uploadId, progress } = useUploadProgress();
  useDocumentTitle(ticket ? `محادثة ${ticket.code}` : 'محادثة الدعم');

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Skeleton className="h-96 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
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
      .then(() => toast.success(payload.voice ? 'اتبعت الفويس — العميل هيسمعه في الموقع' : 'اتبعت الرد — العميل هيشوفه في الموقع'))
      .catch((err) => {
        notifyError(err);
        throw err;
      });

  const setStatus = (status) =>
    updateTicket({ id: ticket.id, status })
      .unwrap()
      .then(() => toast.success(status === 'closed' ? 'المحادثة اتقفلت' : 'المحادثة اتفتحت تاني'))
      .catch(notifyError);

  return (
    <>
      <PageHeader
        backTo="/support"
        backLabel="الدعم"
        title={
          <span className="flex flex-wrap items-center gap-3">
            {SUPPORT_TOPICS[ticket.topic]?.label}
            <SupportStatusBadge status={ticket.status} audience="admin" />
          </span>
        }
        description={`${ticket.code} · بدأت ${formatDateTime(ticket.createdAt)}`}
        actions={
          ticket.status === 'closed' ? (
            <Button variant="secondary" icon={RotateCcw} loading={updating} onClick={() => setStatus('open')}>
              فتح تاني
            </Button>
          ) : (
            <Button variant="success" icon={CheckCheck} loading={updating} onClick={() => setStatus('closed')}>
              تم الحل — اقفلها
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="bg-cream-50/80">
            <CardBody>
              <MessageThread messages={ticket.messages} viewer="staff" customerLabel={ticket.customer?.name} />
            </CardBody>
          </Card>
          <MessageComposer
            onSend={send}
            progress={progress}
            templates={QUICK_REPLIES}
            placeholder="اكتب ردك للعميل… أو ابعت صورة / فويس (Ctrl + Enter للإرسال)"
          />
        </div>

        <div className="space-y-5 lg:sticky lg:top-24">
          {ticket.customer?.name && <CustomerCard customer={ticket.customer} orderCode={ticket.order?.code} />}
          {ticket.order && (
            <Card>
              <CardHeader icon={Package} title="الطلب" />
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Ltr className="text-lg font-extrabold tracking-wide">{ticket.order.code}</Ltr>
                  {ticket.order.status && <StatusBadge status={ticket.order.status} />}
                </div>
                <Button as={Link} to={`/orders/${ticket.order.id}`} variant="secondary" iconEnd={ArrowLeft} fullWidth>
                  تفاصيل الطلب ومراحله
                </Button>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
