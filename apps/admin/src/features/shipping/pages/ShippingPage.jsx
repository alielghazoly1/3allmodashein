import { useState } from 'react';
import { Link } from 'react-router';
import { Banknote, Check, ClipboardCopy, House, ListChecks, MapPin, PackageX, Phone, Truck, UserRound } from 'lucide-react';
import { ORDERS, ORDER_STATUS as S, addressPlace, formatCount, formatMoney, formatPhone, formatRelative, toLocalPhone, whatsappLink } from '@3allmoda/shared';
import {
  Button,
  CopyButton,
  ErrorAlert,
  FilterTabs,
  ImageViewer,
  LoadMore,
  Ltr,
  PageHeader,
  SearchInput,
  Skeleton,
  StatusBadge,
  WhatsAppIcon,
  cn,
  useClipboard,
  useDocumentTitle,
  useInfiniteList,
} from '@3allmoda/ui';
import { useGetOrdersListInfiniteQuery, useGetOrdersSummaryQuery, useGetShippingSummaryQuery } from '../../orders/ordersApi';
import { BulkStatusDialog } from '../../orders/components/BulkStatusDialog';
import { GshChip } from '../../batches/components/BatchBadges';
import { WaybillSlot } from '../components/WaybillSlot';
import { CollectBox } from '../components/CollectBox';
import { ShipmentInfo } from '../components/ShipmentInfo';
import { useUrlState } from '../../../hooks/useUrlState';
import { useSelection } from '../../../hooks/useSelection';
import { shippingText } from '../shippingText';

const DEFAULT_FILTERS = { status: S.SORTED, q: '', place: '' };
const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };
const TABS = [
  { value: S.SORTED, label: 'جاهزة للشحن', next: S.SHIPPING, action: 'تم الشحن', icon: Truck },
  { value: S.SHIPPING, label: 'اتشحنت', next: S.DELIVERED, action: 'تم التوصيل', icon: House },
];

/** A line of the shipping details: a label, the value, a copy button. */
function CopyLine({ icon: Icon, label, value, display, dir }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-ink-muted">{label}</p>
        <p dir={dir} className={cn('text-sm font-semibold whitespace-pre-line text-ink wrap-anywhere', dir === 'ltr' && 'text-start')}>
          {display ?? value}
        </p>
      </div>
      <CopyButton value={value} label={`نسخ ${label}`} />
    </div>
  );
}

