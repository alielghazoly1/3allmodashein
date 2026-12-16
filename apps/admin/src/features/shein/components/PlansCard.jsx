import { useState } from 'react';
import { Pencil, Percent } from 'lucide-react';
import { formatRate } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader } from '@3allmoda/ui';
import { DepositPlansDialog } from '../../orders/payment/DepositPlansDialog';

/**
 * «خطط الديبوزيت» next to the riyal rate: what the customer pays first → the riyal rate that comes with it. Whoever
 * prices orders («مسؤول التسعير», the owner) edits them — the same plans the order pricing offers.
 *   <PlansCard plans={status.plans} canEdit={can(ORDERS_PRICE)} />
 */
export function PlansCard({ plans = [], canEdit }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardHeader
        icon={Percent}
        title="خطط الديبوزيت"
        description="كل ما العميل يدفع مقدم أكتر، الريال يبقى عليه بسعر أحسن."
        action={
          canEdit && (
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
              تعديل
            </Button>
          )
        }
      />
      <CardBody className="pt-4">
        {plans.length ? (
          <ul className="divide-y divide-line rounded-2xl ring-1 ring-line">
            {plans.map((plan) => (
              <li key={plan.percent} className="flex items-baseline justify-between gap-3 px-3.5 py-2.5 text-sm">
                <b className="text-ink tabular-nums">مقدم {plan.percent}%</b>
                <span className="text-ink-soft tabular-nums">الريال بـ {formatRate(plan.rate)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-cream-100 px-3.5 py-3 text-sm leading-relaxed text-ink-soft">
            مفيش خطط لسه{canEdit ? ' — دوس «تعديل» وضيف مثلاً: مقدم 50% بـ 14، ومقدم 75% بـ 13.' : '.'}
          </p>
        )}
      </CardBody>
      {editing && <DepositPlansDialog open onClose={() => setEditing(false)} />}
    </Card>
  );
}
