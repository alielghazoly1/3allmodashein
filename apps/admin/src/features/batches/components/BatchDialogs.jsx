import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Boxes, Check, PackagePlus, PencilLine, PlaneLanding, Plus, Radar, Trash2, Warehouse, X } from 'lucide-react';
import { GSH, ORDERS, batchTrackingSchema, formatCount, formatRelative, trackingNumberSchema } from '@3allmoda/shared';
import { Button, ErrorAlert, Field, Input, LoadMore, Modal, SearchInput, Skeleton, TextArea, applyServerErrors, cn, notifyError, useInfiniteList } from '@3allmoda/ui';
import {
  useAddBatchOrdersMutation,
  useGetBatchesListInfiniteQuery,
  useMarkBatchArrivedMutation,
  useMarkBatchInSaudiMutation,
  useAddBatchTrackingsMutation,
  useRemoveBatchTrackingMutation,
  useUpdateBatchTrackingMutation,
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

const TRACKING_FIELD = /^(note|numbers(\.\d+)?)$/;
/** The API's `numbers.1` is the form's `rows.1.number`. */
const toTrackingField = (field) => {
  if (!TRACKING_FIELD.test(field)) return null;
  const [name, index] = field.split('.');
  return name === 'numbers' ? (index === undefined ? 'rows' : `rows.${index}.number`) : name;
};

/** Each row a tracking number (kept in capitals, each once); one note for all of them. */
const addTrackingsForm = z.object({
  rows: z
    .array(z.object({ number: trackingNumberSchema }))
    .min(1, 'اكتب رقم التراك')
    .max(GSH.maxTrackings, `أقصى عدد ${GSH.maxTrackings} رقم تراك في الـ GSH الواحدة`)
    .superRefine((rows, ctx) => {
      const seen = new Map();
      rows.forEach((row, index) => {
        if (seen.has(row.number)) ctx.addIssue({ code: 'custom', path: [index, 'number'], message: `الرقم ده مكتوب مرتين — هو هو رقم ${seen.get(row.number) + 1}` });
        else seen.set(row.number, index);
      });
    }),
  note: batchTrackingSchema.shape.note,
});

/** Lines (or commas) pasted at once: a row each — a tracking number may have spaces in it. */
const splitLines = (text) =>
  String(text ?? '')
    .split(/[\n,،;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * One tracking number from the forwarder, or several at once (a box each, or a bag sent in parts / per leg of the way)
 * — the first one puts the bag on its way. The numbers it has already are listed above, for reference.
 */
export function AddTrackingsDialog({ batch, onClose }) {
  const [addTrackings] = useAddBatchTrackingsMutation();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(addTrackingsForm), defaultValues: { rows: [{ number: '' }], note: '' } });
  const { fields, append, insert, remove } = useFieldArray({ control, name: 'rows' });
  const room = GSH.maxTrackings - batch.trackings.length;
  const listError = errors.rows?.message ?? errors.rows?.root?.message;

  const onSubmit = handleSubmit(async ({ rows, note }) => {
    try {
      await addTrackings({ id: batch.id, numbers: rows.map((row) => row.number), note }).unwrap();
      toast.success(
        batch.trackings.length
          ? `اتضاف ${rows.length === 1 ? 'رقم تراك' : `${rows.length} أرقام تراك`} لـ GSH ${batch.number}`
          : `اتضاف التراك — GSH ${batch.number} بقت في الطريق`,
      );
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, undefined, toTrackingField)) notifyError(err);
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      icon={Radar}
      title={batch.trackings.length ? 'إضافة رقم تراك' : 'إضافة تراك'}
      description={`GSH ${batch.number} — ${formatCount(batch.ordersCount, ORDERS)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="tracking-form" icon={Check} loading={isSubmitting}>
            {fields.length > 1 ? `حفظ ${fields.length} أرقام` : 'حفظ التراك'}
          </Button>
        </>
      }
    >
      <form id="tracking-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {batch.trackings.length > 0 && (
          <div className="rounded-2xl bg-sky-50/70 p-3 ring-1 ring-sky-200/70">
            <p className="mb-1.5 text-xs font-bold text-sky-900">عليها دلوقتي:</p>
            <ul className="flex flex-wrap gap-1.5">
              {batch.trackings.map((tracking) => (
                <li key={tracking.id ?? tracking.number}>
                  <bdi dir="ltr" className="rounded-lg bg-white px-2 py-0.5 font-mono text-xs font-bold ring-1 ring-sky-200">
                    {tracking.number}
                  </bdi>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="space-y-2">
          <p className="text-sm font-bold">{fields.length > 1 ? 'أرقام التراك' : 'رقم التراك'}</p>
          <ol className="space-y-2">
            {fields.map((field, index) => {
              const error = errors.rows?.[index]?.number?.message;
              return (
                <li key={field.id}>
                  <div className="flex items-center gap-2">
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sky-50 text-xs font-bold text-sky-700 tabular-nums">{index + 1}</span>
                    <Input
                      id={index === 0 ? 'trackingNumber' : undefined}
                      aria-label={`رقم التراك ${index + 1}`}
                      dir="ltr"
                      autoFocus={index === 0}
                      autoComplete="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      maxLength={GSH.trackingMaxLength + 10}
                      invalid={Boolean(error)}
                      className="h-11 flex-1 font-mono uppercase"
                      {...register(`rows.${index}.number`)}
                      onPaste={(event) => {
                        const lines = splitLines(event.clipboardData?.getData('text'));
                        if (lines.length < 2) return;
                        event.preventDefault();
                        const [first, ...rest] = lines;
                        setValue(`rows.${index}.number`, first, { shouldDirty: true });
                        const added = rest.slice(0, Math.max(0, room - fields.length)).map((number) => ({ number }));
                        if (added.length) insert(index + 1, added, { shouldFocus: false });
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault(); // the next number goes under it — never sends the form by itself
                        if (index === fields.length - 1 && fields.length < room) append({ number: '' });
                        else setFocus(`rows.${Math.min(index + 1, fields.length - 1)}.number`);
                      }}
                    />
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`شيل رقم التراك ${index + 1}`}
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                  {error && <p className="ms-9 mt-1 text-xs font-semibold text-rose-600">{error}</p>}
                </li>
              );
            })}
          </ol>
          {listError && <p className="text-xs font-semibold text-rose-600">{listError}</p>}
          {fields.length < room && (
            <button
              type="button"
              onClick={() => append({ number: '' })}
              className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-bold text-sky-700 transition hover:bg-sky-50"
            >
              <Plus className="size-4" aria-hidden /> رقم تراك تاني
            </button>
          )}
        </div>
        <Field label="ملاحظة" htmlFor="trackingNote" optional error={errors.note?.message}>
          <TextArea id="trackingNote" rows={2} className="min-h-20" maxLength={GSH.maxTrackingNoteLength} placeholder="مثلاً: اسم شركة الشحن أو الميعاد المتوقع" {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}

/** One tracking number corrected: its number or its note. */
export function EditTrackingDialog({ batch, tracking, onClose }) {
  const [updateTracking] = useUpdateBatchTrackingMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(batchTrackingSchema), defaultValues: { number: tracking.number, note: tracking.note ?? '' } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await updateTracking({ id: batch.id, trackingId: tracking.id, ...values }).unwrap();
      toast.success('اتعدل رقم التراك');
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['number', 'note'])) notifyError(err);
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      icon={PencilLine}
      title="تعديل رقم التراك"
      description={`GSH ${batch.number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="tracking-edit-form" icon={Check} loading={isSubmitting}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="tracking-edit-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="رقم التراك" htmlFor="trackingNumber" error={errors.number?.message}>
          <Input
            id="trackingNumber"
            dir="ltr"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            maxLength={GSH.trackingMaxLength + 10}
            invalid={Boolean(errors.number)}
            className="font-mono uppercase"
            {...register('number')}
          />
        </Field>
        <Field label="ملاحظة" htmlFor="trackingNote" optional error={errors.note?.message}>
          <TextArea id="trackingNote" rows={2} className="min-h-20" maxLength={GSH.maxTrackingNoteLength} {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}

/** A tracking number written by mistake, off the GSH (the last one of a bag on its way: it waits for one again). */
export function RemoveTrackingDialog({ batch, tracking, onClose }) {
  const [removeTracking, { isLoading }] = useRemoveBatchTrackingMutation();
  const last = batch.trackings.length === 1;
  const confirm = async () => {
    try {
      await removeTracking({ id: batch.id, trackingId: tracking.id }).unwrap();
      toast.success(`اتشال رقم التراك ${tracking.number}`);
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
      icon={Trash2}
      title="شيل رقم التراك؟"
      description={
        last
          ? `ده آخر رقم تراك على GSH ${batch.number} — هترجع «مستنية تراك» لحد ما يتكتب رقم تاني.`
          : `رقم ${tracking.number} هيتشال من GSH ${batch.number}، والسجل هيفضل فاكر مين شاله.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="danger" icon={Trash2} loading={isLoading} onClick={confirm}>
            شيل الرقم
          </Button>
        </>
      }
    />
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
