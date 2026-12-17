import { ArrowRight, ScanLine, SearchX } from 'lucide-react';
import { Button, EmptyState, Ltr } from '@3allmoda/ui';
import { DeskOrder } from './DeskOrder';
import { PhotoTile } from './PhotoTile';

/** What «دوّر على القطعة» found: the photos closest to the piece (closest first), or the orders a code belongs to. */
export function FinderResults({ result, onOpen, onAgain, onClose }) {
  const { kind, preview, code } = result;
  const matches = (kind === 'photo' ? result.items : result.similar) ?? [];
  const entries = matches.map(({ id, order }) => ({ order, photo: order.photos.find((photo) => photo.id === id) })).filter(({ photo }) => photo);
  const orders = result.orders ?? [];
  return (
    <section className="space-y-4" aria-label="نتيجة البحث">
      <div className="flex items-center gap-3">
        {preview && <img src={preview} alt="القطعة اللي صوّرتها" className="size-16 rounded-2xl object-cover ring-2 ring-blush-300" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold">{kind === 'photo' ? 'أقرب الصور للقطعة' : <>كود <Ltr className="break-all">{code}</Ltr></>}</h2>
          {kind === 'photo' && <p className="text-xs text-ink-muted">الأقرب الأول — من اللي لسه ما اتلقاش بس.</p>}
        </div>
        <Button size="sm" variant="ghost" icon={ArrowRight} onClick={onClose}>
          رجوع
        </Button>
      </div>

      {entries.length > 0 && (
        <div className="space-y-2">
          {kind === 'code' && <p className="text-sm font-bold">نفس القطعة عند عميل تاني؟</p>}
          <ul className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-2xl sm:grid-cols-4 lg:grid-cols-6">
            {entries.map(({ photo, order }, index) => (
              <li key={photo.id}>
                <PhotoTile photo={photo} badge={index === 0 && kind === 'photo' ? 'الأقرب' : null} label={`النتيجة ${index + 1} — طلب ${order.code}`} onOpen={() => onOpen(entries, index)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {orders.length > 0 && (
        <ul className="grid items-start gap-4 xl:grid-cols-2">
          {orders.map((order) => (
            <DeskOrder key={order.id} order={order} />
          ))}
        </ul>
      )}
      {!entries.length && !orders.length && (
        <EmptyState
          icon={SearchX}
          title={kind === 'photo' ? 'مفيش صور نقارن بيها لسه' : 'الكود ده مش متسجل على أي طلب'}
          description={kind === 'photo' ? 'الصور لسه بتتجهز، أو كل القطع اتلقت.' : 'صوّر القطعة نفسها — ولما تعلّم إنك لقيتها هنفتكر الكود.'}
        />
      )}
      <Button icon={ScanLine} fullWidth size="lg" onClick={onAgain}>
        {kind === 'code' && !entries.length && !orders.length ? 'صوّر القطعة' : 'قطعة تانية'}
      </Button>
    </section>
  );
}
