import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Check, CircleAlert, CircleCheck, ImagePlus, Lightbulb, LoaderCircle, Mic, Trash2, TriangleAlert, UploadCloud, X } from 'lucide-react';
import { ORDER_LIMITS, findOrderLinks, formatDuration } from '@3allmoda/shared';
import { CharCount, ErrorAlert, LiveLevels, cn, useVoiceRecorder } from '@3allmoda/ui';
import { ErrorSupportActions } from '../../support/components/ContactSupport';
import { orderDraftActions } from '../draft/orderDraftSlice';
import { attachVoice, pickImages, retryFailed } from '../draft/orderDraftThunks';
import { needsExplaining, viewerImage } from '../draft/itemState';
import { DraftPhoto, DraftVoice } from './DraftAttachments';

const PLACEHOLDER = 'الصق لينك الباج أو المنتجات هنا…\nوتحت اللينك اكتب اللي عايزه، مثلاً: الفستان الأسود مقاس M والشنطة البني بس';

const toolButton =
  'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-ink-soft transition hover:bg-blush-50 hover:text-blush-700 active:scale-95 disabled:pointer-events-none disabled:opacity-40';

/** «لينك واحد» · «لينكين» · «3 لينكات» · «12 لينك» */
const countLinks = (count) => (count === 1 ? 'لينك واحد' : count === 2 ? 'لينكين' : count <= 10 ? `${count} لينكات` : `${count} لينك`);

/** Only dragged files are ours: a dragged link or text still drops into the box as usual. */
const draggingFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');

const hostOf = (raw) => {
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '');
  } catch {
    return raw.slice(0, 40);
  }
};

/** What we understood from the text: the SHEIN links found, and any other address (never ordered from). */
function DetectedLinks({ details }) {
  const { shein, other } = useMemo(() => findOrderLinks(details), [details]);
  if (!shein.length && !other.length) return null;
  const hosts = [...new Set(other.map(hostOf))].slice(0, 3);
  return (
    <div className="space-y-1 text-[13px] leading-relaxed" aria-live="polite">
      {shein.length > 0 && (
        <p className={cn('flex items-center gap-1.5 font-semibold', shein.length > ORDER_LIMITS.maxLinks ? 'text-rose-600' : 'text-emerald-700')}>
          <CircleCheck className="size-4 shrink-0" aria-hidden /> لقينا {countLinks(shein.length)} من SHEIN
        </p>
      )}
      {other.length > 0 && (
        <p className="flex items-start gap-1.5 text-amber-800">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {other.length === 1 ? 'في لينك مش من SHEIN — مش هنطلب منه: ' : `في ${countLinks(other.length)} مش من SHEIN — مش هنطلب منهم: `}
            <bdi dir="ltr" className="font-semibold">
              {hosts.join('، ')}
            </bdi>
          </span>
        </p>
      )}
    </div>
  );
}

/** While recording: throw it away · timer and live level · «تم» adds it to the order. */
function RecorderBar({ recorder }) {
  const waiting = recorder.status === 'requesting';
  return (
    <div className="flex items-center gap-1.5 bg-rose-50/80 p-1.5" role="group" aria-label="تسجيل فويس">
      <button
        type="button"
        onClick={recorder.cancel}
        className="grid size-10 shrink-0 place-items-center rounded-xl text-rose-600 transition hover:bg-rose-100 active:scale-95"
        aria-label="إلغاء التسجيل"
        title="إلغاء"
      >
        <Trash2 className="size-5" />
      </button>
      <div dir="ltr" className="flex min-w-0 flex-1 items-center gap-2.5 px-1">
        {waiting ? (
          <span dir="rtl" className="flex items-center gap-2 text-sm font-semibold text-rose-700">
            <LoaderCircle className="size-4 animate-spin" aria-hidden /> اسمح للموقع يستخدم المايك…
          </span>
        ) : (
          <>
            <span className="size-2.5 shrink-0 animate-rec-dot rounded-full bg-rose-600" aria-hidden />
            <span className="shrink-0 text-sm font-bold text-rose-700 tabular-nums" aria-live="off">
              {formatDuration(recorder.elapsed)}
              <span className="font-medium text-rose-400"> / {formatDuration(recorder.maxSeconds)}</span>
            </span>
            <LiveLevels levels={recorder.levels} />
          </>
        )}
      </div>
      <button
        type="button"
        onClick={recorder.stop}
        disabled={waiting}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-blush-600 px-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-blush-700 active:scale-95 disabled:opacity-50"
      >
        <Check className="size-4" strokeWidth={2.5} aria-hidden /> تم
      </button>
    </div>
  );
}

