import { useWatch } from 'react-hook-form';
import { previewBalance } from '@3allmoda/shared';
import { Field } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { BalanceBreakdown } from './BalanceBreakdown';

/**
 * The payment reviewer's one number: the amount that really arrived. When «مسؤول التقسيم» already priced the order,
 * what is left to pay shows as it is typed.
 */
export function ReceivedAmountField({ register, control, errors, payment, idPrefix = 'payment', autoFocus = false }) {
  const receivedAmount = useWatch({ control, name: 'receivedAmount' });
  const priced = payment?.orderPriceSar != null && payment?.sarRate != null;
  const balance = priced ? previewBalance({ receivedAmount, orderPriceSar: payment.orderPriceSar, sarRate: payment.sarRate }) : null;

  return (
    <div className="space-y-4">
      <Field
        label="المبلغ اللي وصل فعلاً"
        htmlFor={`${idPrefix}-received`}
        error={errors.receivedAmount?.message}
        hint="الديبوزيت اللي اتأكدت إنه نزل في الحساب — سعر الأوردر وسعر الريال بيكتبهم مسؤول التقسيم."
      >
        <MoneyInput id={`${idPrefix}-received`} autoFocus={autoFocus} invalid={Boolean(errors.receivedAmount)} {...register('receivedAmount')} />
      </Field>
      {priced && <BalanceBreakdown balance={balance} priceSar={payment.orderPriceSar} rate={payment.sarRate} />}
    </div>
  );
}
