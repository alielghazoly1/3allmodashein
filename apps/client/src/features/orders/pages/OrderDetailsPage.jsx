import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, Camera, FileImage, Link2, MapPin, MessageSquareText, NotebookPen, PencilLine, ReceiptText, Route, SearchX } from 'lucide-react';
import { CUSTOMER_FLOW, ORDER_STATUS, addressPlace, formatDateTime, formatRelative } from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorAlert,
  ImageViewer,
  LinkList,
  OrderRequestView,
  OrderTimeline,
  RemoteImage,
  Skeleton,
  useDocumentTitle,
} from '@3allmoda/ui';
import { useGetMyOrderQuery } from '../ordersApi';
import { StatusHero } from '../components/StatusHero';
import { EditAddressDialog, EditRequestDialog } from '../components/EditOrderDialogs';
import { ResubmitReceipt } from '../components/ResubmitReceipt';
import { BalanceCard } from '../components/BalanceCard';
import { OrderHelpCard } from '../../support/components/ContactSupport';

function DetailsSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-52 w-full rounded-3xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Skeleton className="h-96 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    </div>
  );
}

export default function OrderDetailsPage() {
  const { id } = useParams();
  const { data: order, isLoading, isError, error, refetch } = useGetMyOrderQuery(id, {
    pollingInterval: 60_000, // live-ish status updates while the page is open
    skipPollingIfUnfocused: true,
  });
  const [viewer, setViewer] = useState(null); // { images, index }
  const [editing, setEditing] = useState(null); // 'request' | 'address'
  useDocumentTitle(order ? `طلب ${order.code}` : 'تفاصيل الطلب');

  if (isLoading) return <DetailsSkeleton />;

  if (isError) {
    if (error?.status === 404 || error?.status === 422) {
      return (
        <Card>
          <EmptyState
            icon={SearchX}
            title="الطلب ده مش موجود"
            description="ممكن يكون الرابط غلط. ارجع لطلباتك واختار الطلب من القائمة."
            action={
              <Button as={Link} to="/orders" variant="secondary">
                طلباتي
              </Button>
            }
          />
        </Card>
      );
    }
    return <ErrorAlert error={error} title="مقدرناش نجيب الطلب" onRetry={refetch} />;
  }

  const openViewer = (images, index = 0) => setViewer({ images, index });

  return (
    <div className="space-y-5">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft transition hover:text-blush-700">
        <ArrowRight className="size-4" /> طلباتي
      </Link>

      <StatusHero order={order} />

      {order.status === ORDER_STATUS.REJECTED && <ResubmitReceipt order={order} />}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="lg:sticky lg:top-24">
          <CardHeader icon={Route} title="مراحل الطلب" description="كل خطوة بتتحدث هنا أول بأول." />
          <CardBody>
            <OrderTimeline
              status={order.status}
              flow={CUSTOMER_FLOW}
              timeline={order.timeline}
              photos={order.photos}
              onPhotoClick={(index) => openViewer(order.photos, index)}
              waybill={order.waybill}
              onWaybillClick={() => order.waybill && openViewer([order.waybill])}
            />
          </CardBody>
        </Card>

        <div className="space-y-5">
          {order.waybill && (
            <Card>
              <CardHeader icon={FileImage} title="بوليصة الشحن" description="طلبك اتسلم لشركة الشحن — دي صورة البوليصة." />
              <CardBody>
                <button
                  type="button"
                  onClick={() => openViewer([order.waybill])}
                  className="group block w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
                  aria-label="عرض صورة البوليصة"
                >
                  <RemoteImage
                    src={order.waybill.thumbUrl}
                    alt="بوليصة الشحن"
                    fit="contain"
                    className="h-64 w-full bg-white"
                    imgClassName="transition duration-300 group-hover:scale-[1.02]"
                  />
                </button>
              </CardBody>
            </Card>
          )}

          {order.photos.length > 0 && (
            <Card>
              <CardHeader icon={Camera} title="صور منتجاتك" description="صورناها لك بعد الفرز عشان تطمن." />
              <CardBody className="grid grid-cols-3 gap-2">
                {order.photos.map((photo, index) => (
                  <button
                    key={photo.thumbUrl}
                    type="button"
                    onClick={() => openViewer(order.photos, index)}
                    className="group aspect-square overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
                    aria-label={`عرض الصورة ${index + 1}`}
                  >
                    <RemoteImage src={photo.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                  </button>
                ))}
              </CardBody>
            </Card>
          )}

          {order.request ? (
            <Card>
              <CardHeader
                icon={MessageSquareText}
                title="طلبك"
                description={order.editable?.request ? 'اللي كتبته وبعته مع الطلب — تقدر تعدّله لحد ما نأكد الدفع.' : 'اللي كتبته وبعته مع الطلب.'}
                action={
                  order.editable?.request ? (
                    <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing('request')}>
                      تعديل
                    </Button>
                  ) : null
                }
              />
              <CardBody className="space-y-3">
                {order.teamEditedAt && (
                  <p className="text-xs font-semibold text-ink-muted" title={formatDateTime(order.teamEditedAt)}>
                    طلبك اتعدّل من فريقنا · {formatRelative(order.teamEditedAt)}
                  </p>
                )}
                <OrderRequestView request={order.request} onOpenImage={(index) => openViewer(order.request.images, index)} />
              </CardBody>
            </Card>
          ) : (
            // orders sent before the free text: their links (and note, below)
            <Card>
              <CardHeader
                icon={Link2}
                title="لينكات المنتجات"
                description={`${order.links.length} لينك`}
                action={
                  order.editable?.request ? (
                    <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing('request')}>
                      تعديل
                    </Button>
                  ) : null
                }
              />
              <CardBody>
                <LinkList links={order.links} />
              </CardBody>
            </Card>
          )}

          {(order.address || order.editable?.address) && (
            <Card>
              <CardHeader
                icon={MapPin}
                title="عنوان الشحن"
                description={order.editable?.address ? 'هنشحن طلبك على العنوان ده — تقدر تغيّره لحد ما الطلب يوصل مخازننا.' : 'هنشحن طلبك على العنوان ده.'}
                action={
                  order.editable?.address ? (
                    <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing('address')}>
                      {order.address ? 'تعديل' : 'أضف العنوان'}
                    </Button>
                  ) : null
                }
              />
              <CardBody className="space-y-1">
                {order.address ? (
                  <>
                    <p className="font-bold text-ink">{addressPlace(order.address)}</p>
                    <p className="leading-relaxed whitespace-pre-line text-ink-soft wrap-anywhere">{order.address.details}</p>
                  </>
                ) : (
                  <p className="text-sm text-ink-muted">لسه مكتبتش عنوان الشحن للطلب ده.</p>
                )}
              </CardBody>
            </Card>
          )}

          <BalanceCard order={order} />

          {order.receipt && (
            <Card>
              <CardHeader icon={ReceiptText} title="وصل الدفع" />
              <CardBody>
                <button
                  type="button"
                  onClick={() => openViewer([order.receipt])}
                  className="group block w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
                  aria-label="عرض صورة الوصل"
                >
                  <RemoteImage
                    src={order.receipt.thumbUrl}
                    alt="وصل الدفع"
                    fit="contain"
                    className="h-72 w-full bg-white"
                    imgClassName="transition duration-300 group-hover:scale-[1.02]"
                  />
                </button>
              </CardBody>
            </Card>
          )}

          {!order.request && order.note && (
            <Card>
              <CardHeader icon={NotebookPen} title="ملاحظاتك" />
              <CardBody>
                <p className="leading-relaxed whitespace-pre-line wrap-anywhere text-ink-soft">{order.note}</p>
              </CardBody>
            </Card>
          )}

          <OrderHelpCard order={order} />
        </div>
      </div>

      {editing === 'request' && <EditRequestDialog order={order} onClose={() => setEditing(null)} />}
      {editing === 'address' && <EditAddressDialog order={order} onClose={() => setEditing(null)} />}

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </div>
  );
}
