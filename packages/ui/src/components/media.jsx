import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { cn } from '../utils/cn.js';

const RETRY_DELAYS = [1200, 3500];

/**
 * An image from the server with a professional loading state:
 * a shimmering placeholder until it arrives, a soft fade-in, automatic retries on a
 * shaky connection, and a clear fallback if it still can't load.
 * The wrapper gets the size (className); the image fills it. srcSet / sizes: the same photo in several widths, the
 * browser takes the one the screen needs.
 *   <RemoteImage src={photo.thumbUrl} className="aspect-square rounded-2xl" />
 */
export function RemoteImage({ src, srcSet, sizes, alt = '', fit = 'cover', className, imgClassName, loading = 'lazy', style }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null, status: 'loading' });
  const key = `${src}#${attempt}`;
  const status = !src ? 'error' : result.key === key ? result.status : 'loading';

  const onError = () => {
    if (attempt < RETRY_DELAYS.length) {
      const next = attempt + 1;
      setTimeout(() => setAttempt(next), RETRY_DELAYS[attempt]);
      return;
    }
    setResult({ key, status: 'error' });
  };

  return (
    <span className={cn('relative block overflow-hidden bg-cream-100', className)} style={style}>
      {status === 'loading' && <span className="shimmer absolute inset-0" aria-hidden />}
      {status === 'error' ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center text-ink-muted" role="img" aria-label={alt || 'صورة'}>
          <ImageOff className="size-6" aria-hidden />
          <span className="text-[11px] leading-tight font-semibold">الصورة مش متاحة دلوقتي</span>
        </span>
      ) : (
        <img
          key={key}
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          loading={loading}
          decoding="async"
          draggable={false}
          onLoad={() => setResult({ key, status: 'loaded' })}
          onError={onError}
          className={cn(
            'size-full transition-opacity duration-500 motion-reduce:transition-none',
            fit === 'contain' ? 'object-contain' : 'object-cover',
            status === 'loaded' ? 'opacity-100' : 'opacity-0',
            imgClassName,
          )}
        />
      )}
    </span>
  );
}

/**
 * Circular progress. `value` 0–100 shows the percentage; `null` spins (unknown duration).
 */
export function ProgressRing({ value = null, size = 56, stroke = 4, showLabel = true, className }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const known = typeof value === 'number';
  const offset = known ? circumference * (1 - Math.min(100, Math.max(0, value)) / 100) : circumference * 0.72;

  return (
    <span
      className={cn('relative inline-grid place-items-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(value) : undefined}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={cn(!known && 'animate-spin')} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      {known && showLabel && (
        <span dir="ltr" className="absolute text-[13px] font-extrabold tabular-nums">
          {Math.round(value)}%
        </span>
      )}
    </span>
  );
}

/**
 * Covers a photo/preview while it is being sent:
 * live percentage while uploading, then "saving…" while the server stores it.
 *   <div className="relative">…preview…{uploading && <UploadOverlay progress={progress} />}</div>
 */
export function UploadOverlay({
  progress,
  label = 'جاري الرفع',
  processingLabel = 'بنحفظها…',
  preparingLabel = 'بنجهزها…',
  compact = false,
  className,
}) {
  const phase = progress?.phase ?? 'preparing';
  const value = phase === 'uploading' ? progress.percent : null;
  const text = phase === 'uploading' ? label : phase === 'processing' ? processingLabel : preparingLabel;

  return (
    <span
      className={cn('absolute inset-0 z-10 grid animate-pop place-items-center bg-ink/50 text-white backdrop-blur-[2px]', className)}
      role="status"
      aria-live="polite"
    >
      <span className="flex flex-col items-center gap-2 px-2 text-center">
        <ProgressRing value={value} size={compact ? 34 : 60} stroke={compact ? 3 : 4} showLabel={!compact} />
        {!compact && <span className="text-sm font-semibold drop-shadow">{text}</span>}
        <span className="sr-only">{value != null ? `${text} ${value}%` : text}</span>
      </span>
    </span>
  );
}

/** Thin bar under a button or card: "جاري رفع الوصل… 45%". */
export function UploadProgressBar({ progress, label = 'جاري الرفع', processingLabel = 'بنحفظ…', className }) {
  const phase = progress?.phase ?? 'preparing';
  const value = phase === 'uploading' ? progress.percent : null;

  return (
    <div className={cn('space-y-1.5', className)} role="status" aria-live="polite">
      <div className="flex items-center justify-between text-xs font-semibold text-ink-soft">
        <span>{phase === 'processing' ? processingLabel : label}</span>
        {value != null && (
          <span dir="ltr" className="tabular-nums">
            {value}%
          </span>
        )}
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-blush-100">
        {value != null ? (
          <div className="absolute inset-y-0 start-0 rounded-full bg-blush-600 transition-[width] duration-300 ease-out" style={{ width: `${value}%` }} />
        ) : (
          <div className="absolute inset-y-0 w-2/5 animate-indeterminate rounded-full bg-blush-600" />
        )}
      </div>
    </div>
  );
}
