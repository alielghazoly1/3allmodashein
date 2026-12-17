import { Boxes, Calculator, House, PackageCheck, PlaneLanding, Radar, ReceiptText, Truck, Warehouse } from 'lucide-react';
import { BATCH_STAGE, ORDER_STATUS as S, PERMISSIONS as P } from '@3allmoda/shared';
import { Skeleton } from '@3allmoda/ui';
import { StatTile } from '../../../components/StatTile';
import { usePermissions } from '../../auth/useAuth';
import { NEW_GSH_URL } from '../../batches/links';

/** What each team member has to do next, depending on their permissions. */
const QUEUES = [
  { permission: P.PAYMENTS_REVIEW, status: S.PENDING, label: 'في انتظار تأكيد الدفع', hint: 'راجع الوصل وسجّل المبلغ', icon: ReceiptText },
  { permission: P.ORDERS_PRICE, status: S.PAYMENT_VERIFIED, label: 'في انتظار التسعير', hint: 'السعر بالريال وسعر الريال وعدد المنتجات', icon: Calculator },
  { permission: P.BATCHES_MANAGE, status: S.PRICED, label: 'في انتظار الطلب من شي إن', hint: 'اطلبها واعملها GSH', icon: Boxes, to: NEW_GSH_URL },
  { permission: P.TRACKING_MANAGE, stage: BATCH_STAGE.ORDERED, label: 'GSH مستنية تراك', hint: 'ضيف رقم التراك', icon: Radar, to: '/tracking' },
  {
    permission: P.SAUDI_RECEIVE,
    stage: BATCH_STAGE.IN_TRANSIT,
    label: 'GSH في الطريق للسعودية',
    hint: 'أكّد وصولها للسعودية',
    icon: PlaneLanding,
    to: '/tracking?stage=in_transit',
  },
  {
    permission: P.WAREHOUSE_MANAGE,
    stage: BATCH_STAGE.IN_SAUDI,
    label: 'باجات وصلت السعودية',
    hint: 'أكّد وصولها لمخازننا من صفحتها',
    icon: Warehouse,
    to: '/gsh?stage=in_saudi',
  },
  { permission: P.WAREHOUSE_MANAGE, status: S.IN_WAREHOUSE, label: 'في انتظار الفرز', hint: 'من الصور أو بالأوردر', icon: PackageCheck, to: '/sorting' },
  { permission: P.SHIPPING_MANAGE, status: S.SORTED, label: 'جاهزة للشحن', hint: 'سلّمها لشركة الشحن مع البوليصة', icon: Truck, to: '/shipping' },
  { permission: P.SHIPPING_MANAGE, status: S.SHIPPING, label: 'في الطريق للعميل', hint: 'أكّد التوصيل', icon: House, to: '/shipping?status=shipping' },
];

/** counts — orders per status · batchCounts — GSH per stage (the tracking queue). */
export function WorkQueue({ counts, batchCounts, isLoading }) {
  const { can } = usePermissions();
  const queues = QUEUES.filter((queue) => can(queue.permission));
  if (queues.length === 0) return null;

  return (
    <section>
      <h2 className="mb-3 text-sm font-bold text-ink-soft">المطلوب منك دلوقتي</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {queues.map(({ status, stage, label, hint, icon, to }) =>
          isLoading ? (
            <Skeleton key={status ?? stage} className="h-32 rounded-3xl" />
          ) : (
            <StatTile
              key={status ?? stage}
              label={label}
              value={(stage ? batchCounts?.[stage] : counts?.[status]) ?? 0}
              hint={hint}
              icon={icon}
              to={to ?? `/orders?status=${status}`}
            />
          ),
        )}
      </div>
    </section>
  );
}
