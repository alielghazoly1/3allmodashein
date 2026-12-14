import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Boxes, House, ListChecks, PackagePlus, PackageX, Truck, UserRound, Warehouse, X } from 'lucide-react';
import { ORDERS, ORDER_STATUS as S, ORDER_STATUS_LIST, PERMISSIONS as P, STATUS_META, formatCount, formatNumber } from '@3allmoda/shared';
import { Button, Card, ErrorAlert, FilterTabs, LoadMore, PageHeader, SearchInput, cn, notifyError, useDocumentTitle, useInfiniteList } from '@3allmoda/ui';
import { useGetOrdersListInfiniteQuery, useGetOrdersSummaryQuery } from '../ordersApi';
import { OrdersTable } from '../components/OrdersTable';
import { BulkStatusDialog } from '../components/BulkStatusDialog';
import { OrderPreviewDialog } from '../components/OrderPreviewDialog';
import { MemberSelect } from '../../team/components/MemberSelect';
import { BatchFormDialog } from '../../batches/components/BatchFormDialog';
import { AddToBatchDialog } from '../../batches/components/BatchDialogs';
import { useAddBatchOrdersMutation, useGetBatchQuery } from '../../batches/batchesApi';
import { canSeeBatchMoney } from '../../batches/money';
import { useUrlState } from '../../../hooks/useUrlState';
import { useSelection } from '../../../hooks/useSelection';
import { usePermissions } from '../../auth/useAuth';

/** The tab that opens first: what needs the team first (new orders waiting for their payment check). */
const DEFAULT_FILTERS = { status: S.PENDING, q: '', by: '', select: '', batch: '', shortage: '' };
const ALL = 'all';
const LIVE = { pollingInterval: 30_000, skipPollingIfUnfocused: true };
const PAGE_SIZE = 25;

/** The step many picked orders can take together, and who can take it (status → { to, permission }). */
const BULK = {
  [S.PAYMENT_VERIFIED]: { to: S.ORDERED, permission: P.BATCHES_MANAGE },
  [S.ORDERED]: { to: S.IN_WAREHOUSE, permission: P.WAREHOUSE_MANAGE },
  [S.SORTED]: { to: S.SHIPPING, permission: P.SHIPPING_MANAGE },
  [S.SHIPPING]: { to: S.DELIVERED, permission: P.SHIPPING_MANAGE },
};
const BULK_BUTTONS = {
  [S.IN_WAREHOUSE]: { label: 'وصلوا المخزن', icon: Warehouse },
  [S.SHIPPING]: { label: 'تم الشحن', icon: Truck },
  [S.DELIVERED]: { label: 'تم التوصيل', icon: House },
};

