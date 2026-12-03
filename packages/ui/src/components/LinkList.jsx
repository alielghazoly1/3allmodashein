import { ExternalLink } from 'lucide-react';
import { linkHost } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';

const shortPath = (url) => {
  try {
    const { pathname, search } = new URL(url);
    const value = `${pathname}${search}`;
    return value.length > 1 ? value : '';
  } catch {
    return url;
  }
};

/** Numbered list of product links. Links were validated on the server; they still open safely (noopener). */
export function LinkList({ links = [], className }) {
  return (
    <ol className={cn('space-y-2', className)}>
      {links.map((url, index) => (
        <li key={`${url}-${index}`}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="group flex items-center gap-3 rounded-2xl border border-line bg-cream-50/60 px-3 py-2.5 transition hover:border-blush-200 hover:bg-blush-50/50"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-xs font-bold text-ink-soft tabular-nums ring-1 ring-line">
              {index + 1}
            </span>
            <span dir="ltr" className="min-w-0 flex-1 text-start">
              <span className="block truncate text-sm font-semibold text-ink">{linkHost(url)}</span>
              <span className="block truncate text-xs text-ink-muted">{shortPath(url)}</span>
            </span>
            <ExternalLink className="size-4 shrink-0 text-ink-muted transition group-hover:text-blush-600" aria-hidden />
          </a>
        </li>
      ))}
    </ol>
  );
}
