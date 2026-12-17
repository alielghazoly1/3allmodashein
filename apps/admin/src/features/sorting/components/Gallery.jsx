import { forwardRef, useEffect, useState } from 'react';
import { VirtuosoGrid } from 'react-virtuoso';
import { Grid2x2, Grid3x3, Images, PackageCheck } from 'lucide-react';
import { EmptyState, ErrorAlert, FilterTabs, Skeleton, Spinner, cn } from '@3allmoda/ui';
import { entriesOf } from '../marks';
import { PhotoTile } from './PhotoTile';

const SHOW = { left: ({ photo }) => !photo.found, found: ({ photo }) => Boolean(photo.found), all: () => true };
const GRID = {
  large: 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6',
  small: 'grid-cols-5 sm:grid-cols-7 lg:grid-cols-9 xl:grid-cols-11',
};
/** A screenful: fewer photos than this on the page → the next orders are asked for at once. */
const ENOUGH = 40;

const List = forwardRef(function List({ context, className, ...props }, ref) {
  return <div ref={ref} className={cn('grid gap-0.5 overflow-hidden rounded-2xl', GRID[context.size], className)} {...props} />;
});
const Footer = ({ context }) => (context.loading ? <Spinner className="mx-auto my-6 block" /> : null);

/**
 * Every photo in the warehouse as a phone's gallery: edge to edge, as many as fit, only the ones on screen drawn —
 * however many there are. Still to find first; found ones one tap away.
 *   desk — useInfiniteList of the desk's orders · onOpen(entries, index)
 */
export function Gallery({ desk, summary, onOpen }) {
  const [show, setShow] = useState('left');
  const [size, setSize] = useState('large');
  const entries = entriesOf(desk.items).filter(SHOW[show]);
  const { hasMore, isLoadingMore, isError, loadMore } = desk;

  // photos found or orders without photos don't fill the screen: go on to the next ones
  const short = entries.length < ENOUGH;
  useEffect(() => {
    if (short && hasMore && !isLoadingMore && !isError) loadMore();
  }, [short, hasMore, isLoadingMore, isError, loadMore]);

  const counts = summary && { left: summary.photos - summary.found, found: summary.found, all: summary.photos };
  const tabs = [
    { value: 'left', label: 'لسه', count: counts?.left },
    { value: 'found', label: 'اتلقت', count: counts?.found },
    { value: 'all', label: 'الكل', count: counts?.all },
  ];
  const SizeIcon = size === 'large' ? Grid3x3 : Grid2x2;

  if (isError && !desk.items) return <ErrorAlert error={desk.error} onRetry={desk.refetch} />;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <FilterTabs items={tabs} value={show} onChange={setShow} className="min-w-0" />
        <button
          type="button"
          onClick={() => setSize(size === 'large' ? 'small' : 'large')}
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-ink-soft ring-1 ring-line hover:text-ink"
          aria-label={size === 'large' ? 'صور أصغر' : 'صور أكبر'}
        >
          <SizeIcon className="size-5" />
        </button>
      </div>

      {desk.isLoading || (!entries.length && (hasMore || isLoadingMore)) ? (
        <div className={cn('grid gap-0.5 overflow-hidden rounded-2xl', GRID[size])} aria-busy>
          {Array.from({ length: 18 }, (_, key) => (
            <Skeleton key={key} className="aspect-square rounded-none" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={show === 'left' && counts?.all ? PackageCheck : Images}
          title={show === 'left' && counts?.all ? 'كل القطع اتلقت 👌' : 'مفيش صور هنا'}
          description={summary?.withoutPhotos ? 'في طلبات من غير صور — هتلاقيها في «بالأوردر».' : undefined}
        />
      ) : (
        <VirtuosoGrid
          useWindowScroll
          data={entries}
          context={{ size, loading: isLoadingMore }}
          components={{ List, Footer }}
          computeItemKey={(_index, { photo }) => photo.id}
          increaseViewportBy={600}
          endReached={() => hasMore && !isLoadingMore && loadMore()}
          itemContent={(index, { photo, order }) => (
            <PhotoTile photo={photo} label={`صورة من طلب ${order.code}`} onOpen={() => onOpen(entries, index)} />
          )}
        />
      )}
    </div>
  );
}
