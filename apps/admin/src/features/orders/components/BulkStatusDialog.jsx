import { toast } from 'sonner';
import { House, TriangleAlert, Truck, Warehouse } from 'lucide-react';
import { ORDERS, ORDER_STATUS as S, formatCount, statusLabel } from '@3allmoda/shared';
import { Button, Ltr, Modal, notifyError } from '@3allmoda/ui';
import { useBulkUpdateStatusMutation } from '../ordersApi';

const COPY = {
  [S.IN_WAREHOUSE]: { icon: Warehouse, title: 'الطلبات وصلت المخزن', confirm: 'وصلوا المخزن' },
  [S.SHIPPING]: { icon: Truck, title: 'تسليم الطلبات لشركة الشحن', confirm: 'تم الشحن' },
  [S.DELIVERED]: { icon: House, title: 'تأكيد توصيل الطلبات', confirm: 'تم التوصيل' },
};

/**
 * The same step for many orders at once (they all wait for it) — each customer sees the update on their order.
 * Orders someone else moved meanwhile are named, never moved twice.
 *   Mounted when it opens: `{open && <BulkStatusDialog … />}`.
 */
export function BulkStatusDialog({ orders, status, onClose, onDone }) {
  const [bulkUpdate, { isLoading }] = useBulkUpdateStatusMutation();
  const copy = COPY[status];
  const withShortages = status === S.SHIPPING ? orders.filter((order) => order.openShortages > 0) : [];

  const confirm = async () => {
    try {
      const { moved, skipped } = await bulkUpdate({ ids: orders.map((order) => order.id), status }).unwrap();
      if (moved) toast.success(`${formatCount(moved, ORDERS)} اتنقلوا لـ «${statusLabel(status, { team: true })}»`);
      if (skipped.length) {
        toast.warning(`${formatCount(skipped.length, ORDERS)} حالتهم اتغيرت من شوية ومتنقلوش: ${skipped.map((order) => order.code).join('، ')}`);
      }
      onDone?.();
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size={withShortages.length ? 'md' : 'sm'}
      icon={copy.icon}
      title={copy.title}
      description={`${formatCount(orders.length, ORDERS)} — كل عميل هيشوف التحديث على طلبه.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={copy.icon} loading={isLoading} onClick={confirm}>
            {copy.confirm} ({orders.length})
          </Button>
        </>
      }
    >
      {withShortages.length > 0 && (
        <p className="flex gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          <span>
            {formatCount(withShortages.length, ORDERS)} لسه فيها نواقص مفتوحة:{' '}
            {withShortages.slice(0, 6).map((order, index) => (
              <span key={order.id}>
                {index > 0 && '، '}
                <Ltr>{order.code}</Ltr>
              </span>
            ))}
            {withShortages.length > 6 && ' …'}
          </span>
        </p>
      )}
    </Modal>
  );
}
