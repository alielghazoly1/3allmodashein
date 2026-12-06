import { useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle, Pause, Play, RotateCcw } from 'lucide-react';
import { formatDuration } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';

const BAR_COUNT = 36;
const RATES = [1, 1.5, 2];
const SEEK_STEP = 5;

/** Only one voice note plays at a time (like WhatsApp). */
let activeAudio = null;

/** Resamples the recorded shape to BAR_COUNT bars; without one, draws a calm shape unique to the note. */
function toBars(waveform, seed) {
  if (waveform?.length) {
    return Array.from({ length: BAR_COUNT }, (_, i) => {
      const start = Math.floor((i * waveform.length) / BAR_COUNT);
      const end = Math.max(start + 1, Math.floor(((i + 1) * waveform.length) / BAR_COUNT));
      return Math.max(...waveform.slice(start, end));
    });
  }
  let hash = 2166136261;
  for (const char of String(seed ?? '')) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return Array.from({ length: BAR_COUNT }, (_, i) => {
    hash = Math.imul(hash ^ (hash >>> 13), 0x5bd1e995);
    const noise = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin((Math.PI * (i + 1)) / (BAR_COUNT + 1));
    return Math.round(20 + 70 * envelope * (0.4 + 0.6 * noise));
  });
}

/**
 * Voice-note player: play/pause, a waveform that fills while playing (tap it to jump),
 * time, and 1×/1.5×/2× speed. Downloads nothing until play is pressed.
 * Media controls stay left-to-right in Arabic, like every audio/video player.
 *   tone — 'light' (white bubble) | 'dark' (pink bubble)
 */
export function AudioPlayer({ src, duration: knownDuration, waveform, tone = 'light', className }) {
  const audioRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | loading | playing | paused | error
  const [current, setCurrent] = useState(0);
  const [metaDuration, setMetaDuration] = useState(null);
  const [rate, setRate] = useState(1);

  const bars = useMemo(() => toBars(waveform, src), [waveform, src]);
  const peak = Math.max(...bars, 1);
  const duration = knownDuration > 0 ? knownDuration : metaDuration;
  const progress = duration ? Math.min(1, current / duration) : 0;
  const dark = tone === 'dark';

  // smooth progress while playing
  useEffect(() => {
    if (status !== 'playing') return undefined;
    let frame = 0;
    const tick = () => {
      setCurrent(audioRef.current?.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status]);

  // leaving the page stops the sound
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
      if (activeAudio === audio) activeAudio = null;
    };
  }, []);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (status === 'playing' || status === 'loading') {
      audio.pause();
      return;
    }
    if (activeAudio && activeAudio !== audio) activeAudio.pause();
    activeAudio = audio;
    if (status === 'error') audio.load();
    audio.playbackRate = rate;
    setStatus('loading');
    try {
      await audio.play();
    } catch (err) {
      if (err?.name !== 'AbortError') setStatus('error');
    }
  };

  const seekTo = (fraction) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const time = Math.min(duration, Math.max(0, fraction * duration));
    audio.currentTime = time;
    setCurrent(time);
  };

  const cycleRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const onMetadata = (event) => {
    const value = event.currentTarget.duration;
    if (Number.isFinite(value) && value > 0) setMetaDuration(value);
  };

  const label = status === 'playing' ? 'إيقاف مؤقت' : status === 'error' ? 'إعادة تشغيل الرسالة الصوتية' : 'تشغيل الرسالة الصوتية';
  const shownTime = status === 'idle' && !current ? duration : current;

  return (
    <div dir="ltr" className={cn('flex w-full min-w-0 items-center gap-2.5', className)}>
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onWaiting={() => setStatus('loading')}
        onPause={() => setStatus((value) => (value === 'error' ? value : 'paused'))}
        onEnded={(event) => {
          event.currentTarget.currentTime = 0;
          setCurrent(0);
          setStatus('paused');
        }}
        onLoadedMetadata={onMetadata}
        onDurationChange={onMetadata}
        onTimeUpdate={(event) => {
          if (status !== 'playing') setCurrent(event.currentTarget.currentTime);
        }}
        onError={() => setStatus('error')}
      />

      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full shadow-sm transition active:scale-95',
          dark ? 'bg-white text-blush-700 hover:bg-cream-50' : 'bg-blush-600 text-white hover:bg-blush-700',
        )}
      >
        {status === 'loading' ? (
          <LoaderCircle className="size-5 animate-spin" />
        ) : status === 'playing' ? (
          <Pause className="size-[18px] fill-current" />
        ) : status === 'error' ? (
          <RotateCcw className="size-[18px]" />
        ) : (
          <Play className="size-[18px] translate-x-px fill-current" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={0}
          aria-label="مكان التشغيل"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(current)}
          aria-valuetext={formatDuration(current)}
          onPointerDown={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            seekTo((event.clientX - rect.left) / rect.width);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowRight') seekTo((current + SEEK_STEP) / (duration || 1));
            else if (event.key === 'ArrowLeft') seekTo((current - SEEK_STEP) / (duration || 1));
            else return;
            event.preventDefault();
          }}
          className={cn(
            'flex h-8 cursor-pointer touch-none items-center justify-between gap-[2px] overflow-hidden rounded-md outline-offset-2 focus-visible:outline-2',
            dark ? 'focus-visible:outline-white' : 'focus-visible:outline-blush-500',
          )}
        >
          {bars.map((value, index) => {
            const played = (index + 0.5) / bars.length <= progress;
            return (
              <span
                key={index}
                className={cn(
                  'w-[3px] min-w-px rounded-full transition-colors duration-150', // narrow space (phones): the bars get thinner, never spill out
                  played ? (dark ? 'bg-white' : 'bg-blush-600') : dark ? 'bg-white/40' : 'bg-blush-200',
                )}
                style={{ height: `${Math.max(14, (value / peak) * 100)}%` }}
              />
            );
          })}
        </div>
        <div className={cn('mt-0.5 flex items-center justify-between text-[11px] font-semibold tabular-nums', dark ? 'text-white/85' : 'text-ink-muted')}>
          <span>{status === 'error' ? 'تعذر التشغيل — دوس تاني' : formatDuration(shownTime)}</span>
          <button
            type="button"
            onClick={cycleRate}
            aria-label={`سرعة التشغيل ${rate}×`}
            className={cn('rounded-full px-1.5 py-px transition', dark ? 'bg-white/20 hover:bg-white/30' : 'bg-blush-50 text-blush-700 hover:bg-blush-100')}
          >
            {rate}×
          </button>
        </div>
      </div>
    </div>
  );
}
