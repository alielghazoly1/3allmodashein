import { Link } from 'react-router';
import { AlarmClock, ChevronLeft } from 'lucide-react';
import { SUPPORT_TOPICS, formatPhone, formatRelative, formatWaited, supportDelay } from '@3allmoda/shared';
import { Avatar, Ltr, Skeleton, SupportStatusBadge, useNow } from '@3allmoda/ui';

/** «متأخرة · بقالها 3 ساعات» — the customer waited too long for the team (SUPPORT_LATE_AFTER_HOURS). */
function LateMark({ ticket }) {
  const now = useNow();
  const delay = supportDelay(ticket, now);
  if (!delay.late) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
      <AlarmClock className="size-3 shrink-0" aria-hidden />
      متأخرة · بقالها {formatWaited(delay.waitingMs)}
    </span>
  );
}

/** Support conversations as clickable rows (inbox, customer page, order page). */
export function TicketsList({ tickets, isLoading, hideCustomer = false, emptyText = 'مفيش محادثات هنا.' }) {
  if (isLoading) {
    return (
      <div className="space-y-2 p-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    );
  }
  if (!tickets?.length) return <p className="px-4 py-10 text-center text-sm text-ink-muted">{emptyText}</p>;

  return (
    <ul className="divide-y divide-line/70">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link to={`/support/${ticket.id}`} className="group flex items-start gap-3 rounded-2xl px-3 py-3.5 transition hover:bg-blush-50/40">
            {!hideCustomer && <Avatar name={ticket.customer?.name} className="size-10" />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {!hideCustomer && <span className="font-bold">{ticket.customer?.name}</span>}
                {!hideCustomer && (
                  <span className="text-xs text-ink-muted">
                    <Ltr>{formatPhone(ticket.customer?.phone)}</Ltr>
                  </span>
                )}
                <span className="rounded-full bg-cream-200 px-2 py-0.5 text-xs font-semibold text-ink-soft">{SUPPORT_TOPICS[ticket.topic]?.label}</span>
                {ticket.order && (
                  <span className="rounded-full bg-gold-50 px-2 py-0.5 text-xs font-semibold text-gold-800 ring-1 ring-gold-200/70">
                    <Ltr>{ticket.order.code}</Ltr>
                  </span>
                )}
                <LateMark ticket={ticket} />
              </div>
              <p className="mt-1 truncate text-sm text-ink-soft">
                <span className="font-semibold text-ink">
                  {ticket.lastAuthor === 'staff' ? `${ticket.lastStaff ?? 'الفريق'}: ` : 'العميل: '}
                </span>
                {ticket.preview}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                <Ltr>{ticket.code}</Ltr> · {formatRelative(ticket.lastMessageAt)}
              </p>
            </div>
            <SupportStatusBadge status={ticket.status} audience="admin" />
            <ChevronLeft className="mt-1 size-4 shrink-0 text-ink-muted transition group-hover:text-blush-600" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
