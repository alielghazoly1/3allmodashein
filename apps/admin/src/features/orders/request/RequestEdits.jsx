import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, Minus, PencilLine, Plus, Undo2 } from 'lucide-react';
import { PERMISSIONS as P, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Button, RemoteImage, cn, notifyError } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { useRevertOrderEditMutation } from '../ordersApi';

/** A link or words taken out (red, crossed) or put in (green). */
function Change({ added, children }) {
  const Icon = added ? Plus : Minus;
  return (
    <li className={cn('flex items-start gap-2 rounded-xl px-2.5 py-1.5 text-xs leading-relaxed', added ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-label={added ? 'اتضاف' : 'اتشال'} />
      <span className={cn('min-w-0 whitespace-pre-line wrap-anywhere', !added && 'line-through decoration-rose-300')}>{children}</span>
    </li>
  );
}

function ChangedPhotos({ images, added, onViewImages }) {
  if (!images.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={cn('text-xs font-bold', added ? 'text-emerald-800' : 'text-rose-800')}>{added ? 'صور اتضافت' : 'صور اتشالت'}</span>
      {images.map((image, index) => (
        <button
          key={image.id}
          type="button"
          onClick={() => onViewImages(images, index)}
          className={cn('size-12 overflow-hidden rounded-xl ring-2', added ? 'ring-emerald-300' : 'ring-rose-300')}
          aria-label={`${added ? 'صورة اتضافت' : 'صورة اتشالت'} ${index + 1}`}
        >
          <RemoteImage src={image.thumbUrl} className="size-full" imgClassName={cn(!added && 'opacity-50 grayscale')} />
        </button>
      ))}
    </div>
  );
}

function Edit({ order, edit, onViewImages }) {
  const { can } = usePermissions();
  const [revert, { isLoading }] = useRevertOrderEditMutation();
  const [sure, setSure] = useState(false);

  const undo = async () => {
    if (!sure) return setSure(true);
    try {
      await revert({ id: order.id, editId: edit.id }).unwrap();
      toast.success('رجع الطلب زي ما كان قبل التعديل');
    } catch (err) {
      notifyError(err);
      setSure(false);
    }
  };

  return (
    <li className={cn('space-y-2 rounded-2xl border border-line bg-white p-3', edit.reverted && 'opacity-70')}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-ink-soft" title={formatDateTime(edit.at)}>
          <b className="text-ink">{edit.by ?? 'عضو اتمسح'}</b> · {formatRelative(edit.at)}
          {edit.reason && <span className="block font-semibold text-ink wrap-anywhere">السبب: {edit.reason}</span>}
        </p>
        {edit.canRevert && can(P.ORDERS_EDIT) && (
          <Button size="sm" variant={sure ? 'danger' : 'ghost'} icon={Undo2} loading={isLoading} onClick={undo} onBlur={() => setSure(false)}>
            {sure ? 'متأكد؟ رجّعه' : 'رجّع اللي كان'}
          </Button>
        )}
      </div>
      <ul className="space-y-1">
        {edit.links.removed.map((link) => (
          <Change key={`-${link}`}>
            <bdi dir="ltr">{link}</bdi>
          </Change>
        ))}
        {edit.links.added.map((link) => (
          <Change key={`+${link}`} added>
            <bdi dir="ltr">{link}</bdi>
          </Change>
        ))}
        {edit.text?.from && <Change>{edit.text.from}</Change>}
        {edit.text?.to && <Change added>{edit.text.to}</Change>}
      </ul>
      <ChangedPhotos images={edit.images.removed} onViewImages={onViewImages} />
      <ChangedPhotos images={edit.images.added} added onViewImages={onViewImages} />
      {edit.reverted && (
        <p className="text-xs font-bold text-ink-muted" title={formatDateTime(edit.reverted.at)}>
          اترجع عنه — {edit.reverted.by ?? 'عضو اتمسح'} · {formatRelative(edit.reverted.at)}
        </p>
      )}
    </li>
  );
}

/** «اتعدّل من الفريق» — only what was changed, by whom and why; the latest edit, the older ones on demand. */
export function RequestEdits({ order, onViewImages }) {
  const [all, setAll] = useState(false);
  const { edits } = order;
  if (!edits.length) return null;
  const shown = all ? edits : edits.slice(0, 1);
  return (
    <section className="space-y-2 rounded-3xl bg-amber-50/70 p-3 ring-1 ring-amber-200" aria-label="تعديلات الفريق">
      <h3 className="flex items-center gap-1.5 px-1 text-sm font-extrabold text-amber-900">
        <PencilLine className="size-4" aria-hidden /> اتعدّل من الفريق
      </h3>
      <ul className="space-y-2">
        {shown.map((edit) => (
          <Edit key={edit.id} order={order} edit={edit} onViewImages={onViewImages} />
        ))}
      </ul>
      {edits.length > 1 && (
        <button type="button" onClick={() => setAll((open) => !open)} aria-expanded={all} className="flex items-center gap-1 px-1 text-xs font-bold text-amber-900 hover:underline">
          <ChevronDown className={cn('size-4 transition', all && 'rotate-180')} aria-hidden /> {all ? 'آخر تعديل بس' : `التعديلات اللي قبله (${edits.length - 1})`}
        </button>
      )}
    </section>
  );
}