/** One order on the desk: who, what is collected, where (all copyable for the courier), and the box that picks it. */
function ShipmentRow({ order, picked, onPick, onView }) {
  const { copy, copied } = useClipboard();
  const { customer, address } = order;

  return (
    <li className={cn('rounded-3xl border bg-white p-4 transition sm:p-5', picked ? 'border-blush-300 ring-4 ring-blush-100' : 'border-line/80')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input
          type="checkbox"
          checked={picked}
          onChange={onPick}
          aria-label={`تحديد طلب ${order.code}`}
          className="size-5 shrink-0 cursor-pointer rounded-md accent-blush-600"
        />
        <Link to={`/orders/${order.id}`} className="font-bold text-ink hover:text-blush-700">
          <Ltr className="tracking-wide">{order.code}</Ltr>
        </Link>
        <StatusBadge status={order.status} size="sm" />
        {order.batch && <GshChip batch={order.batch} />}
        {order.openShortages > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
            <PackageX className="size-3" aria-hidden /> فيه نواقص
          </span>
        )}
        <span className="ms-auto text-xs text-ink-muted">{formatRelative(order.lastStep?.at ?? order.updatedAt)}</span>
      </div>

      <CollectBox collect={order.collect} className="mt-3.5" />

      <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
        <CopyLine icon={UserRound} label="الاسم" value={customer?.name ?? ''} />
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <CopyLine icon={Phone} label="الموبايل" value={toLocalPhone(customer?.phone ?? '')} display={formatPhone(customer?.phone)} dir="ltr" />
          </div>
          {customer?.phone && (
            <a
              href={whatsappLink(customer.phone, `أهلاً ${customer.name.split(' ')[0]} 👋 بخصوص شحن طلبك ${order.code}`)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 grid size-8 shrink-0 place-items-center rounded-lg text-[#1fb757] transition hover:bg-emerald-50"
              aria-label={`كلّم ${customer.name} على واتساب`}
              title="واتساب"
            >
              <WhatsAppIcon className="size-4" />
            </a>
          )}
        </div>
        {address ? (
          <>
            <CopyLine icon={MapPin} label="المحافظة والمركز" value={addressPlace(address)} />
            <CopyLine icon={MapPin} label="العنوان بالتفصيل" value={address.details} />
          </>
        ) : (
          <p className="text-sm text-amber-800 sm:col-span-2">الطلب ده اتبعت قبل ما نطلب العنوان — اتأكد من العميل.</p>
        )}
      </div>

      <ShipmentInfo order={order} canEdit className="mt-3" />

      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <WaybillSlot order={order} canEdit onView={onView} className="min-w-0 flex-1" />
        <Button size="sm" variant="secondary" icon={copied ? Check : ClipboardCopy} onClick={() => copy(shippingText(order))} className="shrink-0">
          {copied ? 'اتنسخ' : 'نسخ الكل'}
        </Button>
      </div>
    </li>
  );
}

/**
 * The shipping desk: the sorted orders waiting for the courier — what each customer still owes, their name, phone and
 * address one tap from the clipboard, a governorate at a time — then handed over (or delivered) many at once. The
 * waybill photo is optional.
 */
export default function ShippingPage() {
  useDocumentTitle('الشحن');
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const tab = TABS.find((item) => item.value === filters.status) ?? TABS[0];
  const selection = useSelection();
  const [confirming, setConfirming] = useState(false);
  const [viewer, setViewer] = useState(null);
  const orders = useInfiniteList(useGetOrdersListInfiniteQuery({ limit: 20, status: tab.value, ...(filters.place && { governorate: filters.place }), ...(filters.q && { q: filters.q }) }, LIVE));
  const { data: summary } = useGetOrdersSummaryQuery(undefined, LIVE);
  const { data: desk } = useGetShippingSummaryQuery(tab.value, LIVE);

  const visible = orders.items ?? [];
  const allPicked = visible.length > 0 && visible.every((order) => selection.has(order.id));
  const picked = visible.filter((order) => selection.has(order.id)); // fresh rows: what changed a moment ago counts
  const places = desk?.governorates ?? [];
  const toCollect = picked.reduce((sum, order) => sum + Math.round((order.collect?.remaining ?? 0) * 100), 0) / 100;

  return (
    <>
      <PageHeader
        title="الشحن"
        description="الطلبات اللي اتفرزت وجاهزة لشركة الشحن: الباقي على كل عميل، وبياناته جاهزة للنسخ، وأكّد شحنهم مع بعض."
        actions={<SearchInput defaultValue={filters.q} onSearch={(q) => setFilters({ q })} placeholder="رقم الطلب، اسم العميل أو رقمه" className="w-full sm:w-72" />}
      />

      <FilterTabs
        items={TABS.map((item) => ({ value: item.value, label: item.label, count: summary?.counts[item.value] }))}
        value={tab.value}
        onChange={(status) => {
          selection.clear();
          setFilters({ status, place: undefined });
        }}
        className="mb-4"
      />

      {desk?.orders > 0 && (
        <section className="mb-4 space-y-3" aria-label="ملخص الشحن">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-line">
            <Banknote className="size-5 text-emerald-600" aria-hidden />
            <span className="text-ink-soft">المطلوب تحصيله من {formatCount(desk.orders, ORDERS)}</span>
            <b className="text-base font-extrabold tabular-nums">{formatMoney(desk.remaining)}</b>
            {desk.unpriced > 0 && <span className="text-xs font-semibold text-amber-800">({formatCount(desk.unpriced, ORDERS)} السعر مش متسجل)</span>}
          </p>
          {places.length > 1 && (
            <FilterTabs
              items={[{ value: '', label: 'كل المحافظات' }, ...places.map(({ name, count }) => ({ value: name, label: name, count }))]}
              value={filters.place}
              onChange={(place) => {
                selection.clear();
                setFilters({ place });
              }}
            />
          )}
        </section>
      )}

      {orders.isError && !orders.items ? (
        <ErrorAlert error={orders.error} onRetry={orders.refetch} />
      ) : orders.isLoading ? (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-64 rounded-3xl" />
          ))}
        </div>
      ) : !visible.length ? (
        <p className="rounded-3xl border border-dashed border-line px-4 py-12 text-center text-sm text-ink-muted">
          {filters.q || filters.place ? 'مفيش طلبات بالبحث ده.' : tab.value === S.SORTED ? 'مفيش طلبات مستنية الشحن دلوقتي 👌' : 'مفيش طلبات مع شركة الشحن دلوقتي.'}
        </p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-ink-soft">
              <input type="checkbox" checked={allPicked} onChange={() => selection.setMany(visible, !allPicked)} className="size-5 rounded-md accent-blush-600" />
              تحديد الكل ({visible.length})
            </label>
          </div>
          <ul className={cn('grid grid-cols-1 gap-3 transition-opacity xl:grid-cols-2', orders.isRefreshing && 'opacity-70')}>
            {visible.map((order) => (
              <ShipmentRow key={order.id} order={order} picked={selection.has(order.id)} onPick={() => selection.toggle(order)} onView={(image) => setViewer(image)} />
            ))}
          </ul>
          <LoadMore hasMore={orders.hasMore} loading={orders.isLoadingMore} failed={orders.isError} onLoadMore={orders.loadMore} />
        </>
      )}

      {selection.count > 0 && (
        <div className="sticky bottom-4 z-30 mt-4" role="region" aria-label="الطلبات المتحددة">
          <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-ink px-4 py-3 text-cream-50 shadow-lift">
            <span className="flex items-center gap-2 font-bold">
              <ListChecks className="size-5 text-gold-300" aria-hidden />
              {formatCount(selection.count, ORDERS)} متحدد
            </span>
            {toCollect > 0 && <span className="text-sm font-semibold text-gold-300 tabular-nums">هيتحصّل {formatMoney(toCollect)}</span>}
            <button type="button" onClick={selection.clear} className="text-sm font-semibold text-cream-50/70 underline-offset-4 hover:text-white hover:underline">
              إلغاء التحديد
            </button>
            <Button size="sm" icon={tab.icon} onClick={() => setConfirming(true)} className="ms-auto">
              {tab.action} ({selection.count})
            </Button>
          </div>
        </div>
      )}

      {confirming && (
        <BulkStatusDialog
          orders={picked}
          status={tab.next}
          onClose={() => setConfirming(false)}
          onDone={() => {
            selection.clear();
            setConfirming(false);
          }}
        />
      )}

      <ImageViewer images={viewer ? [viewer] : []} index={viewer ? 0 : null} onClose={() => setViewer(null)} />
    </>
  );
}
