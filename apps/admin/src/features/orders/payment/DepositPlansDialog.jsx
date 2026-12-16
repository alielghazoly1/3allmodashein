import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Percent, Plus, Save, Trash2 } from 'lucide-react';
import { DEPOSIT_PLAN_LIMITS, depositPlansSchema, formatMoney, formatRelative, parseAmount, planQuote } from '@3allmoda/shared';
import { Button, Field, Input, Modal, applyServerErrors, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useSetDepositPlansMutation } from '../ordersApi';
import { useDepositPlans } from './useDepositPlans';

const EXAMPLE_SAR = 100;
const toRows = (plans) => plans.map(({ percent, rate }) => ({ percent: String(percent), rate: String(rate) }));

/** "مثال: أوردر 100 ر.س → 1,400 ج · مقدم 700 ج" — what a row means, while it is typed. */
function RowExample({ control, index }) {
  const [percent, rate] = useWatch({ control, name: [`plans.${index}.percent`, `plans.${index}.rate`] });
  const plan = { percent: parseAmount(percent), rate: parseAmount(rate) };
  if (!Number.isInteger(plan.percent) || !(plan.rate > 0) || plan.percent < 1 || plan.percent > 100) return null;
  const quote = planQuote(EXAMPLE_SAR, plan);
  return (
    <p className="text-[11px] text-ink-muted tabular-nums">
      مثال: أوردر {EXAMPLE_SAR} ر.س → الإجمالي {formatMoney(quote.total)} · مقدم {formatMoney(quote.deposit)} · باقي {formatMoney(quote.remaining)}
    </p>
  );
}

/**
 * «خطط الديبوزيت» — «مسؤول التسعير» (and the owner) write what the customer pays first and the riyal rate that comes
 * with it. The whole list is saved at once (sorted by the deposit); an order keeps the rate it was priced with.
 */
export function DepositPlansDialog({ open, onClose }) {
  const { plans, updatedBy, updatedAt } = useDepositPlans();
  const [savePlans] = useSetDepositPlansMutation();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({ resolver: zodResolver(depositPlansSchema), values: { plans: toRows(plans) }, resetOptions: { keepDirtyValues: true } });
  const { fields, append, remove } = useFieldArray({ control, name: 'plans' });
  const listError = errors.plans?.root?.message ?? errors.plans?.message;

  const onSubmit = handleSubmit(async (values) => {
    try {
      await savePlans(values).unwrap();
      toast.success(values.plans.length ? 'اتحفظت خطط الديبوزيت' : 'اتمسحت خطط الديبوزيت');
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['plans'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Percent}
      title="خطط الديبوزيت"
      description="العميل اللي بيدفع مقدم أكتر بياخد الريال بسعر أحسن — كل خطة: نسبة المقدم وسعر الريال بتاعها."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="deposit-plans-form" icon={Save} loading={isSubmitting} disabled={!isDirty}>
            حفظ الخطط
          </Button>
        </>
      }
    >
      <form id="deposit-plans-form" onSubmit={onSubmit} noValidate className="space-y-3">
        {fields.length === 0 && <p className="rounded-2xl bg-cream-100 px-4 py-3 text-sm text-ink-soft">مفيش خطط لسه — ضيف أول خطة (مثلاً 50% والريال بـ 14).</p>}
        <ul className="space-y-2.5">
          {fields.map((field, index) => {
            const rowErrors = errors.plans?.[index];
            return (
              <li key={field.id} className="rounded-2xl bg-cream-50 p-3 ring-1 ring-line">
                <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_auto] items-start gap-2">
                  <Field label="نسبة المقدم" htmlFor={`plan-percent-${index}`} error={rowErrors?.percent?.message}>
                    <div className="relative">
                      <Input
                        id={`plan-percent-${index}`}
                        inputMode="numeric"
                        dir="ltr"
                        placeholder="50"
                        invalid={Boolean(rowErrors?.percent)}
                        className="pe-9 text-lg font-semibold tabular-nums"
                        {...register(`plans.${index}.percent`)}
                      />
                      <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-ink-muted">%</span>
                    </div>
                  </Field>
                  <Field label="سعر الريال" htmlFor={`plan-rate-${index}`} error={rowErrors?.rate?.message}>
                    <MoneyInput id={`plan-rate-${index}`} placeholder="14" invalid={Boolean(rowErrors?.rate)} {...register(`plans.${index}.rate`)} />
                  </Field>
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    className="mt-7 grid size-11 place-items-center rounded-xl text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`حذف الخطة ${index + 1}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
                <RowExample control={control} index={index} />
              </li>
            );
          })}
        </ul>
        {listError && <p className="text-sm font-semibold text-rose-600">{listError}</p>}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={Plus}
          disabled={fields.length >= DEPOSIT_PLAN_LIMITS.max}
          onClick={() => append({ percent: '', rate: '' }, { shouldFocus: true })}
        >
          خطة تانية
        </Button>
        {updatedAt && (
          <p className="text-xs text-ink-muted">
            آخر تعديل: {updatedBy ?? 'عضو اتشال'} · {formatRelative(updatedAt)}
          </p>
        )}
      </form>
    </Modal>
  );
}
