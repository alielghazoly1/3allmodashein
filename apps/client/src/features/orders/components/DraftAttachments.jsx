import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Check, FileImage, RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { formatDuration } from '@3allmoda/shared';
import { AudioPlayer, ProgressRing, RemoteImage, cn } from '@3allmoda/ui';
import { draftFiles } from '../draft/draftFiles';
import { canRetry, isBusy, useItemUpload } from '../draft/itemState';
import { removeItem, retryItem } from '../draft/orderDraftThunks';

/** A picked photo: the file on this device while it is here (instant), otherwise its uploaded copy. */
export function DraftImage({ item, fit = 'cover', className }) {
  const local = draftFiles.previewUrl(item.key);
  const [broken, setBroken] = useState(false); // HEIC: the browser can't show it — its uploaded copy can
  const fitClass = fit === 'contain' ? 'object-contain' : 'object-cover';
  if (local && !broken) {
    return <img src={local} alt="" draggable={false} onError={() => setBroken(true)} className={cn('size-full', fitClass, className)} />;
  }
  if (item.upload?.thumbUrl) return <RemoteImage src={item.upload.thumbUrl} fit={fit} className={cn('size-full', className)} />;
  return (
    <span className={cn('grid size-full place-items-center bg-cream-200 text-ink-muted', className)}>
      <FileImage className="size-6" aria-hidden />
    </span>
  );
}

const UPLOAD_TEXT = { preparing: 'بنجهز الصورة', uploading: 'الصورة بتترفع', saving: 'بنحفظ الصورة' };

/** A product photo in the request box: its upload on top of it, ✕ to take it off, a tap to see it (or to try again). */
export function DraftPhoto({ item, index, onOpen, disabled }) {
  const dispatch = useDispatch();
  const upload = useItemUpload(item);
  const retry = canRetry(item);

  return (
    <li className="relative size-16 shrink-0 sm:size-20">
      <button
        type="button"
        onClick={() => (retry ? dispatch(retryItem(item.key)) : onOpen(index))}
        className={cn(
          'block size-full overflow-hidden rounded-2xl bg-cream-100 ring-1 transition active:scale-95',
          upload.state === 'failed' ? 'ring-2 ring-rose-400' : 'ring-line hover:ring-blush-300',
        )}
        aria-label={retry ? `الصورة ${index + 1} مترفعتش — حاول تاني` : `عرض الصورة ${index + 1}`}
        title={upload.state === 'failed' ? item.error : undefined}
      >
        <DraftImage item={item} />
        {isBusy(upload) && (
          <span className="absolute inset-0 grid place-items-center rounded-2xl bg-ink/45 text-white" role="status">
            <ProgressRing value={upload.state === 'uploading' ? upload.percent : null} size={30} stroke={3} showLabel={false} />
            <span className="sr-only">{UPLOAD_TEXT[upload.state]}</span>
          </span>
        )}
        {upload.state === 'failed' && (
          <span className="absolute inset-0 grid place-items-center rounded-2xl bg-rose-950/55 text-white">
            {retry ? <RotateCcw className="size-5" aria-hidden /> : <TriangleAlert className="size-5" aria-hidden />}
          </span>
        )}
        {upload.state === 'uploaded' && (
          <span className="absolute start-1 bottom-1 grid size-5 animate-pop place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-white" aria-hidden>
            <Check className="size-3" strokeWidth={3} />
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => dispatch(removeItem(item.key))}
        disabled={disabled}
        className="absolute -end-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-white shadow ring-2 ring-white transition hover:bg-rose-600 disabled:opacity-40"
        aria-label={`شيل الصورة ${index + 1}`}
      >
        <X className="size-3.5" strokeWidth={2.5} />
      </button>
    </li>
  );
}

/** Small state next to a file: a ring while it uploads, ✓ once stored, «حاول تاني» when it failed. */
function UploadState({ item, upload }) {
  const dispatch = useDispatch();
  if (isBusy(upload)) {
    return (
      <span className="grid size-9 shrink-0 place-items-center text-blush-600" role="status">
        <ProgressRing value={upload.state === 'uploading' ? upload.percent : null} size={26} stroke={3} showLabel={false} />
        <span className="sr-only">الفويس بيترفع</span>
      </span>
    );
  }
  if (upload.state === 'uploaded') {
    return (
      <span className="grid size-9 shrink-0 place-items-center text-emerald-600" title="اترفع">
        <Check className="size-5" strokeWidth={2.5} aria-label="اترفع" />
      </span>
    );
  }
  if (canRetry(item)) {
    return (
      <button
        type="button"
        onClick={() => dispatch(retryItem(item.key))}
        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
      >
        <RotateCcw className="size-4" aria-hidden /> حاول تاني
      </button>
    );
  }
  return <TriangleAlert className="mx-2 size-5 shrink-0 text-rose-600" aria-label="مترفعش" />;
}

/** The voice note of the order: listen to it, see it upload, take it off. */
export function DraftVoice({ item, disabled }) {
  const dispatch = useDispatch();
  const upload = useItemUpload(item);
  const src = draftFiles.previewUrl(item.key) ?? item.upload?.url ?? null;

  return (
    <div className="space-y-1">
      <div
        className={cn('flex items-center gap-1 rounded-2xl bg-cream-50 py-1 ps-3 pe-1 ring-1', upload.state === 'failed' ? 'ring-rose-300' : 'ring-line')}
        role="group"
        aria-label="الفويس"
      >
        <div className="min-w-0 flex-1">
          {src ? (
            <AudioPlayer src={src} duration={item.duration} waveform={item.waveform} />
          ) : (
            <p className="py-2 text-sm text-ink-muted">فويس {formatDuration(item.duration ?? 0)}</p>
          )}
        </div>
        <UploadState item={item} upload={upload} />
        <button
          type="button"
          onClick={() => dispatch(removeItem(item.key))}
          disabled={disabled}
          className="grid size-9 shrink-0 place-items-center rounded-xl text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
          aria-label="امسح الفويس"
          title="امسح الفويس"
        >
          <Trash2 className="size-[18px]" />
        </button>
      </div>
      {upload.state === 'failed' && item.error && <p className="px-2 text-xs font-medium text-rose-600">{item.error}</p>}
      {item.reachedLimit && upload.state !== 'failed' && (
        <p className="px-2 text-xs text-ink-muted">وصلت لأقصى مدة للفويس ({formatDuration(item.duration ?? 0)}) — اتضاف للطلب، وتقدر تسجّل تاني لو حابب.</p>
      )}
    </div>
  );
}
