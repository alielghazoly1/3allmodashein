import { Check } from 'lucide-react';
import { RemoteImage, cn } from '@3allmoda/ui';

/** One photo of the gallery: a square that opens it. Found: ticked and quiet. `badge`: e.g. how close a match is. */
export function PhotoTile({ photo, label, badge, rounded = false, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn('group relative block aspect-square w-full overflow-hidden bg-cream-200 outline-offset-2', rounded && 'rounded-2xl ring-1 ring-line')}
      aria-label={label}
    >
      <RemoteImage src={photo.thumbUrl} className="size-full" imgClassName={cn('transition duration-200', photo.found ? 'opacity-45' : 'group-hover:scale-[1.03]')} />
      {photo.found && (
        <span className="absolute end-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-emerald-500 text-white shadow ring-2 ring-white">
          <Check className="size-4" strokeWidth={3} aria-label="اتلقت" />
        </span>
      )}
      {badge && <span className="absolute start-1.5 top-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur">{badge}</span>}
    </button>
  );
}
