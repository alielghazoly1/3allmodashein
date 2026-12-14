import { HandCoins } from 'lucide-react';
import { ORDER_STATUS, formatMoney } from '@3allmoda/shared';
import { Card, CardBody, CardHeader } from '@3allmoda/ui';

/**
 * The customer's account of their order, once the team confirmed the payment and priced it: what they paid upfront,
 * the order's total, and what is left to pay when it is delivered (none: paid in full).
 */
export function BalanceCard({ order }) {
  const { balance } = order;
  if (!balance) return null;
  const delivered = order.status === ORDER_STATUS.DELIVERED;

  return (
    <Card>
      <CardHeader icon={HandCoins} title="حساب طلبك" />
      <CardBody className="space-y-3">
        <dl className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-soft">إجمالي الطلب</dt>
            <dd className="font-bold text-ink tabular-nums">{formatMoney(balance.total)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-soft">دفعت مقدّم</dt>
            <dd className="font-bold text-emerald-700 tabular-nums">{formatMoney(balance.paid)}</dd>
          </div>
        </dl>
        {balance.remaining > 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-gold-50 px-4 py-3 ring-1 ring-gold-200">
            <span className="text-sm font-bold text-gold-900">{delivered ? 'كان الباقي عند الاستلام' : 'الباقي هتدفعه عند الاستلام'}</span>
            <span className="text-xl font-extrabold text-gold-900 tabular-nums">{formatMoney(balance.remaining)}</span>
          </div>
        ) : (
          <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200">طلبك مدفوع بالكامل — مفيش باقي عند الاستلام.</p>
        )}
      </CardBody>
    </Card>
  );
}
