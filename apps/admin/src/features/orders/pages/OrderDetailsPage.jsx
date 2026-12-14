import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, Camera, History, MessagesSquare, NotebookPen, PackageX, Route, SearchX, Split, Truck, UserRound } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, PHOTOS, PRODUCTS, formatCount, formatDateTime, formatMoney, formatRelative } from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CopyButton,
  EmptyState,
  ErrorAlert,
  ImageViewer,
  Ltr,
  OrderTimeline,
  RemoteImage,
  Skeleton,
  StatusBadge,
  cn,
  useDocumentTitle,
} from '@3allmoda/ui';
import { useGetOrderQuery } from '../ordersApi';
import { ActivityList } from '../../activity/components/ActivityList';
import { usePermissions } from '../../auth/useAuth';
import { OrderActions } from '../components/OrderActions';
import { CustomerCard } from '../components/CustomerCard';
import { PaymentCard } from '../components/PaymentCard';
import { LinksCard } from '../components/LinksCard';
import { RequestCard } from '../components/RequestCard';
import { ProductsCard } from '../products/ProductsCard';
import { ProductsEditorDialog } from '../products/ProductsEditorDialog';
import { ShortagesCard } from '../shortages/ShortagesCard';
import { useCanSplitProducts } from '../products/useCanSplitProducts';
import { WaybillSlot } from '../../shipping/components/WaybillSlot';
import { ShipmentInfo } from '../../shipping/components/ShipmentInfo';
import { GshChip } from '../../batches/components/BatchBadges';
import { CollapsibleCard } from '../../../components/CollapsibleCard';
import { useGetTicketsQuery } from '../../support/supportApi';
import { TicketsList } from '../../support/components/TicketsList';

const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };

/**
 * The warehouse team's view of an order (sorting and photos only): the customer's name, what to check and the photos —
 * no money, no customer card, no conversations, no log; the journey folded away.
 */
const isWarehouseFocus = (can) =>
  can(P.WAREHOUSE_MANAGE) && ![P.PAYMENTS_REVIEW, P.BATCHES_MANAGE, P.SHIPPING_MANAGE, P.ADMINS_MANAGE, P.FINANCE_READ].some(can);

/** Support conversations the customer opened about this order (shown only if there are any). */
function OrderTickets({ orderId }) {
  const { data } = useGetTicketsQuery({ order: orderId, limit: 10 });
  if (!data?.items.length) return null;
  return (
    <Card>
      <CardHeader icon={MessagesSquare} title="رسائل العميل عن الطلب ده" />
      <div className="p-2">
        <TicketsList tickets={data.items} hideCustomer />
      </div>
    </Card>
  );
}

/**
 * The shipment, once the order is sorted: the waybill photo (the customer sees it once it ships) and the shipping
 * team's own reference — the courier's number, a note (team only).
 */
function ShipmentCard({ order, onView }) {
  const { can } = usePermissions();
  if (![S.SORTED, S.SHIPPING, S.DELIVERED].includes(order.status)) return null;
  const canShip = can(P.SHIPPING_MANAGE);
  return (
    <Card>
      <CardHeader icon={Truck} title="الشحن" description="صورة البوليصة — العميل بيشوفها أول ما الطلب يتسلم لشركة الشحن." />
      <CardBody className="space-y-3 pt-4">
        <WaybillSlot order={order} canEdit={canShip} onView={onView} />
        <ShipmentInfo order={order} canEdit={canShip} />
      </CardBody>
    </Card>
  );
}

/**
 * «صورة الدفع» on top of the page (whoever sees money): the receipt as a small square — a tap opens it — and how much
 * came, once the payment is checked.
 */
