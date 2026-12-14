import { RemoteImage, Skeleton } from '@3allmoda/ui';
import { ReadingProgress } from '../components/ReadingProgress';
import { useGetSheinStatusQuery } from '../sheinApi';
import { PHOTO_SIZES, photoSrc, photoSrcSet } from './photos';

/**
 * While SHEIN is read the first time (seconds with the fast provider, about a minute without): the product's own photo and name at once — from the link's
 * share page, free — the progress over the photo, and the shape of what is coming under it. A link without a share
 * page shows the shape alone.
 *   <ReadingPreview preview={reading.preview} startedAt={reading.startedAt} />
 */
export function ReadingPreview({ preview, startedAt }) {
  const fast = useGetSheinStatusQuery().data?.fast;
  return (
    <div className="space-y-4" aria-busy>
      <div className="relative">
        {preview?.image ? (
          <RemoteImage
            src={photoSrc(preview.image)}
            srcSet={photoSrcSet(preview.image)}
            sizes={PHOTO_SIZES}
            alt={preview.name ?? ''}
            className="aspect-[3/4] w-full rounded-3xl ring-1 ring-line"
            loading="eager"
          />
        ) : (
          <Skeleton className="aspect-[3/4] w-full rounded-3xl" />
        )}
        <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white/92 p-3.5 shadow-soft ring-1 ring-line/70 backdrop-blur">
          <ReadingProgress
            kind="product"
            startedAt={startedAt}
            title="بنجيب الألوان والمقاسات والسعر"
            hint={fast ? 'ثواني ويكون قدامك.' : 'أول مرة بتاخد حوالي دقيقة — خليك معانا.'}
            compact
          />
        </div>
      </div>

      {preview?.name ? (
        <h2 className="line-clamp-3 text-base leading-relaxed font-bold text-ink">{preview.name}</h2>
      ) : (
        <div className="space-y-2">
          <Skeleton className="h-4 w-11/12 rounded-lg" />
          <Skeleton className="h-4 w-2/3 rounded-lg" />
        </div>
      )}
      <Skeleton className="h-9 w-40 rounded-xl" />
      <div className="flex gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="size-12 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-14 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
