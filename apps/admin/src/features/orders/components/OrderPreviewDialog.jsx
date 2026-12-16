import { useState } from 'react';
import { Link } from 'react-router';
import { CheckSquare, ExternalLink, Eye, MapPin, MessageSquareText, PackageOpen, Square } from 'lucide-react';
import { PRODUCTS, addressPlace, formatCount, formatPhone } from '@3allmoda/shared';
import { Button, ErrorAlert, ImageViewer, Ltr, Modal, Skeleton, StatusBadge } from '@3allmoda/ui';
import { useGetOrderQuery } from '../ordersApi';
import { RequestContent } from './RequestCard';
import { OrderLinks } from './OrderLinks';

/**
 * A look inside an order without leaving the list (picking orders for a GSH): who, where, how many products and what
 * the customer asked for — their bag link on top, to open in SHEIN or copy, then their photos — then pick it (or not)
 * from here.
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
        <div className="space-y-4">
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
              <MessageSquareText className="size-4 text-blush-600" aria-hidden /> طلب العميل
            </h3>
            {order.request ? (
              <RequestContent order={order} onViewImages={viewImages} />
            ) : (
              <div className="space-y-3">
                <OrderLinks links={order.links} />
                {order.note && <p className="text-sm whitespace-pre-line text-ink-soft wrap-anywhere">{order.note}</p>}
              </div>
            )}
          </section>
          <p className="flex items-center gap-2 rounded-2xl bg-cream-100 px-3 py-2.5 text-sm font-semibold text-ink-soft">
            <PackageOpen className="size-4 shrink-0 text-blush-600" aria-hidden />
            {order.itemsCount ? `${formatCount(order.itemsCount, PRODUCTS)} — من التسعير` : 'لسه متسعّرش — عدد المنتجات بيتكتب مع السعر'}
          </p>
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
