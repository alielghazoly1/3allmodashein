import { BadgeCheck, House, PackageCheck, ReceiptText, Truck } from 'lucide-react';
import { ORDER_STATUS as S, PERMISSIONS as P } from '@3allmoda/shared';
import { Skeleton } from '@3allmoda/ui';
import { StatTile } from '../../../components/StatTile';
import { usePermissions } from '../../auth/useAuth';

/** What each team member has to do next, depending on their permissions. */
const QUEUES = [
  { permission: P.PAYMENTS_REVIEW, status: S.PENDING, label: 'في انتظار تأكيد الدفع', hint: 'راجع الوصل وسجّل المبلغ', icon: ReceiptText },
  { permission: P.WAREHOUSE_MANAGE, status: S.PAYMENT_VERIFIED, label: 'في انتظار الوصول للمخزن', hint: 'أكّد الوصول أول ما توصل', icon: BadgeCheck },
  { permission: P.WAREHOUSE_MANAGE, status: S.IN_WAREHOUSE, label: 'في انتظار الفرز', hint: 'افرز وصوّر المنتجات', icon: PackageCheck },
  { permission: P.SHIPPING_MANAGE, status: S.SORTED, label: 'جاهزة للشحن', hint: 'سلّمها لشركة الشحن', icon: Truck },
  { permission: P.SHIPPING_MANAGE, status: S.SHIPPING, label: 'في الطريق للعميل', hint: 'أكّد التوصيل', icon: House },
];

export function WorkQueue({ counts, isLoading }) {
  const { can } = usePermissions();
  const queues = QUEUES.filter((queue) => can(queue.permission));
  if (queues.length === 0) return null;

  return (
    <section>
      <h2 className="mb-3 text-sm font-bold text-ink-soft">المطلوب منك دلوقتي</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {queues.map(({ status, label, hint, icon }) =>
          isLoading ? (
            <Skeleton key={status} className="h-32 rounded-3xl" />
          ) : (
            <StatTile key={status} label={label} value={counts?.[status] ?? 0} hint={hint} icon={icon} to={`/orders?status=${status}`} />
          ),
        )}
      </div>
    </section>
  );
}
