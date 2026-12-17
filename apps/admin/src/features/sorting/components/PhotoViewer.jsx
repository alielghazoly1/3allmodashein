import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import Lightbox, { stopNavigationEventsPropagation } from 'yet-another-react-lightbox';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import { Check, ChevronLeft, RotateCcw } from 'lucide-react';
import { Button, Ltr, RemoteImage, cn } from '@3allmoda/ui';
import { useMarkFound } from '../marks';
import { Progress } from './Progress';

const LABELS = { Previous: 'اللي قبلها', Next: 'اللي بعدها', Close: 'إغلاق', 'Zoom in': 'تكبير', 'Zoom out': 'تصغير' };

/** Whose piece it is, what is found of the order, and «لقيتها». */
function Owner({ entry, onMark, busy, onJump }) {
  const { photo, order } = entry;
  return (
    <section
      className="absolute inset-x-0 bottom-0 z-10 bg-linear-to-t from-black via-black/85 to-transparent px-4 pt-12 pb-[max(1rem,env(safe-area-inset-bottom))] text-white"
      aria-label="صاحب القطعة"
      {...stopNavigationEventsPropagation()}
    >
      <div className="mx-auto max-w-2xl space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-white/70">القطعة دي بتاعة</p>
            <p className="truncate text-xl font-extrabold">{order.customer?.name ?? 'عميل'}</p>
            <p className="text-xs text-white/70">
              <Link to={`/orders/${order.id}`} className="inline-flex items-center font-bold text-white underline-offset-4 hover:underline">
                طلب&nbsp;<Ltr>{order.code}</Ltr>
                <ChevronLeft className="size-3.5" aria-hidden />
              </Link>
              {order.batch?.number && (
                <span className="block truncate">
                  GSH <Ltr>{order.batch.number}</Ltr>
                </span>
              )}
            </p>
          </div>
          <Progress found={order.foundCount} total={order.photos.length} className="w-36 shrink-0 [&>span:first-child]:bg-white/25" />
        </div>

        {order.photos.length > 1 && (
          <ul className="no-scrollbar flex gap-1.5 overflow-x-auto" aria-label="باقي قطع الأوردر">
            {order.photos.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onJump(item)}
                  className={cn('relative size-12 overflow-hidden rounded-lg ring-2', item.id === photo.id ? 'ring-white' : 'ring-transparent')}
                  aria-label={item.found ? 'قطعة اتلقت' : 'قطعة لسه'}
                >
                  <RemoteImage src={item.thumbUrl} className="size-full" imgClassName={cn(item.found && 'opacity-50')} />
                  {item.found && <Check className="absolute inset-0 m-auto size-6 text-emerald-400" strokeWidth={4} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        )}

        {order.text && <p className="line-clamp-2 text-sm leading-relaxed whitespace-pre-line wrap-anywhere text-white/80">{order.text}</p>}

        {photo.found ? (
          <div className="flex items-center gap-2">
            <p className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-emerald-500/20 px-4 py-3 text-sm font-bold text-emerald-300">
              <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden /> <span className="truncate">اتلقت{photo.found.by ? ` — ${photo.found.by}` : ''}</span>
            </p>
            <Button variant="secondary" size="lg" icon={RotateCcw} loading={busy} onClick={() => onMark(false)}>
              رجّعها
            </Button>
          </div>
        ) : (
          <Button variant="success" size="lg" icon={Check} fullWidth loading={busy} onClick={() => onMark(true)}>
            لقيتها
          </Button>
        )}
      </div>
    </section>
  );
}

/**
 * The gallery's full-screen view, like the phone's own: swipe between photos, pinch or double-tap to zoom, pull down to
 * close — with whose piece it is and «لقيتها» underneath.
 *   entries — [{ photo, order }] as they were when it opened (a photo marked here stays where it is)
 *   code    — the barcode scanned on the piece, kept with the mark
 */
export function PhotoViewer({ entries, index: start, code, onClose, onComplete }) {
  const [shown] = useState(entries);
  const [extra, setExtra] = useState(null); // a photo of the same order, outside `entries`
  const [index, setIndex] = useState(start);
  const [latest, setLatest] = useState({}); // orders as the server last answered, by id
  const { mark, isMarking } = useMarkFound({ onComplete });

  const list = useMemo(() => (extra ? [...shown, extra] : shown), [shown, extra]);
  const slides = useMemo(() => list.map(({ photo }) => ({ src: photo.url, width: photo.width ?? undefined, height: photo.height ?? undefined, alt: '' })), [list]);

  const base = list[index] ?? list[0];
  const order = latest[base.order.id] ?? base.order;
  const entry = { order, photo: order.photos.find((photo) => photo.id === base.photo.id) ?? base.photo };

  const onMark = async (found) => {
    const saved = await mark(entry, found, code);
    if (saved) setLatest((current) => ({ ...current, [saved.id]: saved }));
  };
  const onJump = (photo) => {
    const at = list.findIndex((item) => item.photo.id === photo.id);
    if (at !== -1) return setIndex(at);
    setExtra({ photo, order });
    setIndex(shown.length);
  };

  return (
    <Lightbox
      open
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom]}
      labels={LABELS}
      carousel={{ finite: true, padding: 0, preload: 2 }}
      controller={{ closeOnPullDown: true }}
      zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
      on={{ view: ({ index: current }) => setIndex(current) }}
      styles={{ slide: { paddingBottom: '11rem' }, container: { backgroundColor: '#000' } }}
      render={{ controls: () => <Owner entry={entry} busy={isMarking} onMark={onMark} onJump={onJump} /> }}
    />
  );
}