function ReceiptChip({ order, onView }) {
  if (!order.receipt) return null;
  const amount = order.payment?.receivedAmount;
  const remaining = order.payment?.balance?.remaining;
  const rejected = order.status === S.REJECTED;
  return (
    <button
      type="button"
      onClick={onView}
      className="group flex shrink-0 items-center gap-2.5 rounded-2xl bg-white p-1.5 pe-3 text-start shadow-sm ring-1 ring-line transition hover:ring-blush-300"
      aria-label="فتح صورة الدفع"
    >
      <span className="block size-12 shrink-0 overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line sm:size-14">
        <RemoteImage src={order.receipt.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-110" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">صورة الدفع</span>
        <span className={cn('block text-xs font-bold', amount != null ? 'text-emerald-700' : rejected ? 'text-rose-700' : 'text-amber-700')}>
          {amount != null ? `وصل ${formatMoney(amount)}` : rejected ? 'الدفع اترفض' : 'لسه متراجعتش'}
        </span>
        {remaining > 0 && <span className="block text-[11px] font-semibold text-ink-muted">باقي {formatMoney(remaining)} عند الاستلام</span>}
      </span>
    </button>
  );
}

/**
 * The top of the page: the order's code with its stage, the customer's name right under it, and — before anything
 * else, above the payment check — «تقسيم المنتجات» (the order split into what to buy).
 */
function OrderHeading({ order, onSplit, canSplit, onViewReceipt }) {
  const { can } = usePermissions();
  const count = order.products.length;
  return (
    <header className="mb-6 space-y-3">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft transition hover:text-blush-700">
        <ArrowRight className="size-4" aria-hidden />
        الطلبات
      </Link>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl lg:text-[28px]">
              طلب <Ltr className="tracking-wide">{order.code}</Ltr>
            </h1>
            <CopyButton value={order.code} label="نسخ رقم الطلب" className="-ms-1.5" />
            <StatusBadge status={order.status} />
            {order.batch && <GshChip batch={order.batch} className="px-2.5 py-1 text-xs" />}
            {order.openShortages > 0 && (
              <a
                href="#order-shortages"
                className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white transition hover:bg-rose-700"
              >
                <PackageX className="size-3.5" aria-hidden /> فيه نواقص ({order.openShortages})
              </a>
            )}
          </div>
          <p className="flex items-center gap-2 text-sm">
            <UserRound className="size-4 shrink-0 text-ink-muted" aria-hidden />
            {can(P.CUSTOMERS_READ) ? (
              <Link to={`/customers/${order.customer.id}`} className="min-w-0 truncate font-bold text-ink hover:text-blush-700">
                {order.customer.name}
              </Link>
            ) : (
              <span className="min-w-0 truncate font-bold text-ink">{order.customer.name}</span>
            )}
          </p>
          <p className="text-xs text-ink-muted">
            اتطلب {formatDateTime(order.createdAt)} · آخر تحديث {formatRelative(order.updatedAt)}
          </p>
        </div>
        {can(P.FINANCE_READ) && <ReceiptChip order={order} onView={onViewReceipt} />}
      </div>
      {canSplit && (
        <Button size="lg" variant={count ? 'secondary' : 'dark'} icon={Split} onClick={onSplit} className="w-full sm:w-auto">
          {count ? `تقسيم المنتجات (${formatCount(count, PRODUCTS)})` : 'تقسيم المنتجات'}
        </Button>
      )}
    </header>
  );
}

export default function OrderDetailsPage() {
  const { id } = useParams();
  const { can } = usePermissions();
  const { data: order, isLoading, isError, error, refetch } = useGetOrderQuery(id, LIVE);
  const [viewer, setViewer] = useState(null); // { images, index }
  const [splitting, setSplitting] = useState(false);
  const focus = isWarehouseFocus(can);
  const [journeyOpen, setJourneyOpen] = useState(!focus);
  useDocumentTitle(order ? `طلب ${order.code}` : 'تفاصيل الطلب');
  const canSplit = useCanSplitProducts(order ?? { status: S.DELIVERED });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Skeleton className="h-[28rem] rounded-3xl" />
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (isError) {
    if (error?.status === 404 || error?.status === 422) {
      return (
        <Card>
          <EmptyState
            icon={SearchX}
            title="الطلب ده مش موجود"
            action={
              <Button as={Link} to="/orders" variant="secondary">
                كل الطلبات
              </Button>
            }
          />
        </Card>
      );
    }
    return <ErrorAlert error={error} onRetry={refetch} />;
  }

  const viewImages = (images, index = 0) => setViewer({ images, index });

  return (
    <>
      <OrderHeading
        order={order}
        canSplit={canSplit}
        onSplit={() => setSplitting(true)}
        onViewReceipt={() => order.receipt && viewImages([order.receipt])}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/*
          Phones: one column in the order of the work — confirming the payment, the shortages, what the customer asked
          for, the products, then the rest (each column melts into the grid: `contents`, each card's place is `order-*`).
          Wide screens: the two columns, the right one stays in view.
        */}
        <div className="contents lg:order-1 lg:block lg:space-y-5">
          {order.request && (
            <div className="order-3 empty:hidden">
              <RequestCard order={order} onViewImages={viewImages} />
            </div>
          )}
          <div className="order-4 empty:hidden">
            <ProductsCard order={order} onViewImages={viewImages} onEdit={() => setSplitting(true)} />
          </div>

          <div className="order-6 space-y-5 empty:hidden">
            {order.photos.length > 0 && (
              <Card>
                <CardHeader icon={Camera} title="صور الفرز" description={`${formatCount(order.photos.length, PHOTOS)} — ظاهرة للعميل`} />
                <CardBody className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {order.photos.map((photo, index) => (
                    <button
                      key={photo.thumbUrl}
                      type="button"
                      onClick={() => viewImages(order.photos, index)}
                      className="group aspect-square overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
                      aria-label={`عرض الصورة ${index + 1}`}
                    >
                      <RemoteImage src={photo.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                    </button>
                  ))}
                </CardBody>
              </Card>
            )}

            {/* the journey: folded for the warehouse team (they open it when they need it) */}
            <CollapsibleCard
              id="order-journey"
              icon={Route}
              title="مراحل الطلب"
              summary="كل خطوة وإمتى اتعملت ومين عملها — زي ما العميل شايفها (ومعاها خطوات الفريق)."
              open={journeyOpen}
              onToggle={() => setJourneyOpen((open) => !open)}
            >
              <CardBody>
                <OrderTimeline
                  status={order.status}
                  timeline={order.timeline}
                  photos={order.photos}
                  onPhotoClick={(index) => viewImages(order.photos, index)}
                  waybill={order.waybill}
                  onWaybillClick={() => order.waybill && viewImages([order.waybill])}
                  showActors
                />
              </CardBody>
            </CollapsibleCard>

            {/* orders sent with photos or a voice note only have no links */}
            {order.links.length > 0 && <LinksCard order={order} />}

            {!focus && (
              <Card>
                <CardHeader icon={History} title="سجل العمليات على الطلب" description="كل إجراء اتعمل على الطلب ومين عمله وإمتى." />
                <CardBody>
                  <ActivityList items={order.activity} hide={['order', 'customer']} emptyText="لسه محدش من الفريق عمل أي إجراء على الطلب ده." />
                </CardBody>
              </Card>
            )}

            {!order.request && order.note && (
              <Card>
                <CardHeader icon={NotebookPen} title="ملاحظات العميل" />
                <CardBody>
                  <p className="leading-relaxed whitespace-pre-line wrap-anywhere text-ink-soft">{order.note}</p>
                </CardBody>
              </Card>
            )}
          </div>
        </div>

        <div className="contents lg:sticky lg:top-6 lg:order-2 lg:block lg:space-y-5">
          <div className="order-1 empty:hidden">
            <OrderActions order={order} onViewReceipt={() => order.receipt && viewImages([order.receipt])} />
          </div>
          <div className="order-2 empty:hidden">
            <ShortagesCard order={order} />
          </div>
          <div className="order-5 space-y-5 empty:hidden">
            <ShipmentCard order={order} onView={(image) => viewImages([image])} />
            {!focus && <CustomerCard order={order} />}
            {!focus && can(P.SUPPORT_MANAGE) && <OrderTickets orderId={order.id} />}
            {can(P.FINANCE_READ) && <PaymentCard order={order} onViewImages={viewImages} />}
          </div>
        </div>
      </div>

      {splitting && <ProductsEditorDialog order={order} onClose={() => setSplitting(false)} />}

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </>
  );
}
