import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Boxes, Check, Package, PencilLine, Wallet } from 'lucide-react';
import { GSH, ORDERS, PIECES, SHIPPING_METHODS, batchDetailsSchema, formatCount, formatSar, parseAmount, purchasesTotalSar } from '@3allmoda/shared';
import { Button, Field, Modal, TextArea, applyServerErrors, cn, notifyError } from '@3allmoda/ui';
import { useCreateBatchMutation, useUpdateBatchMutation } from '../batchesApi';
import { ShippingMethodBadge } from './BatchBadges';
import { GshPurchasesField } from './GshPurchasesField';
import { emptyPurchase } from '../purchases';

/** The API's field names this form shows (anything else is a toast). */
const FORM_FIELD = /^(shippingMethod|note|purchases(\.\d+\.(number|amountSar|card))?)$/;
const toFormField = (field) => (FORM_FIELD.test(field) ? field : null);

const asText = (value) => (value == null ? '' : String(value));

/** A saved row: its card stays as it is (`card` left out) until it is changed or taken off. */
const valuesOf = (batch) => ({
  purchases: batch?.purchases?.length
    ? batch.purchases.map((row) => ({ ...(row.id && { id: row.id }), number: row.number, amountSar: asText(row.amountSar), card: row.card ? undefined : '' }))
    : [emptyPurchase()],
  shippingMethod: batch?.shippingMethod ?? '',
  note: batch?.note ?? '',
});

/** بري / بحري / not decided yet — one tap. */
function MethodPicker({ value, onChange }) {
  const options = [...Object.keys(SHIPPING_METHODS), ''];
  return (
    <div role="radiogroup" aria-label="نوع الشحن" className="grid grid-cols-3 gap-2">
      {options.map((method) => {
        const selected = value === method;
        return (
          <button
            key={method || 'none'}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(method)}
            className={cn(
              'flex h-12 items-center justify-center rounded-xl border text-sm font-bold transition',
              selected ? 'border-ink bg-ink text-cream-50' : 'border-line bg-white text-ink-soft hover:border-blush-300',
            )}
          >
            {method ? SHIPPING_METHODS[method].label : 'لسه مش متحدد'}
          </button>
        );
      })}
    </div>
  );
}

/** «المبلغ المدفوع بالريال»: the sum of the rows as they are typed (halalas as integers), and the rows still without one. */
function PaidTotal({ control }) {
  const rows = useWatch({ control, name: 'purchases' }) ?? [];
  const amounts = rows.map((row) => parseAmount(row?.amountSar));
  const valid = amounts.filter((amount) => Number.isFinite(amount) && amount > 0);
  const total = purchasesTotalSar(valid.map((amountSar) => ({ amountSar })));
  const missing = rows.length - valid.length;
  return (
    <div className="rounded-2xl bg-emerald-50/70 p-3.5 ring-1 ring-emerald-200/80" aria-live="polite">
      <p className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-bold text-emerald-950">
          <Wallet className="size-4 text-emerald-700" aria-hidden /> المبلغ المدفوع بالريال
        </span>
        <b className="text-lg font-extrabold text-emerald-900 tabular-nums">{formatSar(total ?? 0)}</b>
      </p>
      <p className="mt-1 text-xs text-emerald-900/80">
        {missing > 0
          ? `مجموع المبالغ اللي فوق — لسه ${missing === 1 ? 'رقم GSH واحد' : `${missing} أرقام GSH`} من غير مبلغ.`
          : rows.length > 1
            ? `مجموع ${rows.length} أرقام GSH.`
            : 'المبلغ اللي اتدفع على رقم الـ GSH.'}
      </p>
    </div>
  );
}

/**
 * A GSH's details — a new one made of the picked priced orders (`orders`), or an existing one being edited (`batch`):
 *   its SHEIN numbers — each with what it cost in riyals and the gift card it was paid with; their sum is
 *   «المبلغ المدفوع بالريال» — then land or sea and a note. Its pieces are its orders' products, from the pricing.
 * Mount it when it opens (`{open && <BatchFormDialog … />}`): it starts from the GSH as it is at that moment, and saves
 * from that version only (someone else's save in the meantime is never overwritten — the API refuses it).
 */
