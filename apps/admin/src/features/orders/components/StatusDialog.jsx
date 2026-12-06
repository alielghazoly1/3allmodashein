import { toast } from 'sonner';
import { House, Truck, Warehouse } from 'lucide-react';
import { ORDER_STATUS as S } from '@3allmoda/shared';
import { Button, Modal, notifyError } from '@3allmoda/ui';
import { useUpdateStatusMutation } from '../ordersApi';

const COPY = {
  [S.IN_WAREHOUSE]: {
    icon: Warehouse,
    title: 'تأكيد وصول الطلب للمخزن',
    description: 'العميل هيشوف إن طلبه وصل مخازننا وفي انتظار الفرز.',
    confirm: 'وصل المخزن',
  },
  [S.SHIPPING]: {
    icon: Truck,
    title: 'تسليم الطلب لشركة الشحن',
    description: 'العميل هيشوف إن طلبه في الطريق إليه — ومعاه صورة البوليصة لو رفعتها من كارت «الشحن».',
    confirm: 'تم التسليم للشحن',
  },
  [S.DELIVERED]: {
    icon: House,
    title: 'تأكيد توصيل الطلب',
    description: 'الطلب هيتقفل على إنه وصل للعميل.',
    confirm: 'تم التوصيل',
  },
};

/** Simple steps that only need a confirmation. */
export function StatusDialog({ order, status, open, onClose }) {
  const [updateStatus, { isLoading }] = useUpdateStatusMutation();
  const copy = COPY[status];
  if (!copy) return null;

  const confirm = async () => {
    try {
      await updateStatus({ id: order.id, status }).unwrap();
      toast.success('تم تحديث حالة الطلب');
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      icon={copy.icon}
      title={copy.title}
      description={`طلب ${order.code} — ${copy.description}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={confirm} loading={isLoading} icon={copy.icon}>
            {copy.confirm}
          </Button>
        </>
      }
    />
  );
}
