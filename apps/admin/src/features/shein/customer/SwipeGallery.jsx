import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { ImageViewer, RemoteImage, cn } from '@3allmoda/ui';
import { PHOTO_SIZES, photoSrc, photoSrcSet, viewerPhoto } from './photos';

/**
 * The product's photos as in the SHEIN app: swiped one by one (the phone's own scrolling, snapped), the count over
 * them, dots under them; a tap opens the photo full screen in its largest size. `busy`: a message over the photos
 * while another colour is read.
 *   <SwipeGallery images={product.images} name={product.name} busy={loading && 'بنجيب صور اللون ده…'} />
 */
export function SwipeGallery({ images, name, busy = null }) {
  const scroller = useRef(null);
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState(null);
  const many = images.length > 1;

  // the photo in view, however it got there (a swipe, a dot, the keyboard)
  useEffect(() => {
    const root = scroller.current;
    if (!root || !many) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(Number(entry.target.dataset.index));
      },
      { root, threshold: 0.6 },
    );
    for (const slide of root.children) observer.observe(slide);
    return () => observer.disconnect();
  }, [images, many]);

  const show = (index) => scroller.current?.children[index]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });

  if (!images.length) return <RemoteImage src={null} alt={name} className="aspect-[3/4] w-full rounded-3xl ring-1 ring-line" />;

  return (
    <div>
      <div className="relative">
        <div
          ref={scroller}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-3xl bg-cream-100 ring-1 ring-line"
          aria-label={`صور المنتج (${images.length})`}
        >
          {images.map((url, index) => (
            <button
              key={url}
              type="button"
              data-index={index}
              onClick={() => setViewer(index)}
              className="w-full shrink-0 snap-center snap-always focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blush-100 focus-visible:ring-inset"
              aria-label={`كبّر الصورة ${index + 1} من ${images.length}`}
            >
              <RemoteImage
                src={photoSrc(url)}
                srcSet={photoSrcSet(url)}
                sizes={PHOTO_SIZES}
                alt={index === 0 ? name : ''}
                className="aspect-[3/4] w-full"
                loading={index === 0 ? 'eager' : 'lazy'}
              />
            </button>
          ))}
        </div>

        {many && (
          <span dir="ltr" className="pointer-events-none absolute end-3 bottom-3 rounded-full bg-ink/65 px-2.5 py-1 text-xs font-bold text-white tabular-nums backdrop-blur">
            {active + 1} / {images.length}
          </span>
        )}

        {busy && (
          <div className="absolute inset-0 grid place-items-center rounded-3xl bg-white/55 backdrop-blur-[2px]" role="status">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-ink shadow-soft ring-1 ring-line">
              <LoaderCircle className="size-4 animate-spin text-blush-600" aria-hidden />
              {busy}
            </span>
          </div>
        )}
      </div>

      {many && (
        <div className="mt-1.5 flex justify-center" aria-hidden>
          {images.map((url, index) => (
            <button key={url} type="button" tabIndex={-1} onClick={() => show(index)} className="grid h-6 place-items-center px-1">
              <span className={cn('block h-1.5 rounded-full transition-all duration-300', index === active ? 'w-5 bg-ink' : 'w-1.5 bg-ink/25')} />
            </button>
          ))}
        </div>
      )}

      <ImageViewer images={images.map(viewerPhoto)} index={viewer} onIndexChange={setViewer} onClose={() => setViewer(null)} />
    </div>
  );
}
