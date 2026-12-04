import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { Activity, Compass, History, MessagesSquare, Package, SearchX, Smartphone, UserCog, UsersRound } from 'lucide-react';
import { ORDERS, PERMISSIONS as P, formatCount, formatDate, formatRelative, isActiveOrder } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, EmptyState, PageHeader, Skeleton, useDocumentTitle } from '@3allmoda/ui';
import { useGetCustomerPresenceQuery, useGetCustomerQuery } from '../customersApi';
import { CustomerContactCard } from '../components/CustomerContactCard';
import { AccountPanel } from '../components/AccountPanel';
import {
  DevicesSummary,
  LateOrdersBadge,
  SiteActivitySummary,
  SourceSummary,
  SupportBadge,
  SupportSummary,
  TeamActivitySummary,
  VisitsSummary,
} from '../components/SectionSummaries';
import { AcquisitionDetails } from '../tracking/AcquisitionDetails';
import { DevicesList } from '../tracking/DevicesList';
import { PresenceBadge } from '../tracking/Presence';
import { SiteActivity } from '../tracking/SiteActivity';
import { VisitsLog } from '../tracking/VisitsLog';
import { OrdersTable } from '../../orders/components/OrdersTable';
import { useGetTicketsQuery } from '../../support/supportApi';
import { TicketsList } from '../../support/components/TicketsList';
import { usePermissions } from '../../auth/useAuth';
import { ActivityList } from '../../activity/components/ActivityList';
import { CollapsibleCard } from '../../../components/CollapsibleCard';
import { useUrlState } from '../../../hooks/useUrlState';

/**
 * «Online now» and the «رسائل الدعم» badge stay live while the page is on screen: one tiny read every 20 seconds
 * (none while the tab is in the background). What an open section shows reloads only when that read says it changed.
 */
const PRESENCE_LIVE = { pollingInterval: 20_000, skipPollingIfUnfocused: true, refetchOnMountOrArgChange: 10 };

/**
 * The open sections live in the address (?open=support.visits): back from one of the orders, they are still open.
 * Opening one never scrolls the page.
 */
const OPEN_SECTIONS = { open: '' };
const IN_PLACE = { preventScrollReset: true };

function scrollToSection(key) {
  const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  requestAnimationFrame(() => document.getElementById(`section-${key}`)?.scrollIntoView({ behavior, block: 'start' }));
}

/** { opened, setOpen(key, open), reveal(key) } — `reveal` opens a section, then scrolls to it once it is open. */
function useOpenSections() {
  const [{ open }, setState] = useUrlState(OPEN_SECTIONS, IN_PLACE);
  const opened = useMemo(() => new Set(open.split('.').filter(Boolean)), [open]);
  const setOpen = useCallback(
    (key, value) => {
      const next = new Set(opened);
      if (value) next.add(key);
      else next.delete(key);
      setState({ open: [...next].join('.') });
    },
    [opened, setState],
  );

  // scrolled to only after it rendered open: before, the page may be too short to bring it up
  const revealing = useRef(null);
  useEffect(() => {
    if (!revealing.current || !opened.has(revealing.current)) return;
    scrollToSection(revealing.current);
    revealing.current = null;
  }, [opened]);
  const reveal = useCallback(
    (key) => {
      if (opened.has(key)) {
        scrollToSection(key);
        return;
      }
      revealing.current = key;
      setOpen(key, true);
    },
    [opened, setOpen],
  );

  return { opened, setOpen, reveal };
}

function CustomerTickets({ customerId }) {
  const { data, isLoading } = useGetTicketsQuery({ customer: customerId, limit: 20 });
  return (
    <div className="p-2">
      <TicketsList tickets={data?.items} isLoading={isLoading} hideCustomer emptyText="العميل مبعتش رسايل للدعم." />
    </div>
  );
}

/** "4 طلبات · 2 لسه شغالين — اضغط على أي طلب عشان تفتحه وتشتغل عليه" (the hint only where there is room for it) */
function ordersDescription(orders) {
  if (!orders.length) return undefined;
  const active = orders.filter((order) => isActiveOrder(order.status)).length;
  const working = active === 0 ? 'كلها خلصت' : active === 1 ? 'واحد لسه شغال' : `${active} لسه شغالين`;
  return (
    <>
      {formatCount(orders.length, ORDERS)} · {working}
      <span className="max-sm:hidden"> — اضغط على أي طلب عشان تفتحه وتشتغل عليه</span>
    </>
  );
}

/**
 * A customer's page is about their orders: they come first, full width, each one a tap away. Everything else — their
 * messages, who handled them, their visits, devices and account — is a closed section with a one-line summary, opened
 * on demand; a red number on a section (and at the top) says when something there waits for the team.
 */
