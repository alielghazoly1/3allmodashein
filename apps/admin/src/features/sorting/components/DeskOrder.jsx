import { useState } from 'react';
import { Link } from 'react-router';
import { ImageOff, PackageCheck, PackageX } from 'lucide-react';
import { Button, Card, Ltr, OrderRequestView, cn } from '@3allmoda/ui';
import { OrderLinks } from '../../orders/components/OrderLinks';
import { SortDialog } from '../../orders/components/SortDialog';
import { AddShortageDialog } from '../../shortages/components/AddShortageDialog';
import { isComplete } from '../marks';
import { FoundPhotos } from './FoundPhotos';
import { Progress } from './Progress';

/** An order to sort: the photos of its pieces first, what the customer asked for under them, then «تم الفرز». */
export function DeskOrder({ order }) {
  const [dialog, setDialog] = useState(null); // 'sort' | 'shortage'
  const complete = isComplete(order);
  return (
    <li>
      <Card className={cn('space-y-4 p-4 sm:p-5', complete && 'ring-2 ring-emerald-300')}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-lg font-extrabold text-ink">{order.customer?.name ?? 'عميل'}</p>
            <p className="text-xs text-ink-muted">
              <Link to={`/orders/${order.id}`} className="font-bold hover:text-blush-700">
                طلب <Ltr>{order.code}</Ltr>
              </Link>
              {order.batch?.number && (
                <>
                  {' · '}GSH <Ltr>{order.batch.number}</Ltr>
                </>
              )}
            </p>
          </div>
          {order.photos.length > 0 && <Progress found={order.foundCount} total={order.photos.length} className="w-32 shrink-0 pt-1.5" />}
        </div>

        {order.photos.length > 0 ? (
          <FoundPhotos order={order} onComplete={() => setDialog('sort')} />
        ) : (
          <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
            <ImageOff className="size-[18px] shrink-0" aria-hidden /> العميل مبعتش صور — افرزه من اللينك والكلام.
          </p>
        )}

        <div className="space-y-3">
          {!order.photos.length && <OrderLinks links={order.links} />}
          <OrderRequestView request={{ text: order.text, voice: order.voice, images: [] }} />
        </div>

        <div className="flex flex-wrap gap-2 border-t border-line/70 pt-4">
          <Button icon={PackageCheck} variant={complete ? 'success' : 'primary'} className="flex-1" onClick={() => setDialog('sort')}>
            تم الفرز
          </Button>
          <Button icon={PackageX} variant="secondary" onClick={() => setDialog('shortage')}>
            سجّل نقص
          </Button>
        </div>
      </Card>
      {dialog === 'sort' && <SortDialog order={order} open onClose={() => setDialog(null)} />}
      {dialog === 'shortage' && <AddShortageDialog order={order} open onClose={() => setDialog(null)} />}
    </li>
  );
}
