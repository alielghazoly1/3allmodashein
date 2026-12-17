import { useState } from 'react';
import { toast } from 'sonner';
import { Check, PencilLine, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { LINKS, ORDER_EDIT, ORDER_LIMITS, ORDER_STATUS as S, findOrderLinks, formatCount, orderRequestProblem, requestText } from '@3allmoda/shared';
import { Alert, Button, CharCount, Field, ImagesPicker, Input, Modal, RemoteImage, TextArea, UploadProgressBar, cn, notifyError, prepareImages, useUploadProgress } from '@3allmoda/ui';
import { useEditOrderRequestMutation } from '../ordersApi';

const REASONS = ['قطعة خلصت (Sold out)', 'لينك الباج مش شغال', 'العميل طلب التغيير', 'صور ناقصة'];

/** The customer's photos: a tap on ✕ takes one out (crossed until the save — it can be put back). */
function CurrentPhotos({ images, removed, onToggle, disabled }) {
  return (
    <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label="صور العميل">
      {images.map((image, index) => {
        const out = removed.has(image.id);
        return (
          <li key={image.id} className="relative aspect-square overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line">
            <RemoteImage src={image.thumbUrl} className="size-full" imgClassName={cn('transition', out && 'opacity-30 grayscale')} />
            {out && <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-rose-600/90 py-0.5 text-center text-[11px] font-bold text-white">هتتشال</span>}
            <button
              type="button"
              disabled={disabled}
              onClick={() => onToggle(image.id)}
              className={cn('absolute end-1 top-1 grid size-8 place-items-center rounded-full text-white backdrop-blur transition', out ? 'bg-emerald-600' : 'bg-ink/70 hover:bg-rose-600')}
              aria-label={out ? `رجّع الصورة ${index + 1}` : `شيل الصورة ${index + 1}`}
            >
              {out ? <RotateCcw className="size-4" /> : <X className="size-4" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The team changes what the customer asked for: the links and words in one text (as the customer writes them), photos
 * taken out or added, and why (team only). Mounted when it opens: it edits the request as it is at that moment, and the
 * save is refused if someone changed it meanwhile.
 */
export function EditRequestDialog({ order, onClose }) {
  const [opened] = useState(() => ({ rev: order.requestRev, text: requestText(order), images: order.request?.images ?? [], voice: Boolean(order.request?.voice) }));
  const [details, setDetails] = useState(opened.text);
  const [reason, setReason] = useState('');
  const [removed, setRemoved] = useState(() => new Set());
  const [added, setAdded] = useState([]);
  const [error, setError] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [editRequest, { isLoading }] = useEditOrderRequestMutation();
  const { uploadId, progress } = useUploadProgress();
  const busy = preparing || isLoading;

  const keep = opened.images.filter((image) => !removed.has(image.id)).map((image) => image.id);
  const { shein, other } = findOrderLinks(details);
  const dirty = details.trim() !== opened.text.trim() || removed.size > 0 || added.length > 0;
  const room = Math.min(ORDER_EDIT.maxNewImages, ORDER_LIMITS.maxRequestImages - keep.length);

  const toggle = (id) => {
    setError(null);
    setRemoved((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const save = async (event) => {
    event.preventDefault();
    const problem = orderRequestProblem({ details, images: keep.length + added.length, voice: opened.voice });
    if (problem) return setError(problem);
    if (added.length > room) return toast.error(`أقصى عدد ${ORDER_LIMITS.maxRequestImages} صور في الطلب`);

    const formData = new FormData();
    formData.append('details', details);
    formData.append('keep', JSON.stringify(keep));
    formData.append('reason', reason);
    formData.append('rev', String(opened.rev));
    setPreparing(true);
    try {
      (await prepareImages(added)).forEach((file) => formData.append('images', file));
    } catch (err) {
      return toast.error(err.message);
    } finally {
      setPreparing(false);
    }
    try {
      await editRequest({ id: order.id, formData, uploadId }).unwrap();
      toast.success('اتعدّل طلب العميل');
      onClose();
    } catch (err) {
      const message = err?.data?.errors?.find((item) => item.field === 'details')?.message;
      if (message) setError(message);
      else notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={PencilLine}
      title="تعديل طلب العميل"
      description={`طلب ${order.code} — اللي كان قبل التعديل بيفضل محفوظ وتقدر ترجعله.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="team-edit-request" icon={Check} loading={busy} disabled={!dirty}>
            حفظ التعديل
          </Button>
        </>
      }
    >
      <form id="team-edit-request" onSubmit={save} noValidate className="space-y-5">
        {[S.ORDERED, S.IN_WAREHOUSE].includes(order.status) && (
          <Alert tone="warning">الطلب ده اتطلب من شي إن خلاص — التعديل هنا مش بيغيّر اللي اتطلب.</Alert>
        )}
        <Field label="لينك الباج أو المنتجات واللي العميل عايزه" htmlFor="team-edit-details" error={error} action={<CharCount value={details} max={ORDER_LIMITS.maxDetailsLength} />}>
          <TextArea
            id="team-edit-details"
            rows={6}
            value={details}
            maxLength={ORDER_LIMITS.maxDetailsLength}
            onChange={(event) => {
              setDetails(event.target.value);
              setError(null);
            }}
            disabled={busy}
            invalid={Boolean(error)}
            className="min-h-36"
          />
        </Field>
        {shein.length > 0 && <p className="-mt-3 text-xs font-semibold text-emerald-700">✓ {formatCount(shein.length, LINKS)} من شي إن</p>}
        {other.length > 0 && (
          <p className="-mt-3 flex items-start gap-1.5 text-xs font-semibold text-amber-800">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> في لينك مش من شي إن
          </p>
        )}

        {opened.images.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">صور العميل ({keep.length})</p>
            <CurrentPhotos images={opened.images} removed={removed} onToggle={toggle} disabled={busy} />
          </div>
        )}
        {(room > 0 || added.length > 0) && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">إضافة صور</p>
            <ImagesPicker
              value={added}
              onChange={(files) => {
                setAdded(files);
                setError(null);
              }}
              onError={(message) => toast.error(message)}
              max={room}
              disabled={busy}
              uploading={busy}
              progress={isLoading ? progress : null}
            />
            {busy && added.length > 0 && <UploadProgressBar progress={isLoading ? progress : null} label="جاري رفع الصور" processingLabel="بنحفظ التعديل…" />}
          </div>
        )}

        <Field label="سبب التعديل (للفريق بس — اختياري)" htmlFor="team-edit-reason">
          <Input id="team-edit-reason" value={reason} maxLength={ORDER_EDIT.maxReasonLength} onChange={(event) => setReason(event.target.value)} disabled={busy} />
        </Field>
        <div className="-mt-3 flex flex-wrap gap-2">
          {REASONS.map((text) => (
            <button
              key={text}
              type="button"
              disabled={busy}
              onClick={() => setReason(text)}
              className="rounded-full border border-line bg-cream-50 px-3 py-1.5 text-xs font-semibold text-ink-soft transition hover:border-blush-300 hover:bg-blush-50"
            >
              {text}
            </button>
          ))}
        </div>
      </form>
    </Modal>
  );
}
