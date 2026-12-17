import { Fragment } from 'react';
import { Link } from 'react-router';
import { History } from 'lucide-react';
import { ACTIVITY, ACTIVITY_META, BATCH_FIELD_LABELS, ORDERS, PHOTOS, PIECES, PRODUCTS, ROLE_META, SETTINGS_LABELS, cairoDayKey, formatCount, formatDateTime, formatDayLabel, formatMoney, formatRate, formatRelative, formatSar, formatTime } from '@3allmoda/shared';
import { Avatar, Ltr, Skeleton, TONES, cn } from '@3allmoda/ui';
import { ACTIVITY_ICONS } from '../activityIcons';

const A = ACTIVITY;


/** label and money format of each amount a log entry can carry (only sent to people who see money). */
const AMOUNT_LABELS = {
  receivedAmount: ['المبلغ الواصل', formatMoney],
  orderPriceSar: ['سعر الأوردر', formatSar],
  sarRate: ['سعر الريال', formatRate],
  itemsCount: ['عدد المنتجات', (count) => (count == null ? '—' : formatCount(count, PRODUCTS))],
  orderCost: ['تكلفة الطلب', formatMoney],
};
const MEMBER_FIELDS = { name: 'الاسم', roles: 'الصلاحيات', password: 'كلمة المرور' };

