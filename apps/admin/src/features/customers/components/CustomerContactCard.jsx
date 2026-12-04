import { AlarmClock, MessageCircleWarning } from 'lucide-react';
import { BRAND, ORDERS, formatCount, formatPhone, formatRelative, formatWaited, whatsappLink } from '@3allmoda/shared';
import { Avatar, Button, Card, CopyButton, Ltr, WhatsAppIcon, cn, useNow } from '@3allmoda/ui';
import { LATE_ORDERS, WAITING_MESSAGES, countLateOrders, supportAttention } from '../attention';
import { Country } from '../tracking/Country';

const CHIP_TONES = {
  rose: 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100',
  amber: 'bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100',
};

function AttentionChip({ icon: Icon, tone, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 transition', CHIP_TONES[tone])}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {children}
    </button>
  );
}

/**
 * «محتاج متابعة»: late orders and messages waiting for a reply, right at the top of the customer's page.
 * Each one takes the team to where it is handled. Re-checked on the shared clock: a message turns late by itself.
 */
function AttentionChips({ orders, support, onShowOrders, onShowSupport }) {
  const now = useNow();
  const lateOrders = countLateOrders(orders, now);
  const messages = supportAttention(support, now);
  if (!lateOrders && !messages.waiting) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
      <span className="text-sm font-semibold text-ink-soft">محتاج متابعة:</span>
      {lateOrders > 0 && (
        <AttentionChip icon={AlarmClock} tone="rose" onClick={onShowOrders}>
          {formatCount(lateOrders, LATE_ORDERS)}
        </AttentionChip>
      )}
      {messages.waiting > 0 && (
        <AttentionChip icon={MessageCircleWarning} tone={messages.late ? 'rose' : 'amber'} onClick={onShowSupport}>
          {formatCount(messages.waiting, WAITING_MESSAGES)} · {messages.waiting > 1 ? 'أقدمها بقالها' : 'بقالها'} {formatWaited(messages.longestMs)}
        </AttentionChip>
      )}
    </div>
  );
}

/**
 * The top of a customer's page, kept short so their orders come right after it (on phones too): how to reach them,
 * where they are, and what needs the team.
 *   support — the presence read's `support` (undefined while loading, null without the support permission)
 */
export function CustomerContactCard({ customer, orders, support, onShowOrders, onShowSupport }) {
  const lastOrderAt = orders[0]?.createdAt;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Avatar name={customer.name} className="size-12 text-base" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-lg font-bold text-ink">
            <Ltr>{formatPhone(customer.phone)}</Ltr>
            <CopyButton value={customer.phone} label="نسخ الرقم" />
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
            <Country code={customer.country} unknown="البلد مش معروف" />
            <span aria-hidden>·</span>
            <span>{formatCount(orders.length, ORDERS)}</span>
            {lastOrderAt && (
              <>
                <span aria-hidden>·</span>
                <span>آخر طلب {formatRelative(lastOrderAt)}</span>
              </>
            )}
            {!customer.isActive && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">الحساب موقوف</span>
            )}
          </p>
        </div>
        <Button
          as="a"
          href={whatsappLink(customer.phone, `أهلاً ${customer.name.split(' ')[0]} 👋\nمعاك فريق ${BRAND.name}.`)}
          target="_blank"
          rel="noopener noreferrer"
          variant="whatsapp"
          icon={WhatsAppIcon}
          className="w-full sm:w-auto"
        >
          واتساب
        </Button>
      </div>
      <AttentionChips orders={orders} support={support} onShowOrders={onShowOrders} onShowSupport={onShowSupport} />
    </Card>
  );
}
