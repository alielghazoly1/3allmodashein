import { MessageSquareText } from 'lucide-react';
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
      ? `فيه ${order.links.length} لينك من SHEIN — متجمعين تحت في «لينكات العميل» للفتح والنسخ.`
      : 'مفيش لينكات SHEIN في الطلب ده — المطلوب في الكلام والصور والفويس.';

  return (
    <Card>
      <CardHeader
        icon={MessageSquareText}
        title="طلب العميل"
        description={description}
        action={request.text ? <CopyButton value={request.text} label="نسخ كلام العميل" className="size-10 bg-white ring-1 ring-line" /> : null}
      />
      <CardBody>
        <OrderRequestView request={request} onOpenImage={(index) => onViewImages(request.images, index)} />
      </CardBody>
    </Card>
  );
}
