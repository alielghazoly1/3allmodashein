import { useState } from 'react';
import { toast } from 'sonner';
import { House, TriangleAlert, Truck, Warehouse } from 'lucide-react';
import { ORDERS, ORDER_STATUS as S, STATUS_META, formatCount } from '@3allmoda/shared';
import { Button, Field, Ltr, Modal, TextArea, notifyError } from '@3allmoda/ui';
import { useBulkUpdateStatusMutation } from '../ordersApi';

const COPY = {
  [S.IN_WAREHOUSE]: { icon: Warehouse, title: 'الطلبات وصلت المخزن', confirm: 'وصلوا المخزن', placeholder: 'رسالة للعملاء (اختياري)' },
  [S.SHIPPING]: { icon: Truck, title: 'تسليم الطلبات لشركة الشحن', confirm: 'تم الشحن', placeholder: 'مثلاً: مع شركة بوسطة — هتوصل خلال يومين' },
  [S.DELIVERED]: { icon: House, title: 'تأكيد توصيل الطلبات', confirm: 'تم التوصيل', placeholder: 'رسالة للعملاء (اختياري)' },
};

/**
 * The same step for many orders at once (they all wait for it): one note for all of them, shown to each customer.
 * Orders someone else moved meanwhile are named, never moved twice.
 *   Mounted when it opens: `{open && <BulkStatusDialog … />}`.
 */
export function BulkStatusDialog({ orders, status, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [bulkUpdate, { isLoading }] = useBulkUpdateStatusMutation();
  const copy = COPY[status];
  const withoutWaybill = status === S.SHIPPING ? orders.filter((order) => !order.waybill) : [];

  const confirm = async () => {
    try {
      const { moved, skipped } = await bulkUpdate({ ids: orders.map((order) => order.id), status, ...(note.trim() && { note: note.trim() }) }).unwrap();
      if (moved) toast.success(`${formatCount(moved, ORDERS)} اتنقلوا لـ «${STATUS_META[status].label}»`);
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
      <div className="space-y-4">
        {withoutWaybill.length > 0 && (
          <p className="flex gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            <span>
              {formatCount(withoutWaybill.length, ORDERS)} من غير بوليصة: {withoutWaybill.slice(0, 6).map((order, index) => (
                <span key={order.id}>
                  {index > 0 && '، '}
                  <Ltr>{order.code}</Ltr>
                </span>
              ))}
              {withoutWaybill.length > 6 && ' …'} — تقدر تكمل وترفعها بعدين من صفحة الشحن.
            </span>
          </p>
        )}
        <Field label="ملاحظة للعملاء" htmlFor="bulkNote" optional>
          <TextArea id="bulkNote" rows={2} className="min-h-20" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder={copy.placeholder} />
        </Field>
      </div>
    </Modal>
  );
}
