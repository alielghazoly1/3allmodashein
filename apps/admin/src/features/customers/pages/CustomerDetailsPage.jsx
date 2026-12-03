import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Ban, History, KeyRound, MessagesSquare, Package, SearchX, UserCheck } from 'lucide-react';
import { BRAND, PERMISSIONS as P, formatDate, formatDateTime, formatPhone, whatsappLink } from '@3allmoda/shared';
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardHeader,
  CopyButton,
  EmptyState,
  InfoRow,
  Ltr,
  PageHeader,
  Skeleton,
  WhatsAppIcon,
  notifyError,
  useDocumentTitle,
} from '@3allmoda/ui';
import { useGetCustomerQuery, useUpdateCustomerMutation } from '../customersApi';
import { OrdersTable } from '../../orders/components/OrdersTable';
import { ResetPasswordDialog } from '../components/ResetPasswordDialog';
import { Can } from '../../../components/RequirePermission';
import { useGetTicketsQuery } from '../../support/supportApi';
import { TicketsList } from '../../support/components/TicketsList';
import { usePermissions } from '../../auth/useAuth';
import { ActivityList } from '../../activity/components/ActivityList';

function CustomerTickets({ customerId }) {
  const { data, isLoading } = useGetTicketsQuery({ customer: customerId, limit: 20 });
  return (
    <Card>
      <CardHeader icon={MessagesSquare} title="رسائل الدعم" description={data ? `${data.total} محادثة` : undefined} />
      <div className="p-2">
        <TicketsList tickets={data?.items} isLoading={isLoading} hideCustomer emptyText="العميل مبعتش رسايل للدعم." />
      </div>
    </Card>
  );
}

export default function CustomerDetailsPage() {
  const { id } = useParams();
  const { data, isLoading, isError } = useGetCustomerQuery(id);
  const [updateCustomer, { isLoading: isUpdating }] = useUpdateCustomerMutation();
  const [resetOpen, setResetOpen] = useState(false);
  const { can } = usePermissions();
  useDocumentTitle(data?.customer.name ?? 'العميل');

  if (isLoading) return <Skeleton className="h-96 rounded-3xl" />;
  if (isError) {
    return (
      <Card>
        <EmptyState
          icon={SearchX}
          title="العميل ده مش موجود"
          action={
            <Button as={Link} to="/customers" variant="secondary">
              كل العملاء
            </Button>
          }
        />
      </Card>
    );
  }

  const { customer, orders } = data;

  const toggleActive = async () => {
    try {
      await updateCustomer({ id: customer.id, isActive: !customer.isActive }).unwrap();
      toast.success(customer.isActive ? 'تم إيقاف الحساب وتسجيل خروجه من كل الأجهزة' : 'تم تفعيل الحساب');
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <>
      <PageHeader backTo="/customers" backLabel="العملاء" title={customer.name} description={`عميل منذ ${formatDate(customer.createdAt)}`} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card>
          <CardBody className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={customer.name} className="size-14 text-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">{customer.name}</p>
                <p className="text-sm text-ink-soft">
                  <Ltr>{formatPhone(customer.phone)}</Ltr>
                </p>
              </div>
              <CopyButton value={customer.phone} label="نسخ الرقم" />
            </div>

            <Button
              as="a"
              href={whatsappLink(customer.phone, `أهلاً ${customer.name.split(' ')[0]} 👋\nمعاك فريق ${BRAND.name}.`)}
              target="_blank"
              rel="noopener noreferrer"
              variant="whatsapp"
              icon={WhatsAppIcon}
              fullWidth
            >
              واتساب
            </Button>

            <div className="divide-y divide-line">
              <InfoRow label="عدد الطلبات">{customer.ordersCount}</InfoRow>
              <InfoRow label="آخر طلب">{customer.lastOrderAt ? formatDateTime(customer.lastOrderAt) : '—'}</InfoRow>
              <InfoRow label="آخر دخول">{customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : '—'}</InfoRow>
              <InfoRow label="الحساب">{customer.isActive ? <span className="text-emerald-700">نشط</span> : <span className="text-rose-700">موقوف</span>}</InfoRow>
            </div>

            <Can permission={P.CUSTOMERS_MANAGE}>
              <div className="grid grid-cols-1 gap-2 border-t border-line pt-5">
                <Button variant="secondary" icon={KeyRound} onClick={() => setResetOpen(true)}>
                  كلمة مرور مؤقتة
                </Button>
                <Button variant={customer.isActive ? 'danger-soft' : 'success'} icon={customer.isActive ? Ban : UserCheck} loading={isUpdating} onClick={toggleActive}>
                  {customer.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                </Button>
              </div>
              <ResetPasswordDialog customer={customer} open={resetOpen} onClose={() => setResetOpen(false)} />
            </Can>
          </CardBody>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader icon={Package} title="طلبات العميل" description={`${orders.length} طلب — اضغط على أي طلب لتشوف مراحله`} />
            <div className="p-2 sm:p-3">
              <OrdersTable orders={orders} hideCustomer />
            </div>
          </Card>
          {can(P.SUPPORT_MANAGE) && <CustomerTickets customerId={customer.id} />}
          <Card>
            <CardHeader icon={History} title="مين اتعامل مع العميل" description="كل إجراء اتعمل على طلباته أو حسابه أو رسايله — ومين عمله." />
            <CardBody>
              <ActivityList items={data.activity ?? []} hide={['customer']} emptyText="لسه محدش من الفريق عمل أي إجراء للعميل ده." />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
