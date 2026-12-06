import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CircleAlert, CircleCheck, ImagePlus, RefreshCw, RotateCcw, Trash2, UploadCloud } from 'lucide-react';
import { ErrorAlert, ImageDropTarget, ProgressRing, cn } from '@3allmoda/ui';
import { ErrorSupportActions } from '../../support/components/ContactSupport';
import { canRetry, isBusy, needsExplaining, useItemUpload, viewerImage } from '../draft/itemState';
import { pickReceipt, removeItem, retryItem } from '../draft/orderDraftThunks';
import { DraftImage } from './DraftAttachments';

const smallButton =
  'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition active:scale-95 disabled:pointer-events-none disabled:opacity-40';

function ReceiptStatus({ item, upload, explained }) {
  if (upload.state === 'failed') {
    return (
      <p className="flex items-start gap-1 text-xs font-medium text-rose-600">
        <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden /> {explained ? 'مترفعتش — السبب تحت' : (item.error ?? 'الصورة مترفعتش')}
      </p>
    );
  }
  if (upload.state === 'uploaded') {
    return (
      <p className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
        <CircleCheck className="size-3.5" aria-hidden /> اترفعت
      </p>
    );
  }
  const text = upload.state === 'uploading' ? 'بتترفع…' : upload.state === 'saving' ? 'بنحفظها…' : 'بنجهزها…';
  return (
    <div className="space-y-1" role="status" aria-live="polite">
      <p className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-soft">
        <span>{text}</span>
        {upload.state === 'uploading' && (
          <span dir="ltr" className="tabular-nums">
            {upload.percent}%
          </span>
        )}
      </p>
      <span className="relative block h-1 overflow-hidden rounded-full bg-blush-100">
        {upload.state === 'uploading' ? (
          <span className="absolute inset-y-0 start-0 rounded-full bg-blush-600 transition-[width] duration-300 ease-out" style={{ width: `${upload.percent}%` }} />
        ) : (
          <span className="absolute inset-y-0 w-2/5 animate-indeterminate rounded-full bg-blush-600" />
        )}
      </span>
    </div>
  );
}

/**
 * Step 1 — the payment receipt: drop it or tap to pick it; it uploads at once, in the background.
 * Small on phones (a row, not a big box), so the order is understood at a glance.
 *   onView(image) — opens the picked receipt full size
 */
export function ReceiptPicker({ disabled = false, onView }) {
  const dispatch = useDispatch();
  const receipt = useSelector((state) => state.orderDraft.receipt);
  const problem = useSelector((state) => state.orderDraft.errors.receipt);
  const upload = useItemUpload(receipt);
  const [pickError, setPickError] = useState(null);
  const error = pickError ?? problem;
  const explained = needsExplaining(receipt); // service trouble: the reason, a reference number and support, below

  const onFiles = ([file]) => {
    setPickError(null);
    if (file) dispatch(pickReceipt(file));
  };

  return (
    <div className="space-y-2">
      <ImageDropTarget
        onFiles={onFiles}
        onReject={setPickError}
        disabled={disabled}
        noClick={Boolean(receipt)}
        role={receipt ? 'group' : 'button'}
        aria-label={receipt ? 'صورة وصل الدفع' : 'ارفع صورة وصل الدفع'}
        aria-invalid={Boolean(error) || undefined}
        inputProps={{ name: 'receipt' }}
      >
        {({ isDragActive, open }) =>
          receipt ? (
            <div
              className={cn(
                'flex items-center gap-3 rounded-2xl border bg-cream-50 p-2 transition sm:gap-4 sm:p-3',
                isDragActive ? 'border-blush-400 bg-blush-50' : upload.state === 'failed' || error ? 'border-rose-300' : 'border-line',
              )}
            >
              <button
                type="button"
                onClick={() => onView?.(viewerImage(receipt))}
                className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-line sm:size-24"
                aria-label="عرض صورة الوصل"
              >
                {/* object-contain: the whole receipt stays readable, nothing is cropped */}
                <DraftImage item={receipt} fit="contain" />
                {isBusy(upload) && (
                  <span className="absolute inset-0 grid place-items-center bg-ink/40 text-white">
                    <ProgressRing value={upload.state === 'uploading' ? upload.percent : null} size={28} stroke={3} showLabel={false} />
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-ink">{isDragActive ? 'سيب الصورة هنا وهتبدّل الوصل' : 'صورة الوصل'}</p>
                <ReceiptStatus item={receipt} upload={upload} explained={explained} />
              </div>

              <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-center">
                {canRetry(receipt) && !explained ? (
                  <button type="button" onClick={() => dispatch(retryItem(receipt.key))} className={cn(smallButton, 'bg-rose-50 text-rose-700 hover:bg-rose-100')}>
                    <RotateCcw className="size-4" aria-hidden /> حاول تاني
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={open}
                    disabled={disabled}
                    className={cn(smallButton, 'border border-line bg-white text-ink-soft hover:border-blush-300 hover:text-ink')}
                  >
                    <RefreshCw className="size-4" aria-hidden /> <span>تغيير</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPickError(null);
                    dispatch(removeItem(receipt.key));
                  }}
                  disabled={disabled}
                  className={cn(smallButton, 'text-rose-600 hover:bg-rose-50')}
                  aria-label="شيل صورة الوصل"
                  title="شيل الصورة"
                >
                  <Trash2 className="size-4" aria-hidden /> <span className="sm:sr-only">شيل</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'group flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-dashed px-3.5 py-3 transition sm:flex-col sm:gap-3 sm:px-6 sm:py-8 sm:text-center',
                isDragActive ? 'border-blush-400 bg-blush-50' : error ? 'border-rose-300 bg-rose-50/40' : 'border-blush-200 bg-cream-50 hover:border-blush-300 hover:bg-blush-50/40',
                disabled && 'pointer-events-none opacity-60',
              )}
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-blush-600 shadow-soft ring-1 ring-blush-100 transition group-hover:-translate-y-0.5 sm:size-14">
                {isDragActive ? <UploadCloud className="size-6 sm:size-7" /> : <ImagePlus className="size-6 sm:size-7" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">
                  {isDragActive ? (
                    'سيب الصورة هنا'
                  ) : (
                    <>
                      <span className="sm:hidden">اضغط هنا وارفع صورة الوصل</span>
                      <span className="hidden sm:inline">اسحب صورة الوصل هنا أو اضغط للاختيار</span>
                    </>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-ink-muted">صورة أو سكرين شوت للتحويل (JPG أو PNG)</span>
              </span>
            </div>
          )
        }
      </ImageDropTarget>
      {explained ? (
        <ErrorAlert
          error={receipt.problem}
          title="الوصل مترفعش"
          onRetry={canRetry(receipt) ? () => dispatch(retryItem(receipt.key)) : undefined}
          renderSupport={(details) => <ErrorSupportActions details={details} />}
        />
      ) : (
        error && (
          <p role="alert" className="flex items-start gap-1.5 text-[13px] font-medium text-rose-600">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {error}
          </p>
        )
      )}
    </div>
  );
}
