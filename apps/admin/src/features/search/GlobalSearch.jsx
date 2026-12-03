import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { LoaderCircle, Search } from 'lucide-react';
import { SUPPORT_TOPICS, formatPhone, formatRelative } from '@3allmoda/shared';
import { Avatar, Ltr, StatusBadge, SupportStatusBadge, cn, inputClass, useDebouncedValue } from '@3allmoda/ui';
import { useGlobalSearchQuery } from './searchApi';
import { StaffSteps } from '../orders/components/StaffSteps';

function Section({ title, children }) {
  return (
    <div className="py-1">
      <p className="px-3 pt-2 pb-1 text-xs font-bold text-ink-muted">{title}</p>
      {children}
    </div>
  );
}

const itemClass = 'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition hover:bg-blush-50/70 focus-visible:bg-blush-50/70';

/**
 * One search box on every dashboard page — made for "a customer is calling right now".
 * Phone, name, order code (3M-…) or support code (S-…). Press "/" to jump into it.
 */
export function GlobalSearch({ className }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const term = useDebouncedValue(text.trim(), 250);
  const ready = term.length >= 2;
  const { data, isFetching } = useGlobalSearchQuery(term, { skip: !ready });
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!boxRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const close = () => {
    setOpen(false);
    setText('');
  };
  const noResults = data && !data.customers.length && !data.orders.length && !data.tickets.length;

  return (
    <div ref={boxRef} className={cn('relative', className)}>
      <Search className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        ref={inputRef}
        type="search"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
        placeholder="ابحث برقم الموبايل، الاسم، رقم الطلب أو المحادثة…"
        aria-label="بحث شامل"
        className={cn(inputClass(false), 'h-11 ps-10 pe-10')}
      />
      {isFetching && <LoaderCircle className="absolute end-3.5 top-1/2 size-[18px] -translate-y-1/2 animate-spin text-blush-600" aria-hidden />}

      {open && ready && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70dvh] animate-pop overflow-y-auto rounded-3xl border border-line bg-white p-2 shadow-2xl">
          {!data ? (
            <p className="p-4 text-sm text-ink-muted">بندوّر…</p>
          ) : noResults ? (
            <p className="p-4 text-sm text-ink-muted">مفيش نتايج لـ «{term}» — جرّب رقم الموبايل كامل أو رقم الطلب.</p>
          ) : (
            <>
              {data.customers.length > 0 && (
                <Section title="العملاء">
                  {data.customers.map((customer) => (
                    <Link key={customer.id} to={`/customers/${customer.id}`} onClick={close} className={itemClass}>
                      <Avatar name={customer.name} className="size-9" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{customer.name}</span>
                        <span className="block text-xs text-ink-muted">
                          <Ltr>{formatPhone(customer.phone)}</Ltr> · {customer.ordersCount} طلب
                        </span>
                      </span>
                    </Link>
                  ))}
                </Section>
              )}
              {data.orders.length > 0 && (
                <Section title="الطلبات">
                  {data.orders.map((order) => (
                    <Link key={order.id} to={`/orders/${order.id}`} onClick={close} className={itemClass}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">
                          <Ltr className="tracking-wide">{order.code}</Ltr>
                        </span>
                        <span className="block truncate text-xs text-ink-muted">
                          {order.customer?.name} · {formatRelative(order.createdAt)}
                        </span>
                        <StaffSteps steps={order.steps} inline className="mt-1.5" />
                      </span>
                      <StatusBadge status={order.status} size="sm" />
                    </Link>
                  ))}
                </Section>
              )}
              {data.tickets.length > 0 && (
                <Section title="محادثات الدعم">
                  {data.tickets.map((ticket) => (
                    <Link key={ticket.id} to={`/support/${ticket.id}`} onClick={close} className={itemClass}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">
                          {SUPPORT_TOPICS[ticket.topic]?.label} · <Ltr>{ticket.code}</Ltr>
                        </span>
                        <span className="block truncate text-xs text-ink-muted">{ticket.preview}</span>
                      </span>
                      <SupportStatusBadge status={ticket.status} audience="admin" />
                    </Link>
                  ))}
                </Section>
              )}
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-3 pt-2.5 pb-1.5 text-xs font-semibold">
                <Link to={`/orders?q=${encodeURIComponent(term)}`} onClick={close} className="text-blush-700 hover:underline">
                  كل الطلبات بالبحث ده
                </Link>
                <Link to={`/customers?q=${encodeURIComponent(term)}`} onClick={close} className="text-blush-700 hover:underline">
                  كل العملاء بالبحث ده
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