export default function CustomerDetailsPage() {
  const { id } = useParams();
  const { data, isLoading, isError } = useGetCustomerQuery(id);
  const presence = useGetCustomerPresenceQuery(id, PRESENCE_LIVE);
  const { opened, setOpen, reveal } = useOpenSections();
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

  const { customer, orders, activity = [], devices = 0 } = data;
  const canSupport = can(P.SUPPORT_MANAGE);
  const support = presence.data?.support;
  // an open section takes the whole row; closed ones sit two by two on wide screens
  const section = (key) => ({
    id: `section-${key}`,
    open: opened.has(key),
    onToggle: () => setOpen(key, !opened.has(key)),
    className: opened.has(key) ? 'lg:col-span-2' : undefined,
  });

  return (
    <>
      <PageHeader
        backTo="/customers"
        backLabel="العملاء"
        title={customer.name}
        description={`عميل من ${formatDate(customer.createdAt)}`}
        actions={<PresenceBadge presence={presence.data} />}
      />

      <div className="space-y-5">
        <CustomerContactCard
          customer={customer}
          orders={orders}
          support={canSupport ? support : null}
          onShowOrders={() => scrollToSection('orders')}
          onShowSupport={() => reveal('support')}
        />

        <Card id="section-orders" className="scroll-mt-24">
          <CardHeader icon={Package} title="طلبات العميل" description={ordersDescription(orders)} action={<LateOrdersBadge orders={orders} />} />
          <div className="p-2 sm:p-3">
            <OrdersTable orders={orders} hideCustomer flagLate emptyText="العميل لسه ما طلبش أي حاجة." />
          </div>
        </Card>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {canSupport && (
            <CollapsibleCard
              {...section('support')}
              icon={MessagesSquare}
              title="رسائل الدعم"
              summary={<SupportSummary support={support} />}
              badge={<SupportBadge support={support} />}
            >
              <CustomerTickets customerId={customer.id} />
            </CollapsibleCard>
          )}
          <CollapsibleCard
            {...section('team')}
            icon={UsersRound}
            title="مين اتعامل مع العميل"
            summary={<TeamActivitySummary activity={activity} />}
            description="كل إجراء اتعمل على طلباته أو حسابه أو رسايله — ومين عمله."
          >
            <CardBody>
              <ActivityList items={activity} hide={['customer']} emptyText="لسه محدش من الفريق عمل أي إجراء للعميل ده." />
            </CardBody>
          </CollapsibleCard>
          <CollapsibleCard
            {...section('activity')}
            icon={Activity}
            title="نشاطه على الموقع"
            summary={<SiteActivitySummary presence={presence.data} />}
            description="بيفتح الموقع قد إيه، بيقعد قد إيه، وبيدخل إمتى."
          >
            <SiteActivity customerId={customer.id} />
          </CollapsibleCard>
          <CollapsibleCard
            {...section('visits')}
            icon={History}
            title="سجل الزيارات"
            summary={<VisitsSummary presence={presence.data} />}
            description="كل مرة فتح فيها الموقع: إمتى، قعد قد إيه، جه منين، من أنهي جهاز ومن أنهي بلد."
          >
            <VisitsLog customerId={customer.id} />
          </CollapsibleCard>
          <CollapsibleCard
            {...section('source')}
            icon={Compass}
            title="جه منين"
            summary={<SourceSummary source={customer.source} />}
            description="أول مكان عرف منه الموقع، قبل ما يعمل الحساب."
          >
            <AcquisitionDetails customerId={customer.id} createdAt={customer.createdAt} />
          </CollapsibleCard>
          <CollapsibleCard
            {...section('devices')}
            icon={Smartphone}
            title="أجهزته"
            summary={<DevicesSummary devices={devices} />}
            description="الموبايلات والأجهزة اللي مسجّل منها. البلد بيتعرف من شبكة النت (لو فاتح VPN هيبان بلد الـ VPN)."
          >
            <DevicesList customerId={customer.id} />
          </CollapsibleCard>
          <CollapsibleCard
            {...section('account')}
            icon={UserCog}
            title="الحساب"
            summary={
              customer.isActive ? (
                `مفعّل · آخر تسجيل دخول ${customer.lastLoginAt ? formatRelative(customer.lastLoginAt) : '—'}`
              ) : (
                <span className="font-semibold text-rose-700">موقوف — مش هيقدر يدخل لحد ما يتفعّل</span>
              )
            }
          >
            <AccountPanel customer={customer} />
          </CollapsibleCard>
        </div>
      </div>
    </>
  );
}
