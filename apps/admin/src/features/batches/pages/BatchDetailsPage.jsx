import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { Boxes, History, NotebookPen, PackagePlus, PencilLine, PlaneLanding, Radar, Rows3, SearchX, Trash2, Warehouse, X } from 'lucide-react';
import {
  BATCH_STAGE,
  ORDERS,
  ORDER_STATUS,
  PERMISSIONS as P,
  PIECES,
  PRODUCTS,
  formatCount,
  formatDateTime,
  formatMoney,
  formatPhone,
  formatRelative,
} from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CopyButton,
  EmptyState,
  ErrorAlert,
  InfoRow,
  LoadMore,
  Ltr,
  Modal,
  PageHeader,
  Skeleton,
  StatusBadge,
  cn,
  notifyError,
  useDocumentTitle,
  useInfiniteList,
} from '@3allmoda/ui';
import { useDeleteBatchMutation, useGetBatchQuery, useRemoveBatchOrderMutation } from '../batchesApi';
import { useGetOrdersListInfiniteQuery } from '../../orders/ordersApi';
import { ActivityList } from '../../activity/components/ActivityList';
import { usePermissions } from '../../auth/useAuth';
import { BatchFormDialog } from '../components/BatchFormDialog';
import { ArriveDialog, SaudiDialog, TrackingDialog } from '../components/BatchDialogs';
import { BatchStageBadge, GshNumber, GshNumbersList, ShippingMethodBadge, TrackingDueBadge } from '../components/BatchBadges';
import { canSeeBatchMoney } from '../money';
import { addToGshUrl } from '../links';

const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };

