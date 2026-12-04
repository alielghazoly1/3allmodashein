import { CircleHelp, Globe, Link2, Mail, MousePointerClick } from 'lucide-react';
import { CHANNEL_META, UNKNOWN_CHANNEL, mediumLabel } from '@3allmoda/shared';
import { cn } from '@3allmoda/ui';
import { BRAND_GLYPHS } from './brandGlyphs';
import { sourceName } from './display';

/**
 * Each app keeps its own glyph and color, so the team spots WhatsApp or Instagram at a glance; the name is always
 * written beside it (never color alone). Tiles are opaque so they read the same on a white row or a dark chip.
 */
const BRAND_TILES = {
  whatsapp: { color: '#1a9e4b', tile: '#e6f7ec' },
  instagram: { color: '#e1306c', tile: '#fde8ef' },
  facebook: { color: '#0866ff', tile: '#e6efff' },
  messenger: { color: '#0a7cff', tile: '#e6f1ff' },
  tiktok: { color: '#161616', tile: '#ececec' },
  snapchat: { color: '#161616', tile: '#fffc00' },
  telegram: { color: '#1d8fc6', tile: '#e3f3fb' },
  youtube: { color: '#e00000', tile: '#ffe8e8' },
  x: { color: '#161616', tile: '#ececec' },
  threads: { color: '#161616', tile: '#ececec' },
  google: { color: '#3b78e7', tile: '#e8f0fe' },
};

const GENERIC_ICONS = { email: Mail, referral: Globe, other: Link2, direct: MousePointerClick, [UNKNOWN_CHANNEL]: CircleHelp };

const SIZES = {
  xs: 'size-5 rounded-md [&_svg]:size-3',
  sm: 'size-6 rounded-lg [&_svg]:size-3.5',
  md: 'size-9 rounded-xl [&_svg]:size-[18px]',
  lg: 'size-12 rounded-2xl [&_svg]:size-6',
};

export function ChannelGlyph({ channel, className }) {
  const glyph = BRAND_GLYPHS[channel];
  if (glyph) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
        <path d={glyph.path} />
      </svg>
    );
  }
  const Icon = GENERIC_ICONS[channel] ?? CircleHelp;
  return <Icon className={className} aria-hidden />;
}

export function ChannelIcon({ channel, size = 'sm', className }) {
  const brand = BRAND_TILES[channel];
  return (
    <span
      className={cn('grid shrink-0 place-items-center', SIZES[size], !brand && 'bg-cream-200 text-ink-soft', className)}
      style={brand && { backgroundColor: brand.tile, color: brand.color }}
      aria-hidden
    >
      <ChannelGlyph channel={channel} />
    </span>
  );
}

/**
 * [icon] إنستجرام · ستوري — where a customer or a visit came from.
 * `source` null = unknown (signed up before the site started telling).
 */
export function SourceLabel({ source, withMedium = false, size = 'sm', className }) {
  const channel = source?.channel ?? UNKNOWN_CHANNEL;
  const medium = withMedium ? mediumLabel(source?.medium) : null;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)} title={CHANNEL_META[channel]?.hint}>
      <ChannelIcon channel={channel} size={size} />
      <span className={cn('truncate', !source && 'text-ink-muted')}>
        <bdi>{sourceName(source)}</bdi>
        {medium && (
          <span className="font-normal text-ink-muted">
            {' · '}
            <bdi>{medium}</bdi>
          </span>
        )}
      </span>
    </span>
  );
}
