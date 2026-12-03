import { useDropzone } from 'react-dropzone';
import { ImagePlus, X } from 'lucide-react';
import { UPLOAD_LIMITS } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { FilePreviewImage, IMAGE_ACCEPT, dropzoneErrorMessage } from './ImageDropzone.jsx';
import { UploadOverlay } from './media.jsx';

/**
 * Several images (e.g. sorting photos): grid of previews + an "add" tile.
 *   <ImagesPicker value={files} onChange={setFiles} max={10} />
 *   uploading + progress → every preview shows the live upload
 */
export function ImagesPicker({ value = [], onChange, onError, max = UPLOAD_LIMITS.maxSortingPhotos, disabled = false, uploading = false, progress = null }) {
  const remaining = max - value.length;

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: IMAGE_ACCEPT,
    maxSize: UPLOAD_LIMITS.maxPickBytes,
    multiple: true,
    disabled: disabled || uploading || remaining <= 0,
    onDropAccepted: (files) => {
      if (files.length > remaining) onError?.(`أقصى عدد ${max} صور`);
      onChange([...value, ...files.slice(0, remaining)]);
    },
    onDropRejected: ([rejection]) => onError?.(dropzoneErrorMessage(rejection)),
  });

  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {value.map((file, index) => (
        <div key={`${file.name}-${file.lastModified}-${index}`} className="group relative aspect-square overflow-hidden rounded-2xl ring-1 ring-line">
          <FilePreviewImage file={file} className="size-full" />
          {uploading ? (
            <UploadOverlay progress={progress} compact />
          ) : (
            <button
              type="button"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              disabled={disabled}
              className="absolute end-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-ink/70 text-white backdrop-blur transition hover:bg-rose-600"
              aria-label="حذف الصورة"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      ))}

      {remaining > 0 && (
        <div
          {...getRootProps({
            className: cn(
              'flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed text-center transition',
              isDragActive ? 'border-blush-400 bg-blush-50' : 'border-blush-200 bg-cream-50 hover:border-blush-300 hover:bg-blush-50/50',
              disabled && 'pointer-events-none opacity-60',
            ),
          })}
        >
          <input {...getInputProps()} />
          <ImagePlus className="size-6 text-blush-600" aria-hidden />
          <span className="px-1 text-xs font-semibold text-ink-soft">إضافة صور</span>
        </div>
      )}
    </div>
  );
}
