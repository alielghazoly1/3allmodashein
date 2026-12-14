import { useState } from 'react';
import { BadgeCheck, Boxes, Calculator, CircleCheckBig, CircleX, Hourglass, House, PackageCheck, PackagePlus, Truck, Warehouse } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, availableTransitions, canPriceOrders, nextResponsiblePermission } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { VerifyPaymentDialog } from './VerifyPaymentDialog';
import { RejectDialog } from './RejectDialog';
import { StatusDialog } from './StatusDialog';
import { SortDialog } from './SortDialog';
import { BatchFormDialog } from '../../batches/components/BatchFormDialog';
import { AddToBatchDialog } from '../../batches/components/BatchDialogs';
import { canSeeBatchMoney } from '../../batches/money';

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
  [P.BATCHES_MANAGE]: 'مسؤول الـ GSH (يطلبه من شين)',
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
  const { permissions } = usePermissions();
  const [dialog, setDialog] = useState(null);
  const actions = availableTransitions(order.status, permissions);
  // a reminder for «مسؤول التسعير»: the order is priced before it is bought
  const pricingMissing = canPriceOrders(permissions) && !order.readyToBuy && [S.PENDING, S.PAYMENT_VERIFIED].includes(order.status);
  const close = () => setDialog(null);
  const idle = idleMessage(order.status);
  // no GSH before «مسؤول التسعير» priced the order
  const priced = order.readyToBuy;

  return (
    <Card className="border-blush-200/80">
      <CardHeader title="الخطوة الجاية" />
      <CardBody className="space-y-2.5">
        {actions.length > 0 ? (
          actions.map((status) =>
            status === S.ORDERED && !priced ? (
              <p key={status} className="flex items-center gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
                <Calculator className="size-5 shrink-0 text-amber-600" aria-hidden />
                مستني مسؤول التسعير يكتب سعر الطلب بالريال وسعر الريال وعدد المنتجات — ومينفعش يتطلب في GSH قبلها.
              </p>
            ) : status === S.ORDERED ? (
              // bought on SHEIN: in a new GSH (its SHEIN order number), or one made already
              <div key={status} className="space-y-2">
                <Button size="lg" icon={Boxes} fullWidth onClick={() => setDialog('new-gsh')}>
                  GSH جديدة بالطلب ده
                </Button>
                <Button size="lg" variant="secondary" icon={PackagePlus} fullWidth onClick={() => setDialog('add-gsh')}>
                  إضافة لـ GSH موجودة
                </Button>
              </div>
            ) : (
              <Button key={status} variant={BUTTONS[status].variant} size="lg" icon={BUTTONS[status].icon} fullWidth onClick={() => setDialog(status)}>
                {BUTTONS[status].label}
              </Button>
            ),
          )
        ) : (
          <p className="flex items-center gap-2.5 rounded-2xl bg-cream-100 px-4 py-3 text-sm text-ink-soft">
            <idle.icon className="size-5 shrink-0 text-gold-600" />
            {idle.text}
          </p>
        )}
        {pricingMissing && (
          <a
            href="#order-pricing"
            className="flex items-center gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-900 ring-1 ring-violet-200/70 transition hover:bg-violet-100"
          >
            <Calculator className="size-[18px] shrink-0 text-violet-600" aria-hidden />
            سعّر الطلب (السعر بالريال وسعر الريال وعدد المنتجات) عشان يتطلب من شين
          </a>
        )}
      </CardBody>

      <VerifyPaymentDialog order={order} open={dialog === S.PAYMENT_VERIFIED} onClose={close} onViewReceipt={onViewReceipt} />
      <RejectDialog order={order} open={dialog === S.REJECTED} onClose={close} />
      <SortDialog order={order} open={dialog === S.SORTED} onClose={close} />
      {[S.IN_WAREHOUSE, S.SHIPPING, S.DELIVERED].map((status) => (
        <StatusDialog key={status} order={order} status={status} open={dialog === status} onClose={close} />
      ))}
      {dialog === 'new-gsh' && (
        <BatchFormDialog orders={[{ id: order.id, itemsCount: order.itemsCount }]} canSeeMoney={canSeeBatchMoney(permissions)} onClose={close} />
      )}
      {dialog === 'add-gsh' && <AddToBatchDialog orderIds={[order.id]} onClose={close} />}
    </Card>
  );
}