/** The facts worth showing under an action (amounts only arrive for people allowed to see money). */
function describe({ action, details }) {
  if (!details) return [];
  const lines = [];

  for (const [key, [label, format]] of Object.entries(AMOUNT_LABELS)) {
    const value = details[key];
    if (typeof value === 'number') lines.push(`${label}: ${format(value)}`);
    else if (value && typeof value === 'object') lines.push(`${label}: من ${format(value.from)} إلى ${format(value.to)}`);
  }
  if (details.reason) lines.push(`السبب: ${details.reason}`);
  if (details.note) lines.push(`ملاحظة: ${details.note}`);

  if (action === A.LINK_SPLIT) {
    lines.push(`اللينك رقم ${details.link} ← ${formatCount(details.products, PRODUCTS)} (${formatCount(details.pieces, PIECES)})${details.edited ? ' — تعديل للتقسيم' : ''}`);
  }
  if (action === A.LINK_UNSPLIT) lines.push(`اللينك رقم ${details.link} رجع زي ما العميل بعته`);
  if (action === A.ORDER_SORTED) lines.push(details.photos ? `رفع ${formatCount(details.photos, PHOTOS)} للعميل` : 'من غير صور');
  if (action === A.ORDER_SORTED && details.outOf) lines.push(`اتعلّم على ${details.found} من ${details.outOf} قطع`);
  if (action === A.SPLIT_CONFIRMED && details.products) lines.push(`${formatCount(details.products, PRODUCTS)} (${formatCount(details.pieces, PIECES)}) جاهزة تتطلب`);
  if (action === A.PRODUCTS_UPDATED) {
    lines.push(
      details.products
        ? `${formatCount(details.products, PRODUCTS)} (${formatCount(details.pieces, PIECES)})${details.photos ? ` · ${formatCount(details.photos, PHOTOS)}` : ''}`
        : 'اتمسحت كل المنتجات',
    );
  }
  if (action === A.ORDER_EDITED) {
    const changed = [
      (details.linksAdded > 0 || details.linksRemoved > 0) && 'اللينكات',
      details.text && 'الكلام',
      details.photosAdded > 0 && `ضاف ${formatCount(details.photosAdded, PHOTOS)}`,
      details.photosRemoved > 0 && `شال ${formatCount(details.photosRemoved, PHOTOS)}`,
    ].filter(Boolean);
    if (changed.length) lines.push(changed.join(' · '));
  }
  if (action === A.ORDER_UNBATCHED && details.gsh) lines.push(`رجع لـ «في انتظار الطلب من شي إن» — كان في GSH ${details.gsh}`);
  if (action === A.WAYBILL_ADDED && details.replaced) lines.push('بوليصة جديدة بدل القديمة');
  if ([A.BATCH_CREATED, A.BATCH_ORDERS_ADDED].includes(action) && details.orders) lines.push(`${formatCount(details.orders, ORDERS)} ${details.orders === 1 ? 'اتنقل' : 'اتنقلوا'} لـ «اتطلب من شي إن»`);
  if (action === A.BATCH_TRACKING && details.tracking) {
    if (details.removed) lines.push(`اتشال رقم التراك: ${details.tracking}`);
    else if (details.edited) lines.push(details.was ? `التراك: ${details.was} ← ${details.tracking}` : `التراك: ${details.tracking} — تعديل الملاحظة`);
    else lines.push(`التراك: ${details.tracking}`);
  }
  // a GSH's riyals: only sent to the people who see them
  if (action === A.BATCH_CREATED && typeof details.sar === 'number') lines.push(`المبلغ المدفوع بالريال: ${formatSar(details.sar)}`);
  if (action === A.BATCH_UPDATED && typeof details.sar === 'number') {
    lines.push(`المبلغ المدفوع بالريال: ${details.sarBefore != null ? `من ${formatSar(details.sarBefore)} إلى ` : ''}${formatSar(details.sar)}`);
  }
  if (action === A.GIFT_CARD_REVEALED && details.cards) lines.push(details.cards === 1 ? 'شاف رقم بطاقة الهدية' : `شاف أرقام ${details.cards} بطايق هدية`);
  if (action === A.BATCH_ARRIVED) lines.push(`${formatCount(details.orders, ORDERS)} ${details.orders === 1 ? 'اتنقل' : 'اتنقلوا'} لـ «وصل المخزن»`);
  if (action === A.SHIPMENT_UPDATED) lines.push(details.reference ? `رقم الشحنة: ${details.reference}` : 'ملاحظة الشحن');
  if (action === A.SHORTAGE_ADDED) lines.push(`${details.what}${details.qty > 1 ? ` (×${details.qty})` : ''}`);
  if ([A.SHORTAGE_RESOLVED, A.SHORTAGE_REOPENED, A.SHORTAGE_REMOVED].includes(action) && details.what) lines.push(details.what);
  if (action === A.SHORTAGE_RESOLVED && details.resolution) lines.push(`اتحل: ${details.resolution}`);
  if (action === A.PHOTO_LINKED) lines.push(details.linked ? `صورة العميل بقت ${details.product ? `المنتج رقم ${details.product}` : 'منتج'} في التقسيم` : 'اتشال اللينك من صورة العميل');
  if (action === A.BATCH_DELETED) lines.push(`GSH ${details.gsh} — ${formatCount(details.orders, ORDERS)} ${details.orders === 1 ? 'رجع' : 'رجعوا'} لـ «في انتظار الطلب من شي إن»`);
  if (action === A.TICKET_REPLIED) {
    if (details.voice) lines.push('رد برسالة صوتية 🎤');
    if (details.photos) lines.push(`بعت ${formatCount(details.photos, PHOTOS)}`);
  }

  if (details.changed?.length) {
    const names = action === A.SETTINGS_UPDATED ? SETTINGS_LABELS : action === A.BATCH_UPDATED ? BATCH_FIELD_LABELS : MEMBER_FIELDS;
    lines.push(`اللي اتغير: ${details.changed.map((key) => names[key] ?? key).join('، ')}`);
    if (Array.isArray(details.plans)) lines.push(details.plans.length ? `الخطط دلوقتي: ${details.plans.join('، ')}` : 'مبقاش فيه خطط');
  }
  if (details.roles?.length) lines.push(`الأدوار: ${details.roles.map((role) => ROLE_META[role]?.label ?? role).join('، ')}`);
  return lines;
}

const linkClass = 'font-semibold text-blush-700 hover:underline';