/** The orders bought in this GSH — each opens its page; one put here by mistake can be taken out (before arrival). */
function BatchOrders({ batch, canManage }) {
  const orders = useInfiniteList(useGetOrdersListInfiniteQuery({ batch: batch.id, limit: 50 }, LIVE));
  const [removeOrder, { isLoading: removing, originalArgs }] = useRemoveBatchOrderMutation();
  const [confirming, setConfirming] = useState(null);
  const canRemove = canManage && batch.stage !== BATCH_STAGE.ARRIVED;

  const remove = async (order) => {
    if (confirming !== order.id) {
      setConfirming(order.id);
      return;
    }
    try {
      await removeOrder({ id: batch.id, orderId: order.id }).unwrap();
      toast.success(`طلب ${order.code} رجع لـ «تم التحقق من الدفع»`);
    } catch (err) {
      notifyError(err);
    } finally {
      setConfirming(null);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={Rows3}
        title="طلبات الـ GSH"
        description={`${formatCount(batch.ordersCount, ORDERS)} ${batch.ordersCount === 1 ? 'اتطلب' : 'اتطلبوا'} في الأوردر ده`}
        action={
          canManage && batch.stage !== BATCH_STAGE.ARRIVED ? (
            <Button as={Link} to={addToGshUrl(batch.id)} size="sm" variant="secondary" icon={PackagePlus}>
              إضافة طلبات
            </Button>
          ) : null
        }
      />
      <CardBody className="pt-4">
        {orders.isError && !orders.items ? (
          <ErrorAlert error={orders.error} onRetry={orders.refetch} />
        ) : orders.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : !orders.items?.length ? (
          <p className="py-6 text-center text-sm text-ink-muted">مفيش طلبات في الـ GSH دي دلوقتي.</p>
        ) : (
          <ul className="divide-y divide-line/70">
            {orders.items.map((order) => {
              const removable = canRemove && order.status === ORDER_STATUS.ORDERED;
              const busy = removing && originalArgs?.orderId === order.id;
              return (
                <li key={order.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Link to={`/orders/${order.id}`} className="font-bold text-ink hover:text-blush-700">
                        <Ltr className="tracking-wide">{order.code}</Ltr>
                      </Link>
                      <StatusBadge status={order.status} size="sm" />
                    </p>
                    <p className="mt-0.5 truncate text-sm text-ink-soft">
                      {order.customer?.name} · <Ltr>{formatPhone(order.customer?.phone)}</Ltr>
                      {order.itemsCount > 0 && <span className="text-ink-muted"> · {formatCount(order.itemsCount, PRODUCTS)}</span>}
                    </p>
                  </div>
                  {removable && (
                    <Button
                      size="sm"
                      variant={confirming === order.id ? 'danger' : 'ghost'}
                      icon={X}
                      loading={busy}
                      onClick={() => remove(order)}
                      onBlur={() => setConfirming((current) => (current === order.id ? null : current))}
                    >
                      {confirming === order.id ? 'متأكد؟ اضغط تاني' : 'شيله من الـ GSH'}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <LoadMore hasMore={orders.hasMore} loading={orders.isLoadingMore} failed={orders.isError} onLoadMore={orders.loadMore} />
      </CardBody>
    </Card>
  );
}

function DeleteDialog({ batch, onClose }) {
  const navigate = useNavigate();
  const [deleteBatch, { isLoading }] = useDeleteBatchMutation();
  const confirm = async () => {
    try {
      await deleteBatch(batch.id).unwrap();
      toast.success(`اتمسحت GSH ${batch.number} — طلباتها رجعت لـ «تم التحقق من الدفع»`);
      navigate('/gsh', { replace: true });
    } catch (err) {
      notifyError(err);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={Trash2}
      title="مسح الـ GSH"
      description={`GSH ${batch.number}: ${formatCount(batch.ordersCount, ORDERS)} ${batch.ordersCount === 1 ? 'هيرجع لـ «تم التحقق من الدفع» كأنه متطلبش' : 'هيرجعوا لـ «تم التحقق من الدفع» كأنهم متطلبوش'}. استخدمه لو الـ GSH اتعملت بالغلط بس.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            رجوع
          </Button>
          <Button variant="danger" icon={Trash2} loading={isLoading} onClick={confirm}>
            امسحها
          </Button>
        </>
      }
    />
  );
}

export default function BatchDetailsPage() {
  const { id } = useParams();
  const { can, permissions } = usePermissions();
  const { data: batch, isLoading, isError, error, refetch } = useGetBatchQuery(id, LIVE);
  const [dialog, setDialog] = useState(null); // 'edit' | 'tracking' | 'saudi' | 'arrive' | 'delete'
  useDocumentTitle(batch ? `GSH ${batch.number}` : 'GSH');
  const close = () => setDialog(null);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-80" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <Skeleton className="h-96 rounded-3xl" />
          <Skeleton className="h-80 rounded-3xl" />
        </div>
      </div>
    );
  }

  if (isError || !batch) {
    if (!batch || error?.status === 404 || error?.status === 422) {
      return (
        <Card>
          <EmptyState
            icon={SearchX}
            title="الـ GSH دي مش موجودة"
            description="ممكن تكون اتمسحت."
            action={
              <Button as={Link} to="/gsh" variant="secondary">
                كل الـ GSH
              </Button>
            }
          />
        </Card>
      );
    }
    return <ErrorAlert error={error} onRetry={refetch} />;
  }

  const canManage = can(P.BATCHES_MANAGE);
  const arrived = batch.stage === BATCH_STAGE.ARRIVED;
  const inSaudi = batch.stage === BATCH_STAGE.IN_SAUDI || arrived;
  const { amounts } = batch;

  return (
    <>
      <PageHeader
        backTo="/gsh"
        backLabel="GSH"
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="inline-flex min-w-0 items-center gap-2">
              GSH <GshNumber number={batch.number} copy={false} />
            </span>
            <BatchStageBadge stage={batch.stage} />
            <ShippingMethodBadge method={batch.shippingMethod} />
          </span>
        }
        description={`اتعملت ${formatDateTime(batch.createdAt)} بواسطة ${batch.createdBy?.name ?? 'عضو اتمسح'} · آخر تحديث ${formatRelative(batch.updatedAt)}`}
        actions={
          <>
            <CopyButton value={batch.number} label="نسخ رقم الـ GSH" className="size-10 bg-white ring-1 ring-line" />
            {canManage && (
              <Button variant="secondary" icon={PencilLine} onClick={() => setDialog('edit')}>
                تعديل
              </Button>
            )}
            {canManage && !arrived && (
              <Button variant="danger-soft" icon={Trash2} onClick={() => setDialog('delete')}>
                مسح
              </Button>
            )}
          </>
        }
      />

      {batch.numbers.length > 1 && (
        <div className="-mt-2 mb-5 rounded-2xl bg-fuchsia-50/60 p-3 ring-1 ring-fuchsia-200/70">
          <p className="mb-2 text-xs font-bold text-fuchsia-900">شي إن قسمت الأوردر ده على {batch.numbers.length === 2 ? 'رقمين' : `${batch.numbers.length} أرقام`}:</p>
          <GshNumbersList numbers={batch.numbers} />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="order-2 space-y-5 lg:order-1">
          {can(P.ORDERS_READ) && <BatchOrders batch={batch} canManage={canManage} />}
          <Card>
            <CardHeader icon={History} title="سجل العمليات على الـ GSH" description="مين عملها، مين ضاف التراك، مين أكد وصولها للسعودية، ومين استلم الباج." />
            <CardBody>
              <ActivityList items={batch.activity} hide={['batch']} emptyText="لسه مفيش عمليات مسجلة." />
            </CardBody>
          </Card>
        </div>

        <div className="order-1 space-y-5 lg:sticky lg:top-24 lg:order-2">
          {/* tracking: what the tracking team does next */}
          <Card className={cn(!batch.tracking && !arrived && 'border-sky-200')}>
            <CardHeader
              icon={Radar}
              title="التراك"
              action={
                can(P.TRACKING_MANAGE) && !inSaudi ? (
                  <Button size="sm" variant={batch.tracking ? 'secondary' : 'dark'} icon={Radar} onClick={() => setDialog('tracking')}>
                    {batch.tracking ? 'تعديل' : 'إضافة تراك'}
                  </Button>
                ) : null
              }
            />
            <CardBody className="space-y-2 pt-4">
              {batch.tracking ? (
                <>
                  <p className="flex items-center gap-1.5 rounded-2xl bg-sky-50 px-3 py-2.5 ring-1 ring-sky-200/70">
                    <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono text-lg font-extrabold text-sky-950">
                      {batch.tracking.number}
                    </bdi>
                    <CopyButton value={batch.tracking.number} label="نسخ رقم التراك" />
                  </p>
                  {batch.tracking.note && <p className="text-sm whitespace-pre-line text-ink-soft wrap-anywhere">{batch.tracking.note}</p>}
                  <p className="text-xs text-ink-muted" title={formatDateTime(batch.tracking.at)}>
                    اتضاف بواسطة {batch.tracking.by ?? 'عضو اتمسح'} · {formatRelative(batch.tracking.at)}
                  </p>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-ink-muted">{arrived ? 'الباج وصلت من غير تراك متسجل.' : 'لسه مالهاش رقم تراك.'}</p>
                  <TrackingDueBadge batch={batch} />
                </div>
              )}
            </CardBody>
          </Card>

          {/* the bag in Saudi Arabia: after its tracking number */}
          <Card>
            <CardHeader
              icon={PlaneLanding}
              title="الوصول للسعودية"
              action={
                can(P.SAUDI_RECEIVE) && batch.stage === BATCH_STAGE.IN_TRANSIT ? (
                  <Button size="sm" icon={PlaneLanding} onClick={() => setDialog('saudi')}>
                    وصلت السعودية
                  </Button>
                ) : null
              }
            />
            <CardBody className="pt-4 text-sm">
              {inSaudi && batch.saudiAt ? (
                <p className="rounded-2xl bg-violet-50 px-3 py-2.5 font-semibold text-violet-900 ring-1 ring-violet-200/70" title={formatDateTime(batch.saudiAt)}>
                  وصلت السعودية {formatRelative(batch.saudiAt)} — أكدها {batch.saudiBy ?? 'عضو اتمسح'}
                </p>
              ) : batch.stage === BATCH_STAGE.ORDERED ? (
                <p className="text-ink-muted">لازم الـ GSH ياخد رقم تراك الأول.</p>
              ) : (
                <p className="text-ink-muted">ليها تراك وفي الطريق — أول ما توصل السعودية دوس «وصلت السعودية».</p>
              )}
            </CardBody>
          </Card>

          {/* the bag at our warehouse: after Saudi Arabia */}
          <Card>
            <CardHeader
              icon={Warehouse}
              title="الوصول للمخزن"
              action={
                can(P.WAREHOUSE_MANAGE) && batch.stage === BATCH_STAGE.IN_SAUDI ? (
                  <Button size="sm" icon={Warehouse} onClick={() => setDialog('arrive')}>
                    الباج وصلت
                  </Button>
                ) : null
              }
            />
            <CardBody className="pt-4 text-sm">
              {arrived ? (
                <p className="rounded-2xl bg-emerald-50 px-3 py-2.5 font-semibold text-emerald-900 ring-1 ring-emerald-200/70" title={formatDateTime(batch.arrivedAt)}>
                  وصلت {formatRelative(batch.arrivedAt)} — استلمها {batch.arrivedBy ?? 'عضو اتمسح'}
                </p>
              ) : batch.stage === BATCH_STAGE.IN_SAUDI ? (
                <p className="text-ink-muted">أول ما الباج توصل، دوس «الباج وصلت»: كل طلباتها هتتنقل لـ «وصل المخزن» مرة واحدة.</p>
              ) : (
                <p className="text-ink-muted">الباج لازم توصل السعودية الأول، وبعدها تتأكد هنا إنها وصلت مخازننا.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={Boxes} title="بيانات الـ GSH" />
            <CardBody className="divide-y divide-line/70 pt-2">
              <InfoRow label="الطلبات">{formatCount(batch.ordersCount, ORDERS)}</InfoRow>
              <InfoRow label="عدد القطع">{batch.pieces != null ? formatCount(batch.pieces, PIECES) : '—'}</InfoRow>
              <InfoRow label="نوع الشحن">
                <ShippingMethodBadge method={batch.shippingMethod} />
              </InfoRow>
              {canSeeBatchMoney(permissions) && amounts && (
                <>
                  <InfoRow label="المدفوع">{amounts.paid != null ? formatMoney(amounts.paid) : '—'}</InfoRow>
                  <InfoRow label="الباقي">
                    <span className={cn(amounts.remaining > 0 && 'text-amber-700')}>{amounts.remaining != null ? formatMoney(amounts.remaining) : '—'}</span>
                  </InfoRow>
                  <InfoRow label="الإجمالي">{amounts.total != null ? formatMoney(amounts.total) : '—'}</InfoRow>
                </>
              )}
              {batch.updatedBy?.name && <InfoRow label="آخر تعديل">{batch.updatedBy.name}</InfoRow>}
            </CardBody>
          </Card>

          {batch.note && (
            <Card>
              <CardHeader icon={NotebookPen} title="الملاحظة" action={<CopyButton value={batch.note} label="نسخ الملاحظة" />} />
              <CardBody>
                <p className="leading-relaxed whitespace-pre-line text-ink-soft wrap-anywhere">{batch.note}</p>
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {dialog === 'edit' && <BatchFormDialog batch={batch} canSeeMoney={canSeeBatchMoney(permissions)} onClose={close} />}
      {dialog === 'tracking' && <TrackingDialog batch={batch} onClose={close} />}
      {dialog === 'saudi' && <SaudiDialog batch={batch} onClose={close} />}
      {dialog === 'arrive' && <ArriveDialog batch={batch} onClose={close} />}
      {dialog === 'delete' && <DeleteDialog batch={batch} onClose={close} />}
    </>
  );
}
