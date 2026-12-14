import { useWatch } from 'react-hook-form';
import { formatRate, parseAmount, previewBalance } from '@3allmoda/shared';
import { Field, cn } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useGetSarRatesQuery } from '../ordersApi';
import { BalanceBreakdown } from './BalanceBreakdown';

/** The rates to offer: the owner's first, then the last ones used — each once. */
function useRateChoices() {
  const { data } = useGetSarRatesQuery();
  if (!data) return [];
  const choices = data.current != null ? [{ rate: data.current, owner: true }] : [];
  for (const rate of data.recent) if (rate !== data.current) choices.push({ rate, owner: false });
  return choices.slice(0, 5);
}

/**
 * The payment's three numbers (react-hook-form fields of the confirm / edit dialogs): the amount received, the price
 * on SHEIN in riyals, and this order's riyal rate — typed, or one tap on a rate offered (the owner's, the last used).
 * Under them, as they are typed: the total, the deposit and what is left to pay on delivery.
 */
export function PaymentFields({ register, control, setValue, errors, idPrefix = 'payment', autoFocus = false }) {
  const values = useWatch({ control, name: ['receivedAmount', 'orderPriceSar', 'sarRate'] });
  const [receivedAmount, orderPriceSar, sarRate] = values;
  const balance = previewBalance({ receivedAmount, orderPriceSar, sarRate });
  const choices = useRateChoices();
  const typedRate = parseAmount(sarRate);

  const hint = !String(orderPriceSar ?? '').trim()
    ? 'اكتب سعر الأوردر بالريال وسعر الريال — وهيتحسب الديبوزيت والباقي اللي العميل هيدفعه عند الاستلام.'
    : !String(sarRate ?? '').trim()
      ? 'اكتب سعر الريال للطلب ده عشان يتحسب الباقي.'
      : null;

  return (
    <div className="space-y-4">
      <Field label="المبلغ اللي وصل فعلاً" htmlFor={`${idPrefix}-received`} error={errors.receivedAmount?.message} hint="الديبوزيت اللي اتأكدت إنه نزل في الحساب.">
        <MoneyInput id={`${idPrefix}-received`} autoFocus={autoFocus} invalid={Boolean(errors.receivedAmount)} {...register('receivedAmount')} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="سعر الأوردر بالريال السعودي" htmlFor={`${idPrefix}-price`} optional error={errors.orderPriceSar?.message}>
          <MoneyInput id={`${idPrefix}-price`} currency="SAR" invalid={Boolean(errors.orderPriceSar)} {...register('orderPriceSar')} />
        </Field>
        <Field label="سعر الريال (بالجنيه)" htmlFor={`${idPrefix}-rate`} optional error={errors.sarRate?.message}>
          <MoneyInput id={`${idPrefix}-rate`} placeholder="13.5" invalid={Boolean(errors.sarRate)} {...register('sarRate')} />
        </Field>
      </div>

      {choices.length > 0 && (
        <div className="-mt-2 flex flex-wrap items-center gap-1.5" aria-label="أسعار ريال مقترحة">
          <span className="text-xs text-ink-muted">سعر الريال:</span>
          {choices.map(({ rate, owner }) => {
            const active = typedRate === rate;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => setValue('sarRate', String(rate), { shouldValidate: true, shouldDirty: true })}
                aria-pressed={active}
                title={owner ? 'سعر الريال اللي المالك حاطه في «تسعير شي إن»' : 'اتستخدم في طلبات قبل كده'}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ring-1 transition',
                  active ? 'bg-ink text-white ring-ink' : 'bg-white text-ink-soft ring-line hover:ring-blush-300 hover:text-ink',
                )}
              >
                {formatRate(rate)}
                {owner && <span className={cn('ms-1 font-semibold', active ? 'text-white/70' : 'text-gold-700')}>· المالك</span>}
              </button>
            );
          })}
        </div>
      )}

      <BalanceBreakdown balance={balance} priceSar={parseAmount(orderPriceSar)} rate={typedRate} hint={hint} />
    </div>
  );
}
