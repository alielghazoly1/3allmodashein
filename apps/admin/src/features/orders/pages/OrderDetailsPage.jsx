import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Camera, History, MessagesSquare, NotebookPen, Route, SearchX, Truck } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, formatDateTime, formatRelative } from '@3allmoda/shared';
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
  PageHeader,
  RemoteImage,
  Skeleton,
  StatusBadge,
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
import { WaybillSlot } from '../../shipping/components/WaybillSlot';
import { GshChip } from '../../batches/components/BatchBadges';
import { useGetTicketsQuery } from '../../support/supportApi';
import { TicketsList } from '../../support/components/TicketsList';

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

const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };

/** The waybill (بوليصة الشحن), once the order is sorted: the shipping team adds it, the customer sees it once it ships. */
function ShipmentCard({ order, onView }) {
  const { can } = usePermissions();
  if (![S.SORTED, S.SHIPPING, S.DELIVERED].includes(order.status)) return null;
  return (
    <Card>
      <CardHeader icon={Truck} title="الشحن" description="صورة البوليصة — العميل بيشوفها أول ما الطلب يتسلم لشركة الشحن." />
      <CardBody className="pt-4">
        <WaybillSlot order={order} canEdit={can(P.SHIPPING_MANAGE)} onView={onView} />
      </CardBody>
    </Card>
  );
}

export default function OrderDetailsPage() {
  const { id } = useParams();
  const { can } = usePermissions();
  const { data: order, isLoading, isError, error, refetch } = useGetOrderQuery(id, LIVE);
  const [viewer, setViewer] = useState(null); // { images, index }
  useDocumentTitle(order ? `طلب ${order.code}` : 'تفاصيل الطلب');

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
      <PageHeader
        backTo="/orders"
        backLabel="الطلبات"
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>
              طلب <Ltr className="tracking-wide">{order.code}</Ltr>
            </span>
            <StatusBadge status={order.status} />
            {order.batch && <GshChip batch={order.batch} className="px-2.5 py-1 text-xs" />}
          </span>
        }
        description={`اتطلب ${formatDateTime(order.createdAt)} · آخر تحديث ${formatRelative(order.updatedAt)}`}
        actions={<CopyButton value={order.code} label="نسخ رقم الطلب" className="size-10 bg-white ring-1 ring-line" />}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="order-2 space-y-5 lg:order-1">
          <Card>
            <CardHeader icon={Route} title="مراحل الطلب" description="نفس اللي العميل شايفه، ومعاه مين عمل كل خطوة." />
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
          </Card>

          {order.request && <RequestCard order={order} onViewImages={viewImages} />}

          <ProductsCard order={order} onViewImages={viewImages} />

          {/* orders sent with photos or a voice note only have no links */}
          {order.links.length > 0 && <LinksCard order={order} />}

          {order.photos.length > 0 && (
            <Card>
              <CardHeader icon={Camera} title="صور الفرز" description={`${order.photos.length} صور — ظاهرة للعميل`} />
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

          <Card>
            <CardHeader icon={History} title="سجل العمليات على الطلب" description="كل إجراء اتعمل على الطلب ومين عمله وإمتى." />
            <CardBody>
              <ActivityList items={order.activity} hide={['order', 'customer']} emptyText="لسه محدش من الفريق عمل أي إجراء على الطلب ده." />
            </CardBody>
          </Card>

          {!order.request && order.note && (
            <Card>
              <CardHeader icon={NotebookPen} title="ملاحظات العميل" />
              <CardBody>
                <p className="leading-relaxed whitespace-pre-line wrap-anywhere text-ink-soft">{order.note}</p>
              </CardBody>
            </Card>
          )}
        </div>

        <div className="order-1 space-y-5 lg:sticky lg:top-6 lg:order-2">
          <OrderActions order={order} onViewReceipt={() => order.receipt && viewImages([order.receipt])} />
          <ShipmentCard order={order} onView={(image) => viewImages([image])} />
          <CustomerCard order={order} />
          {can(P.SUPPORT_MANAGE) && <OrderTickets orderId={order.id} />}
          {can(P.FINANCE_READ) && <PaymentCard order={order} onViewImages={viewImages} />}
        </div>
      </div>

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </>
  );
}
