import { Fragment, useEffect, useRef, useState } from 'react';
import { ImagePlus, LoaderCircle, Mic, Send, Sparkles, Square, Trash2, TriangleAlert, X } from 'lucide-react';
import { SUPPORT_LIMITS, SUPPORT_STATUS, UPLOAD_LIMITS, cairoDayKey, formatDayLabel, formatDuration, formatTime } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { prepareImages } from '../utils/image.js';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder.js';
import { TONES } from './status.jsx';
import { Button } from './Button.jsx';
import { AudioPlayer } from './AudioPlayer.jsx';
import { ImageViewer } from './ImageViewer.jsx';
import { FilePreviewImage } from './ImageDropzone.jsx';
import { RemoteImage, UploadOverlay, UploadProgressBar } from './media.jsx';

export function SupportStatusBadge({ status, audience = 'customer', className }) {
  const meta = SUPPORT_STATUS[status];
  const tone = TONES[meta?.tone] ?? TONES.gray;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', tone.soft, className)}>
      <span className={cn('size-1.5 rounded-full', tone.dot)} aria-hidden />
      {audience === 'admin' ? meta?.adminLabel : meta?.label}
    </span>
  );
}

/* ───────────────────────── conversation ───────────────────────── */

/** Keeps a single photo's real shape (within reason) so nothing jumps while it loads. */
const imageRatio = (image) => {
  const ratio = image.width && image.height ? image.width / image.height : 4 / 3;
  return String(Math.min(16 / 9, Math.max(3 / 4, ratio)));
};

function MessageImages({ images, onOpen }) {
  const single = images.length === 1;
  return (
    <div className={cn('mb-1.5 grid gap-1 overflow-hidden rounded-2xl', single ? 'grid-cols-1' : 'grid-cols-2')}>
      {images.map((image, index) => (
        <button
          key={image.url ?? index}
          type="button"
          onClick={() => onOpen(index)}
          aria-label={`عرض الصورة ${index + 1}`}
          className={cn('group block overflow-hidden', images.length === 3 && index === 0 && 'col-span-2')}
        >
          <RemoteImage
            src={image.thumbUrl ?? image.url}
            className={cn('w-full', !single && (images.length === 3 && index === 0 ? 'aspect-[2/1]' : 'aspect-square'))}
            style={single ? { aspectRatio: imageRatio(image) } : undefined}
            imgClassName="transition duration-300 group-hover:scale-[1.03]"
          />
        </button>
      ))}
    </div>
  );
}

function DaySeparator({ at }) {
  return (
    <li className="flex justify-center py-1" aria-hidden>
      <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-ink-muted shadow-sm ring-1 ring-line">{formatDayLabel(at)}</span>
    </li>
  );
}

/** The automatic acknowledgment — shown as a note from the brand, not as a person. */
function SystemMessage({ message, viewer, actions }) {
  return (
    <li className="flex justify-center">
      <div className="w-full max-w-md rounded-3xl border border-gold-200/80 bg-gold-50/80 px-4 py-3 text-center text-sm leading-relaxed text-ink-soft shadow-sm">
        <p className="mb-1.5 flex items-center justify-center gap-1.5 text-xs font-bold text-gold-800">
          <Sparkles className="size-3.5" aria-hidden />
          {viewer === 'staff' ? 'رد تلقائي اتبعت للعميل' : 'رد تلقائي'}
        </p>
        <p className="whitespace-pre-line wrap-anywhere">{message.body}</p>
        {actions && <div className="mt-3 flex flex-wrap justify-center gap-2">{actions}</div>}
        <time className="mt-1.5 block text-[11px] text-ink-muted">{formatTime(message.at)}</time>
      </div>
    </li>
  );
}

/**
 * A support conversation as chat bubbles — text, photos (tap to enlarge) and voice notes.
 *   viewer             — 'customer' | 'staff': whose messages appear as "mine"
 *   renderSystemActions — buttons under the automatic reply (e.g. WhatsApp)
 */
