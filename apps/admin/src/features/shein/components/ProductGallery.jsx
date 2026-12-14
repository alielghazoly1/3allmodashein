import { useState } from 'react';
import { Expand } from 'lucide-react';
import { ImageViewer, RemoteImage, cn } from '@3allmoda/ui';

/**
 * The product's photos from SHEIN: a big one, the others as thumbnails under it; a tap opens them full screen.
 *   <ProductGallery images={product.images} name={product.name} />
 */
export function ProductGallery({ images, name }) {
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState(null);
  const current = Math.min(active, Math.max(0, images.length - 1));

  if (!images.length) return <RemoteImage src={null} alt={name} className="aspect-[3/4] w-full rounded-3xl" />;

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setViewer(current)}
        className="group relative block w-full overflow-hidden rounded-3xl ring-1 ring-line focus-visible:ring-4 focus-visible:ring-blush-100 focus-visible:outline-none"
        aria-label="كبّر الصورة"
      >
        <RemoteImage src={images[current]} alt={name} className="aspect-[3/4] w-full" loading="eager" />
        <span className="absolute end-3 bottom-3 grid size-9 place-items-center rounded-xl bg-white/85 text-ink opacity-0 shadow-soft backdrop-blur transition group-hover:opacity-100">
          <Expand className="size-4" aria-hidden />
        </span>
      </button>

      {images.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`صورة ${index + 1}`}
              aria-pressed={index === current}
              className={cn(
                'shrink-0 overflow-hidden rounded-xl ring-2 transition',
                index === current ? 'ring-ink' : 'opacity-70 ring-transparent hover:opacity-100',
              )}
            >
              <RemoteImage src={src} alt="" className="size-16" />
            </button>
          ))}
        </div>
      )}

      <ImageViewer images={images.map((url) => ({ url }))} index={viewer} onIndexChange={setViewer} onClose={() => setViewer(null)} />
    </div>
  );
}
