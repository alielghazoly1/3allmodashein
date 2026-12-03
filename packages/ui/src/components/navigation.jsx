import { useEffect, useRef } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../utils/cn.js';
import { inputClass } from './form.jsx';
import { Button } from './Button.jsx';
import { useDebouncedCallback } from '../hooks/useDebouncedCallback.js';

export function PageHeader({ title, description, actions, backTo, backLabel = 'رجوع', className }) {
  return (
    <header className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {backTo && (
          <Link to={backTo} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft transition hover:text-blush-700">
            <ArrowRight className="size-4" aria-hidden />
            {backLabel}
          </Link>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Pagination({ page, pages, onChange, className }) {
  if (!pages || pages <= 1) return null;
  return (
    <nav className={cn('flex items-center justify-between gap-3', className)} aria-label="التنقل بين الصفحات">
      <Button variant="secondary" size="sm" icon={ChevronRight} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        السابق
      </Button>
      <span className="text-sm text-ink-soft">
        صفحة <b className="text-ink">{page}</b> من {pages}
      </span>
      <Button variant="secondary" size="sm" iconEnd={ChevronLeft} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        التالي
      </Button>
    </nav>
  );
}

/**
 * The end of a list that grows while scrolling: the next rows load by themselves a little before the user
 * reaches the bottom, with a button as a fallback (keyboard users, very tall screens, a failed request).
 *   <LoadMore hasMore={list.hasMore} loading={list.isLoadingMore} failed={list.isError} onLoadMore={list.loadMore} />
 */
export function LoadMore({ hasMore, loading = false, failed = false, onLoadMore, endText, className }) {
  const sentinel = useRef(null);
  const loadMore = useRef(onLoadMore);
  useEffect(() => {
    loadMore.current = onLoadMore;
  });

  useEffect(() => {
    const node = sentinel.current;
    // after a failure we wait for the user — retrying by itself could hammer the server
    if (!node || !hasMore || loading || failed || typeof IntersectionObserver === 'undefined') return undefined;
    // re-created after every load: if the end is still visible (short pages), the next rows load right away
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && loadMore.current(), {
      rootMargin: '0px 0px 700px 0px',
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, failed]);

  if (!hasMore) return endText ? <p className={cn('py-4 text-center text-xs text-ink-muted', className)}>{endText}</p> : null;

  return (
    <div ref={sentinel} className={cn('flex flex-col items-center gap-2 py-4', className)}>
      {failed && <p className="text-sm text-rose-700">مقدرناش نحمّل باقي القائمة — اتأكد من النت وجرّب تاني.</p>}
      <Button
        variant="secondary"
        size="sm"
        loading={loading}
        icon={failed ? RotateCcw : ChevronDown}
        onClick={() => onLoadMore()}
      >
        {loading ? 'بنحمّل الباقي…' : failed ? 'حاول تاني' : 'عرض المزيد'}
      </Button>
    </div>
  );
}

/** Horizontally scrollable filter chips with optional counters. */
export function FilterTabs({ items, value, onChange, className }) {
  return (
    <div className={cn('no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1', className)} role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value ?? 'all'}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition',
              active ? 'border-ink bg-ink text-cream-50 shadow-sm' : 'border-line bg-white text-ink-soft hover:border-blush-300 hover:text-ink',
            )}
          >
            {item.label}
            {item.count != null && (
              <span className={cn('min-w-5 rounded-full px-1.5 text-center text-xs tabular-nums', active ? 'bg-white/15' : 'bg-cream-200 text-ink-soft')}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Search box that reports the query after the user stops typing. Reset it with `key`. */
export function SearchInput({ defaultValue = '', onSearch, delay = 400, placeholder = 'بحث…', className }) {
  const search = useDebouncedCallback((value) => onSearch(value.trim()), delay);
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        type="search"
        defaultValue={defaultValue}
        onChange={(event) => search(event.target.value)}
        placeholder={placeholder}
        className={cn(inputClass(false), 'h-11 ps-10')}
        aria-label={placeholder}
      />
    </div>
  );
}
