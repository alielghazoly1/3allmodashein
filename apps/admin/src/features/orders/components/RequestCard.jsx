import { MessageSquareText, PencilLine } from 'lucide-react';
import { LINKS, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, CopyButton, OrderRequestView, RemoteImage } from '@3allmoda/ui';

/** The customer's photos, numbered — a tap opens them. */
function RequestPhotos({ images, onViewImages }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-ink-soft">صور العميل ({images.length})</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5" aria-label="الصور المرفقة">
        {images.map((image, index) => (
          <li key={image.thumbUrl} className="min-w-0">
            <button
              type="button"
              onClick={() => onViewImages(images, index)}
              className="group relative block aspect-square w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
              aria-label={`عرض الصورة ${index + 1}`}
            >
              <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
              <span className="absolute start-1 top-1 grid h-5 min-w-5 place-items-center rounded-md bg-ink/65 px-1 text-[11px] font-bold text-white tabular-nums backdrop-blur">
                {index + 1}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What the customer wrote and sent with the order — their text (only SHEIN links clickable), photos and voice note.
 * The whole team sees it; the receipt stays with finance. The SHEIN links in it are also gathered in «لينكات العميل»;
 * «مسؤول التسعير» prices the order from it.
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
      <CardBody className="space-y-4">
        {order.requestEditedAt && (
          <p
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200"
            title={formatDateTime(order.requestEditedAt)}
          >
            <PencilLine className="size-3.5" aria-hidden /> العميل عدّل الطلب {formatRelative(order.requestEditedAt)}
          </p>
        )}
        <OrderRequestView request={{ ...request, images: [] }} />
        {request.images.length > 0 && <RequestPhotos images={request.images} onViewImages={onViewImages} />}
      </CardBody>
    </Card>
  );
}
