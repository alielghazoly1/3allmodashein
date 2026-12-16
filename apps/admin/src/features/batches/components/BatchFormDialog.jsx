import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Boxes, Check, PencilLine } from 'lucide-react';
import { GSH, ORDERS, PIECES, SHIPPING_METHODS, batchDetailsSchema, formatCount, formatMoney, parseAmount } from '@3allmoda/shared';
import { Button, Field, Input, Modal, TextArea, applyServerErrors, cn, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useCreateBatchMutation, useUpdateBatchMutation } from '../batchesApi';
import { ShippingMethodBadge } from './BatchBadges';
import { GshNumbersField } from './GshNumbersField';

const FIELDS = ['numbers', 'shippingMethod', 'note', 'pieces', 'amountPaid', 'amountRemaining'];
const asText = (value) => (value == null ? '' : String(value));
const toNumber = (value) => {
  const number = parseAmount(value);
  return Number.isFinite(number) ? number : null;
};

const valuesOf = (batch) => ({
  numbers: batch?.numbers?.length ? [...batch.numbers] : [''],
  shippingMethod: batch?.shippingMethod ?? '',
  pieces: asText(batch?.pieces),
  amountPaid: asText(batch?.amounts?.paid),
  amountRemaining: asText(batch?.amounts?.remaining),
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

/**
 * A GSH's details — a new one made of the picked paid orders (`orders`), or an existing one being edited (`batch`).
 *   numbers — the SHEIN order numbers of the big order (SHEIN may split one purchase; the first is the main one)
 * Mount it when it opens (`{open && <BatchFormDialog … />}`): it starts from the GSH as it is at that moment.
 */
export function BatchFormDialog({ onClose, onDone, batch = null, orders = [], canSeeMoney = true }) {
  const editing = Boolean(batch);
  const [createBatch] = useCreateBatchMutation();
  const [updateBatch] = useUpdateBatchMutation();
  // the products of the orders picked (each order's count, written when it was priced)
  const suggestedPieces = orders.reduce((sum, order) => sum + (order.itemsCount ?? 0), 0);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(batchDetailsSchema), defaultValues: valuesOf(batch) });
  const [method, paid, remaining] = useWatch({ control, name: ['shippingMethod', 'amountPaid', 'amountRemaining'] });
  // the list's own message, or the first one of its numbers
  const numbersError = errors.numbers?.message ?? errors.numbers?.root?.message ?? (Array.isArray(errors.numbers) ? errors.numbers.find(Boolean)?.message : undefined);
  const total = toNumber(paid) != null || toNumber(remaining) != null ? (toNumber(paid) ?? 0) + (toNumber(remaining) ?? 0) : null;

  const onSubmit = handleSubmit(async (values) => {
    // people who can't see money keep the amounts as they are
    const body = canSeeMoney ? values : { ...values, amountPaid: batch?.amounts?.paid ?? undefined, amountRemaining: batch?.amounts?.remaining ?? undefined };
    try {
      const result = editing
        ? await updateBatch({ id: batch.id, ...body }).unwrap()
        : await createBatch({ ...body, orderIds: orders.map((order) => order.id) }).unwrap();
      if (editing) toast.success('اتحفظت بيانات الـ GSH');
      else toast.success(`اتعملت GSH ${result.batch.number} — فيها ${formatCount(result.moved, ORDERS)}`);
      onDone?.(result.batch);
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, FIELDS)) notifyError(err);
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
          : `${formatCount(orders.length, ORDERS)} ${orders.length === 1 ? 'هيتنقل' : 'هيتنقلوا'} لـ «اتطلب من شي إن». حط رقم الأوردر الكبير اللي طلبته من شي إن.`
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
        <Field
          label="رقم الـ GSH (رقم الأوردر من شي إن)"
          htmlFor="gshNumber"
          error={numbersError}
          hint="حروف إنجليزي وأرقام، زي GSH5Y8K20000ABC. لو شي إن قسمت الأوردر لكذا رقم: Enter أو مسافة بعد الرقم، أو «+» تحت."
        >
          <Controller
            control={control}
            name="numbers"
            render={({ field }) => <GshNumbersField id="gshNumber" value={field.value} onChange={field.onChange} invalid={Boolean(numbersError)} />}
          />
        </Field>

        <Field label="نوع الشحن" error={errors.shippingMethod?.message} optional action={method ? <ShippingMethodBadge method={method} /> : null}>
          <MethodPicker value={method ?? ''} onChange={(value) => setValue('shippingMethod', value, { shouldDirty: true })} />
        </Field>

        <Field
          label="عدد القطع"
          htmlFor="gshPieces"
          optional
          error={errors.pieces?.message}
          hint={suggestedPieces > 0 ? `مجموع منتجات الطلبات اللي اخترتها: ${formatCount(suggestedPieces, PIECES)}` : undefined}
          action={
            suggestedPieces > 0 ? (
              <button type="button" className="text-xs font-bold text-blush-700 hover:underline" onClick={() => setValue('pieces', String(suggestedPieces), { shouldDirty: true })}>
                استخدم {suggestedPieces}
              </button>
            ) : null
          }
        >
          <Input id="gshPieces" dir="ltr" inputMode="numeric" autoComplete="off" invalid={Boolean(errors.pieces)} className="text-start tabular-nums" {...register('pieces')} />
        </Field>

        {canSeeMoney && (
          <div className="rounded-2xl border border-line bg-cream-50/60 p-3.5">
            <p className="mb-3 text-sm font-bold">
              حساب الـ GSH <span className="font-normal text-ink-muted">(اختياري)</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="المدفوع" htmlFor="gshPaid" error={errors.amountPaid?.message}>
                <MoneyInput id="gshPaid" invalid={Boolean(errors.amountPaid)} {...register('amountPaid')} />
              </Field>
              <Field label="الباقي" htmlFor="gshRemaining" error={errors.amountRemaining?.message}>
                <MoneyInput id="gshRemaining" invalid={Boolean(errors.amountRemaining)} {...register('amountRemaining')} />
              </Field>
            </div>
            {total != null && (
              <p className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line">
                <span className="text-ink-soft">الإجمالي</span>
                <b className="tabular-nums">{formatMoney(total)}</b>
              </p>
            )}
          </div>
        )}

        <Field label="ملاحظة" htmlFor="gshNote" optional error={errors.note?.message}>
          <TextArea id="gshNote" rows={4} maxLength={GSH.maxNoteLength} placeholder="أي حاجة تخص الأوردر ده: شركة الشحن، ميعاد متوقع، منتجات ناقصة…" {...register('note')} />
        </Field>
      </form>
    </Modal>
  );
}
