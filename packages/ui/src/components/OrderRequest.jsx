import { AudioPlayer } from './AudioPlayer.jsx';
import { LinkifiedText } from './LinkifiedText.jsx';
import { RemoteImage } from './media.jsx';
import { cn } from '../utils/cn.js';

/**
 * What a customer asked for with their order: what they wrote (their SHEIN links clickable, nothing else), their voice
 * note and their photos — the same on the customer's page and in the dashboard.
 *   request — { text, images: [{ url, thumbUrl }], voice: { url, duration, waveform } | null } (see the order serializer)
 *   onOpenImage(index) — opens a photo full size (ImageViewer)
 */
export function OrderRequestView({ request, onOpenImage, className }) {
  const text = request.text?.trim();
  const images = request.images ?? [];
  return (
    <div className={cn('space-y-4', className)}>
      {text && <LinkifiedText text={text} className="text-ink" />}

      {request.voice && (
        <div className="rounded-2xl bg-cream-50 px-3 py-2 ring-1 ring-line">
          <AudioPlayer src={request.voice.url} duration={request.voice.duration} waveform={request.voice.waveform} />
        </div>
      )}

      {images.length > 0 && (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5" aria-label="الصور المرفقة">
          {images.map((image, index) => (
            <li key={image.thumbUrl ?? index}>
              <button
                type="button"
                onClick={() => onOpenImage?.(index)}
                className="group block aspect-square w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
                aria-label={`عرض الصورة ${index + 1}`}
              >
                <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
