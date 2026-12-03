import { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, LoaderCircle, X } from 'lucide-react';
import { cn } from '../utils/cn.js';
import { useNativeDialog } from '../hooks/useNativeDialog.js';

/**
 * Full-screen image viewer (lightbox).
 *   const [index, setIndex] = useState(null);
 *   <ImageViewer images={photos} index={index} onIndexChange={setIndex} onClose={() => setIndex(null)} />
 */
export function ImageViewer({ images = [], index, onIndexChange, onClose }) {
  const open = index != null && index >= 0 && index < images.length;
  const ref = useNativeDialog(open);
  const image = open ? images[index] : null;
  const many = images.length > 1;
  // the full-size photo can take a moment on mobile data → blurred preview + spinner until it arrives
  const [result, setResult] = useState({ url: null, status: 'loading' });
  const imageStatus = image && result.url === image.url ? result.status : 'loading';

  const go = (step) => onIndexChange?.((index + step + images.length) % images.length);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onKeyDown={(event) => {
        if (!many) return;
        if (event.key === 'ArrowLeft') go(1);
        if (event.key === 'ArrowRight') go(-1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-black/90"
    >
      {image && (
        <div className="relative flex h-full flex-col" onClick={(event) => event.target === event.currentTarget && onClose?.()}>
          <div className="flex items-center justify-between gap-3 p-3 text-white sm:p-4">
            <span dir="ltr" className="rounded-full bg-white/10 px-3 py-1 text-sm tabular-nums">
              {index + 1} / {images.length}
            </span>
            <div className="flex items-center gap-2">
              <a
                href={image.url}
                target="_blank"
                rel="noopener noreferrer"
                className="grid size-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
                aria-label="فتح الصورة في تبويب جديد"
              >
                <ExternalLink className="size-5" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="grid size-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
                aria-label="إغلاق"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-6 sm:px-16" onClick={(event) => event.target === event.currentTarget && onClose?.()}>
            {imageStatus !== 'loaded' && (
              <span className="pointer-events-none absolute inset-0 grid place-items-center" role="status">
                {imageStatus === 'error' ? (
                  <span className="flex flex-col items-center gap-2 text-white/85">
                    <ImageOff className="size-9" aria-hidden />
                    <span className="text-sm font-semibold">الصورة مش متاحة دلوقتي — جرب تاني كمان شوية</span>
                  </span>
                ) : (
                  <span className="flex flex-col items-center gap-3 text-white/85">
                    {image.thumbUrl ? (
                      <img src={image.thumbUrl} alt="" className="max-h-[50vh] max-w-[80vw] rounded-xl object-contain opacity-60 blur-sm" />
                    ) : (
                      <LoaderCircle className="size-9 animate-spin" aria-hidden />
                    )}
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {image.thumbUrl && <LoaderCircle className="size-4 animate-spin" aria-hidden />} جاري تحميل الصورة…
                    </span>
                  </span>
                )}
              </span>
            )}
            <img
              key={image.url}
              src={image.url}
              alt=""
              onLoad={() => setResult({ url: image.url, status: 'loaded' })}
              onError={() => setResult({ url: image.url, status: 'error' })}
              className={cn(
                'max-h-full max-w-full rounded-xl object-contain shadow-2xl transition-opacity duration-300',
                imageStatus === 'loaded' ? 'animate-pop opacity-100' : 'opacity-0',
              )}
            />
          </div>

          {many && (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                className="absolute start-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
                aria-label="الصورة السابقة"
              >
                <ChevronRight className="size-6" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                className="absolute end-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
                aria-label="الصورة التالية"
              >
                <ChevronLeft className="size-6" />
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
