import { useState } from 'react';
import { ChevronLeft, PackageX, Search } from 'lucide-react';
import { canReportShortage, formatPhone } from '@3allmoda/shared';
import { ErrorAlert, Input, Ltr, Modal, Skeleton, Spinner, StatusBadge, cn, useDebouncedValue } from '@3allmoda/ui';
import { useGetOrdersQuery } from '../../orders/ordersApi';
import { AddShortageDialog } from './AddShortageDialog';

const MIN_SEARCH = 2;

/**
 * «سجّل نقص» from the shortages page: find the order (its code, the customer's name or phone, its GSH), then write
 * what is missing. An order not yet in our warehouse is shown but can't be picked (the server refuses it too).
 */
export function NewShortageDialog({ onClose }) {
  const [text, setText] = useState('');
  const [order, setOrder] = useState(null);
  const q = useDebouncedValue(text.trim(), 350);
  const searching = q.length >= MIN_SEARCH;
  const { data, isFetching, isError, error, refetch } = useGetOrdersQuery({ q, limit: 8 }, { skip: !searching });
  const results = searching ? (data?.items ?? []) : [];

  if (order) return <AddShortageDialog order={order} open onClose={onClose} />;

  return (
    <Modal open onClose={onClose} icon={PackageX} title="تسجيل نقص في طلب" description="دوّر على الطلب الأول — برقمه، أو باسم العميل أو رقم تليفونه، أو رقم الـ GSH.">
      <div className="space-y-3">
        <div className="relative">
          <Input
            icon={Search}
            type="search"
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="رقم الطلب، اسم العميل أو رقمه، أو GSH"
            aria-label="دوّر على الطلب"
            className="h-11"
          />
          {isFetching && <Spinner className="absolute end-3.5 top-1/2 size-4 -translate-y-1/2" />}
        </div>

        {isError ? (
          <ErrorAlert error={error} onRetry={refetch} />
        ) : !searching ? (
          <p className="px-1 text-sm text-ink-muted">اكتب حرفين على الأقل.</p>
        ) : !data && isFetching ? (
          <div className="space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : results.length === 0 ? (
          <p className="px-1 text-sm text-ink-muted">مفيش طلبات بالبحث ده.</p>
        ) : (
          <ul className="space-y-1.5" aria-label="الطلبات">
            {results.map((row) => {
              const allowed = canReportShortage(row.status);
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={!allowed}
                    onClick={() => setOrder(row)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-start transition',
                      allowed ? 'border-line bg-white hover:border-rose-300 hover:bg-rose-50/40' : 'cursor-not-allowed border-line/60 bg-cream-50/70 opacity-75',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Ltr className="font-extrabold tracking-wide text-ink">{row.code}</Ltr>
                        <StatusBadge status={row.status} size="sm" />
                        {row.openShortages > 0 && (
                          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200">نواقص ({row.openShortages})</span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-muted">
                        {row.customer?.name}
                        {row.customer?.phone && (
                          <>
                            {' · '}
                            <Ltr>{formatPhone(row.customer.phone)}</Ltr>
                          </>
                        )}
                        {!allowed && ' · النواقص بتتسجل من أول ما الطلب يوصل المخزن'}
                      </span>
                    </span>
                    {allowed && <ChevronLeft className="size-4 shrink-0 text-ink-muted" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
