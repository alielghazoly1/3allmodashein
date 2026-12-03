import { useState } from 'react';
import { Check, Copy, ExternalLink, Lightbulb, Link2, PencilLine, Split } from 'lucide-react';
import { PERMISSIONS as P, describeSheinLink, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, CopyButton, cn, useClipboard } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { orderProducts } from '../utils/products';
import { LinkKindBadge } from './LinkKindBadge';
import { SplitLinkDialog } from './SplitLinkDialog';

const shortPath = (url) => {
  try {
    const { pathname, search } = new URL(url);
    return `${pathname}${search}`.length > 1 ? `${pathname}${search}` : '';
  } catch {
    return url;
  }
};

const iconLink =
  'grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink focus-visible:ring-2 focus-visible:ring-blush-200 focus-visible:outline-none';

/** One product found inside a split link. */
function ProductRow({ product, label }) {
  const info = describeSheinLink(product.link);
  return (
    <li className="flex items-center gap-2.5 rounded-xl bg-white px-2.5 py-2 ring-1 ring-line">
      <span dir="ltr" className="grid h-6 min-w-9 shrink-0 place-items-center rounded-md bg-violet-50 px-1 text-[11px] font-bold text-violet-700 tabular-nums">
        {label}
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={product.link}
          target="_blank"
          rel="noopener noreferrer nofollow"
          dir="ltr"
          title={product.link}
          className="block truncate text-start text-sm font-semibold text-ink hover:text-blush-700"
        >
          {info.title ?? info.host}
        </a>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
          {info.goodsId && (
            <span dir="ltr" className="tabular-nums">
              #{info.goodsId}
            </span>
          )}
          {product.note && <span className="wrap-anywhere font-semibold text-ink-soft">{product.note}</span>}
        </p>
      </div>
      {product.qty > 1 && (
        <span dir="ltr" className="shrink-0 rounded-full bg-gold-50 px-2 py-0.5 text-xs font-extrabold text-gold-800 ring-1 ring-gold-200" title="الكمية">
          ×{product.qty}
        </span>
      )}
      <CopyButton value={product.link} label="نسخ لينك المنتج" />
    </li>
  );
}

/** One link the customer sent — and, if it was split, the products inside it. */
function SourceLink({ link, index, split, canSplit, onSplit }) {
  const info = describeSheinLink(link);
  const pieces = split?.products.reduce((sum, product) => sum + product.qty, 0) ?? 0;

  return (
    <li className={cn('overflow-hidden rounded-2xl border bg-cream-50/60', split ? 'border-violet-200' : 'border-line')}>
      <div className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-xs font-bold text-ink-soft tabular-nums ring-1 ring-line">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              {split ? <LinkKindBadge kind="split" label={`اتقسم لـ ${split.products.length} منتج`} /> : <LinkKindBadge kind={info.kind} />}
              {info.goodsId && (
                <span dir="ltr" className="text-[11px] font-semibold text-ink-muted tabular-nums">
                  #{info.goodsId}
                </span>
              )}
            </div>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              dir="ltr"
              title={link}
              className="block truncate text-start text-sm font-semibold text-ink hover:text-blush-700"
            >
              {info.title ?? info.host}
            </a>
            <p dir="ltr" className="truncate text-start text-xs text-ink-muted">
              {info.title ? info.host : shortPath(link)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 ps-11 sm:ps-0">
          <a href={link} target="_blank" rel="noopener noreferrer nofollow" className={iconLink} aria-label={`فتح اللينك ${index + 1}`} title="فتح اللينك">
            <ExternalLink className="size-4" />
          </a>
          <CopyButton value={link} label="نسخ اللينك" className="size-9" />
          {canSplit && (
            <Button size="sm" variant={split ? 'secondary' : 'dark'} icon={split ? PencilLine : Split} onClick={onSplit} className="ms-1">
              {split ? 'تعديل التقسيم' : 'تقسيم لمنتجات'}
            </Button>
          )}
        </div>
      </div>

      {split && (
        <div className="border-t border-violet-100 bg-white/70 px-3 pt-2.5 pb-3">
          <p className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            <span className="font-bold text-violet-700">
              {split.products.length} منتج · {pieces} قطعة
            </span>
            {split.by && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 py-0.5 ps-0.5 pe-2 font-semibold text-ink-soft ring-1 ring-line">
                <Avatar name={split.by} className="size-4 text-[8px] ring-0" />
                بواسطة {split.by}
              </span>
            )}
            <time dateTime={split.at} title={formatDateTime(split.at)}>
              {formatRelative(split.at)}
            </time>
          </p>
          <ol className="space-y-1.5 border-s-2 border-violet-200 ps-3" aria-label={`منتجات اللينك ${index + 1}`}>
            {split.products.map((product, i) => (
              <ProductRow key={product.link} product={product} label={`${index + 1}.${i + 1}`} />
            ))}
          </ol>
        </div>
      )}
    </li>
  );
}

/**
 * The customer's links. The payment reviewer can split a bag link into the products inside it
 * (team only — the customer keeps seeing exactly what they sent). "Copy all" copies the final product list.
 */
export function LinksCard({ order }) {
  const { can } = usePermissions();
  const canSplit = can(P.PAYMENTS_REVIEW);
  const { copy, copied } = useClipboard();
  const [editing, setEditing] = useState(null); // index of the link being split
  const { splits, items, products, pieces, bagsToSplit } = orderProducts(order);

  return (
    <Card id="order-links" className="scroll-mt-28">
      <CardHeader
        icon={Link2}
        title="لينكات المنتجات"
        description={
          splits.size > 0 ? `${order.links.length} لينك من العميل ← ${products} منتج (${pieces} قطعة) بعد التقسيم` : `${order.links.length} لينك من العميل`
        }
        action={
          <Button size="sm" variant="secondary" icon={copied ? Check : Copy} onClick={() => copy(items.map((item) => item.link).join('\n'))}>
            {copied ? 'اتنسخت' : splits.size > 0 ? `نسخ كل المنتجات (${products})` : 'نسخ الكل'}
          </Button>
        }
      />
      <CardBody className="space-y-3">
        {canSplit && bagsToSplit > 0 && (
          <p className="flex gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-sm leading-relaxed text-violet-900 ring-1 ring-violet-200/70">
            <Lightbulb className="mt-0.5 size-[18px] shrink-0 text-violet-600" aria-hidden />
            <span>
              لو في لينك فيه أكتر من منتج (باج)، دوس <b>«تقسيم لمنتجات»</b> وحط لينك كل منتج لوحده — مع الكمية والمقاس لو حابب. التقسيم للفريق بس، والعميل مش
              هيشوفه.
            </span>
          </p>
        )}
        <ol className="space-y-2.5">
          {order.links.map((link, index) => (
            <SourceLink key={`${index}-${link}`} link={link} index={index} split={splits.get(index)} canSplit={canSplit} onSplit={() => setEditing(index)} />
          ))}
        </ol>
      </CardBody>

      {editing !== null && <SplitLinkDialog order={order} index={editing} split={splits.get(editing)} onClose={() => setEditing(null)} />}
    </Card>
  );
}
