import { Calculator } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, PRODUCTS, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Card, CardBody, CardHeader } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { PricingForm } from './PricingForm';

/** Priced until the order is delivered (or its payment refused). */
const PRICEABLE = [S.PENDING, S.PAYMENT_VERIFIED, S.ORDERED, S.IN_WAREHOUSE, S.SORTED, S.SHIPPING];

/**
 * «التسعير» — «مسؤول التسعير»'s card: the order's price in riyals, its riyal rate and how many products, then what is
 * left to pay on delivery. Saved, the order is ready to be bought on SHEIN. Only for whoever prices orders.
 */
export function PricingCard({ order }) {
  const { can } = usePermissions();
  if (!can(P.ORDERS_PRICE) || !order.payment || !PRICEABLE.includes(order.status)) return null;
  const { pricing } = order;

  const description = pricing
    ? `${order.itemsCount ? `${formatCount(order.itemsCount, PRODUCTS)} · ` : ''}آخر تسعير: ${pricing.by ?? 'عضو اتشال'} · ${formatRelative(pricing.at)}`
    : 'اكتب سعر الأوردر بالريال وسعر الريال وعدد المنتجات — وبعد الحفظ الطلب يبقى جاهز يتطلب من شين.';

  return (
    <Card id="order-pricing" className={pricing ? undefined : 'border-blush-200/80'}>
      <CardHeader icon={Calculator} title="التسعير" description={<span title={pricing ? formatDateTime(pricing.at) : undefined}>{description}</span>} />
      <CardBody className="pt-4">
        <PricingForm order={order} />
      </CardBody>
    </Card>
  );
}
