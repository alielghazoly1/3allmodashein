import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { FileImage, ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { UPLOAD_LIMITS, formatBytes } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { useFilePreview } from '../hooks/useFilePreview.js';
import { Button } from './Button.jsx';
import { UploadOverlay } from './media.jsx';

export const IMAGE_ACCEPT = {
  'image/jpeg': ['.jpg', '.jpeg', '.jfif'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/heic': ['.heic'],
  'image/heif': ['.heif'],
  'image/avif': ['.avif'],
};

export function dropzoneErrorMessage(rejection) {
  const code = rejection?.errors?.[0]?.code;
  const name = rejection?.file?.name ?? '';
  if (code === 'file-too-large') return `الصورة كبيرة جداً (أكتر من ${UPLOAD_LIMITS.maxPickSizeMB} ميجا) — خد سكرين شوت بدلها`;
  if (code === 'file-invalid-type') {
    if (/\.pdf$/i.test(name)) return 'ده ملف PDF — خد سكرين شوت للوصل وارفعه كصورة';
    return 'ارفع صورة بصيغة JPG أو PNG أو WEBP';
  }
  if (code === 'too-many-files') return 'عدد الصور أكبر من المسموح';
  return 'تعذر استخدام الملف ده';
}

/** Shows a File as an image, with a graceful fallback for formats the browser cannot preview (HEIC). */
export function FilePreviewImage({ file, className }) {
  const url = useFilePreview(file);
  const [failedUrl, setFailedUrl] = useState(null);

  if (!url || failedUrl === url) {
    return (
      <div className={cn('grid place-items-center bg-cream-200 text-ink-muted', className)}>
        <FileImage className="size-8" aria-hidden />
      </div>
    );
  }
  return <img src={url} alt="" onError={() => setFailedUrl(url)} className={cn('object-cover', className)} />;
}

/**
 * Drag & drop + click to pick images, around any content (the content draws itself from `isDragActive`).
 *   <ImageDropTarget onFiles={(files) => …} onReject={(message) => …} multiple>
 *     {({ isDragActive, open }) => …}
 *   </ImageDropTarget>
 *   noClick — only drops (and `open()` from a button inside) pick files
 *   inputProps — on the hidden file input (e.g. its name)
 */
export function ImageDropTarget({
  onFiles,
  onReject,
  multiple = false,
  maxFiles = 0,
  disabled = false,
  noClick = false,
  inputProps,
  className,
  children,
  ...rest
}) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: IMAGE_ACCEPT,
    maxSize: UPLOAD_LIMITS.maxPickBytes, // big phone photos are compressed before upload
    multiple,
    maxFiles,
    disabled,
    noClick,
    noKeyboard: noClick,
    onDropAccepted: (files) => onFiles(files),
    onDropRejected: ([rejection]) => onReject?.(dropzoneErrorMessage(rejection)),
  });
  return (
    <div {...getRootProps({ className, ...rest })}>
      <input {...getInputProps(inputProps)} />
      {children({ isDragActive, open })}
    </div>
  );
}

/**
 * Single image upload with drag & drop, click, and camera on phones.
 *   <ImageDropzone value={file} onChange={setFile} onError={showError} />
 *   uploading + progress → the preview shows the live upload (percentage, then "saving…")
 */
export function ImageDropzone({
  value,
  onChange,
  onError,
  invalid = false,
  disabled = false,
  uploading = false,
  progress = null,
  uploadLabel = 'جاري رفع الصورة',
  processingLabel = 'بنحفظ الصورة…',
  title = 'اسحب الصورة هنا أو اضغط للاختيار',
  hint = 'صورة أو سكرين شوت (JPG أو PNG) — الصور الكبيرة بتتصغر تلقائياً',
}) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: IMAGE_ACCEPT,
    maxSize: UPLOAD_LIMITS.maxPickBytes, // big phone photos are compressed before upload
    multiple: false,
    disabled,
    noClick: Boolean(value),
    noKeyboard: Boolean(value),
    onDropAccepted: ([file]) => onChange(file),
    onDropRejected: ([rejection]) => onError?.(dropzoneErrorMessage(rejection)),
  });

  if (value) {
    return (
      <div {...getRootProps({ className: cn('rounded-2xl border bg-cream-50 p-3', invalid ? 'border-rose-300' : 'border-line') })}>
        <input {...getInputProps()} />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative h-64 w-full overflow-hidden rounded-xl bg-white ring-1 ring-line sm:h-40 sm:w-40 sm:shrink-0">
            {/* object-contain: the whole receipt stays readable, nothing is cropped */}
            <FilePreviewImage file={value} className="size-full object-contain" />
            {uploading && <UploadOverlay progress={progress} label={uploadLabel} processingLabel={processingLabel} />}
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <p className="truncate text-sm font-semibold text-ink" dir="ltr">
                {value.name}
              </p>
              <p className="text-xs text-ink-muted">{formatBytes(value.size)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={RefreshCw} onClick={open} disabled={disabled}>
                تغيير الصورة
              </Button>
              <Button size="sm" variant="danger-soft" icon={Trash2} onClick={() => onChange(null)} disabled={disabled}>
                إزالة
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      {...getRootProps({
        className: cn(
          'group relative flex cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border-2 border-dashed px-6 py-10 text-center transition',
          isDragActive ? 'border-blush-400 bg-blush-50' : invalid ? 'border-rose-300 bg-rose-50/40' : 'border-blush-200 bg-cream-50 hover:border-blush-300 hover:bg-blush-50/40',
          disabled && 'pointer-events-none opacity-60',
        ),
      })}
    >
      <input {...getInputProps()} />
      <span className="grid size-14 place-items-center rounded-2xl bg-white text-blush-600 shadow-soft ring-1 ring-blush-100 transition group-hover:-translate-y-0.5">
        {isDragActive ? <UploadCloud className="size-7" /> : <ImagePlus className="size-7" />}
      </span>
      <div>
        <p className="font-semibold text-ink">{isDragActive ? 'سيب الصورة هنا' : title}</p>
        <p className="mt-1 text-xs text-ink-muted">{hint}</p>
      </div>
    </div>
  );
}