export function MessageThread({ messages = [], viewer, customerLabel = 'العميل', renderSystemActions }) {
  const endRef = useRef(null);
  const [gallery, setGallery] = useState({ images: [], index: null });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const authorLabel = (message) => {
    if (message.author === 'customer') return customerLabel;
    if (!message.staffName) return 'فريق الدعم';
    return viewer === 'customer' ? `${message.staffName} من فريق الدعم` : message.staffName;
  };

  return (
    <>
      <ol className="space-y-3">
        {messages.map((message, index) => {
          const newDay = index === 0 || cairoDayKey(message.at) !== cairoDayKey(messages[index - 1].at);
          const separator = newDay ? <DaySeparator at={message.at} /> : null;

          if (message.author === 'system') {
            return (
              <Fragment key={message.id}>
                {separator}
                <SystemMessage message={message} viewer={viewer} actions={renderSystemActions?.(message)} />
              </Fragment>
            );
          }

          const mine = message.author === viewer;
          const attachments = message.attachments ?? [];
          const images = attachments.filter((item) => item.kind === 'image');
          const audio = attachments.find((item) => item.kind === 'audio');
          const hasMedia = images.length > 0 || Boolean(audio);

          return (
            <Fragment key={message.id}>
              {separator}
              {/* Like WhatsApp in Arabic: my messages on the left, the other side on the right. */}
              <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'max-w-[85%] rounded-3xl px-3.5 py-2.5 text-[15px] leading-relaxed shadow-sm sm:max-w-[75%]',
                    hasMedia && 'w-72 sm:w-80',
                    mine ? 'rounded-se-md bg-blush-600 text-white' : 'rounded-ss-md bg-white text-ink ring-1 ring-line',
                  )}
                >
                  <p className={cn('mb-1 px-0.5 text-xs font-bold', mine ? 'text-white/85' : 'text-blush-700')}>{mine ? 'إنت' : authorLabel(message)}</p>
                  {images.length > 0 && <MessageImages images={images} onOpen={(at) => setGallery({ images, index: at })} />}
                  {audio && <AudioPlayer src={audio.url} duration={audio.duration} waveform={audio.waveform} tone={mine ? 'dark' : 'light'} className="py-1" />}
                  {message.body && <p className="px-0.5 whitespace-pre-line wrap-anywhere">{message.body}</p>}
                  <time className={cn('mt-1 block px-0.5 text-[11px]', mine ? 'text-white/75' : 'text-ink-muted')} title={formatDayLabel(message.at)}>
                    {formatTime(message.at)}
                  </time>
                </div>
              </li>
            </Fragment>
          );
        })}
        <li ref={endRef} aria-hidden />
      </ol>

      <ImageViewer
        images={gallery.images}
        index={gallery.index}
        onIndexChange={(index) => setGallery((current) => ({ ...current, index }))}
        onClose={() => setGallery({ images: [], index: null })}
      />
    </>
  );
}

/* ───────────────────────── message box ───────────────────────── */

/** The microphone's level while recording (the latest 40 samples). */
export function LiveLevels({ levels }) {
  const bars = Array.from({ length: 40 }, (_, i) => levels[levels.length - 40 + i] ?? 0);
  return (
    <div className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden" aria-hidden>
      {bars.map((level, index) => (
        <span key={index} className="w-[3px] shrink-0 rounded-full bg-rose-400 transition-[height] duration-100" style={{ height: `${Math.max(10, level)}%` }} />
      ))}
    </div>
  );
}

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-2xl transition active:scale-95 disabled:pointer-events-none disabled:opacity-40';

/** While recording: cancel · timer + live level · stop to listen · send. */
function RecordingBar({ voice, onSend, sending }) {
  const waiting = voice.status === 'requesting';
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="تسجيل رسالة صوتية">
      <button type="button" onClick={voice.cancel} className={cn(iconButton, 'text-rose-600 hover:bg-rose-50')} aria-label="إلغاء التسجيل" title="إلغاء">
        <Trash2 className="size-5" />
      </button>
      <div dir="ltr" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl bg-rose-50/80 px-3 py-2">
        {waiting ? (
          <span dir="rtl" className="flex items-center gap-2 text-sm font-semibold text-rose-700">
            <LoaderCircle className="size-4 animate-spin" /> اسمح للموقع يستخدم المايك…
          </span>
        ) : (
          <>
            <span className="size-2.5 shrink-0 animate-rec-dot rounded-full bg-rose-600" aria-hidden />
            <span className="w-11 shrink-0 text-sm font-bold text-rose-700 tabular-nums" aria-live="off">
              {formatDuration(voice.elapsed)}
            </span>
            <LiveLevels levels={voice.levels} />
          </>
        )}
      </div>
      <button
        type="button"
        onClick={voice.stop}
        disabled={waiting}
        className={cn(iconButton, 'border border-line bg-white text-ink-soft hover:border-blush-300 hover:text-ink')}
        aria-label="إيقاف التسجيل واسمعه"
        title="وقّف واسمع"
      >
        <Square className="size-4 fill-current" />
      </button>
      <Button type="button" icon={Send} onClick={onSend} loading={sending} disabled={waiting} className="rounded-2xl" aria-label="إرسال الفويس" />
    </div>
  );
}

