import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ClipboardPaste, FileImage, RefreshCw, Trash2 } from 'lucide-react';
import { UPLOAD_LIMITS, formatRelative } from '@3allmoda/shared';
import {
  Button,
  RemoteImage,
  UploadOverlay,
  cn,
  notifyError,
  pastedImages,
  prepareImage,
  useFileDrop,
  useUploadProgress,
} from '@3allmoda/ui';
import { useRemoveWaybillMutation, useSetWaybillMutation } from '../../orders/ordersApi';

const isPicture = (file) => file?.type?.startsWith('image/') || /\.(heic|heif|jfif)$/i.test(file?.name ?? '');

/**
 * The waybill photo (بوليصة الشحن) of one order — the customer sees it once the order ships.
 * Drop it, paste it (Ctrl+V on the box) or pick it; a new one replaces the old one.
 *   canEdit — the shipping team · onView(image) — opens it big
 */
export function WaybillSlot({ order, canEdit, onView, className }) {
  const input = useRef(null);
  const [setWaybill, { isLoading: uploading }] = useSetWaybillMutation();
  const [removeWaybill, { isLoading: removing }] = useRemoveWaybillMutation();
  const { uploadId, progress } = useUploadProgress();
  const [preparing, setPreparing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const busy = uploading || preparing || removing;
  const { waybill } = order;

  const send = async (file) => {
    if (!isPicture(file)) {
      toast.error('البوليصة لازم تكون صورة (JPG أو PNG) — لو PDF خد له سكرين شوت');
      return;
    }
    if (file.size > UPLOAD_LIMITS.maxPickBytes) {
      toast.error(`الصورة كبيرة جداً (أكتر من ${UPLOAD_LIMITS.maxPickSizeMB} ميجا)`);
      return;
    }
    setPreparing(true);
    try {
      const body = await prepareImage(file);
      const formData = new FormData();
      formData.append('waybill', body, body.name || 'waybill.jpg');
      setPreparing(false);
      await setWaybill({ id: order.id, formData, uploadId }).unwrap();
      toast.success(`اترفعت بوليصة طلب ${order.code}`);
    } catch (err) {
      notifyError(err);
    } finally {
      setPreparing(false);
    }
  };

  const drop = useFileDrop({ onFiles: ([file]) => send(file), disabled: !canEdit || busy });
  const onPaste = (event) => {
    const [file] = pastedImages(event);
    if (!file || !canEdit || busy) return;
    event.preventDefault();
    send(file);
  };

  const remove = async () => {
    if (!confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    try {
      await removeWaybill(order.id).unwrap();
      toast.success('اتمسحت البوليصة');
    } catch (err) {
      notifyError(err);
    } finally {
      setConfirmRemove(false);
    }
  };

  const picker = (
    <input
      ref={input}
      type="file"
      accept="image/*,.heic,.heif"
      hidden
      aria-label={`صورة بوليصة طلب ${order.code}`}
      onClick={(event) => event.stopPropagation()} // the box around it opens the picker: never twice
      onChange={(event) => {
        const [file] = event.target.files ?? [];
        event.target.value = '';
        if (file) send(file);
      }}
    />
  );

  if (waybill) {
    return (
      <div {...drop.props} onPaste={onPaste} tabIndex={canEdit ? 0 : undefined} className={cn('relative flex items-center gap-3 rounded-2xl bg-sky-50/60 p-2 ring-1 ring-sky-200/70 outline-none focus-visible:ring-2 focus-visible:ring-sky-400', drop.isOver && 'ring-2 ring-blush-400', className)}>
        <button type="button" onClick={() => onView?.(waybill)} className="group relative size-16 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-sky-200" aria-label={`عرض بوليصة طلب ${order.code}`}>
          <RemoteImage src={waybill.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
          {busy && uploading && <UploadOverlay progress={progress} compact />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-sky-950">بوليصة الشحن ✓</p>
          <p className="truncate text-xs text-sky-900/70">
            {waybill.uploadedBy ? `رفعها ${waybill.uploadedBy}` : 'اترفعت'}
            {waybill.uploadedAt && ` · ${formatRelative(waybill.uploadedAt)}`}
          </p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-1">
            <Button size="icon-sm" variant="ghost" icon={RefreshCw} onClick={() => input.current?.click()} disabled={busy} aria-label={`تغيير بوليصة طلب ${order.code}`} title="تغيير البوليصة" />
            <Button
              size={confirmRemove ? 'sm' : 'icon-sm'}
              variant={confirmRemove ? 'danger' : 'ghost'}
              icon={Trash2}
              loading={removing}
              onClick={remove}
              onBlur={() => setConfirmRemove(false)}
              aria-label={confirmRemove ? 'متأكد؟ اضغط تاني' : `حذف بوليصة طلب ${order.code}`}
              title="حذف البوليصة"
            >
              {confirmRemove ? 'متأكد؟' : null}
            </Button>
          </div>
        )}
        {picker}
      </div>
    );
  }

  if (!canEdit) {
    return <p className={cn('rounded-2xl bg-cream-100 px-3 py-2.5 text-sm text-ink-muted', className)}>لسه مفيش بوليصة شحن.</p>;
  }

  return (
    <div
      {...drop.props}
      onPaste={onPaste}
      role="button"
      tabIndex={0}
      onClick={() => !busy && input.current?.click()}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !busy) {
          event.preventDefault();
          input.current?.click();
        }
      }}
      aria-label={`ارفع بوليصة طلب ${order.code}`}
      className={cn(
        'relative flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed px-3 py-2.5 text-start transition outline-none focus-visible:ring-4 focus-visible:ring-blush-100',
        drop.isOver ? 'border-blush-400 bg-blush-50' : 'border-sky-200 bg-sky-50/40 hover:border-sky-300 hover:bg-sky-50',
        busy && 'pointer-events-none opacity-80',
        className,
      )}
    >
      <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white text-sky-600 ring-1 ring-sky-200">
        <FileImage className="size-5" aria-hidden />
        {busy && <UploadOverlay progress={preparing ? null : progress} compact />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{busy ? 'بنرفع البوليصة…' : 'صورة البوليصة (اختياري)'}</span>
        <span className="flex items-center gap-1 text-xs text-ink-muted">
          <ClipboardPaste className="size-3.5 shrink-0" aria-hidden />
          اسحبها هنا، أو دوس على المربع والزقها (Ctrl+V)
        </span>
      </span>
      {picker}
    </div>
  );
}
