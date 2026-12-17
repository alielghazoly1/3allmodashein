import { useState } from 'react';
import { Link } from 'react-router';
import { Boxes, ChevronLeft, PackageCheck, PackageX, Plus } from 'lucide-react';
import { PERMISSIONS as P, PIECES, SHORTAGES, formatCount, formatPhone } from '@3allmoda/shared';
import { Button, Card, Ltr, StatusBadge, cn } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { openFirst, useShortageRights } from '../useShortageRights';
import { ShortageItem } from './ShortagesCard';
import { AddShortageDialog } from './AddShortageDialog';
import { ResolveShortageDialog } from './ResolveShortageDialog';

/**
 * An order on the shortages page: whose it is, where it stands, its GSH — then its shortages, open ones first, each
 * settled, reopened or deleted right here. Never money.
 */
export function ShortageOrderCard({ order }) {
  const { can } = usePermissions();
  const { canAdd, canResolve, canDelete } = useShortageRights(order);
  const [adding, setAdding] = useState(false);
  const [resolving, setResolving] = useState(null);
  const open = order.openShortages;

  return (
    <li>
      <Card className={cn('flex h-full flex-col', open > 0 && 'ring-2 ring-rose-200')}>
        <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
          <span
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-2xl ring-1',
              open ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-emerald-50 text-emerald-600 ring-emerald-100',
            )}
            aria-hidden
          >
            {open ? <PackageX className="size-5" /> : <PackageCheck className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link to={`/orders/${order.id}#order-shortages`} className="text-base font-extrabold text-ink hover:text-blush-700">
                طلب <Ltr className="tracking-wide">{order.code}</Ltr>
              </Link>
              <StatusBadge status={order.status} size="sm" />
            </div>
            <p className="mt-0.5 truncate text-sm text-ink-soft">
              {can(P.CUSTOMERS_READ) && order.customer?.name ? (
                <Link to={`/customers/${order.customer.id}`} className="font-semibold hover:text-blush-700">
                  {order.customer.name}
                </Link>
              ) : (
                <span className="font-semibold">{order.customer?.name ?? 'عميل'}</span>
              )}
              {order.customer?.phone && (
                <>
                  {' · '}
                  <Ltr>{formatPhone(order.customer.phone)}</Ltr>
                </>
              )}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              {order.batch?.number &&
                (can(P.BATCHES_READ) ? (
                  <Link
                    to={`/gsh/${order.batch.id}`}
                    className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2 py-0.5 font-bold text-ink-soft ring-1 ring-line hover:text-blush-700"
                  >
                    <Boxes className="size-3" aria-hidden /> GSH <Ltr>{order.batch.number}</Ltr>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cream-100 px-2 py-0.5 font-bold text-ink-soft ring-1 ring-line">
                    <Boxes className="size-3" aria-hidden /> GSH <Ltr>{order.batch.number}</Ltr>
                  </span>
                ))}
              {order.itemsCount > 0 && <span className="rounded-full bg-cream-100 px-2 py-0.5 font-semibold text-ink-muted ring-1 ring-line">{formatCount(order.itemsCount, PIECES)}</span>}
            </div>
          </div>
          <span
            className={cn(
              'shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold',
              open ? 'bg-rose-600 text-white' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
            )}
          >
            {open ? `${formatCount(open, SHORTAGES)} لسه` : 'اتحلت كلها'}
          </span>
        </div>

        <ul className="flex-1 space-y-2 p-4 sm:px-5">
          {openFirst(order.shortages).map((shortage) => (
            <ShortageItem
              key={shortage.id}
              order={order}
              shortage={shortage}
              canResolve={canResolve}
              canDelete={canDelete(shortage)}
              onResolve={setResolving}
            />
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2 border-t border-line/70 px-4 py-3 sm:px-5">
          {canAdd && (
            <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(true)}>
              نقص تاني في الطلب ده
            </Button>
          )}
          <Link
            to={`/orders/${order.id}`}
            className="ms-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-bold text-ink-soft transition hover:bg-cream-100 hover:text-ink"
          >
            افتح الطلب <ChevronLeft className="size-4" aria-hidden />
          </Link>
        </div>
      </Card>

      {canAdd && <AddShortageDialog order={order} open={adding} onClose={() => setAdding(false)} />}
      {resolving && <ResolveShortageDialog order={order} shortage={resolving} onClose={() => setResolving(null)} />}
    </li>
  );
}
