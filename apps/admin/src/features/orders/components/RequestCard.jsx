import { MessageSquareText, PencilLine } from 'lucide-react';
import { LINKS, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, CopyButton, OrderRequestView } from '@3allmoda/ui';

/**
 * What the customer wrote and sent with the order — their text (only SHEIN links clickable), photos and voice note.
 * The whole team sees it; the receipt stays with finance. The SHEIN links in it are also gathered in «لينكات العميل»,
 * and the team turns it into «منتجات الطلب» (what to buy).
 */
export function RequestCard({ order, onViewImages }) {
  const { request } = order;
  const description =
    order.links.length > 0
      ? `فيه ${formatCount(order.links.length, LINKS)} من SHEIN — ${order.links.length === 1 ? 'موجود' : 'متجمعين'} تحت في «لينكات العميل» للفتح والنسخ.`
      : 'مفيش لينكات SHEIN في الطلب ده — المطلوب في الكلام والصور والفويس.';

  return (
    <Card>
      <CardHeader
        icon={MessageSquareText}
        title="طلب العميل"
        description={description}
        action={request.text ? <CopyButton value={request.text} label="نسخ كلام العميل" className="size-10 bg-white ring-1 ring-line" /> : null}
      />
      <CardBody className="space-y-3">
        {order.requestEditedAt && (
          <p
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200"
            title={formatDateTime(order.requestEditedAt)}
          >
            <PencilLine className="size-3.5" aria-hidden /> العميل عدّل الطلب {formatRelative(order.requestEditedAt)}
          </p>
        )}
        <OrderRequestView request={request} onOpenImage={(index) => onViewImages(request.images, index)} />
      </CardBody>
    </Card>
  );
}
