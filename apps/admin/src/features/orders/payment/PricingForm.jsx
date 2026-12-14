import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Calculator, Save } from 'lucide-react';
import { formatMoney, orderPricingSchema, parseAmount, previewBalance } from '@3allmoda/shared';
import { Button, Field, applyServerErrors, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useSetPricingMutation } from '../ordersApi';
import { BalanceBreakdown } from './BalanceBreakdown';
import { RateChoices } from './RateChoices';

const FIELDS = ['orderPriceSar', 'sarRate'];
const asText = (value) => (value == null ? '' : String(value));

/**
 * «تسعير الطلب» — «مسؤول التقسيم» writes, while splitting, the order's price on SHEIN in riyals and this order's riyal
 * rate (typed, or one tap on a rate offered). With the amount the payment reviewer confirmed, the total, the deposit
 * and what is left to pay on delivery show as they are typed; the server works them out again on save.
 */
export function PricingForm({ order }) {
  const [setPricing] = useSetPricingMutation();
  const payment = order.payment ?? {};
  const {
    register,
    control,
    setValue,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(orderPricingSchema),
    values: { orderPriceSar: asText(payment.orderPriceSar), sarRate: asText(payment.sarRate) },
  });
  const [orderPriceSar, sarRate] = useWatch({ control, name: FIELDS });
  const price = parseAmount(orderPriceSar);
  const rate = parseAmount(sarRate);
  const balance = previewBalance({ receivedAmount: payment.receivedAmount, orderPriceSar, sarRate });
  const total = Number.isFinite(price) && Number.isFinite(rate) && price > 0 && rate > 0 ? Math.round(price * rate) : null;

  const hint =
    payment.receivedAmount == null
      ? `${total ? `إجمالي الطلب ${formatMoney(total)} — ` : ''}لسه الدفع متأكدش: الباقي هيتحسب أول ما مراجع المدفوعات يكتب المبلغ اللي وصل.`
      : 'اكتب سعر الأوردر بالريال وسعر الريال — وهيتحسب الديبوزيت والباقي اللي العميل هيدفعه عند الاستلام.';

  const onSubmit = handleSubmit(async (values) => {
    try {
      await setPricing({ id: order.id, ...values }).unwrap();
      toast.success('اتحفظ سعر الطلب — والباقي اتحسب');
    } catch (err) {
      if (!applyServerErrors(err, setError, FIELDS)) notifyError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-2xl border border-line bg-white p-3.5">
      <p className="flex items-center gap-2 text-sm font-bold text-ink">
        <Calculator className="size-4 text-blush-600" aria-hidden /> تسعير الطلب
        <span className="font-normal text-ink-muted">— بيكتبه مسؤول التقسيم</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="سعر الأوردر بالريال السعودي" htmlFor={`pricing-price-${order.id}`} error={errors.orderPriceSar?.message}>
          <MoneyInput id={`pricing-price-${order.id}`} currency="SAR" invalid={Boolean(errors.orderPriceSar)} {...register('orderPriceSar')} />
        </Field>
        <Field label="سعر الريال (بالجنيه)" htmlFor={`pricing-rate-${order.id}`} error={errors.sarRate?.message}>
          <MoneyInput id={`pricing-rate-${order.id}`} placeholder="13.5" invalid={Boolean(errors.sarRate)} {...register('sarRate')} />
        </Field>
      </div>
      <RateChoices value={rate} onPick={(value) => setValue('sarRate', String(value), { shouldValidate: true, shouldDirty: true })} />
      <BalanceBreakdown balance={balance} priceSar={price} rate={rate} hint={hint} />
      <div className="flex justify-end">
        <Button type="submit" size="sm" icon={Save} loading={isSubmitting} disabled={!isDirty}>
          حفظ السعر
        </Button>
      </div>
    </form>
  );
}
