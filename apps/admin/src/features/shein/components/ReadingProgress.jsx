import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { formatDuration } from '@3allmoda/shared';
import { cn, serverNow } from '@3allmoda/ui';
import { useGetSheinStatusQuery } from '../sheinApi';

/** How long SHEIN usually takes the first time (measured: a product ~50 seconds, a bag ~150). */
const USUAL = {
  product: { seconds: 60, title: 'بنقرا المنتج من شي إن', usually: 'أول مرة بتاخد حوالي دقيقة، وبعدها بيفتح على طول لمدة 12 ساعة.' },
  bag: { seconds: 150, title: 'بنقرا السلة من شي إن', usually: 'أول مرة بتاخد من دقيقتين لـ 3 دقايق، وبعدها بتفتح على طول لمدة 10 دقايق.' },
  unknown: { seconds: 60, title: 'بنقرا اللينك من شي إن', usually: 'أول مرة بتاخد حوالي دقيقة.' },
};
/** A product with the fast provider (crawlora: measured 3–26 seconds). */
const FAST_PRODUCT = { ...USUAL.product, seconds: 15, usually: 'بتاخد ثواني، وبعدها بيفتح على طول لمدة 12 ساعة.' };

/** Seconds since `startedAt` (the server's clock), counting every second. */
function useSecondsSince(startedAt) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(timer);
  }, []);
  const started = startedAt ? new Date(startedAt).getTime() : NaN;
  return Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
}

/**
 * While SHEIN is read: what, for how long, and how long it usually takes. The bar fills fast and then slows down —
 * it never says "done" before SHEIN answers.
 *   <ReadingProgress kind="bag" startedAt={reading.startedAt} />
 *   <ReadingProgress kind="product" title="بنجيب المقاسات من شي إن" startedAt={…} compact />   (a dialog, a colour)
 * `hint` replaces the line under the bar (what customers read: no saved copies, no server).
 */
export function ReadingProgress({ kind = 'unknown', startedAt, title, hint, compact = false, className }) {
  const fast = useGetSheinStatusQuery().data?.fast;
  const usual = fast && kind === 'product' ? FAST_PRODUCT : (USUAL[kind] ?? USUAL.unknown);
  const seconds = useSecondsSince(startedAt);
  const progress = Math.min(0.95, 1 - Math.exp((-2.2 * seconds) / usual.seconds));
  const late = seconds > usual.seconds * 1.4;
  const label = title ?? usual.title;

  return (
    <div className={cn('space-y-2.5', className)}>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="flex items-center gap-2 text-sm font-bold text-ink">
          <LoaderCircle className="size-4 shrink-0 animate-spin text-blush-600" aria-hidden />
          {label}…
        </p>
        <bdi dir="ltr" className="text-xs font-semibold text-ink-muted tabular-nums">
          {formatDuration(seconds)}
        </bdi>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        className="h-2 overflow-hidden rounded-full bg-cream-100 ring-1 ring-line/60"
      >
        <div className="h-full rounded-full bg-blush-500 transition-[width] duration-1000 ease-linear" style={{ width: `${Math.max(3, progress * 100)}%` }} />
      </div>
      <p className="text-xs leading-relaxed text-ink-muted">
        {late ? 'شي إن مطولة أكتر من العادي — لسه مستنيينها.' : (hint ?? usual.usually)}
        {!compact && ' تقدر تسيب الصفحة وترجع: القراية شغالة على السيرفر.'}
      </p>
    </div>
  );
}
