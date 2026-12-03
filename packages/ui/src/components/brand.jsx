import { useId } from 'react';
import { BRAND } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';

const SERIF = "'Playfair Display Variable', 'Playfair Display', Georgia, 'Times New Roman', serif";

/**
 * The "3M" monogram (pink, gold and cream like the brand logo).
 * Pass `src` (e.g. "/logo.png") to show the original logo file instead.
 */
export function LogoMark({ src, className }) {
  const id = useId().replace(/:/g, '');
  if (src) return <img src={src} alt={BRAND.name} className={cn('rounded-2xl object-cover', className)} />;

  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={BRAND.name}>
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ecd7a4" />
          <stop offset="0.5" stopColor="#c9a055" />
          <stop offset="1" stopColor="#a67835" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="#fbf3ea" />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" fill="none" stroke={`url(#${id}-gold)`} strokeOpacity="0.6" strokeWidth="1.5" />
      <text x="36.5" y="45" textAnchor="middle" fontFamily={SERIF} fontWeight="600" fontSize="33" fill="#fffaf3" stroke={`url(#${id}-gold)`} strokeWidth="1.4">
        M
      </text>
      <text x="22" y="44" textAnchor="middle" fontFamily={SERIF} fontStyle="italic" fontWeight="700" fontSize="35" fill="#f2b3c4" stroke={`url(#${id}-gold)`} strokeWidth="1.1">
        3
      </text>
    </svg>
  );
}

/** "3allmoda" + "shein" wordmark in the brand serif. */
export function BrandName({ className }) {
  return (
    <span dir="ltr" className={cn('font-display text-xl font-semibold italic tracking-tight text-ink', className)}>
      3allmoda<span className="text-blush-600">shein</span>
    </span>
  );
}

export function Logo({ src, className, markClassName, showName = true }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark src={src} className={cn('size-10 shrink-0', markClassName)} />
      {showName && <BrandName />}
    </span>
  );
}

export function InstagramIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function WhatsAppIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 15.01L2 22l5.12-1.5A9.93 9.93 0 1 0 12.04 2Zm0 18.06a8.1 8.1 0 0 1-4.14-1.14l-.3-.18-3.04.9.9-2.96-.2-.31a8.12 8.12 0 1 1 6.78 3.69Zm4.46-6.07c-.24-.12-1.44-.71-1.67-.79-.22-.08-.38-.12-.55.12-.16.25-.63.79-.77.95-.14.17-.28.19-.53.07a6.65 6.65 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.42-.06-.12-.55-1.32-.75-1.81-.2-.47-.4-.41-.55-.42h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.85 2.04 4.76 4.76 0 0 0 1 2.53 10.9 10.9 0 0 0 4.17 3.68c1.55.67 2.16.73 2.94.61.47-.07 1.44-.59 1.65-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.17-.47-.29Z" />
    </svg>
  );
}

export function EgyptFlag({ className }) {
  return (
    <svg viewBox="0 0 30 20" className={className} aria-hidden>
      <rect width="30" height="20" fill="#000" />
      <rect width="30" height="13.33" fill="#fff" />
      <rect width="30" height="6.67" fill="#ce1126" />
      <circle cx="15" cy="10" r="2" fill="#c09300" />
    </svg>
  );
}
