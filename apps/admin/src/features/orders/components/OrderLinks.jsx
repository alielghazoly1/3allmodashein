import { Check, Copy, ExternalLink, ShoppingBag } from 'lucide-react';
import { LINKS, describeSheinLink, formatCount } from '@3allmoda/shared';
import { CopyButton, cn, useClipboard } from '@3allmoda/ui';
import { LinkKindBadge } from './LinkKindBadge';

/** Bags first (what is bought in one go), then share links (often a bag), then single products — each kept in its place. */
const RANK = { bag: 0, link: 1, product: 2 };

const shortPath = (url) => {
  try {
    const { pathname, search } = new URL(url);
    const path = `${pathname}${search}`;
    return path.length > 1 ? path : '';
  } catch {
    return url;
  }
};

/** What the block is called: «لينك الباك» when the customer sent one bag (or one share link), else their links. */
function heading(entries) {
  if (entries.length === 1) return entries[0].info.kind === 'product' ? 'لينك المنتج' : 'لينك الباك';
  return `لينكات العميل (${formatCount(entries.length, LINKS)})`;
}

/**
 * The customer's SHEIN links, at the top of what they asked for — the bag first: a big «افتح في شي إن» (the SHEIN app
 * on a phone) and «نسخ», for whoever buys it. Never a link to another site (findOrderLinks keeps SHEIN's only).
 *   <OrderLinks links={order.links} />
 */
export function OrderLinks({ links, className }) {
  const { copy, copied } = useClipboard();
  if (!links?.length) return null;
  const entries = links
    .map((link, index) => ({ link, index, info: describeSheinLink(link) }))
    .sort((a, b) => RANK[a.info.kind] - RANK[b.info.kind] || a.index - b.index);

  return (
    <section id="order-links" aria-label={heading(entries)} className={cn('scroll-mt-28 rounded-2xl bg-violet-50/70 p-3 ring-1 ring-violet-200/70', className)}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-violet-950">
          <ShoppingBag className="size-4 text-violet-600" aria-hidden /> {heading(entries)}
        </h3>
        {entries.length > 1 && (
          <button
            type="button"
            onClick={() => copy(links.join('\n'))}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-violet-800 transition hover:bg-violet-100"
          >
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? 'اتنسخت' : 'نسخ الكل'}
          </button>
        )}
      </div>
      <ol className="space-y-2">
        {entries.map(({ link, index, info }, position) => (
          <li key={`${index}-${link}`} className="rounded-xl bg-white p-2.5 ring-1 ring-violet-200/60">
            <div className="flex min-w-0 items-center gap-2">
              <LinkKindBadge kind={info.kind} />
              <p dir="ltr" title={link} className="min-w-0 flex-1 truncate text-start text-xs font-semibold text-ink-soft">
                {info.title ?? info.host}
                <span className="font-normal text-ink-muted"> {info.title ? '' : shortPath(link)}</span>
              </p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-bold text-white transition hover:bg-violet-700 focus-visible:ring-4 focus-visible:ring-violet-200 focus-visible:outline-none"
              >
                <ExternalLink className="size-4 shrink-0" aria-hidden />
                <span className="truncate">افتح في شي إن{entries.length > 1 ? ` (${position + 1})` : ''}</span>
              </a>
              <CopyButton value={link} label={`نسخ اللينك ${position + 1}`} className="size-11 shrink-0 rounded-xl bg-white ring-1 ring-violet-200" />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