/** Recorded: listen before sending, or delete. */
function ReviewBar({ voice, onSend, sending }) {
  const { recording } = voice;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={voice.cancel} disabled={sending} className={cn(iconButton, 'text-rose-600 hover:bg-rose-50')} aria-label="حذف الفويس" title="حذف">
          <Trash2 className="size-5" />
        </button>
        <div className="min-w-0 flex-1 rounded-2xl bg-cream-50 px-3 py-1.5 ring-1 ring-line">
          <AudioPlayer src={recording.url} duration={recording.duration} waveform={recording.waveform} />
        </div>
        <Button type="button" icon={Send} onClick={onSend} loading={sending} className="rounded-2xl">
          <span className="max-sm:sr-only">إرسال</span>
        </Button>
      </div>
      {recording.reachedLimit && (
        <p className="px-2 text-xs text-ink-muted">وصلت لأقصى مدة للفويس ({formatDuration(voice.maxSeconds)} دقيقة) — اسمعه وابعته.</p>
      )}
    </div>
  );
}

/**
 * Message box: text, up to 4 photos (button, paste or drop) and voice notes.
 *   onSend({ text, images, voice }) must return a promise; nothing is lost if it rejects.
 *   progress  — live upload progress of the message being sent (useUploadProgress)
 *   templates — quick replies shown as chips (team side)
 */
