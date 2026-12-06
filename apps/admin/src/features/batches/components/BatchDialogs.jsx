import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Boxes, Check, PackagePlus, PlaneLanding, Radar, Warehouse } from 'lucide-react';
import { GSH, ORDERS, batchTrackingSchema, formatCount, formatRelative } from '@3allmoda/shared';
import { Button, ErrorAlert, Field, Input, LoadMore, Modal, SearchInput, Skeleton, TextArea, applyServerErrors, cn, notifyError, useInfiniteList } from '@3allmoda/ui';
import {
  useAddBatchOrdersMutation,
  useGetBatchesListInfiniteQuery,
  useMarkBatchArrivedMutation,
  useMarkBatchInSaudiMutation,
  useSetBatchTrackingMutation,
} from '../batchesApi';
import { BatchStageBadge, MoreNumbers, ShippingMethodBadge } from './BatchBadges';

/* Each dialog is mounted when it opens (`{open && <… />}`), so it always starts fresh. */

/** Picked paid orders → into a GSH that is still on its way (a number forgotten, an order bought later). */
export function AddToBatchDialog({ orderIds, onClose, onDone }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(null);
  const [addOrders, { isLoading }] = useAddBatchOrdersMutation();
  const list = useInfiniteList(useGetBatchesListInfiniteQuery({ stage: 'open', limit: 20, ...(q && { q }) }));

  const confirm = async () => {
    try {
      const { batch, moved } = await addOrders({ id: picked.id, orderIds }).unwrap();
      toast.success(`اتضاف ${formatCount(moved, ORDERS)} لـ GSH ${batch.number}`);
      onDone?.(batch);
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={PackagePlus}
      title="إضافة لـ GSH موجودة"
      description={`${formatCount(orderIds.length, ORDERS)} — اختار الـ GSH اللي اتطلبوا فيها (الباجات اللي لسه موصلتش بس).`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Check} loading={isLoading} disabled={!picked} onClick={confirm}>
            {picked ? `إضافة لـ ${picked.number}` : 'اختار GSH'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <SearchInput onSearch={setQ} placeholder="رقم الـ GSH أو التراك" />
        {list.isError && !list.items ? (
          <ErrorAlert error={list.error} onRetry={list.refetch} />
        ) : list.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-2xl" />
            ))}
          </div>
        ) : !list.items?.length ? (
          <p className="py-8 text-center text-sm text-ink-muted">{q ? 'مفيش GSH بالرقم ده لسه في الطريق.' : 'مفيش GSH لسه في الطريق — اعمل GSH جديدة.'}</p>
        ) : (
          <ul className="space-y-2" role="radiogroup" aria-label="الـ GSH">
            {list.items.map((batch) => {
              const selected = picked?.id === batch.id;
              return (
                <li key={batch.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPicked(batch)}
                    className={cn(
                      'flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border p-3 text-start transition',
                      selected ? 'border-blush-400 bg-blush-50/70 ring-4 ring-blush-100' : 'border-line bg-white hover:border-blush-200',
                    )}
                  >
                    <Boxes className="size-5 shrink-0 text-fuchsia-600" aria-hidden />
                    <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono font-bold">
                      {batch.number}
                    </bdi>
                    <MoreNumbers numbers={batch.numbers} />
                    <ShippingMethodBadge method={batch.shippingMethod} />
                    <BatchStageBadge stage={batch.stage} />
                    <span className="w-full text-xs text-ink-muted">
                      {formatCount(batch.ordersCount, ORDERS)} · اتعملت {formatRelative(batch.createdAt)}
                      {batch.createdBy?.name && ` · بواسطة ${batch.createdBy.name}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <LoadMore hasMore={list.hasMore} loading={list.isLoadingMore} failed={list.isError} onLoadMore={list.loadMore} />
      </div>
    </Modal>
  );
}

/** The forwarder's tracking number of the bag (new, or corrected). */
export function TrackingDialog({ batch, onClose }) {
  const [setTracking] = useSetBatchTrackingMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(batchTrackingSchema),
    defaultValues: { number: batch.tracking?.number ?? '', note: batch.tracking?.note ?? '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await setTracking({ id: batch.id, ...values }).unwrap();
      toast.success(batch.tracking ? 'اتعدل رقم التراك' : `اتضاف التراك — GSH ${batch.number} بقت في الطريق`);
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['number', 'note'])) notifyError(err);
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      icon={Radar}
      title={batch.tracking ? 'تعديل رقم التراك' : 'إضافة تراك'}
      description={`GSH ${batch.number} — ${formatCount(batch.ordersCount, ORDERS)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="tracking-form" icon={Check} loading={isSubmitting}>
            حفظ التراك
          </Button>
        </>
      }
    >
      <form id="tracking-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="رقم التراك" htmlFor="trackingNumber" error={errors.number?.message}>
          <Input id="trackingNumber" dir="ltr" autoFocus autoComplete="off" spellCheck={false} maxLength={GSH.trackingMaxLength + 10} invalid={Boolean(errors.number)} className="font-mono" {...register('number')} />
        </Field>
        <Field label="ملاحظة" htmlFor="trackingNote" optional error={errors.note?.message}>
          <TextArea id="trackingNote" rows={2} className="min-h-20" maxLength={GSH.maxTrackingNoteLength} placeholder="مثلاً: اسم شركة الشحن أو الميعاد المتوقع" {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}

/** The bag reached Saudi Arabia (after its tracking number) — next stop: our warehouse. */
export function SaudiDialog({ batch, onClose }) {
  const [markInSaudi, { isLoading }] = useMarkBatchInSaudiMutation();
  const confirm = async () => {
    try {
      await markInSaudi(batch.id).unwrap();
      toast.success(`GSH ${batch.number} وصلت السعودية`);
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={PlaneLanding}
      title="الباج وصلت السعودية"
      description={`GSH ${batch.number} — بعدها هتستنى توصل مخازننا.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={PlaneLanding} loading={isLoading} onClick={confirm}>
            وصلت السعودية
          </Button>
        </>
      }
    />
  );
}

/** The bag reached our warehouse: its orders move to «وصل المخزن» together. */
export function ArriveDialog({ batch, waiting, onClose }) {
  const [markArrived, { isLoading }] = useMarkBatchArrivedMutation();
  const confirm = async () => {
    try {
      const { moved } = await markArrived({ id: batch.id }).unwrap();
      toast.success(moved ? `الباج وصلت — ${formatCount(moved, ORDERS)} ${moved === 1 ? 'اتنقل' : 'اتنقلوا'} لـ «وصل المخزن»` : 'اتسجل إن الباج وصلت');
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={Warehouse}
      title="الباج وصلت المخزن"
      description={`GSH ${batch.number} — ${waiting != null ? `${formatCount(waiting, ORDERS)} ${waiting === 1 ? 'هيتنقل' : 'هيتنقلوا'} لـ «وصل المخزن»، والعميل هيشوف إن طلبه وصل.` : 'كل طلباتها اللي لسه في الطريق هتتنقل لـ «وصل المخزن»، والعميل هيشوف إن طلبه وصل.'}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Warehouse} loading={isLoading} onClick={confirm}>
            تأكيد الوصول
          </Button>
        </>
      }
    />
  );
}