export function BatchFormDialog({ onClose, onDone, batch = null, orders = [] }) {
  const editing = Boolean(batch);
  const [createBatch] = useCreateBatchMutation();
  const [updateBatch] = useUpdateBatchMutation();
  // what the form opened from — a refresh of the page while it is open changes neither
  const [opened] = useState(() => ({
    rev: batch?.rev ?? 0,
    savedCards: Object.fromEntries((batch?.purchases ?? []).filter((row) => row.id && row.card).map((row) => [row.id, row.card.hint])),
  }));
  const pieces = editing ? batch.pieces : orders.reduce((sum, order) => sum + (order.itemsCount ?? 0), 0);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(batchDetailsSchema), defaultValues: valuesOf(batch) });
  const method = useWatch({ control, name: 'shippingMethod' });
  const listError = errors.purchases?.message ?? errors.purchases?.root?.message;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = editing
        ? await updateBatch({ id: batch.id, ...values, rev: opened.rev }).unwrap()
        : await createBatch({ ...values, orderIds: orders.map((order) => order.id) }).unwrap();
      if (editing) toast.success('اتحفظت بيانات الـ GSH');
      else toast.success(`اتعملت GSH ${result.batch.number} — فيها ${formatCount(result.moved, ORDERS)}`);
      onDone?.(result.batch);
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, undefined, toFormField)) notifyError(err);
    }
  });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={editing ? PencilLine : Boxes}
      title={editing ? 'تعديل بيانات الـ GSH' : 'GSH جديدة'}
      description={
        editing
          ? `رقم ${batch.number} — أي خانة تفضيها هتتمسح.`
          : `${formatCount(orders.length, ORDERS)} ${orders.length === 1 ? 'هيتنقل' : 'هيتنقلوا'} لـ «اتطلب من شي إن». اكتب كل رقم GSH من شي إن، واتصرف عليه كام ريال، وبطاقة الهدية اللي اتدفع بيها.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="batch-form" icon={Check} loading={isSubmitting}>
            {editing ? 'حفظ' : `عمل GSH بـ ${formatCount(orders.length, ORDERS)}`}
          </Button>
        </>
      }
    >
      <form id="batch-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <section aria-labelledby="gsh-numbers-title" className="space-y-2">
          <h3 id="gsh-numbers-title" className="text-sm font-bold">
            أرقام الـ GSH
          </h3>
          <GshPurchasesField control={control} register={register} setValue={setValue} errors={errors.purchases} savedCards={opened.savedCards} />
          {listError && <p className="text-xs font-semibold text-rose-600">{listError}</p>}
        </section>

        <Field label="نوع الشحن" error={errors.shippingMethod?.message} optional action={method ? <ShippingMethodBadge method={method} /> : null}>
          <MethodPicker value={method ?? ''} onChange={(value) => setValue('shippingMethod', value, { shouldDirty: true })} />
        </Field>

        <p className="flex items-center gap-2 rounded-2xl bg-cream-100 px-3 py-2.5 text-sm text-ink-soft">
          <Package className="size-4 shrink-0 text-blush-600" aria-hidden />
          <span>
            عدد القطع: <b className="text-ink">{pieces != null ? formatCount(pieces, PIECES) : '—'}</b> — من التسعير (عدد منتجات كل طلب)
          </span>
        </p>

        <PaidTotal control={control} />

        <Field label="ملاحظة" htmlFor="gshNote" optional error={errors.note?.message}>
          <TextArea id="gshNote" rows={3} maxLength={GSH.maxNoteLength} placeholder="أي حاجة تخص الأوردر ده: شركة الشحن، ميعاد متوقع، منتجات ناقصة…" {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}