/**
 * Step 2 — what the customer wants, in one box: the bag / product links with what they want written right under them,
 * photos (button, paste or drop) and a voice note. Everything lives in the order draft (Redux), and every file uploads
 * the moment it is added.
 *   onViewImages(images, index) — opens the photos full size
 */
export function OrderRequestComposer({ disabled = false, onViewImages, textareaRef }) {
  const dispatch = useDispatch();
  const details = useSelector((state) => state.orderDraft.details);
  const images = useSelector((state) => state.orderDraft.images);
  const voiceItem = useSelector((state) => state.orderDraft.voice);
  const errors = useSelector((state) => state.orderDraft.errors);
  const [notice, setNotice] = useState(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef(null);

  const recorder = useVoiceRecorder({ maxSeconds: ORDER_LIMITS.maxVoiceSeconds }); // 4 minutes with an order
  const { status: recorderStatus, recording, cancel: resetRecorder, error: recorderError, clearError } = recorder;
  const isRecording = recorderStatus === 'recording' || recorderStatus === 'requesting';
  const room = ORDER_LIMITS.maxRequestImages - images.length;

  // a finished recording (stopped, or at the time limit) joins the order, and the recorder is ready again
  useEffect(() => {
    if (recorderStatus !== 'recorded' || !recording) return;
    dispatch(attachVoice(recording));
    resetRecorder();
  }, [dispatch, recorderStatus, recording, resetRecorder]);

  const addImages = (files) => setNotice(dispatch(pickImages(files)));
  const openPicker = () => fileInput.current?.click();

  const dragHandlers = {
    onDragEnter(event) {
      if (!draggingFiles(event) || disabled) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    },
    onDragOver(event) {
      if (!draggingFiles(event) || disabled) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave(event) {
      if (!draggingFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDragging(false);
    },
    onDrop(event) {
      if (!draggingFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (!disabled) addImages(event.dataTransfer.files);
    },
  };
  const shownNotice = notice ?? recorderError;
  // service trouble while uploading a photo or the voice note: the reason, a reference number and support
  const troubled = [...images, voiceItem].find(needsExplaining);
  const problem = errors.details ?? (troubled ? null : errors.files);

  return (
    <div className="space-y-3">
      <input
        ref={fileInput}
        type="file"
        name="images"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(event) => {
          addImages(event.target.files ?? []);
          event.target.value = '';
        }}
      />
      <div
        {...dragHandlers}
        className={cn(
          'relative overflow-hidden rounded-3xl border bg-white shadow-soft transition',
          isRecording
            ? 'border-rose-200 ring-4 ring-rose-50'
            : problem
              ? 'border-rose-300 focus-within:ring-4 focus-within:ring-rose-100'
              : 'border-line focus-within:border-blush-300 focus-within:ring-4 focus-within:ring-blush-100',
        )}
      >
        <label htmlFor="order-details" className="sr-only">
          لينك الباج أو المنتجات، وتحته اللي عايزه
        </label>
        <textarea
          ref={textareaRef}
          id="order-details"
          value={details}
          onChange={(event) => dispatch(orderDraftActions.detailsChanged(event.target.value))}
          onPaste={(event) => {
            const pasted = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith('image/'));
            if (!pasted.length) return;
            event.preventDefault();
            addImages(pasted);
          }}
          rows={5}
          maxLength={ORDER_LIMITS.maxDetailsLength}
          placeholder={PLACEHOLDER}
          disabled={disabled}
          aria-invalid={Boolean(errors.details) || undefined}
          aria-describedby="order-details-help"
          className="field-sizing-content block max-h-[55vh] min-h-32 w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-base leading-relaxed text-ink outline-none placeholder:text-ink-muted/70 disabled:opacity-60 sm:min-h-36"
        />

        {images.length > 0 && (
          <ul className="flex flex-wrap gap-2.5 px-4 pt-1.5 pb-3" aria-label="صور المنتجات">
            {images.map((item, index) => (
              <DraftPhoto key={item.key} item={item} index={index} disabled={disabled} onOpen={(at) => onViewImages?.(images.map(viewerImage), at)} />
            ))}
            {room > 0 && (
              <li className="size-16 shrink-0 sm:size-20">
                <button
                  type="button"
                  onClick={openPicker}
                  disabled={disabled}
                  className="grid size-full place-items-center rounded-2xl border-2 border-dashed border-blush-200 text-blush-600 transition hover:border-blush-300 hover:bg-blush-50/60 active:scale-95"
                  aria-label="ضيف صور تانية"
                  title="ضيف صور"
                >
                  <ImagePlus className="size-6" />
                </button>
              </li>
            )}
          </ul>
        )}

        {voiceItem && (
          <div className="px-3 pb-3">
            <DraftVoice item={voiceItem} disabled={disabled} />
          </div>
        )}

        <div className="border-t border-line/70">
          {isRecording ? (
            <RecorderBar recorder={recorder} />
          ) : (
            <div className="flex items-center gap-1 p-1.5">
              <button type="button" onClick={openPicker} disabled={disabled || room <= 0} className={toolButton} title="ضيف صور للمنتجات">
                <ImagePlus className="size-5" aria-hidden /> صور
                {images.length > 0 && (
                  <span dir="ltr" className="rounded-full bg-cream-100 px-1.5 text-[11px] font-bold text-ink-muted tabular-nums">
                    {images.length}/{ORDER_LIMITS.maxRequestImages}
                  </span>
                )}
              </button>
              <button type="button" onClick={recorder.start} disabled={disabled} className={toolButton} title="سجّل فويس تشرح فيه طلبك">
                <Mic className="size-5" aria-hidden /> {voiceItem ? 'سجّل تاني' : 'فويس'}
              </button>
              {details.length > ORDER_LIMITS.maxDetailsLength * 0.8 && (
                <span className="ms-auto px-2">
                  <CharCount value={details} max={ORDER_LIMITS.maxDetailsLength} />
                </span>
              )}
            </div>
          )}
        </div>

        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-3xl border-2 border-dashed border-blush-400 bg-blush-50/95 text-blush-700">
            <span className="flex flex-col items-center gap-2 text-center font-semibold">
              <UploadCloud className="size-8" aria-hidden /> سيب الصور هنا وهتتضاف للطلب
            </span>
          </div>
        )}
      </div>

      {problem && (
        <p role="alert" className="flex items-start gap-1.5 text-[13px] font-medium text-rose-600">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {problem}
        </p>
      )}

      {troubled && (
        <ErrorAlert
          error={troubled.problem}
          title={troubled.purpose === 'voice' ? 'الفويس مترفعش' : 'في صورة مترفعتش'}
          onRetry={() => dispatch(retryFailed())}
          renderSupport={(details) => <ErrorSupportActions details={details} />}
        />
      )}

      {shownNotice && (
        <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="flex-1">{shownNotice}</p>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              clearError();
            }}
            className="rounded-full p-0.5 transition hover:bg-amber-100"
            aria-label="إخفاء"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <DetectedLinks details={details} />

      <div id="order-details-help" className="flex gap-3 rounded-2xl bg-gold-50 px-4 py-3 text-sm leading-relaxed text-gold-900 ring-1 ring-gold-200/60">
        <Lightbulb className="mt-0.5 size-[18px] shrink-0 text-gold-600" aria-hidden />
        <p>
          من تطبيق SHEIN افتح الباج واضغط <b>مشاركة</b>، انسخ اللينك والصقه هنا. ولو الباج فيها حاجات مش عايزها، اكتب تحت اللينك اللي إنت عايزه بالظبط
          (اللون والمقاس) — أو صوّرها أو سجّل فويس.
        </p>
      </div>
    </div>
  );
}
