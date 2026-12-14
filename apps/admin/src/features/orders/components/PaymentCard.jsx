import { useState } from 'react';
import { History, PencilLine, Wallet, ZoomIn } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P, formatDateTime, formatMoney, formatRate, formatSar } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, InfoRow, RemoteImage } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { EditPaymentDialog } from './EditPaymentDialog';
import { BalanceBreakdown } from '../payment/BalanceBreakdown';

/** Receipt + money (visible only with finance access — the API hides it otherwise). */
export function PaymentCard({ order, onViewImages }) {
  const { can } = usePermissions();
  const [editing, setEditing] = useState(false);
  const payment = order.payment;
  const verified = Boolean(payment?.verifiedAt);
  const canEdit = can(P.PAYMENTS_REVIEW) && verified && order.status !== S.REJECTED;
  const receipts = [order.receipt, ...order.previousReceipts].filter(Boolean);

  return (
    <Card>
      <CardHeader
        icon={Wallet}
        title="الدفع"
        action={
          canEdit && (
            <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
              تعديل
            </Button>
          )
        }
      />
      <CardBody className="space-y-4">
        {order.receipt && (
          <button
            type="button"
            onClick={() => onViewImages(receipts, 0)}
            className="group relative block h-52 w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
            aria-label="تكبير صورة الوصل"
          >
            <RemoteImage
              src={order.receipt.thumbUrl}
              alt="وصل الدفع"
              className="absolute inset-0 size-full"
              imgClassName="object-top transition duration-300 group-hover:scale-[1.02]"
            />
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-linear-to-t from-ink/70 to-transparent py-2.5 text-sm font-semibold text-white">
              <ZoomIn className="size-4" /> وصل الدفع
            </span>
          </button>
        )}

        {order.previousReceipts.length > 0 && (
          <button
            type="button"
            onClick={() => onViewImages(receipts, 1)}
            className="flex w-full items-center gap-2 rounded-xl bg-cream-100 px-3 py-2 text-sm text-ink-soft transition hover:bg-cream-200"
          >
            <History className="size-4" /> العميل رفع {order.previousReceipts.length} وصل قبل كده — عرض
          </button>
        )}

        {verified ? (
          <>
            <div className="divide-y divide-line">
              <InfoRow label="المبلغ الواصل">{formatMoney(payment.receivedAmount)}</InfoRow>
              <InfoRow label="سعر الأوردر">
                {payment.orderPriceSar != null ? formatSar(payment.orderPriceSar) : <span className="font-medium text-amber-700">لسه متسجلش</span>}
              </InfoRow>
              <InfoRow label="سعر الريال">
                {payment.sarRate != null ? formatRate(payment.sarRate) : <span className="font-medium text-amber-700">لسه متسجلش</span>}
              </InfoRow>
              <InfoRow label="أكّد الدفع">
                <span className="inline-flex items-center gap-1.5">
                  {payment.verifiedBy && <Avatar name={payment.verifiedBy} className="size-6 text-[10px] ring-0" />}
                  {payment.verifiedBy ?? '—'}
                </span>
                <span className="block text-xs font-normal text-ink-muted">{formatDateTime(payment.verifiedAt)}</span>
              </InfoRow>
            </div>
            <BalanceBreakdown
              balance={payment.balance}
              priceSar={payment.orderPriceSar}
              rate={payment.sarRate}
              hint={canEdit ? 'اكتب سعر الأوردر وسعر الريال من «تعديل» عشان يتحسب الباقي اللي العميل هيدفعه عند الاستلام.' : null}
            />
          </>
        ) : (
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm wrap-anywhere text-amber-900">
            {order.status === S.REJECTED ? `تم رفض الدفع: ${order.rejectionReason}` : 'لسه الدفع متأكدش.'}
          </p>
        )}
      </CardBody>

      {canEdit && <EditPaymentDialog order={order} open={editing} onClose={() => setEditing(false)} />}
    </Card>
  );
}
