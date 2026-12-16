import { useState } from 'react';
import { Calculator, Percent } from 'lucide-react';
import { PERMISSIONS as P, PRODUCTS, canPriceOrder, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { PricingForm } from './PricingForm';
import { DepositPlansDialog } from './DepositPlansDialog';

/**
 * «التسعير» — «مسؤول التسعير»'s card: the order's price in riyals, its riyal rate and how many products, then what is
 * left to pay on delivery. Saved, the order waits to be bought on SHEIN («في انتظار الطلب من شي إن»). Only for whoever
 * prices orders, until the order is delivered (shared canPriceOrder).
 */
export function PricingCard({ order }) {
  const { can } = usePermissions();
  const [plansOpen, setPlansOpen] = useState(false);
  if (!can(P.ORDERS_PRICE) || !order.payment || !canPriceOrder(order.status)) return null;
  const { pricing } = order;

  const description = pricing
    ? `${order.itemsCount ? `${formatCount(order.itemsCount, PRODUCTS)} · ` : ''}آخر تسعير: ${pricing.by ?? 'عضو اتشال'} · ${formatRelative(pricing.at)}`
    : 'اكتب سعر الأوردر بالريال وسعر الريال وعدد المنتجات — وبعد الحفظ الطلب يستنى يتطلب من شي إن.';

  return (
    <Card id="order-pricing" className={pricing ? undefined : 'border-blush-200/80'}>
      <CardHeader
        icon={Calculator}
        title="التسعير"
        description={<span title={pricing ? formatDateTime(pricing.at) : undefined}>{description}</span>}
        action={
          <Button size="sm" variant="secondary" icon={Percent} onClick={() => setPlansOpen(true)}>
            خطط الديبوزيت
          </Button>
        }
      />
      <CardBody className="pt-4">
        <PricingForm order={order} />
      </CardBody>
      {plansOpen && <DepositPlansDialog open onClose={() => setPlansOpen(false)} />}
    </Card>
  );
}
