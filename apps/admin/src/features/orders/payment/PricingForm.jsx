import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { ORDER_STATUS as S, formatMoney, orderPricingSchema, parseAmount, planOfRate, previewBalance } from '@3allmoda/shared';
import { Button, Field, Input, applyServerErrors, notifyError } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useSetPricingMutation } from '../ordersApi';
import { BalanceBreakdown } from './BalanceBreakdown';
import { RateChoices } from './RateChoices';
import { PlanChoices } from './DepositPlans';
import { useDepositPlans } from './useDepositPlans';

const FIELDS = ['orderPriceSar', 'sarRate', 'itemsCount'];
const asText = (value) => (value == null ? '' : String(value));

/**
 * «التسعير» — «مسؤول التسعير» writes the order's price on SHEIN in riyals (the whole order: a bag or a product), this
 * order's riyal rate (typed, or one tap on a rate offered) and how many products it has. With the amount the payment
 * reviewer confirmed, the total, the deposit and what is left to pay on delivery show as they are typed; the server
 * works them out again on save. Saved while it waits for its pricing, the order moves on to «في انتظار الطلب من شي إن».
 */

/** What saving did, in words: where the order went (the server decided it — the saved status says). */
function savedMessage(before, after) {
  if (before === S.PAYMENT_VERIFIED && after === S.PRICED) return 'اتحفظ التسعير — والطلب اتنقل لـ «في انتظار الطلب من شي إن»';
  if (after === S.PENDING) return 'اتحفظ التسعير — وأول ما الدفع يتأكد الطلب هيستنى يتطلب من شي إن';
  return 'اتحفظ التسعير';
}
export function PricingForm({ order }) {
  const [setPricing] = useSetPricingMutation();
  const { plans } = useDepositPlans();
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
    values: { orderPriceSar: asText(payment.orderPriceSar), sarRate: asText(payment.sarRate), itemsCount: asText(order.itemsCount) },
  });
  const [orderPriceSar, sarRate] = useWatch({ control, name: ['orderPriceSar', 'sarRate'] });
  const price = parseAmount(orderPriceSar);
  const rate = parseAmount(sarRate);
  const balance = previewBalance({ receivedAmount: payment.receivedAmount, orderPriceSar, sarRate });
  const total = Number.isFinite(price) && Number.isFinite(rate) && price > 0 && rate > 0 ? Math.round(price * rate) : null;
  const pickRate = (value) => setValue('sarRate', String(value), { shouldValidate: true, shouldDirty: true });

  const hint =
    payment.receivedAmount == null
      ? `${total ? `إجمالي الطلب ${formatMoney(total)} — ` : ''}لسه الدفع متأكدش: الباقي هيتحسب أول ما مراجع المدفوعات يكتب المبلغ اللي وصل.`
      : 'اكتب سعر الأوردر بالريال وسعر الريال — وهيتحسب الديبوزيت والباقي اللي العميل هيدفعه عند الاستلام.';

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await setPricing({ id: order.id, ...values }).unwrap();
      toast.success(savedMessage(order.status, saved.status));
    } catch (err) {
      if (!applyServerErrors(err, setError, FIELDS)) notifyError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
        <Field label="سعر الأوردر بالريال" htmlFor={`pricing-price-${order.id}`} error={errors.orderPriceSar?.message}>
          <MoneyInput id={`pricing-price-${order.id}`} currency="SAR" invalid={Boolean(errors.orderPriceSar)} {...register('orderPriceSar')} />
        </Field>
        <Field label="سعر الريال (بالجنيه)" htmlFor={`pricing-rate-${order.id}`} error={errors.sarRate?.message}>
          <MoneyInput id={`pricing-rate-${order.id}`} placeholder="13.5" invalid={Boolean(errors.sarRate)} {...register('sarRate')} />
        </Field>
        <Field label="عدد المنتجات" htmlFor={`pricing-count-${order.id}`} error={errors.itemsCount?.message}>
          <Input id={`pricing-count-${order.id}`} inputMode="numeric" dir="ltr" placeholder="3" invalid={Boolean(errors.itemsCount)} {...register('itemsCount')} />
        </Field>
      </div>
      <PlanChoices
        plans={plans}
        priceSar={Number.isFinite(price) && price > 0 ? price : null}
        received={payment.receivedAmount ?? null}
        rate={rate}
        onPick={pickRate}
      />
      <RateChoices value={rate} onPick={pickRate} exclude={plans.map((plan) => plan.rate)} label={plans.length ? 'أسعار تانية:' : undefined} />
      <BalanceBreakdown balance={balance} priceSar={price} rate={rate} plan={planOfRate(plans, rate)} hint={hint} />
      <div className="flex justify-end">
        <Button type="submit" icon={Save} loading={isSubmitting} disabled={!isDirty}>
          حفظ التسعير
        </Button>
      </div>
    </form>
  );
}
