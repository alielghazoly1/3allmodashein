import { Link } from 'react-router';
import { ORDER_FLOW, ORDER_STATUS, statusLabel } from '@3allmoda/shared';
import { cn, statusTone } from '@3allmoda/ui';
import { CHART } from '../../../config';

const ROWS = [...ORDER_FLOW, ORDER_STATUS.REJECTED];
const label = (status) => statusLabel(status, { team: true });

/**
 * Orders per stage — bars in the stages' natural order, one hue, thin, square at the
 * baseline and rounded at the data end. The count sits in an aligned column.
 */
export function StatusBreakdown({ counts = {} }) {
  const max = Math.max(1, ...ROWS.map((status) => counts[status] ?? 0));

  return (
    <ul className="space-y-1">
      {ROWS.map((status) => {
        const count = counts[status] ?? 0;
        return (
          <li key={status}>
            <Link
              to={`/orders?status=${status}`}
              className="group grid grid-cols-[minmax(7.5rem,9rem)_minmax(0,1fr)_2.5rem] items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-cream-100"
              aria-label={`${label(status)}: ${count}`}
            >
              <span className="flex min-w-0 items-center gap-2 text-sm text-ink-soft">
                <span className={cn('size-2 shrink-0 rounded-full', statusTone(status).dot)} aria-hidden />
                <span className="truncate">{label(status)}</span>
              </span>
              <span className="h-2.5 overflow-hidden rounded-e-[4px]" style={{ backgroundColor: CHART.track }}>
                <span
                  className="block h-full rounded-e-[4px] transition-[width,background-color] duration-500 group-hover:brightness-90"
                  style={{ width: `${(count / max) * 100}%`, backgroundColor: CHART.series }}
                />
              </span>
              <span className="text-end text-sm font-semibold text-ink tabular-nums">{count}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