export function MessageComposer({
  onSend,
  progress = null,
  disabled = false,
  placeholder = 'اكتب رسالتك…',
  templates = [],
  initialText = '',
  maxLength = SUPPORT_LIMITS.maxMessageLength,
  allowAttachments = true,
  allowVoice = true,
  footer,
}) {
  const [text, setText] = useState(initialText);
  const [images, setImages] = useState([]);
  const [phase, setPhase] = useState('idle'); // idle | preparing | sending
  const [notice, setNotice] = useState(null);
  const fileInput = useRef(null);
  const voice = useVoiceRecorder();

  const busy = phase !== 'idle';
  const hasContent = text.trim().length > 0 || images.length > 0;
  const maxImages = SUPPORT_LIMITS.maxImagesPerMessage;
  const voiceMode = voice.status === 'recording' || voice.status === 'requesting' ? 'recording' : voice.status === 'recorded' ? 'review' : null;

  const addImages = (fileList) => {
    const files = [...fileList];
    const pictures = files.filter((file) => file.type.startsWith('image/') || /\.(heic|heif|jfif)$/i.test(file.name));
    const usable = pictures.filter((file) => file.size <= UPLOAD_LIMITS.maxPickBytes);
    const room = maxImages - images.length;

    if (pictures.length < files.length) setNotice('ابعت صور بس (JPG أو PNG) — باقي الملفات اتشالت.');
    else if (usable.length < pictures.length) setNotice(`في صورة كبيرة جداً (أكتر من ${UPLOAD_LIMITS.maxPickSizeMB} ميجا) — خد سكرين شوت بدلها.`);
    else if (usable.length > room) setNotice(`أقصى عدد ${maxImages} صور في الرسالة الواحدة.`);
    else setNotice(null);

    if (room > 0 && usable.length) setImages((current) => [...current, ...usable.slice(0, room)]);
  };

  const deliver = async (payload, onDelivered) => {
    setPhase('sending');
    try {
      await onSend(payload);
      onDelivered();
    } catch {
      // the caller already explained what went wrong — keep everything so nothing is lost
    } finally {
      setPhase('idle');
    }
  };

  const submit = async (event) => {
    event?.preventDefault();
    if (!hasContent || busy || disabled) return;
    setNotice(null);
    let ready = [];
    if (images.length) {
      setPhase('preparing');
      try {
        ready = await prepareImages(images);
      } catch (err) {
        setPhase('idle');
        setNotice(err.message);
        return;
      }
    }
    await deliver({ text: text.trim(), images: ready, voice: null }, () => {
      setText('');
      setImages([]);
    });
  };

  const sendVoice = async () => {
    if (busy || disabled) return;
    const recording = voice.status === 'recording' ? await voice.stop() : voice.recording;
    if (!recording) return;
    await deliver({ text: '', images: [], voice: recording }, voice.cancel);
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-2"
      aria-busy={busy}
      onDragOver={(event) => allowAttachments && event.preventDefault()}
      onDrop={(event) => {
        if (!allowAttachments || !event.dataTransfer?.files?.length) return;
        event.preventDefault();
        addImages(event.dataTransfer.files);
      }}
    >
      {templates.length > 0 && !voiceMode && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {templates.map((template) => (
            <button
              key={template}
              type="button"
              onClick={() => setText(template)}
              className="shrink-0 rounded-full border border-line bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-blush-300 hover:text-ink"
            >
              {template}
            </button>
          ))}
        </div>
      )}

      {(notice || voice.error) && (
        <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="flex-1">{notice ?? voice.error}</p>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              voice.clearError();
            }}
            className="rounded-full p-0.5 transition hover:bg-amber-100"
            aria-label="إخفاء"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {images.length > 0 && !voiceMode && (
        <ul className="flex flex-wrap gap-2" aria-label="الصور المرفقة">
          {images.map((file, index) => (
            <li key={`${file.name}-${file.lastModified}-${index}`} className="relative size-20 overflow-hidden rounded-2xl bg-cream-100 ring-1 ring-line">
              <FilePreviewImage file={file} className="size-full" />
              {busy ? (
                <UploadOverlay progress={phase === 'sending' ? progress : null} compact />
              ) : (
                <button
                  type="button"
                  onClick={() => setImages((list) => list.filter((_, i) => i !== index))}
                  className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-ink/70 text-white backdrop-blur transition hover:bg-rose-600"
                  aria-label="شيل الصورة"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div
        className={cn(
          'rounded-3xl border bg-white p-1.5 shadow-soft transition',
          voiceMode === 'recording'
            ? 'border-rose-200 ring-4 ring-rose-50'
            : 'border-line focus-within:border-blush-300 focus-within:ring-4 focus-within:ring-blush-100',
        )}
      >
        {voiceMode === 'recording' ? (
          <RecordingBar voice={voice} onSend={sendVoice} sending={busy} />
        ) : voiceMode === 'review' ? (
          <ReviewBar voice={voice} onSend={sendVoice} sending={busy} />
        ) : (
          <div className="flex items-end gap-1.5">
            {allowAttachments && (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  hidden
                  onChange={(event) => {
                    addImages(event.target.files ?? []);
                    event.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy || disabled || images.length >= maxImages}
                  className={cn(iconButton, 'text-ink-soft hover:bg-blush-50 hover:text-blush-700')}
                  aria-label="إرفاق صور"
                  title="إرفاق صور"
                >
                  <ImagePlus className="size-5" />
                </button>
              </>
            )}
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submit(event);
              }}
              onPaste={(event) => {
                const pasted = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith('image/'));
                if (!allowAttachments || !pasted.length) return;
                event.preventDefault();
                addImages(pasted);
              }}
              rows={1}
              maxLength={maxLength}
              placeholder={placeholder}
              disabled={disabled || busy}
              aria-label="رسالتك"
              className="field-sizing-content max-h-48 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-relaxed outline-none placeholder:text-ink-muted/70"
            />
            {hasContent || !allowVoice ? (
              <Button type="submit" icon={Send} loading={busy} disabled={!hasContent || disabled} className="h-11 rounded-2xl" aria-label="إرسال">
                <span className="max-sm:sr-only">إرسال</span>
              </Button>
            ) : (
              <button
                type="button"
                onClick={voice.start}
                disabled={disabled || busy}
                className={cn(iconButton, 'bg-blush-600 text-white shadow-sm hover:bg-blush-700')}
                aria-label="تسجيل رسالة صوتية"
                title="سجّل فويس"
              >
                <Mic className="size-5" />
              </button>
            )}
          </div>
        )}
      </div>

      {phase === 'preparing' && <UploadProgressBar progress={null} label="بنجهز الصور…" />}
      {phase === 'sending' && progress && (
        <UploadProgressBar
          progress={progress}
          label={voice.recording ? 'جاري إرسال الفويس' : 'جاري إرسال الصور'}
          processingLabel="لحظة… بنحفظها"
        />
      )}
      {footer}
    </form>
  );
}