/** The bar of the picked orders: how many, and what they can do together. */
function SelectionBar({ selection, targetBatch, onAction, adding }) {
  const statuses = [...new Set(selection.rows.map((order) => order.status))];
  const status = statuses.length === 1 ? statuses[0] : null;
  const step = status ? BULK[status] : null;

  let actions;
  if (!selection.count) actions = <span className="text-sm text-cream-50/70">علّم على الطلبات اللي عايزها</span>;
  else if (!step) actions = <span className="text-sm text-amber-200">اختار طلبات في نفس المرحلة عشان تحركهم مع بعض</span>;
  else if (step.to === S.ORDERED) {
    actions = targetBatch ? (
      <Button size="sm" icon={PackagePlus} loading={adding} onClick={() => onAction('add-to-target')}>
        إضافة لـ GSH {targetBatch.number}
      </Button>
    ) : (
      <>
        <Button size="sm" icon={Boxes} onClick={() => onAction('new-gsh')}>
          عمل GSH ({selection.count})
        </Button>
        <Button size="sm" variant="secondary" icon={PackagePlus} onClick={() => onAction('add-gsh')}>
          إضافة لـ GSH موجودة
        </Button>
      </>
    );
  } else {
    const { label, icon } = BULK_BUTTONS[step.to];
    actions = (
      <Button size="sm" icon={icon} onClick={() => onAction(step.to)}>
        {label} ({selection.count})
      </Button>
    );
  }

  return (
    <div className="sticky bottom-4 z-30 mt-4" role="region" aria-label="الطلبات المتحددة">
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-ink px-4 py-3 text-cream-50 shadow-lift">
        <span className="flex items-center gap-2 font-bold">
          <ListChecks className="size-5 text-gold-300" aria-hidden />
          {selection.count ? `${formatCount(selection.count, ORDERS)} متحدد` : 'تحديد طلبات'}
        </span>
        {selection.count > 0 && (
          <button type="button" onClick={selection.clear} className="text-sm font-semibold text-cream-50/70 underline-offset-4 hover:text-white hover:underline">
            إلغاء التحديد
          </button>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    </div>
  );
}

export default function OrdersPage() {
  useDocumentTitle('الطلبات');
  const navigate = useNavigate();
  const { can, permissions } = usePermissions();
  const [filters, setFilters] = useUrlState(DEFAULT_FILTERS);
  const selection = useSelection();
  const [dialog, setDialog] = useState(null); // 'new-gsh' | 'add-gsh' | a status (bulk step)
  const [preview, setPreview] = useState(null); // the order looked at in a window while picking
  const [addOrders, { isLoading: adding }] = useAddBatchOrdersMutation();
  const canFilterByMember = can(P.ADMINS_MANAGE);
  const by = canFilterByMember ? filters.by : '';
  const status = filters.status === ALL ? '' : filters.status;
  const shortagesOnly = filters.shortage === '1';
  const canBulk = Object.values(BULK).some((step) => can(step.permission));
  const picking = canBulk && filters.select === '1';
  const { data: targetBatch } = useGetBatchQuery(filters.batch, { skip: !filters.batch || !can(P.BATCHES_MANAGE) });

  // rows arrive 25 at a time while scrolling (the server never counts or skips the whole collection)
  const orders = useInfiniteList(
    useGetOrdersListInfiniteQuery(
      {
        limit: PAGE_SIZE,
        ...(status && { status }),
        ...(filters.q && { q: filters.q }),
        ...(by && { handledBy: by }),
        ...(shortagesOnly && { shortage: 'open' }),
      },
      LIVE,
    ),
  );
  const { data: summary } = useGetOrdersSummaryQuery(undefined, LIVE);

  const tabs = [
    ...ORDER_STATUS_LIST.map((value) => ({ value, label: STATUS_META[value].label, count: summary?.counts[value] })),
    { value: ALL, label: 'الكل', count: summary?.total },
  ];

  const setTab = (value) => {
    selection.clear();
    setFilters({ status: value });
  };
  const stopPicking = () => {
    selection.clear();
    setFilters({ select: undefined, batch: undefined });
  };
  const canSelect = (order) => {
    const step = BULK[order.status];
    if (!step || !can(step.permission)) return false;
    // bought on SHEIN only once «مسؤول التقسيم» split and priced it (the server refuses the others too)
    return step.to !== S.ORDERED || (!order.batch && order.readyToBuy);
  };
  const done = () => {
    selection.clear();
    setDialog(null);
  };

  const onAction = async (action) => {
    if (action !== 'add-to-target') {
      setDialog(action);
      return;
    }
    try {
      const { batch, moved } = await addOrders({ id: targetBatch.id, orderIds: selection.ids }).unwrap();
      toast.success(`اتضاف ${formatCount(moved, ORDERS)} لـ GSH ${batch.number}`);
      selection.clear();
      navigate(`/gsh/${batch.id}`);
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <>
      <PageHeader
        title="الطلبات"
        description="كل طلبات العملاء، حالة كل طلب ومين من الفريق اشتغل عليه — بتتحدث تلقائياً."
        actions={
          <>
            <SearchInput
              defaultValue={filters.q}
              onSearch={(q) => setFilters({ q })}
              placeholder="رقم الطلب، اسم العميل أو رقمه، أو GSH"
              className="w-full sm:w-80"
            />
            {canBulk &&
              (picking ? (
                <Button variant="secondary" icon={X} onClick={stopPicking}>
                  إنهاء التحديد
                </Button>
              ) : (
                <Button variant="dark" icon={ListChecks} onClick={() => setFilters({ select: '1' })}>
                  تحديد
                </Button>
              ))}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs items={tabs} value={filters.status} onChange={setTab} className="min-w-0" />
        {(shortagesOnly || summary?.shortages > 0) && (
          <button
            type="button"
            onClick={() => {
              selection.clear();
              setFilters({ shortage: shortagesOnly ? undefined : '1' });
            }}
            aria-pressed={shortagesOnly}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3.5 py-2 text-sm font-bold ring-1 transition lg:self-auto',
              shortagesOnly ? 'bg-rose-600 text-white ring-rose-600 hover:bg-rose-700' : 'bg-white text-rose-700 ring-rose-200 hover:bg-rose-50',
            )}
          >
            <PackageX className="size-4" aria-hidden />
            فيها نواقص
            {summary?.shortages > 0 && (
              <span className={cn('rounded-full px-1.5 text-xs tabular-nums', shortagesOnly ? 'bg-white/20' : 'bg-rose-100')}>{formatNumber(summary.shortages)}</span>
            )}
            {shortagesOnly && <X className="size-3.5" aria-hidden />}
          </button>
        )}
        {canFilterByMember && (
          <MemberSelect
            value={by}
            onChange={(member) => setFilters({ by: member })}
            allLabel="اشتغل عليه: كل الفريق"
            prefix="اشتغل عليه: "
            label="فلتر حسب عضو الفريق"
            className="lg:w-64 lg:shrink-0"
          />
        )}
      </div>

      {picking && status === S.PAYMENT_VERIFIED && can(P.BATCHES_MANAGE) && (
        <p className="mb-3 flex items-start gap-2.5 rounded-2xl bg-fuchsia-50 px-4 py-3 text-sm leading-relaxed text-fuchsia-900 ring-1 ring-fuchsia-200/70">
          <Boxes className="mt-0.5 size-[18px] shrink-0 text-fuchsia-600" aria-hidden />
          {targetBatch ? (
            <span>
              بتضيف طلبات لـ GSH <bdi dir="ltr" className="font-mono font-bold">{targetBatch.number}</bdi> — علّم على الطلبات اللي اتطلبت فيها ودوس «إضافة».{' '}
              <Link to={`/gsh/${targetBatch.id}`} className="font-semibold underline">
                رجوع للـ GSH
              </Link>
            </span>
          ) : (
            <span>علّم على الطلبات اللي طلبتها من شين في أوردر واحد، وبعدين دوس «عمل GSH» وحط رقم الأوردر.</span>
          )}
        </p>
      )}

      {by && (
        <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-soft">
          <UserRound className="size-4 text-blush-600" aria-hidden />
          الطلبات اللي العضو ده عمل فيها أي خطوة — خطواته متعلّم عليها في عمود «الفريق».
          <Link to={`/team/${by}`} className="font-semibold text-blush-700 hover:underline">
            شغله بالتفصيل
          </Link>
        </p>
      )}

      {orders.isError && !orders.items ? (
        <ErrorAlert error={orders.error} onRetry={orders.refetch} />
      ) : (
        <Card className={cn('p-2 transition-opacity sm:p-3', orders.isRefreshing && 'opacity-70')}>
          <OrdersTable
            orders={orders.items}
            isLoading={orders.isLoading}
            highlight={by || undefined}
            selection={picking ? { ...selection, canSelect } : null}
            onPreview={picking ? setPreview : undefined}
            emptyText={filters.q || status || by ? 'مفيش طلبات بالفلتر ده.' : 'لسه مفيش طلبات.'}
          />
          <LoadMore
            hasMore={orders.hasMore}
            loading={orders.isLoadingMore}
            failed={orders.isError}
            onLoadMore={orders.loadMore}
            endText={orders.items?.length > PAGE_SIZE ? 'ده آخر طلب في القائمة.' : undefined}
          />
        </Card>
      )}

      {orders.total != null && (
        <p className="mt-3 text-sm text-ink-muted">
          {formatNumber(orders.total)} طلب
          {orders.items && orders.total > orders.items.length && ` · معروض ${formatNumber(orders.items.length)} — كمّل نزول وهيظهر الباقي`}
        </p>
      )}

      {picking && <SelectionBar selection={selection} targetBatch={targetBatch} onAction={onAction} adding={adding} />}

      {dialog === 'new-gsh' && (
        <BatchFormDialog
          orders={selection.rows}
          canSeeMoney={canSeeBatchMoney(permissions)}
          onClose={() => setDialog(null)}
          onDone={(batch) => {
            done();
            navigate(`/gsh/${batch.id}`);
          }}
        />
      )}
      {dialog === 'add-gsh' && (
        <AddToBatchDialog
          orderIds={selection.ids}
          onClose={() => setDialog(null)}
          onDone={(batch) => {
            done();
            navigate(`/gsh/${batch.id}`);
          }}
        />
      )}
      {BULK_BUTTONS[dialog] && <BulkStatusDialog orders={selection.rows} status={dialog} onClose={() => setDialog(null)} onDone={done} />}
      {preview && (
        <OrderPreviewDialog
          orderId={preview.id}
          picked={selection.has(preview.id)}
          onTogglePick={canSelect(preview) ? () => selection.toggle(preview) : null}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}
