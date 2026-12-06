import { useState } from 'react';
import { Link } from 'react-router';
import { CheckSquare, ExternalLink, Eye, MapPin, MessageSquareText, PackageOpen, Square } from 'lucide-react';
import { addressPlace, describeSheinLink, formatPhone } from '@3allmoda/shared';
import { Button, ErrorAlert, ImageViewer, Ltr, Modal, OrderRequestView, RemoteImage, Skeleton, StatusBadge } from '@3allmoda/ui';
import { useGetOrderQuery } from '../ordersApi';

/** The order's products in a few lines: number, what it is, how many, the note, the photos. */
function ProductsSummary({ products, onViewImages }) {
  return (
    <ol className="space-y-2">
      {products.map((product, index) => {
        const info = product.link ? describeSheinLink(product.link) : null;
        return (
          <li key={product.id ?? index} className="flex gap-2.5 rounded-2xl bg-cream-50 p-2 ring-1 ring-line">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-violet-50 text-[11px] font-bold text-violet-700 tabular-nums">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-semibold">
                {info ? (
                  <a href={product.link} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" className="min-w-0 truncate text-start text-ink hover:text-blush-700">
                    {info.title ?? info.host}
                  </a>
                ) : (
                  <span className="text-ink-soft">{product.images.length ? 'منتج بالصورة' : 'منتج بالوصف'}</span>
                )}
                {product.qty > 1 && (
                  <span dir="ltr" className="shrink-0 rounded-full bg-gold-50 px-1.5 text-xs font-extrabold text-gold-800 ring-1 ring-gold-200">
                    ×{product.qty}
                  </span>
                )}
              </p>
              {product.note && <p className="text-[13px] font-semibold whitespace-pre-line text-ink wrap-anywhere">{product.note}</p>}
              {product.images.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {product.images.map((image, i) => (
                    <button
                      key={image.id ?? i}
                      type="button"
                      onClick={() => onViewImages(product.images, i)}
                      className="size-12 overflow-hidden rounded-lg bg-cream-200 ring-1 ring-line"
                      aria-label={`صورة ${i + 1} للمنتج ${index + 1}`}
                    >
                      <RemoteImage src={image.thumbUrl} className="size-full" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A look inside an order without leaving the list (picking orders for a GSH): who, where, the products the team split
 * and what the customer asked for — then pick it (or not) from here.
 *   picked / onTogglePick — its box in the list (null onTogglePick: it can't be picked)
 */
export function OrderPreviewDialog({ orderId, picked, onTogglePick, onClose }) {
  const { data: order, isLoading, isError, error, refetch } = useGetOrderQuery(orderId);
  const [viewer, setViewer] = useState(null);
  const viewImages = (images, index) => setViewer({ images, index });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={Eye}
      title={
        order ? (
          <span className="flex flex-wrap items-center gap-2">
            طلب <Ltr className="tracking-wide">{order.code}</Ltr>
            <StatusBadge status={order.status} size="sm" />
          </span>
        ) : (
          'تفاصيل الطلب'
        )
      }
      description={
        order ? (
          <span className="flex flex-wrap items-center gap-x-2">
            <b className="text-ink">{order.customer.name}</b>
            <Ltr>{formatPhone(order.customer.phone)}</Ltr>
            {order.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden /> {addressPlace(order.address)}
              </span>
            )}
          </span>
        ) : undefined
      }
      footer={
        <>
          <Button as={Link} to={`/orders/${orderId}`} variant="ghost" iconEnd={ExternalLink} className="sm:me-auto">
            فتح صفحة الطلب
          </Button>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          {onTogglePick && (
            <Button icon={picked ? CheckSquare : Square} variant={picked ? 'dark' : 'primary'} onClick={onTogglePick}>
              {picked ? 'متحدد — إلغاء التحديد' : 'تحديد الطلب'}
            </Button>
          )}
        </>
      }
    >
      {isError ? (
        <ErrorAlert error={error} onRetry={refetch} />
      ) : isLoading || !order ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
              <PackageOpen className="size-4 text-blush-600" aria-hidden /> منتجات الطلب
              {order.products.length > 0 && <span className="font-normal text-ink-muted">({order.products.length})</span>}
            </h3>
            {order.products.length ? (
              <ProductsSummary products={order.products} onViewImages={viewImages} />
            ) : (
              <p className="rounded-2xl bg-cream-100 px-3 py-2.5 text-sm text-ink-muted">لسه الطلب متقسمش لمنتجات — طلب العميل تحت.</p>
            )}
          </section>
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
              <MessageSquareText className="size-4 text-blush-600" aria-hidden /> طلب العميل
            </h3>
            {order.request ? (
              <OrderRequestView request={order.request} onOpenImage={(index) => viewImages(order.request.images, index)} />
            ) : (
              <p className="text-sm whitespace-pre-line text-ink-soft wrap-anywhere">{[...order.links, order.note].filter(Boolean).join('\n')}</p>
            )}
          </section>
        </div>
      )}

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </Modal>
  );
}
