import { Link } from 'react-router';
import { ChevronLeft, ImageIcon, Images, Link2, Mic } from 'lucide-react';
import { CUSTOMER_FLOW, STATUS_META, formatDate } from '@3allmoda/shared';
import { Ltr, OrderProgress, StatusBadge, StatusIcon } from '@3allmoda/ui';

export function OrderCard({ order }) {
  const meta = STATUS_META[order.status];
  return (
    <Link
      to={`/orders/${order.id}`}
      className="group block rounded-3xl border border-line/80 bg-white p-4 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-blush-200 hover:shadow-lift sm:p-5"
    >
      <div className="flex items-start gap-4">
        <StatusIcon status={order.status} className="hidden sm:grid" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">
              طلب <Ltr className="tracking-wide">{order.code}</Ltr>
            </p>
            <StatusBadge status={order.status} size="sm" />
          </div>
          <p className="mt-1 text-sm text-ink-soft">{meta?.title}</p>

          <OrderProgress status={order.status} flow={CUSTOMER_FLOW} className="mt-3.5" />

          <div className="mt-3.5 flex items-center justify-between gap-3 text-xs text-ink-muted">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{formatDate(order.createdAt)}</span>
              {order.linksCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Link2 className="size-3.5" /> {order.linksCount} لينك
                </span>
              )}
              {order.imagesCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <ImageIcon className="size-3.5" /> {order.imagesCount} صور مرفقة
                </span>
              )}
              {order.hasVoice && (
                <span className="inline-flex items-center gap-1">
                  <Mic className="size-3.5" /> فويس
                </span>
              )}
              {order.photosCount > 0 && (
                <span className="inline-flex items-center gap-1 text-blush-700">
                  <Images className="size-3.5" /> {order.photosCount} صور
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-blush-700 transition-all group-hover:gap-2">
              التفاصيل <ChevronLeft className="size-4" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
