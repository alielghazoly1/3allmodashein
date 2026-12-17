import { useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@3allmoda/ui';
import { useMarkFound } from '../marks';
import { PhotoTile } from './PhotoTile';
import { PhotoViewer } from './PhotoViewer';

/** The photos of one order to find: a tap opens the photo, the tick marks it found without opening it. */
export function FoundPhotos({ order, onComplete }) {
  const [viewing, setViewing] = useState(null);
  const { mark, isMarking } = useMarkFound({ onComplete });
  const entries = order.photos.map((photo) => ({ photo, order }));
  return (
    <>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label="صور القطع">
        {entries.map((entry, index) => (
          <li key={entry.photo.id} className="space-y-1.5">
            <PhotoTile photo={entry.photo} rounded label={`عرض القطعة ${index + 1}`} onOpen={() => setViewing(index)} />
            <button
              type="button"
              disabled={isMarking}
              aria-pressed={Boolean(entry.photo.found)}
              onClick={() => mark(entry, !entry.photo.found)}
              className={cn(
                'flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold ring-1 transition disabled:opacity-60',
                entry.photo.found ? 'bg-emerald-500 text-white ring-emerald-500' : 'bg-white text-ink-soft ring-line hover:bg-emerald-50 hover:text-emerald-700',
              )}
            >
              <Check className="size-4" strokeWidth={3} aria-hidden /> {entry.photo.found ? 'اتلقت' : 'لقيتها'}
            </button>
          </li>
        ))}
      </ul>
      {viewing !== null && (
        <PhotoViewer
          entries={entries}
          index={viewing}
          onClose={() => setViewing(null)}
          onComplete={(saved) => {
            setViewing(null);
            onComplete?.(saved);
          }}
        />
      )}
    </>
  );
}
