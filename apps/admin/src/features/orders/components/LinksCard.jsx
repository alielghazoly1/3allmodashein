import { Check, Copy, ExternalLink, Link2 } from 'lucide-react';
import { LINKS, describeSheinLink, formatCount } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, CopyButton, useClipboard } from '@3allmoda/ui';
import { LinkKindBadge } from './LinkKindBadge';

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

/** One link the customer sent, as they sent it. */
function CustomerLink({ link, index }) {
  const info = describeSheinLink(link);
  return (
    <li className="flex flex-col gap-2.5 rounded-2xl border border-line bg-cream-50/60 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-xs font-bold text-ink-soft tabular-nums ring-1 ring-line">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <LinkKindBadge kind={info.kind} />
            {info.goodsId && (
              <span dir="ltr" className="text-[11px] font-semibold text-ink-muted tabular-nums">
                #{info.goodsId}
              </span>
            )}
          </div>
          <a href={link} target="_blank" rel="noopener noreferrer nofollow" dir="ltr" title={link} className="block truncate text-start text-sm font-semibold text-ink hover:text-blush-700">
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
      </div>
    </li>
  );
}

/**
 * The SHEIN links the customer sent (found in what they wrote), exactly as sent — to open, copy, or start the
 * order's products from («منتجات الطلب»).
 */
export function LinksCard({ order }) {
  const { copy, copied } = useClipboard();
  return (
    <Card id="order-links" className="scroll-mt-28">
      <CardHeader
        icon={Link2}
        title="لينكات العميل"
        description={`${formatCount(order.links.length, LINKS)} من SHEIN في طلب العميل`}
        action={
          <Button size="sm" variant="secondary" icon={copied ? Check : Copy} onClick={() => copy(order.links.join('\n'))}>
            {copied ? 'اتنسخت' : 'نسخ الكل'}
          </Button>
        }
      />
      <CardBody>
        <ol className="space-y-2.5">
          {order.links.map((link, index) => (
            <CustomerLink key={`${index}-${link}`} link={link} index={index} />
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
