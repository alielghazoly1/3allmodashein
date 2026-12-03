import { useState } from 'react';
import { BadgeCheck, CircleCheckBig, CircleX, Hourglass, House, PackageCheck, Split, Truck, Warehouse } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, availableTransitions, nextResponsiblePermission } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { VerifyPaymentDialog } from './VerifyPaymentDialog';
import { RejectDialog } from './RejectDialog';
import { StatusDialog } from './StatusDialog';
import { SortDialog } from './SortDialog';
import { orderProducts } from '../utils/products';

const BUTTONS = {
  [S.PAYMENT_VERIFIED]: { label: 'تأكيد الدفع', icon: BadgeCheck, variant: 'success' },
  [S.REJECTED]: { label: 'رفض الدفع', icon: CircleX, variant: 'danger-soft' },
  [S.IN_WAREHOUSE]: { label: 'تأكيد الوصول للمخزن', icon: Warehouse, variant: 'primary' },
  [S.SORTED]: { label: 'تم الفرز ورفع الصور', icon: PackageCheck, variant: 'primary' },
  [S.SHIPPING]: { label: 'تسليم لشركة الشحن', icon: Truck, variant: 'primary' },
  [S.DELIVERED]: { label: 'تأكيد التوصيل', icon: House, variant: 'success' },
};

const RESPONSIBLE = {
  [P.PAYMENTS_REVIEW]: 'مراجع المدفوعات',
  [P.WAREHOUSE_MANAGE]: 'مسؤول الفرز',
  [P.SHIPPING_MANAGE]: 'مسؤول الشحن',
};

function idleMessage(status) {
  if (status === S.DELIVERED) return { icon: CircleCheckBig, text: 'الطلب وصل للعميل — مفيش خطوات تانية.' };
  if (status === S.REJECTED) return { icon: Hourglass, text: 'مستنيين العميل يرفع وصل دفع جديد.' };
  return { icon: Hourglass, text: `الخطوة الجاية مسؤولية: ${RESPONSIBLE[nextResponsiblePermission(status)] ?? 'الفريق'}` };
}

/** "What's next" panel: shows only the steps this admin is allowed to perform right now. */
export function OrderActions({ order, onViewReceipt }) {
  const { permissions, can } = usePermissions();
  const [dialog, setDialog] = useState(null);
  const actions = availableTransitions(order.status, permissions);
  // reminder for the payment reviewer: bag links can be broken down into their products
  const canSplit = can(P.PAYMENTS_REVIEW) && order.status !== S.DELIVERED;
  const { bagsToSplit } = orderProducts(order);
  const close = () => setDialog(null);
  const idle = idleMessage(order.status);

  return (
    <Card className="border-blush-200/80">
      <CardHeader title="الخطوة الجاية" />
      <CardBody className="space-y-2.5">
        {actions.length > 0 ? (
          actions.map((status) => {
            const { label, icon, variant } = BUTTONS[status];
            return (
              <Button key={status} variant={variant} size="lg" icon={icon} fullWidth onClick={() => setDialog(status)}>
                {label}
              </Button>
            );
          })
        ) : (
          <p className="flex items-center gap-2.5 rounded-2xl bg-cream-100 px-4 py-3 text-sm text-ink-soft">
            <idle.icon className="size-5 shrink-0 text-gold-600" />
            {idle.text}
          </p>
        )}
        {canSplit && bagsToSplit > 0 && (
          <a
            href="#order-links"
            className="flex items-center gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-900 ring-1 ring-violet-200/70 transition hover:bg-violet-100"
          >
            <Split className="size-[18px] shrink-0 text-violet-600" aria-hidden />
            {bagsToSplit === 1 ? 'في لينك ممكن يكون باج' : `في ${bagsToSplit} لينكات ممكن تكون باج`} — قسّمه لمنتجات من كارت اللينكات
          </a>
        )}
      </CardBody>

      <VerifyPaymentDialog order={order} open={dialog === S.PAYMENT_VERIFIED} onClose={close} onViewReceipt={onViewReceipt} />
      <RejectDialog order={order} open={dialog === S.REJECTED} onClose={close} />
      <SortDialog order={order} open={dialog === S.SORTED} onClose={close} />
      {[S.IN_WAREHOUSE, S.SHIPPING, S.DELIVERED].map((status) => (
        <StatusDialog key={status} order={order} status={status} open={dialog === status} onClose={close} />
      ))}
    </Card>
  );
}