/** "on what": the order, the customer, the conversation or the team member. */
function Targets({ entry, hide }) {
  const parts = [];
  if (entry.order && !hide.includes('order')) {
    parts.push(
      <span key="order">
        طلب{' '}
        <Link to={`/orders/${entry.order.id}`} className={linkClass}>
          <Ltr>{entry.order.code}</Ltr>
        </Link>
      </span>,
    );
  }
  if (entry.ticket) {
    parts.push(
      <span key="ticket">
        محادثة{' '}
        <Link to={`/support/${entry.ticket.id}`} className={linkClass}>
          <Ltr>{entry.ticket.code}</Ltr>
        </Link>
      </span>,
    );
  }
  if (entry.customer?.name && !hide.includes('customer')) {
    parts.push(
      <span key="customer">
        العميل{' '}
        <Link to={`/customers/${entry.customer.id}`} className={linkClass}>
          {entry.customer.name}
        </Link>
      </span>,
    );
  }
  if (entry.member?.name) parts.push(<span key="member" className="font-semibold text-ink">{entry.member.name}</span>);
  if (!hide.includes('batch') && (entry.batch || entry.details?.gsh) && entry.action !== A.BATCH_DELETED) {
    parts.push(
      <span key="batch">
        GSH{' '}
        {entry.batch ? (
          <Link to={`/gsh/${entry.batch.id}`} className={linkClass}>
            <bdi dir="ltr" className="font-mono">
              {entry.batch.number}
            </bdi>
          </Link>
        ) : (
          <bdi dir="ltr" className="font-mono font-semibold">
            {entry.details.gsh}
          </bdi>
        )}
      </span>,
    );
  }
  if (!parts.length) return null;

  return (
    <span className="text-ink-soft">
      {' — '}
      {parts.map((part, index) => (
        <Fragment key={part.key}>
          {index > 0 && ' · '}
          {part}
        </Fragment>
      ))}
    </span>
  );
}

function ActivityRow({ entry, hide }) {
  const meta = ACTIVITY_META[entry.action] ?? { label: entry.action, tone: 'gray' };
  const Icon = ACTIVITY_ICONS[entry.action] ?? History;
  const tone = TONES[meta.tone] ?? TONES.gray;
  const lines = describe(entry);

  return (
    <li className="flex gap-3">
      <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', tone.tile)} aria-hidden>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-relaxed wrap-anywhere">
          <span className="font-bold text-ink">{meta.label}</span>
          <Targets entry={entry} hide={hide} />
        </p>
        {lines.length > 0 && (
          <ul className="mt-0.5 space-y-0.5 text-[13px] text-ink-soft">
            {lines.map((line) => (
              <li key={line} className="whitespace-pre-line wrap-anywhere">
                {line}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
          {!hide.includes('actor') && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-cream-100 py-0.5 ps-0.5 pe-2.5 font-semibold text-ink-soft ring-1 ring-line">
              <Avatar name={entry.actor?.name} className="size-5 text-[9px] ring-0" />
              <span className="truncate">بواسطة {entry.actor?.name ?? 'عضو اتمسح'}</span>
            </span>
          )}
          <time dateTime={entry.at} title={formatDateTime(entry.at)}>
            {formatRelative(entry.at)} · {formatTime(entry.at)}
          </time>
        </p>
      </div>
    </li>
  );
}

/** Placeholder rows while the log loads. */
export function ActivitySkeleton({ rows = 5 }) {
  return (
    <div className="space-y-5" aria-label="جاري التحميل">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-3">
          <Skeleton className="size-10 rounded-2xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Who did what, and when — one row per action, with the name of the person who did it.
 *   hide      — details not worth repeating: ['order'] on an order page, ['actor'] on a team member's page
 *   groupByDay — day headers ("النهارده", "امبارح", …)
 */
export function ActivityList({ items = [], hide = [], groupByDay = false, emptyText = 'لسه مفيش عمليات مسجلة.' }) {
  if (!items.length) return <p className="py-8 text-center text-sm text-ink-muted">{emptyText}</p>;

  return (
    <ol className="space-y-4">
      {items.map((entry, index) => {
        const newDay = groupByDay && (index === 0 || cairoDayKey(entry.at) !== cairoDayKey(items[index - 1].at));
        return (
          <Fragment key={entry.id}>
            {newDay && (
              <li className="flex items-center gap-3 pt-2 first:pt-0" aria-hidden>
                <span className="text-xs font-bold text-ink-muted">{formatDayLabel(entry.at)}</span>
                <span className="h-px flex-1 bg-line" />
              </li>
            )}
            <ActivityRow entry={entry} hide={hide} />
          </Fragment>
        );
      })}
    </ol>
  );
}
