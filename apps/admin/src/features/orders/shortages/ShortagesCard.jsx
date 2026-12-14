import { useState } from 'react';
import { toast } from 'sonner';
import { CircleCheck, ExternalLink, PackageCheck, PackageX, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { PERMISSIONS as P, SHORTAGES, canReportShortage, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Button, Card, cn, notifyError } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { useRemoveShortageMutation, useUpdateShortageMutation } from '../ordersApi';
import { AddShortageDialog } from './AddShortageDialog';
import { ResolveShortageDialog } from './ResolveShortageDialog';
import { productLabel } from './productLabel';

/** The product a shortage is about: its number in «منتجات الطلب» and name — or the link kept if it left the list. */
function ShortageProduct({ order, shortage }) {
  if (!shortage.product) return <span className="text-ink-muted">حاجة مش في القايمة</span>;
  const index = order.products.findIndex((item) => item.id === shortage.product);
  if (index === -1) {
    return shortage.productLink ? (
      <a href={shortage.productLink} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 hover:text-blush-700">
        منتج اتشال من القايمة <ExternalLink className="size-3" aria-hidden />
      </a>
    ) : (
      <span className="text-ink-muted">منتج اتشال من القايمة</span>
    );
  }
  const product = order.products[index];
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-violet-50 px-1 text-[11px] font-bold text-violet-700 tabular-nums">{index + 1}</span>
      {product.link ? (
        <a href={product.link} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 truncate hover:text-blush-700" title={product.link}>
          {productLabel(product)}
        </a>
      ) : (
        <span className="min-w-0 truncate">{productLabel(product)}</span>
      )}
    </span>
  );
}

function ShortageItem({ order, shortage, canResolve, canDelete, onResolve }) {
  const [updateShortage, { isLoading: reopening }] = useUpdateShortageMutation();
  const [removeShortage, { isLoading: removing }] = useRemoveShortageMutation();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const ids = { id: order.id, shortageId: shortage.id };

  const reopen = async () => {
    try {
      await updateShortage({ ...ids, resolved: false }).unwrap();
      toast.success('النقص اتفتح تاني');
    } catch (err) {
      notifyError(err);
    }
  };

  const remove = async () => {
    if (!confirmRemove) return setConfirmRemove(true);
    try {
      await removeShortage(ids).unwrap();
      toast.success('اتمسح النقص');
    } catch (err) {
      notifyError(err);
      setConfirmRemove(false);
    }
  };

  return (
    <li className={cn('rounded-2xl border p-3', shortage.resolved ? 'border-line bg-cream-50/60' : 'border-rose-200 bg-rose-50/50')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-ink-soft">
            <ShortageProduct order={order} shortage={shortage} />
          </div>
          <p className={cn('text-sm leading-relaxed font-bold whitespace-pre-line wrap-anywhere', shortage.resolved ? 'text-ink-soft line-through decoration-ink-muted/40' : 'text-ink')}>
            {shortage.what}
          </p>
        </div>
        <span
          dir="ltr"
          className={cn(
            'shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ring-1',
            shortage.resolved ? 'bg-white text-ink-muted ring-line' : 'bg-white text-rose-700 ring-rose-200',
          )}
          title="عدد القطع الناقصة"
        >
          ×{shortage.qty}
        </span>
      </div>

      <p className="mt-1.5 text-[11px] text-ink-muted" title={formatDateTime(shortage.at)}>
        سجّله {shortage.by ?? 'عضو اتشال'} · {formatRelative(shortage.at)}
      </p>

      {shortage.resolved && (
        <p className="mt-2 flex gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-2 text-xs leading-relaxed text-emerald-900 ring-1 ring-emerald-200/70">
          <PackageCheck className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden />
          <span className="min-w-0 wrap-anywhere">
            <b>{shortage.resolution}</b>
            <span className="block text-emerald-800/70" title={formatDateTime(shortage.resolvedAt)}>
              {shortage.resolvedBy ?? 'عضو اتشال'} · {formatRelative(shortage.resolvedAt)}
            </span>
          </span>
        </p>
      )}

      {(canResolve || canDelete) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {canResolve &&
            (shortage.resolved ? (
              <Button size="sm" variant="ghost" icon={RotateCcw} loading={reopening} onClick={reopen}>
                افتحه تاني
              </Button>
            ) : (
              <Button size="sm" variant="secondary" icon={CircleCheck} onClick={() => onResolve(shortage)}>
                اتحل
              </Button>
            ))}
          {canDelete && (
            <Button
              size="sm"
              variant={confirmRemove ? 'danger' : 'ghost'}
              icon={Trash2}
              loading={removing}
              onClick={remove}
              onBlur={() => setConfirmRemove(false)}
              className="ms-auto"
            >
              {confirmRemove ? 'متأكد؟ امسح' : 'اتسجل غلط'}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * «النواقص» — what is missing from the order (team only). The sorting team writes them when the bag is opened, or
 * later (even once delivered); the sorting team or the payments reviewer settles each one with how. Open ones first.
 * Hidden for members who can't add one while the order has none.
 */
export function ShortagesCard({ order }) {
  const { can } = usePermissions();
  const [adding, setAdding] = useState(false);
  const [resolving, setResolving] = useState(null);
  const canAdd = can(P.WAREHOUSE_MANAGE) && canReportShortage(order.status);
  const canResolve = can(P.WAREHOUSE_MANAGE) || can(P.PAYMENTS_REVIEW);
  const { shortages } = order;
  if (!shortages.length && !canAdd) return null;

  const open = shortages.filter((item) => !item.resolved);
  const sorted = [...open, ...shortages.filter((item) => item.resolved)];

  return (
    <Card id="order-shortages" className={cn('scroll-mt-28', open.length > 0 && 'ring-2 ring-rose-200')}>
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-5">
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-2xl ring-1',
            open.length ? 'bg-rose-50 text-rose-600 ring-rose-100' : 'bg-cream-100 text-ink-muted ring-line',
          )}
          aria-hidden
        >
          <PackageX className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink">
            النواقص
            {open.length > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-extrabold text-white tabular-nums">{open.length}</span>}
          </h2>
          <p className="text-xs text-ink-muted">
            {open.length
              ? `${formatCount(open.length, SHORTAGES)} لسه متحلش · للفريق بس`
              : shortages.length
                ? 'كل النواقص اتحلت'
                : 'لو حاجة ناقصة وانت بتفرز، سجّلها هنا — حتى بعد التسليم.'}
          </p>
        </div>
        {canAdd && (
          <Button size="sm" variant={shortages.length ? 'secondary' : 'danger-soft'} icon={Plus} onClick={() => setAdding(true)}>
            سجّل نقص
          </Button>
        )}
      </div>

      <div className="p-4 sm:px-5">
        {sorted.length > 0 && (
          <ul className="space-y-2">
            {sorted.map((shortage) => (
              <ShortageItem
                key={shortage.id}
                order={order}
                shortage={shortage}
                canResolve={canResolve}
                canDelete={can(P.WAREHOUSE_MANAGE)}
                onResolve={setResolving}
              />
            ))}
          </ul>
        )}
      </div>

      {canAdd && <AddShortageDialog order={order} open={adding} onClose={() => setAdding(false)} />}
      {resolving && <ResolveShortageDialog order={order} shortage={resolving} onClose={() => setResolving(null)} />}
    </Card>
  );
}
