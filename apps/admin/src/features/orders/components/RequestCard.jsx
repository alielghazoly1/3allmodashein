import { useState } from 'react';
import { ExternalLink, Link2, MessageSquareText, PencilLine } from 'lucide-react';
import { LINKS, describeSheinLink, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, CopyButton, OrderRequestView, RemoteImage, cn } from '@3allmoda/ui';
import { useCanSplitProducts } from '../products/useCanSplitProducts';
import { PhotoLinkDialog } from './PhotoLinkDialog';

/** Under a photo: the product link it is tied to (open it), or — for whoever splits the order — «اربط بلينك». */
function PhotoLink({ image, number, canLink, onLink }) {
  if (image.link) {
    const info = describeSheinLink(image.link);
    return (
      <div className="flex items-center gap-0.5 rounded-xl bg-emerald-50 ps-2 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
        <a
          href={image.link}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="flex min-w-0 flex-1 items-center gap-1 py-1 hover:text-emerald-950"
          title={`${image.link}${image.linkedBy ? ` — ربطها ${image.linkedBy}` : ''}`}
          aria-label={`فتح منتج الصورة ${number}`}
        >
          <ExternalLink className="size-3 shrink-0" aria-hidden />
          <span className="truncate">
            {image.product ? `منتج ${image.product.number}` : 'SHEIN'}
            {info.goodsId && (
              <span dir="ltr" className="font-semibold opacity-75">
                {' '}
                #{info.goodsId}
              </span>
            )}
          </span>
        </a>
        {canLink && (
          <button
            type="button"
            onClick={onLink}
            className="grid size-6 shrink-0 place-items-center rounded-lg transition hover:bg-emerald-100"
            aria-label={`تغيير لينك الصورة ${number}`}
            title="تغيير اللينك"
          >
            <PencilLine className="size-3" />
          </button>
        )}
      </div>
    );
  }
  if (!canLink) return null;
  return (
    <button
      type="button"
      onClick={onLink}
      className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-line py-1 text-[11px] font-bold text-ink-muted transition hover:border-blush-300 hover:bg-blush-50 hover:text-blush-700"
      aria-label={`ربط الصورة ${number} بلينك منتج`}
    >
      <Link2 className="size-3" aria-hidden /> إضافة لينك
    </button>
  );
}

/**
 * The customer's photos, each one with the SHEIN product link the team tied it to: while splitting the order, the
 * team opens the customer's bag and puts each product's link on its photo — the photo and the product stay together.
 */
function RequestPhotos({ order, onViewImages }) {
  const canLink = useCanSplitProducts(order);
  const [linking, setLinking] = useState(null); // index
  const { images } = order.request;
  const linked = images.filter((image) => image.link).length;

  return (
    <div className="space-y-2">
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
        <span className="font-semibold text-ink-soft">صور العميل ({images.length})</span>
        {linked > 0 && (
          <span className={cn('font-bold', linked === images.length ? 'text-emerald-700' : 'text-ink-soft')}>
            · {linked === images.length ? 'كلها بقت منتجات في التقسيم' : `${linked} من ${images.length} بقت منتجات في التقسيم`}
          </span>
        )}
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5" aria-label="الصور المرفقة">
        {images.map((image, index) => (
          <li key={image.ref ?? image.thumbUrl} className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={() => onViewImages(images, index)}
              className={cn(
                'group relative block aspect-square w-full overflow-hidden rounded-2xl bg-cream-200 ring-1',
                image.link ? 'ring-2 ring-emerald-300' : 'ring-line',
              )}
              aria-label={`عرض الصورة ${index + 1}`}
            >
              <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
              <span className="absolute start-1 top-1 grid h-5 min-w-5 place-items-center rounded-md bg-ink/65 px-1 text-[11px] font-bold text-white tabular-nums backdrop-blur">
                {index + 1}
              </span>
            </button>
            <PhotoLink image={image} number={index + 1} canLink={canLink && Boolean(image.ref)} onLink={() => setLinking(index)} />
          </li>
        ))}
      </ul>
      {linking !== null && images[linking] && (
        <PhotoLinkDialog order={order} image={images[linking]} number={linking + 1} onClose={() => setLinking(null)} />
      )}
    </div>
  );
}

/**
 * What the customer wrote and sent with the order — their text (only SHEIN links clickable), photos and voice note.
 * The whole team sees it; the receipt stays with finance. The SHEIN links in it are also gathered in «لينكات العميل»,
 * and the team turns it into «منتجات الطلب» (what to buy), tying each photo to its product's link.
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
        {request.images.length > 0 && <RequestPhotos order={order} onViewImages={onViewImages} />}
      </CardBody>
    </Card>
  );
}
